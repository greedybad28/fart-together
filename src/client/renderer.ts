import * as THREE from 'three';
import { BuoySkinId, CAMERA_DEFAULTS, CameraConfig, EFFECTIVE_BUOY_RADIUS, RAFT } from '../shared/constants.js';
import { GameMapDef, getMapById } from '../shared/maps.js';
import type { MapValidationReport } from '../shared/mapValidator.js';
import type { RaftState } from '../shared/protocol.js';
import { sampleRiverCorridors } from '../shared/river.js';
import { raftLocalToWorld } from '../shared/simulation.js';
import {
  AnimalRig,
  animateAnimalRig,
  createAnimalRig,
  updateAnimalLabel
} from './animalMesh.js';
import { DebugOverlayController } from './debugOverlay.js';
import type { RenderablePlayer } from './interpolation.js';
import { MapSceneHandle, createMapScene } from './mapScene.js';
import { RingMeshHandle, createFloatingRingMesh } from './ringMesh.js';

export interface ProjectedPlayerLabel {
  id: number;
  name: string;
  color: string;
  gas: number;
  isLocal: boolean;
  connected: boolean;
  screenX: number;
  screenY: number;
}

export interface BuoyScreenMetrics {
  buoyWidthPct: number;
  groupWidthPct: number;
  buoyCenterXPct: number;
  buoyCenterYPct: number;
}

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseScale: number;
}

const MAX_FART_PARTICLES = 180;
const MAX_SPLASH_PARTICLES = 110;

