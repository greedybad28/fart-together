import * as THREE from 'three';
import { CAMERA_DEFAULTS, CameraConfig, RAFT } from '../shared/constants.js';
import { GameMapDef, getMapById } from '../shared/maps.js';
import type { RaftState } from '../shared/protocol.js';
import { raftLocalToWorld } from '../shared/simulation.js';
import {
  AnimalRig,
  animateAnimalRig,
  createAnimalRig,
  updateAnimalLabel
} from './animalMesh.js';
import { BoatMeshHandle, createCircularBoatMesh } from './boatMesh.js';
import type { RenderablePlayer } from './interpolation.js';
import { MapSceneHandle, createMapScene } from './mapScene.js';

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

  private readonly boatRoot = new THREE.Group();
  private readonly boatTiltGroup = new THREE.Group();
  private readonly playersGroup = new THREE.Group();
  private readonly boatMesh: BoatMeshHandle;
  private readonly wakeRingMesh: THREE.Mesh;
  private readonly oceanMesh: THREE.Mesh;

  private activeMapHandle: MapSceneHandle | null = null;
  private activeMapId = '';

  private readonly animalRigs = new Map<number, { key: string; rig: AnimalRig }>();
  private renderedSectorCount = -1;
  private renderedLocalSector = -1;

  private readonly fartMesh: THREE.InstancedMesh;
  private readonly fartPool: ParticleItem[] = [];
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly splashPool: ParticleItem[] = [];
  private readonly dummyObj = new THREE.Object3D();

  private fartEmitAccum = 0;
  private splashEmitAccum = 0;

  private cameraConfig: CameraConfig = { ...CAMERA_DEFAULTS };
  private cameraPos = new THREE.Vector3(0, CAMERA_DEFAULTS.height, CAMERA_DEFAULTS.distance);
  private cameraTarget = new THREE.Vector3(0, 0.6, -5.0);
  private cameraYaw = 0;

  // Adaptive resolution state for mid-range mobile GPUs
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
    this.camera = new THREE.PerspectiveCamera(this.cameraConfig.fov, 16 / 9, 0.3, 240);

    const hemi = new THREE.HemisphereLight('#f0f9ff', '#0369a1', 1.2);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fffbeb', 1.35);
    sun.position.set(22, 34, 18);
    this.scene.add(sun);

    const oceanGeo = new THREE.PlaneGeometry(320, 420, 20, 24);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshLambertMaterial({
      color: '#0284c7',
      flatShading: true
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(0, -0.18, -85);
    this.scene.add(this.oceanMesh);

    // Circular wooden boat + dynamic sectors
    this.boatMesh = createCircularBoatMesh();
    this.boatRoot.add(this.boatTiltGroup);
    this.boatTiltGroup.add(this.boatMesh.hullGroup);
    this.boatTiltGroup.add(this.playersGroup);
    this.scene.add(this.boatRoot);

    const wakeGeo = new THREE.RingGeometry(RAFT.radius + 0.15, RAFT.radius + 0.85, 36);
    wakeGeo.rotateX(-Math.PI / 2);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide
    });
    this.wakeRingMesh = new THREE.Mesh(wakeGeo, wakeMat);
    this.wakeRingMesh.position.y = -0.08;
    this.scene.add(this.wakeRingMesh);

    // Pooled directional green fart spheres
    const fartGeo = new THREE.IcosahedronGeometry(0.28, 1);
    const fartMat = new THREE.MeshLambertMaterial({ color: '#84cc16' });
    this.fartMesh = new THREE.InstancedMesh(fartGeo, fartMat, MAX_FART_PARTICLES);
    this.fartMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fartMesh.frustumCulled = false;
    this.scene.add(this.fartMesh);
    for (let i = 0; i < MAX_FART_PARTICLES; i++) {
      this.fartPool.push({
        active: false,
        x: 0,
        y: -60,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.65,
        baseScale: 1
      });
    }

    // Pooled white water splash droplets
    const splashGeo = new THREE.IcosahedronGeometry(0.17, 0);
    const splashMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, MAX_SPLASH_PARTICLES);
    this.splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashMesh.frustumCulled = false;
    this.scene.add(this.splashMesh);
    for (let i = 0; i < MAX_SPLASH_PARTICLES; i++) {
      this.splashPool.push({
        active: false,
        x: 0,
        y: -60,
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
    checkpointIndex: number,
    sectorCount: number,
    localSectorIndex: number,
    dt: number
  ): void {
    this.resizeIfNeeded();
    this.syncActiveMap(mapId);

    if (sectorCount !== this.renderedSectorCount || localSectorIndex !== this.renderedLocalSector) {
      this.renderedSectorCount = sectorCount;
      this.renderedLocalSector = localSectorIndex;
      this.boatMesh.rebuildSectors(sectorCount, localSectorIndex);
    }

    this.boatRoot.position.set(raft.x, raft.y, raft.z);
    this.boatRoot.rotation.y = raft.angle;
    this.boatTiltGroup.rotation.x = raft.tiltX;
    this.boatTiltGroup.rotation.z = raft.tiltZ;

    const linearSpeed = Math.hypot(raft.vx, raft.vz);
    const spinSpeed = Math.abs(raft.omega);
    const wakeActivity = Math.min(1, linearSpeed / 8 + spinSpeed * 0.45);
    this.wakeRingMesh.position.set(raft.x, -0.07, raft.z);
    const wakePulse = 1 + Math.sin(raft.time * 7) * 0.03 + wakeActivity * 0.09;
    this.wakeRingMesh.scale.set(wakePulse, 1, wakePulse);
    (this.wakeRingMesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + wakeActivity * 0.45;

    this.oceanMesh.position.y = -0.2 + Math.sin(raft.time * 1.5) * 0.04;
    this.activeMapHandle?.update(raft.time, checkpointIndex);

    this.syncPlayers(players, raft.time);
    this.updateParticles(raft, players, linearSpeed, spinSpeed, dt);
    this.updateChaseCamera(raft, sectorCount, dt);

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
    this.scene.background = new THREE.Color(mapDef.theme.skyColor);
    this.scene.fog = new THREE.Fog(mapDef.theme.fogColor, 48, 175);
    (this.oceanMesh.material as THREE.MeshLambertMaterial).color.set(mapDef.theme.waterColor);
    this.renderer.setClearColor(mapDef.theme.skyColor);

    this.activeMapHandle = createMapScene(mapDef);
    this.scene.add(this.activeMapHandle.group);
  }

  private syncPlayers(players: readonly RenderablePlayer[], raftTime: number): void {
    const activeIds = new Set<number>();

    for (const p of players) {
      activeIds.add(p.id);
      const key = `${p.species}|${p.color}`;
      let entry = this.animalRigs.get(p.id);
      if (!entry || entry.key !== key) {
        if (entry) {
          this.playersGroup.remove(entry.rig.root);
        }
        const rig = createAnimalRig(p.species, p.color, p.name, p.isLocal);
        this.playersGroup.add(rig.root);
        entry = { key, rig };
        this.animalRigs.set(p.id, entry);
      }

      entry.rig.root.position.set(p.localX, 0.16, p.localZ);
      entry.rig.root.rotation.y = -p.localFacing;
      updateAnimalLabel(entry.rig, p.name, p.gas, p.isLocal, p.connected);
      animateAnimalRig(entry.rig, raftTime, p.moveSpeedNorm, p.isFarting, p.connected);
    }

    for (const [id, entry] of this.animalRigs.entries()) {
      if (!activeIds.has(id)) {
        this.playersGroup.remove(entry.rig.root);
        this.animalRigs.delete(id);
      }
    }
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

        const emitX = raft.x + worldOffset.x - worldFacing.x * 0.45;
        const emitZ = raft.z + worldOffset.z - worldFacing.z * 0.45;

        this.spawnParticle(this.fartPool, {
          x: emitX + (Math.random() - 0.5) * 0.22,
          y: raft.y + 0.55 + (Math.random() - 0.5) * 0.14,
          z: emitZ + (Math.random() - 0.5) * 0.22,
          vx:
            raft.vx * 0.35 -
            worldFacing.x * (4.6 + Math.random() * 2.1) +
            (Math.random() - 0.5) * 0.9,
          vy: 0.55 + Math.random() * 0.8,
          vz:
            raft.vz * 0.35 -
            worldFacing.z * (4.6 + Math.random() * 2.1) +
            (Math.random() - 0.5) * 0.9,
          maxAge: 0.52 + Math.random() * 0.26,
          baseScale: 0.9 + Math.random() * 0.6
        });
      }
    }

    this.splashEmitAccum += dt;
    const splashThreshold = linearSpeed > 0.6 || spinSpeed > 0.15 ? 0.04 : 0.16;
    if (this.splashEmitAccum >= splashThreshold) {
      this.splashEmitAccum = 0;
      const theta = Math.random() * Math.PI * 2;
      const rx = Math.cos(theta) * (RAFT.radius + 0.18);
      const rz = Math.sin(theta) * (RAFT.radius + 0.18);
      this.spawnParticle(this.splashPool, {
        x: raft.x + rx,
        y: 0.04,
        z: raft.z + rz,
        vx: Math.cos(theta) * (0.9 + linearSpeed * 0.14) - raft.vx * 0.15,
        vy: 1.25 + Math.min(2.4, (linearSpeed + spinSpeed * 2) * 0.22),
        vz: Math.sin(theta) * (0.9 + linearSpeed * 0.14) - raft.vz * 0.15,
        maxAge: 0.4 + Math.random() * 0.2,
        baseScale: 0.75 + Math.min(0.85, linearSpeed * 0.08)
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
        this.dummyObj.position.set(0, -100, 0);
        this.dummyObj.scale.setScalar(0.001);
        this.dummyObj.updateMatrix();
        mesh.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummyObj.position.set(0, -100, 0);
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

  private updateChaseCamera(raft: RaftState, sectorCount: number, dt: number): void {
    const cfg = this.cameraConfig;
    // Dynamic framing scales gently for larger crews and landscape smartphone screens
    const crowdPullback = Math.max(0, sectorCount - 2) * 0.42;
    const boatScaleFactor = RAFT.radius / 5.4;
    const aspectBonus = this.camera.aspect > 1.75 ? 1.5 : 0;
    const effectiveDist = (cfg.distance + crowdPullback + aspectBonus) * boatScaleFactor;
    const effectiveHeight = (cfg.height + crowdPullback * 0.65) * boatScaleFactor;

    if (Math.abs(this.camera.fov - cfg.fov) > 0.1) {
      this.camera.fov = cfg.fov;
      this.camera.updateProjectionMatrix();
    }

    const lookAheadX = Math.max(-5.5, Math.min(5.5, raft.vx * cfg.lookAheadFactor));
    const lookAheadZ = Math.max(-8.5, Math.min(4.0, raft.vz * cfg.lookAheadFactor));

    const desiredX = raft.x + lookAheadX * 0.45;
    const desiredY = raft.y + effectiveHeight;
    const desiredZ = raft.z + effectiveDist + lookAheadZ * 0.25;

    const desiredTargetX = raft.x + lookAheadX;
    const desiredTargetY = raft.y + 0.55;
    const desiredTargetZ = raft.z - 5.2 + lookAheadZ;

    const smoothPos = 1 - Math.exp(-5.5 * dt);
    const smoothTarget = 1 - Math.exp(-7.0 * dt);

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
