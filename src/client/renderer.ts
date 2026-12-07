import * as THREE from 'three';
import { COURSE, PLAYER_THEMES, RAFT } from '../shared/constants.js';
import type { RaftState } from '../shared/protocol.js';
import { getSectorBounds, raftLocalToWorld } from '../shared/simulation.js';
import {
  AnimalRig,
  animateAnimalRig,
  createAnimalRig,
  updateAnimalLabel
} from './animalMesh.js';
import type { RenderablePlayer } from './interpolation.js';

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

const MAX_FART_PARTICLES = 128;
const MAX_SPLASH_PARTICLES = 96;

function buildSectorWedgeGeometry(
  radius: number,
  startAngle: number,
  endAngle: number,
  thickness: number
): THREE.BufferGeometry {
  const segments = Math.max(8, Math.ceil(((endAngle - startAngle) / (Math.PI * 2)) * 48));
  const positions: number[] = [];
  const yTop = thickness * 0.5;
  const yBot = -thickness * 0.5;

  for (let i = 0; i < segments; i++) {
    const a0 = startAngle + ((endAngle - startAngle) * i) / segments;
    const a1 = startAngle + ((endAngle - startAngle) * (i + 1)) / segments;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;

    // Top fan (CCW from +Y)
    positions.push(0, yTop, 0, x1, yTop, z1, x0, yTop, z0);
    // Outer rim quad
    positions.push(x0, yBot, z0, x0, yTop, z0, x1, yTop, z1);
    positions.push(x0, yBot, z0, x1, yTop, z1, x1, yBot, z1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export class RaftWorldRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isCoarsePointer: boolean;

  private readonly raftGroup = new THREE.Group();
  private readonly raftBodyGroup = new THREE.Group();
  private readonly sectorGroup = new THREE.Group();
  private readonly playersGroup = new THREE.Group();
  private readonly wakeRingMesh: THREE.Mesh;
  private readonly oceanMesh: THREE.Mesh;

  private readonly animalRigs = new Map<number, { key: string; rig: AnimalRig }>();
  private renderedSectorCount = -1;
  private renderedLocalSector = -1;

  // Pooled GPU instanced particles
  private readonly fartMesh: THREE.InstancedMesh;
  private readonly fartPool: ParticleItem[] = [];
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly splashPool: ParticleItem[] = [];
  private readonly dummyObj = new THREE.Object3D();

  private fartEmitAccum = 0;
  private splashEmitAccum = 0;
  private cameraPos = new THREE.Vector3(0, 9.5, 13.5);
  private cameraTarget = new THREE.Vector3(0, 0.5, -2.0);
  private cameraYaw = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isCoarsePointer,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor('#38bdf8');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#38bdf8');
    this.scene.fog = new THREE.Fog('#7dd3fc', 38, 125);

    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.3, 180);

    // Bright daylight lighting (zero shadow maps for stable 60 FPS on mid-range smartphones)
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#0369a1', 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fffbeb', 1.35);
    sun.position.set(18, 28, 16);
    this.scene.add(sun);

    // Stylized Ocean Surface
    const oceanGeo = new THREE.PlaneGeometry(260, 260, 24, 24);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshLambertMaterial({
      color: '#0284c7',
      flatShading: true
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.y = -0.15;
    this.scene.add(this.oceanMesh);

    // Build floating course buoys + Finish Gate so raft motion & steering are unmistakable
    this.buildWaterCourse();

    // Circular Raft assembly
    this.raftGroup.add(this.raftBodyGroup);
    this.raftBodyGroup.add(this.sectorGroup);
    this.raftBodyGroup.add(this.playersGroup);
    this.scene.add(this.raftGroup);

    // Outer wooden buoyancy bumper torus
    const rimGeo = new THREE.TorusGeometry(RAFT.radius, 0.32, 10, 48);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshLambertMaterial({ color: '#92400e' });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = 0.04;
    this.raftBodyGroup.add(rimMesh);

    // Raft underside hull
    const hullGeo = new THREE.CylinderGeometry(RAFT.radius - 0.1, RAFT.radius - 0.35, 0.35, 32);
    const hullMat = new THREE.MeshLambertMaterial({ color: '#78350f' });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.position.y = -0.12;
    this.raftBodyGroup.add(hullMesh);

    // Center hub cap
    const hubGeo = new THREE.CylinderGeometry(0.45, 0.5, 0.28, 16);
    const hubMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
    const hubMesh = new THREE.Mesh(hubGeo, hubMat);
    hubMesh.position.y = 0.14;
    this.raftBodyGroup.add(hubMesh);

    // Water foam wake ring hugging the raft
    const wakeGeo = new THREE.RingGeometry(RAFT.radius + 0.1, RAFT.radius + 0.72, 36);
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

    // Pooled green fart puff InstancedMesh
    const fartGeo = new THREE.IcosahedronGeometry(0.26, 1);
    const fartMat = new THREE.MeshLambertMaterial({ color: '#84cc16' });
    this.fartMesh = new THREE.InstancedMesh(fartGeo, fartMat, MAX_FART_PARTICLES);
    this.fartMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fartMesh.frustumCulled = false;
    this.scene.add(this.fartMesh);
    for (let i = 0; i < MAX_FART_PARTICLES; i++) {
      this.fartPool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        baseScale: 1
      });
    }

    // Pooled white water splash droplet InstancedMesh
    const splashGeo = new THREE.IcosahedronGeometry(0.16, 0);
    const splashMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, MAX_SPLASH_PARTICLES);
    this.splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashMesh.frustumCulled = false;
    this.scene.add(this.splashMesh);
    for (let i = 0; i < MAX_SPLASH_PARTICLES; i++) {
      this.splashPool.push({
        active: false,
        x: 0,
        y: -50,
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

  getCameraYaw(): number {
    return this.cameraYaw;
  }

  resizeIfNeeded(): void {
    const maxDpr = this.isCoarsePointer ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    this.renderer.setPixelRatio(dpr);
    if (
      Math.abs(this.canvas.clientWidth - width) > 1 ||
      Math.abs(this.canvas.clientHeight - height) > 1 ||
      this.camera.aspect !== width / height
    ) {
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
  }

  render(
    raft: RaftState,
    players: readonly RenderablePlayer[],
    sectorCount: number,
    localSectorIndex: number,
    dt: number
  ): void {
    this.resizeIfNeeded();

    if (sectorCount !== this.renderedSectorCount || localSectorIndex !== this.renderedLocalSector) {
      this.rebuildRaftSectors(sectorCount, localSectorIndex);
    }

    // Apply raft rigid-body transform + buoyancy + subtle tilt
    this.raftGroup.position.set(raft.x, raft.y, raft.z);
    this.raftGroup.rotation.y = raft.angle;
    this.raftBodyGroup.rotation.x = raft.tiltX;
    this.raftBodyGroup.rotation.z = raft.tiltZ;

    // Wake ring pulses with raft speed and spin
    const linearSpeed = Math.hypot(raft.vx, raft.vz);
    const spinSpeed = Math.abs(raft.omega);
    const wakeActivity = Math.min(1, linearSpeed / 8 + spinSpeed * 0.45);
    this.wakeRingMesh.position.set(raft.x, -0.07, raft.z);
    const wakePulse = 1 + Math.sin(raft.time * 7) * 0.03 + wakeActivity * 0.08;
    this.wakeRingMesh.scale.set(wakePulse, 1, wakePulse);
    (this.wakeRingMesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + wakeActivity * 0.45;

    // Subtle ocean bob
    this.oceanMesh.position.y = -0.18 + Math.sin(raft.time * 1.5) * 0.04;

    this.syncPlayers(players, raft.time);
    this.updateParticles(raft, players, linearSpeed, spinSpeed, dt);
    this.updateChaseCamera(raft, dt);

    this.renderer.render(this.scene, this.camera);
  }

  private buildWaterCourse(): void {
    const buoyGeo = new THREE.CylinderGeometry(0.45, 0.55, 1.4, 10);
    const buoyTopGeo = new THREE.SphereGeometry(0.38, 10, 8);
    const redMat = new THREE.MeshLambertMaterial({ color: '#ef4444' });
    const yellowMat = new THREE.MeshLambertMaterial({ color: '#facc15' });
    const whiteMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });

    // Lane marker buoys every 14m toward finish
    for (let z = -14; z >= COURSE.finishZ + 10; z -= 14) {
      for (const side of [-1, 1]) {
        const buoy = new THREE.Group();
        const base = new THREE.Mesh(buoyGeo, side < 0 ? redMat : yellowMat);
        base.position.y = 0.35;
        const cap = new THREE.Mesh(buoyTopGeo, whiteMat);
        cap.position.y = 1.05;
        buoy.add(base, cap);
        buoy.position.set(side * 11, -0.1, z);
        this.scene.add(buoy);
      }
    }

    // Finish gate ring & arch at z = COURSE.finishZ
    const archMat = new THREE.MeshLambertMaterial({ color: '#22c55e' });
    const postGeo = new THREE.CylinderGeometry(0.45, 0.45, 6.2, 10);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, archMat);
      post.position.set(side * COURSE.finishRadius, 2.8, COURSE.finishZ);
      this.scene.add(post);
    }
    const bannerGeo = new THREE.BoxGeometry(COURSE.finishRadius * 2 + 1, 1.1, 0.6);
    const banner = new THREE.Mesh(bannerGeo, yellowMat);
    banner.position.set(0, 5.6, COURSE.finishZ);
    this.scene.add(banner);

    const ringGeo = new THREE.RingGeometry(COURSE.finishRadius - 0.5, COURSE.finishRadius, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#4ade80',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    });
    const finishRing = new THREE.Mesh(ringGeo, ringMat);
    finishRing.position.set(0, -0.05, COURSE.finishZ);
    this.scene.add(finishRing);
  }

  private rebuildRaftSectors(sectorCount: number, localSectorIndex: number): void {
    this.renderedSectorCount = sectorCount;
    this.renderedLocalSector = localSectorIndex;

    while (this.sectorGroup.children.length > 0) {
      const child = this.sectorGroup.children[0] as THREE.Mesh;
      this.sectorGroup.remove(child);
      child.geometry.dispose();
    }

    const dividerGeo = new THREE.BoxGeometry(RAFT.radius - 0.25, 0.14, 0.1);
    const dividerMat = new THREE.MeshLambertMaterial({ color: '#0f172a' });

    for (let i = 0; i < sectorCount; i++) {
      const bounds = getSectorBounds(i, sectorCount);
      const theme = PLAYER_THEMES[i % PLAYER_THEMES.length];
      const isOwn = i === localSectorIndex;

      const wedgeGeo = buildSectorWedgeGeometry(
        RAFT.radius - 0.16,
        bounds.startAngle,
        bounds.endAngle,
        0.24
      );
      const baseColor = new THREE.Color(theme.color);
      if (!isOwn) {
        baseColor.lerp(new THREE.Color('#1e293b'), 0.18);
      }

      const wedgeMat = new THREE.MeshLambertMaterial({
        color: baseColor,
        side: THREE.DoubleSide
      });
      const wedge = new THREE.Mesh(wedgeGeo, wedgeMat);
      wedge.position.y = 0.04;
      this.sectorGroup.add(wedge);

      // Visual radial sector boundaries when 2+ players share the raft
      if (sectorCount > 1) {
        const divider = new THREE.Mesh(dividerGeo.clone(), dividerMat);
        const midR = (RAFT.radius - 0.25) * 0.5;
        divider.position.set(
          Math.cos(bounds.startAngle) * midR,
          0.16,
          Math.sin(bounds.startAngle) * midR
        );
        divider.rotation.y = -bounds.startAngle;
        this.sectorGroup.add(divider);
      }
    }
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
    if (this.fartEmitAccum >= 0.032) {
      this.fartEmitAccum = 0;
      for (const p of players) {
        if (!p.isFarting) continue;

        const worldOffset = raftLocalToWorld(p.localX, p.localZ, raft.angle);
        const worldFacing = raftLocalToWorld(
          Math.cos(p.localFacing),
          Math.sin(p.localFacing),
          raft.angle
        );

        // Emit behind character (opposite to thrust direction)
        const emitX = raft.x + worldOffset.x - worldFacing.x * 0.42;
        const emitZ = raft.z + worldOffset.z - worldFacing.z * 0.42;

        this.spawnParticle(this.fartPool, {
          x: emitX + (Math.random() - 0.5) * 0.18,
          y: raft.y + 0.52 + (Math.random() - 0.5) * 0.12,
          z: emitZ + (Math.random() - 0.5) * 0.18,
          vx: raft.vx * 0.4 - worldFacing.x * (3.8 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.8,
          vy: 0.45 + Math.random() * 0.7,
          vz: raft.vz * 0.4 - worldFacing.z * (3.8 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.8,
          maxAge: 0.36 + Math.random() * 0.22,
          baseScale: 0.8 + Math.random() * 0.5
        });
      }
    }

    this.splashEmitAccum += dt;
    const splashThreshold = linearSpeed > 0.6 || spinSpeed > 0.15 ? 0.045 : 0.18;
    if (this.splashEmitAccum >= splashThreshold) {
      this.splashEmitAccum = 0;
      const theta = Math.random() * Math.PI * 2;
      const rx = Math.cos(theta) * (RAFT.radius + 0.15);
      const rz = Math.sin(theta) * (RAFT.radius + 0.15);
      this.spawnParticle(this.splashPool, {
        x: raft.x + rx,
        y: 0.02,
        z: raft.z + rz,
        vx: Math.cos(theta) * (0.8 + linearSpeed * 0.12) - raft.vx * 0.15,
        vy: 1.2 + Math.min(2.2, (linearSpeed + spinSpeed * 2) * 0.22),
        vz: Math.sin(theta) * (0.8 + linearSpeed * 0.12) - raft.vz * 0.15,
        maxAge: 0.38 + Math.random() * 0.18,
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
        ? p.baseScale * (0.7 + t * 1.1) * (1 - t * 0.75)
        : p.baseScale * (1 - t);

      this.dummyObj.position.set(p.x, p.y, p.z);
      this.dummyObj.scale.setScalar(Math.max(0.01, scale));
      this.dummyObj.updateMatrix();
      mesh.setMatrixAt(i, this.dummyObj.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  }

  private updateChaseCamera(raft: RaftState, dt: number): void {
    const desiredX = raft.x;
    const desiredY = raft.y + 9.2;
    const desiredZ = raft.z + 13.6;

    const smooth = 1 - Math.exp(-6 * dt);
    this.cameraPos.x += (desiredX - this.cameraPos.x) * smooth;
    this.cameraPos.y += (desiredY - this.cameraPos.y) * smooth;
    this.cameraPos.z += (desiredZ - this.cameraPos.z) * smooth;

    this.cameraTarget.x += (raft.x - this.cameraTarget.x) * smooth;
    this.cameraTarget.y += (raft.y + 0.5 - this.cameraTarget.y) * smooth;
    this.cameraTarget.z += (raft.z - 1.6 - this.cameraTarget.z) * smooth;

    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraTarget);
    this.cameraYaw = 0;
  }
}