export class BoatWorldRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isCoarsePointer: boolean;

  private readonly ringRoot = new THREE.Group();
  private readonly ringTiltGroup = new THREE.Group();
  private readonly playersGroup = new THREE.Group();
  private readonly ringMesh: RingMeshHandle;
  private readonly wakeRingMesh: THREE.Mesh;
  private readonly oceanMesh: THREE.Mesh;
  private readonly debugOverlay = new DebugOverlayController();

  private activeMapHandle: MapSceneHandle | null = null;
  private activeMapDef: GameMapDef | null = null;
  private activeMapId = '';
  private projectedLabels: ProjectedPlayerLabel[] = [];
  private readonly tempVec = new THREE.Vector3();

  private readonly animalRigs = new Map<number, { key: string; rig: AnimalRig }>();
  private renderedSectorCount = -1;
  private renderedLocalSector = -1;
  private renderedSectorKey = '';
  private renderedSkin: BuoySkinId | '' = '';

  private readonly fartMesh: THREE.InstancedMesh;
  private readonly fartPool: ParticleItem[] = [];
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly splashPool: ParticleItem[] = [];
  private readonly dummyObj = new THREE.Object3D();

  private fartEmitAccum = 0;
  private splashEmitAccum = 0;

  private cameraConfig: CameraConfig = { ...CAMERA_DEFAULTS };
  private cameraPos = new THREE.Vector3(0, 18 + CAMERA_DEFAULTS.height, CAMERA_DEFAULTS.distance);
  private cameraTarget = new THREE.Vector3(0, 18.4, -CAMERA_DEFAULTS.forwardTargetOffset);
  private cameraYaw = 0;

  private dprCap: number;
  private lowFpsDuration = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    this.dprCap = this.isCoarsePointer ? 1.5 : 2;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isCoarsePointer,
      powerPreference: 'high-performance'
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.cameraConfig.fov, 16 / 9, 0.4, 380);

    const hemi = new THREE.HemisphereLight('#f0f9ff', '#0369a1', 1.25);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fffbeb', 1.25);
    sun.position.set(28, 52, 22);
    this.scene.add(sun);

    const oceanGeo = new THREE.PlaneGeometry(720, 1700);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshLambertMaterial({
      color: '#0369a1',
      flatShading: true
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(0, -18, -580);
    this.scene.add(this.oceanMesh);
    this.scene.add(this.debugOverlay.group);

    // Compact hollow floating ring + perimeter hanging animals
    this.ringMesh = createFloatingRingMesh();
    this.ringRoot.add(this.ringTiltGroup);
    this.ringTiltGroup.add(this.ringMesh.ringGroup);
    this.ringTiltGroup.add(this.playersGroup);
    this.scene.add(this.ringRoot);

    const wakeGeo = new THREE.RingGeometry(RAFT.radius + 0.15, RAFT.radius + 0.72, 32);
    wakeGeo.rotateX(-Math.PI / 2);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide
    });
    this.wakeRingMesh = new THREE.Mesh(wakeGeo, wakeMat);
    this.wakeRingMesh.position.y = -0.05;
    this.scene.add(this.wakeRingMesh);

    const fartGeo = new THREE.IcosahedronGeometry(0.22, 1);
    const fartMat = new THREE.MeshLambertMaterial({ color: '#84cc16', flatShading: true });
    this.fartMesh = new THREE.InstancedMesh(fartGeo, fartMat, MAX_FART_PARTICLES);
    this.fartMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fartMesh.frustumCulled = false;
    this.scene.add(this.fartMesh);
    for (let i = 0; i < MAX_FART_PARTICLES; i++) {
      this.fartPool.push({
        active: false,
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.65,
        baseScale: 1
      });
    }

    const splashGeo = new THREE.IcosahedronGeometry(0.14, 0);
    const splashMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, MAX_SPLASH_PARTICLES);
    this.splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashMesh.frustumCulled = false;
    this.scene.add(this.splashMesh);
    for (let i = 0; i < MAX_SPLASH_PARTICLES; i++) {
      this.splashPool.push({
        active: false,
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.45,
        baseScale: 1
      });
    }

    this.resizeIfNeeded();
  }

  getCameraConfig(): CameraConfig {
    return { ...this.cameraConfig };
  }

  setCameraConfig(partial: Partial<CameraConfig>): void {
    this.cameraConfig = { ...this.cameraConfig, ...partial };
  }

  getCameraYaw(): number {
    return this.cameraYaw;
  }

  setDebugMode(enabled: boolean): void {
    this.debugOverlay.setEnabled(enabled);
  }

  isDebugMode(): boolean {
    return this.debugOverlay.isEnabled();
  }

  getDebugReport(): MapValidationReport | null {
    return this.debugOverlay.getValidationReport();
  }

  getProjectedLabels(): readonly ProjectedPlayerLabel[] {
    return this.projectedLabels;
  }

  measureBuoyScreenMetrics(raft: RaftState): BuoyScreenMetrics {
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);

    const projectX = (wx: number, wy: number, wz: number): { x: number; y: number } => {
      this.tempVec.set(wx, wy, wz).project(this.camera);
      return {
        x: (this.tempVec.x * 0.5 + 0.5) * viewW,
        y: (-this.tempVec.y * 0.5 + 0.5) * viewH
      };
    };

    const center = projectX(raft.x, raft.y, raft.z);
    const buoyVisualR = RAFT.ringRadius + RAFT.tubeRadius * 1.12;
    const buoyL = projectX(raft.x - buoyVisualR, raft.y, raft.z);
    const buoyR = projectX(raft.x + buoyVisualR, raft.y, raft.z);
    const groupL = projectX(raft.x - EFFECTIVE_BUOY_RADIUS, raft.y, raft.z);
    const groupR = projectX(raft.x + EFFECTIVE_BUOY_RADIUS, raft.y, raft.z);

    return {
      buoyWidthPct: Number((((buoyR.x - buoyL.x) / viewW) * 100).toFixed(1)),
      groupWidthPct: Number((((groupR.x - groupL.x) / viewW) * 100).toFixed(1)),
      buoyCenterXPct: Number(((center.x / viewW) * 100).toFixed(1)),
      buoyCenterYPct: Number(((center.y / viewH) * 100).toFixed(1))
    };
  }

  reportFps(fps: number, dt: number): void {
    if (!this.isCoarsePointer) return;
    if (fps > 0 && fps < 42) {
      this.lowFpsDuration += dt;
      if (this.lowFpsDuration > 2.0 && this.dprCap > 1.0) {
        this.dprCap = Math.max(1.0, this.dprCap - 0.25);
        this.lowFpsDuration = 0;
        this.resizeIfNeeded();
      }
    } else {
      this.lowFpsDuration = Math.max(0, this.lowFpsDuration - dt * 0.5);
    }
  }

  resizeIfNeeded(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    this.renderer.setPixelRatio(dpr);
    if (
      Math.abs(this.canvas.clientWidth - width) > 1 ||
      Math.abs(this.canvas.clientHeight - height) > 1 ||
      Math.abs(this.camera.aspect - width / height) > 0.001
    ) {
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
  }

  render(
    raft: RaftState,
    players: readonly RenderablePlayer[],
    mapId: string,
    buoySkin: BuoySkinId,
    invulnerableMs: number,
    checkpointIndex: number,
    sectorCount: number,
    localSectorIndex: number,
    dt: number
  ): void {
    this.resizeIfNeeded();
    this.syncActiveMap(mapId);

    if (this.renderedSkin !== buoySkin) {
      this.renderedSkin = buoySkin;
      this.ringMesh.setSkin(buoySkin);
    }

    const activeSwimmers = players.filter((p) => !p.spectating);
    const sectorColors: string[] = [];
    for (let i = 0; i < sectorCount; i++) {
      const occupant = activeSwimmers.find((p) => p.sectorIndex === i);
      sectorColors.push(occupant ? occupant.color : '');
    }
    const sectorKey = `${sectorCount}|${localSectorIndex}|${sectorColors.join(',')}`;
    if (
      sectorCount !== this.renderedSectorCount ||
      localSectorIndex !== this.renderedLocalSector ||
      sectorKey !== this.renderedSectorKey
    ) {
      this.renderedSectorCount = sectorCount;
      this.renderedLocalSector = localSectorIndex;
      this.renderedSectorKey = sectorKey;
      this.ringMesh.rebuildSectors(sectorCount, localSectorIndex, sectorColors);
    }

    // Subtle flash when ring is briefly invulnerable after taking collision damage
    this.ringMesh.ringGroup.visible =
      invulnerableMs <= 0 || Math.floor(raft.time * 16) % 2 === 0;

    this.ringRoot.position.set(raft.x, raft.y, raft.z);
    this.ringRoot.rotation.y = raft.angle;
    this.ringTiltGroup.rotation.x = raft.tiltX;
    this.ringTiltGroup.rotation.z = raft.tiltZ;

    const linearSpeed = Math.hypot(raft.vx, raft.vz);
    const spinSpeed = Math.abs(raft.omega);
    const wakeActivity = Math.min(1, linearSpeed / 8 + spinSpeed * 0.4);
    this.wakeRingMesh.position.set(raft.x, raft.y - 0.05, raft.z);
    const wakePulse = 1 + Math.sin(raft.time * 7) * 0.03 + wakeActivity * 0.09;
    this.wakeRingMesh.scale.set(wakePulse, 1, wakePulse);
    (this.wakeRingMesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + wakeActivity * 0.45;

    this.activeMapHandle?.update(raft.time, checkpointIndex);
    this.debugOverlay.update(raft, activeSwimmers);

    this.syncPlayers(activeSwimmers, raft.time, invulnerableMs > 0);
    this.updateParticles(raft, activeSwimmers, linearSpeed, spinSpeed, dt);
    this.updateChaseCamera(raft, dt);
    this.updateProjectedLabels(activeSwimmers);

    this.renderer.render(this.scene, this.camera);
  }

  private syncActiveMap(mapId: string): void {
    if (this.activeMapId === mapId && this.activeMapHandle) return;
    this.activeMapId = mapId;

    if (this.activeMapHandle) {
      this.scene.remove(this.activeMapHandle.group);
      this.activeMapHandle.dispose();
    }

    const mapDef: GameMapDef = getMapById(mapId);
    this.activeMapDef = mapDef;
    this.scene.background = new THREE.Color(mapDef.theme.skyColor);
    this.scene.fog = new THREE.Fog(mapDef.theme.fogColor, 65, 220);
    (this.oceanMesh.material as THREE.MeshLambertMaterial).color.set(mapDef.edgeBehavior === 'fall' ? '#745b88' : mapDef.theme.waterColor);
    this.oceanMesh.position.y = mapDef.edgeBehavior === 'fall' ? -26 : -18;
    // Exposed Skyfall water is the narrow deck alone. A second lower ocean
    // plane and oversized wake would visually imply a wider playable surface.
    this.oceanMesh.visible = mapDef.edgeBehavior !== 'fall';
    this.wakeRingMesh.visible = mapDef.edgeBehavior !== 'fall';
    this.renderer.setClearColor(mapDef.theme.skyColor);

    this.activeMapHandle = createMapScene(mapDef);
    this.scene.add(this.activeMapHandle.group);
    this.debugOverlay.syncMap(mapDef);
  }

  private syncPlayers(
    players: readonly RenderablePlayer[],
    raftTime: number,
    isShocked: boolean
  ): void {
    const activeIds = new Set<number>();

    for (const p of players) {
      activeIds.add(p.id);
      const key = `${p.species}|${p.color}|${p.accessory}`;
      let entry = this.animalRigs.get(p.id);
      if (!entry || entry.key !== key) {
        if (entry) {
          this.playersGroup.remove(entry.rig.root);
        }
        const rig = createAnimalRig(p.species, p.color, p.accessory, p.name, p.isLocal);
        this.playersGroup.add(rig.root);
        entry = { key, rig };
        this.animalRigs.set(p.id, entry);
      }

      entry.rig.root.position.set(p.localX, 0.24, p.localZ);
      entry.rig.root.rotation.y = -p.localFacing;
      updateAnimalLabel(entry.rig, p.name, p.gas, p.isLocal, p.connected);
      animateAnimalRig(entry.rig, raftTime, p.moveSpeedNorm, p.isFarting, p.connected, isShocked);
    }

    for (const [id, entry] of this.animalRigs.entries()) {
      if (!activeIds.has(id)) {
        this.playersGroup.remove(entry.rig.root);
        this.animalRigs.delete(id);
      }
    }
  }

  private updateProjectedLabels(players: readonly RenderablePlayer[]): void {
    this.ringRoot.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);

    const out: ProjectedPlayerLabel[] = [];
    for (const p of players) {
      const entry = this.animalRigs.get(p.id);
      if (!entry) continue;
      entry.rig.labelAnchor.getWorldPosition(this.tempVec);
      this.tempVec.project(this.camera);
      if (this.tempVec.z > 1) continue;
      out.push({
        id: p.id,
        name: p.name,
        color: p.color,
        gas: p.gas,
        isLocal: p.isLocal,
        connected: p.connected,
        screenX: (this.tempVec.x * 0.5 + 0.5) * viewW,
        screenY: (-this.tempVec.y * 0.5 + 0.5) * viewH
      });
    }
    this.projectedLabels = out;
  }

  private updateParticles(
    raft: RaftState,
    players: readonly RenderablePlayer[],
    linearSpeed: number,
    spinSpeed: number,
    dt: number
  ): void {
    this.fartEmitAccum += dt;
    if (this.fartEmitAccum >= 0.024) {
      this.fartEmitAccum = 0;
      for (const p of players) {
        if (!p.isFarting) continue;

        const worldOffset = raftLocalToWorld(p.localX, p.localZ, raft.angle);
        const worldFacing = raftLocalToWorld(
          Math.cos(p.localFacing),
          Math.sin(p.localFacing),
          raft.angle
        );

        // Emit behind the hanging swimmer's feet extending outward into the water
        const emitX = raft.x + worldOffset.x - worldFacing.x * 0.78;
        const emitZ = raft.z + worldOffset.z - worldFacing.z * 0.78;

        this.spawnParticle(this.fartPool, {
          x: emitX + (Math.random() - 0.5) * 0.18,
          y: raft.y + 0.16 + (Math.random() - 0.5) * 0.1,
          z: emitZ + (Math.random() - 0.5) * 0.18,
          vx:
            raft.vx * 0.35 -
            worldFacing.x * (4.2 + Math.random() * 1.8) +
            (Math.random() - 0.5) * 0.7,
          vy: 0.45 + Math.random() * 0.65,
          vz:
            raft.vz * 0.35 -
            worldFacing.z * (4.2 + Math.random() * 1.8) +
            (Math.random() - 0.5) * 0.7,
          maxAge: 0.52 + Math.random() * 0.24,
          baseScale: 0.8 + Math.random() * 0.55
        });
      }
    }

    this.splashEmitAccum += dt;
    const splashThreshold = linearSpeed > 0.6 || spinSpeed > 0.15 ? 0.04 : 0.16;
    if (this.splashEmitAccum >= splashThreshold) {
      this.splashEmitAccum = 0;
      const theta = Math.random() * Math.PI * 2;
      const rx = Math.cos(theta) * (RAFT.radius + 0.1);
      const rz = Math.sin(theta) * (RAFT.radius + 0.1);
      this.spawnParticle(this.splashPool, {
        x: raft.x + rx,
        y: raft.y + 0.04,
        z: raft.z + rz,
        vx: Math.cos(theta) * (0.8 + linearSpeed * 0.12) - raft.vx * 0.15,
        vy: 1.2 + Math.min(2.2, (linearSpeed + spinSpeed * 2) * 0.2),
        vz: Math.sin(theta) * (0.8 + linearSpeed * 0.12) - raft.vz * 0.15,
        maxAge: 0.38 + Math.random() * 0.2,
        baseScale: 0.7 + Math.min(0.8, linearSpeed * 0.08)
      });
    }

    this.stepInstancedPool(this.fartPool, this.fartMesh, dt, 0, true);
    this.stepInstancedPool(this.splashPool, this.splashMesh, dt, -7.5, false);
  }

  private spawnParticle(
    pool: ParticleItem[],
    init: Omit<ParticleItem, 'active' | 'age'>
  ): void {
    for (const item of pool) {
      if (!item.active) {
        item.active = true;
        item.x = init.x;
        item.y = init.y;
        item.z = init.z;
        item.vx = init.vx;
        item.vy = init.vy;
        item.vz = init.vz;
        item.age = 0;
        item.maxAge = init.maxAge;
        item.baseScale = init.baseScale;
        return;
      }
    }
  }

  private stepInstancedPool(
    pool: ParticleItem[],
    mesh: THREE.InstancedMesh,
    dt: number,
    gravityY: number,
    growOverLife: boolean
  ): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) {
        this.dummyObj.position.set(0, -120, 0);
        this.dummyObj.scale.setScalar(0.001);
        this.dummyObj.updateMatrix();
        mesh.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummyObj.position.set(0, -120, 0);
        this.dummyObj.scale.setScalar(0.001);
        this.dummyObj.updateMatrix();
        mesh.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }

      p.vy += gravityY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.maxAge;
      const scale = growOverLife
        ? p.baseScale * (0.7 + t * 1.25) * (1 - t * 0.72)
        : p.baseScale * (1 - t);

      this.dummyObj.position.set(p.x, p.y, p.z);
      this.dummyObj.scale.setScalar(Math.max(0.01, scale));
      this.dummyObj.updateMatrix();
      mesh.setMatrixAt(i, this.dummyObj.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  }

  private updateChaseCamera(raft: RaftState, dt: number): void {
    const cfg = this.cameraConfig;
    if (Math.abs(this.camera.fov - cfg.fov) > 0.1) {
      this.camera.fov = cfg.fov;
      this.camera.updateProjectionMatrix();
    }

    // Aspect-normalized phone-first camera distance so buoy occupies ~28-32% of screen width
    // and combined buoy + hanging characters occupy ~38-43% across 667x375..932x430 landscape phones.
    const clampedAspect = Math.max(1.35, Math.min(2.45, this.camera.aspect));
    const tanHalfFov = Math.tan(((this.camera.fov * 0.5) * Math.PI) / 180);
    const targetSpanMeters = 16.9 * (cfg.distance / CAMERA_DEFAULTS.distance);
    const idealRayDist = targetSpanMeters / (2 * tanHalfFov * clampedAspect);
    const baseRayDist = Math.hypot(cfg.distance, cfg.height) || 1;
    const rayScale = Math.max(0.75, Math.min(1.55, idealRayDist / baseRayDist));

    const effectiveDist = cfg.distance * rayScale;
    const effectiveHeight = cfg.height * rayScale;

    const lookAheadX = Math.max(-4.5, Math.min(4.5, raft.vx * cfg.lookAheadFactor));
    const lookAheadZ = Math.max(-6.5, Math.min(2.5, raft.vz * cfg.lookAheadFactor));

    let desiredX = raft.x + lookAheadX * 0.38;
    const desiredY = raft.y + effectiveHeight;
    const desiredZ = raft.z + effectiveDist + lookAheadZ * 0.15;

    // Keep camera inside canyon lane so cliffs behind a sharp bend never block view
    if (this.activeMapDef && this.activeMapDef.edgeBehavior !== 'fall') {
      const camRiver = sampleRiverCorridors(
        desiredX,
        desiredZ,
        this.activeMapDef.waypoints,
        this.activeMapDef.shortcutWaypoints
      );
      const maxOffset = camRiver.halfWidth + 4.5;
      const dxCam = desiredX - camRiver.centerX;
      if (Math.abs(dxCam) > maxOffset) {
        desiredX = camRiver.centerX + Math.sign(dxCam) * maxOffset;
      }
    }

    const desiredTargetX = raft.x + lookAheadX * 0.72;
    const desiredTargetY = raft.y + 0.3;
    const desiredTargetZ = raft.z - cfg.forwardTargetOffset + lookAheadZ;

    const snap = Math.hypot(desiredTargetX - this.cameraTarget.x, desiredTargetY - this.cameraTarget.y, desiredTargetZ - this.cameraTarget.z) > 18;
    const smoothPos = snap ? 1 : 1 - Math.exp(-5.8 * dt);
    const smoothTarget = snap ? 1 : 1 - Math.exp(-7.2 * dt);

    this.cameraPos.x += (desiredX - this.cameraPos.x) * smoothPos;
    this.cameraPos.y += (desiredY - this.cameraPos.y) * smoothPos;
    this.cameraPos.z += (desiredZ - this.cameraPos.z) * smoothPos;

    this.cameraTarget.x += (desiredTargetX - this.cameraTarget.x) * smoothTarget;
    this.cameraTarget.y += (desiredTargetY - this.cameraTarget.y) * smoothTarget;
    this.cameraTarget.z += (desiredTargetZ - this.cameraTarget.z) * smoothTarget;

    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraTarget);
    this.cameraYaw = 0;
  }
}
