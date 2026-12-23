import * as THREE from 'three';
import type { GameMapDef } from '../shared/maps.js';
import {
  ObstacleDef,
  evaluateBouncingBumper,
  evaluateDriftingCircle,
  evaluateFallingRock,
  evaluateMine,
  evaluateMovingBox,
  evaluateRotatingBar,
  evaluateSwingingPendulum,
  evaluateTimedGate,
  isDangerousObstacle
} from '../shared/obstacles.js';
import { clipOpenRiverDeck, getOpenRiverDeck, type RiverWaypoint } from '../shared/river.js';

interface DynamicObstacleUpdater {
  update: (timeSec: number) => void;
}

export interface MapSceneHandle {
  group: THREE.Group;
  update: (timeSec: number, checkpointIndex: number) => void;
  dispose: () => void;
}

const MATS = {
  rock: new THREE.MeshLambertMaterial({ color: '#64748b', flatShading: true }),
  cliff: new THREE.MeshLambertMaterial({ color: '#57534e', flatShading: true }),
  arch: new THREE.MeshLambertMaterial({ color: '#78716c', flatShading: true }),
  skull: new THREE.MeshLambertMaterial({ color: '#e7e5e4', flatShading: true }),
  skullEye: new THREE.MeshBasicMaterial({ color: '#1c1917' }),
  log: new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true }),
  logBand: new THREE.MeshLambertMaterial({ color: '#16a34a', flatShading: true }),
  bamboo: new THREE.MeshLambertMaterial({ color: '#84cc16', flatShading: true }),
  warning: new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  hazardOrange: new THREE.MeshLambertMaterial({ color: '#f97316', flatShading: true }),
  hazardGlow: new THREE.MeshBasicMaterial({ color: '#ff4500', transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  paddle: new THREE.MeshLambertMaterial({ color: '#f97316', flatShading: true }),
  paddleHub: new THREE.MeshLambertMaterial({ color: '#facc15', flatShading: true }),
  poolBarrier: new THREE.MeshLambertMaterial({ color: '#f97316', flatShading: true }),
  platform: new THREE.MeshLambertMaterial({ color: '#38bdf8', flatShading: true }),
  inflatable: new THREE.MeshLambertMaterial({ color: '#fb7185', flatShading: true }),
  bumper: new THREE.MeshLambertMaterial({ color: '#facc15', flatShading: true }),
  ramp: new THREE.MeshLambertMaterial({ color: '#f97316', flatShading: true }),
  rampStripe: new THREE.MeshBasicMaterial({ color: '#fef08a' }),
  shipwreck: new THREE.MeshLambertMaterial({ color: '#713f12', flatShading: true }),
  sail: new THREE.MeshLambertMaterial({ color: '#fef3c7', flatShading: true, side: THREE.DoubleSide }),
  barrel: new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true }),
  debris: new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true }),
  rope: new THREE.MeshLambertMaterial({ color: '#cbd5e1', flatShading: true }),
  mineBody: new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true }),
  mineSpike: new THREE.MeshLambertMaterial({ color: '#ef4444', flatShading: true }),
  fallingRock: new THREE.MeshLambertMaterial({ color: '#57534e', flatShading: true }),
  current: new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.44 }),
  waterfall: new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.68 }),
  boost: new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.78 }),
  wave: new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.58 }),
  whirlpoolOuter: new THREE.MeshBasicMaterial({
    color: '#99f6e4',
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide
  }),
  whirlpoolInner: new THREE.MeshBasicMaterial({
    color: '#0f766e',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide
  })
};

function buildCorridorMeshes(
  waypoints: readonly RiverWaypoint[],
  waterMat: THREE.Material,
  bankMat: THREE.Material,
  cliffMat: THREE.Material,
  foamMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  openEdges = false
): THREE.Group {
  const group = new THREE.Group();
  const waterPos: number[] = [];
  const bankPos: number[] = [];
  const cliffPos: number[] = [];
  const foamPos: number[] = [];

  // The exact same deck corners define the server/client fall boundary.
  const deck = openEdges ? getOpenRiverDeck(waypoints) : null;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    // Perpendicular horizontal right vector in XZ
    const rx = -dz / len;
    const rz = dx / len;

    const aL = deck ? deck.left[i] : { x: a.x - rx * a.halfWidth, z: a.z - rz * a.halfWidth };
    const aR = deck ? deck.right[i] : { x: a.x + rx * a.halfWidth, z: a.z + rz * a.halfWidth };
    const bL = deck ? deck.left[i + 1] : { x: b.x - rx * b.halfWidth, z: b.z - rz * b.halfWidth };
    const bR = deck ? deck.right[i + 1] : { x: b.x + rx * b.halfWidth, z: b.z + rz * b.halfWidth };

    // Water surface quad (facing +Y)
    waterPos.push(
      aL.x, a.y - 0.12, aL.z,
      aR.x, a.y - 0.12, aR.z,
      bR.x, b.y - 0.12, bR.z,
      aL.x, a.y - 0.12, aL.z,
      bR.x, b.y - 0.12, bR.z,
      bL.x, b.y - 0.12, bL.z
    );

    // Shoreline white foam strips along both edges
    const foamW = openEdges ? 0.23 : 1.1;
    const inset = (edge: {x: number; z: number}, opposite: {x: number; z: number}) => {
      const t = foamW / Math.max(0.1, Math.hypot(opposite.x - edge.x, opposite.z - edge.z));
      return { x: edge.x + (opposite.x - edge.x) * t, z: edge.z + (opposite.z - edge.z) * t };
    };
    const aLf = inset(aL, aR), bLf = inset(bL, bR), aRf = inset(aR, aL), bRf = inset(bR, bL);

    foamPos.push(
      aL.x, a.y - 0.08, aL.z, aLf.x, a.y - 0.08, aLf.z, bLf.x, b.y - 0.08, bLf.z,
      aL.x, a.y - 0.08, aL.z, bLf.x, b.y - 0.08, bLf.z, bL.x, b.y - 0.08, bL.z,
      aRf.x, a.y - 0.08, aRf.z, aR.x, a.y - 0.08, aR.z, bR.x, b.y - 0.08, bR.z,
      aRf.x, a.y - 0.08, aRf.z, bR.x, b.y - 0.08, bR.z, bRf.x, b.y - 0.08, bRf.z
    );

    if (openEdges) {
      // A thin visible lip then a vertical rock face below the water. There are
      // deliberately no shore platforms or tall walls for a raft to bounce off.
      const depth = 31;
      for (const [pa, pb] of [[aL, bL], [aR, bR]]) {
        cliffPos.push(
          pa.x, a.y - 0.13, pa.z, pb.x, b.y - 0.13, pb.z, pb.x, b.y - depth, pb.z,
          pa.x, a.y - 0.13, pa.z, pb.x, b.y - depth, pb.z, pa.x, a.y - depth, pa.z
        );
      }
      continue;
    }

    // Raised flat-shaded terrain banks + stepped canyon ridge clear of low camera frustum
    const bankOuter = 22;
    const aLo = { x: aL.x - rx * bankOuter, z: aL.z - rz * bankOuter };
    const bLo = { x: bL.x - rx * bankOuter, z: bL.z - rz * bankOuter };
    const aRo = { x: aR.x + rx * bankOuter, z: aR.z + rz * bankOuter };
    const bRo = { x: bR.x + rx * bankOuter, z: bR.z + rz * bankOuter };

    const hBankA = a.y + 0.85;
    const hBankB = b.y + 0.85;
    const hWaterA = a.y - 0.4;
    const hWaterB = b.y - 0.4;

    // Left bank top & inner wall
    bankPos.push(
      aLo.x, hBankA, aLo.z, aL.x, hBankA, aL.z, bL.x, hBankB, bL.z,
      aLo.x, hBankA, aLo.z, bL.x, hBankB, bL.z, bLo.x, hBankB, bLo.z,
      aL.x, hWaterA, aL.z, aL.x, hBankA, aL.z, bL.x, hBankB, bL.z,
      aL.x, hWaterA, aL.z, bL.x, hBankB, bL.z, bL.x, hWaterB, bL.z
    );
    // Right bank top & inner wall
    bankPos.push(
      aR.x, hBankA, aR.z, aRo.x, hBankA, aRo.z, bRo.x, hBankB, bRo.z,
      aR.x, hBankA, aR.z, bRo.x, hBankB, bRo.z, bR.x, hBankB, bR.z,
      aR.x, hBankA, aR.z, aR.x, hWaterA, aR.z, bR.x, hWaterB, bR.z,
      aR.x, hBankA, aR.z, bR.x, hWaterB, bR.z, bR.x, hBankB, bR.z
    );

    // Tall canyon cliff ridges set well behind outer shoreline so camera never gets clipped
    const cliffH = a.isCave || b.isCave ? 13.5 : 15.5;
    cliffPos.push(
      aLo.x, hBankA, aLo.z, bLo.x, hBankB, bLo.z, bLo.x, hBankB + cliffH, bLo.z,
      aLo.x, hBankA, aLo.z, bLo.x, hBankB + cliffH, bLo.z, aLo.x, hBankA + cliffH, aLo.z,
      aRo.x, hBankA + cliffH, aRo.z, bRo.x, hBankB + cliffH, bRo.z, bRo.x, hBankB, bRo.z,
      aRo.x, hBankA + cliffH, aRo.z, bRo.x, hBankB, bRo.z, aRo.x, hBankA, aRo.z
    );

    // Dark cave ceiling overhang set high above close camera altitude (Section 15)
    if (a.isCave || b.isCave) {
      const ceilA = a.y + 11.8;
      const ceilB = b.y + 11.8;
      cliffPos.push(
        aL.x, ceilA, aL.z, bL.x, ceilB, bL.z, bR.x, ceilB, bR.z,
        aL.x, ceilA, aL.z, bR.x, ceilB, bR.z, aR.x, ceilA, aR.z
      );
    }

    // White cascade foam down waterfall drops
    if (a.isWaterfall || b.isWaterfall) {
      foamPos.push(
        aL.x * 0.85 + aR.x * 0.15, a.y - 0.05, aL.z * 0.85 + aR.z * 0.15,
        aR.x * 0.85 + aL.x * 0.15, a.y - 0.05, aR.z * 0.85 + aL.z * 0.15,
        bR.x * 0.85 + bL.x * 0.15, b.y - 0.05, bR.z * 0.85 + bL.z * 0.15,
        aL.x * 0.85 + aR.x * 0.15, a.y - 0.05, aL.z * 0.85 + aR.z * 0.15,
        bR.x * 0.85 + bL.x * 0.15, b.y - 0.05, bR.z * 0.85 + bL.z * 0.15,
        bL.x * 0.85 + bR.x * 0.15, b.y - 0.05, bL.z * 0.85 + bR.z * 0.15
      );
    }
  }

  const addRibbon = (verts: number[], mat: THREE.Material) => {
    if (verts.length === 0) return;
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);
  };

  addRibbon(waterPos, waterMat);
  addRibbon(bankPos, bankMat);
  addRibbon(cliffPos, cliffMat);
  addRibbon(foamPos, foamMat);

  return group;
}

export function createMapScene(map: GameMapDef): MapSceneHandle {
  const group = new THREE.Group();
  const disposables: THREE.BufferGeometry[] = [];
  const updaters: DynamicObstacleUpdater[] = [];
  const checkpointRings: THREE.Mesh[] = [];
  const signTextures: THREE.CanvasTexture[] = [];
  const signMaterials: THREE.SpriteMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const waterMat = new THREE.MeshLambertMaterial({
    color: map.theme.waterColor,
    flatShading: true,
    side: THREE.DoubleSide
  });
  const bankMat = new THREE.MeshLambertMaterial({
    color: map.theme.bankColor,
    flatShading: true,
    side: THREE.DoubleSide
  });
  const cliffMat = new THREE.MeshLambertMaterial({
    color: map.theme.cliffColor,
    flatShading: true,
    side: THREE.DoubleSide
  });
  const foamMat = new THREE.MeshBasicMaterial({
    color: map.edgeBehavior === 'fall' ? '#fbbf24' : '#e0f2fe',
    transparent: true,
    opacity: map.edgeBehavior === 'fall' ? 0.92 : 0.55,
    side: THREE.DoubleSide
  });

  // 1. Curved river spine + elevated slides/waterfalls + banks
  group.add(buildCorridorMeshes(map.waypoints, waterMat, bankMat, cliffMat, foamMat, trackGeo, map.edgeBehavior === 'fall'));
  if (map.shortcutWaypoints) {
    group.add(
      buildCorridorMeshes(map.shortcutWaypoints, waterMat, bankMat, cliffMat, foamMat, trackGeo)
    );
  }

  // 2. Repeated InstancedMesh scenery along the curved riverbanks
  if (map.edgeBehavior !== 'fall') buildInstancedScenery(group, map, trackGeo);
  else {
    // Tapered low-poly rock pinnacles underneath the suspended water ribbon.
    const columns = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(5, 3.3, 30, 6)), cliffMat, map.waypoints.length);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < map.waypoints.length; i++) {
      const wp = map.waypoints[i]; matrix.makeRotationY(i * 0.72);
      matrix.setPosition(wp.x, wp.y - 16.5, wp.z); columns.setMatrixAt(i, matrix);
    }
    columns.instanceMatrix.needsUpdate = true; group.add(columns);
  }

  // 3. Start gate, ordered checkpoints, and Finish gate
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.5, 5.6, 7));
  const startMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
  const finishMat = new THREE.MeshLambertMaterial({ color: '#22c55e', flatShading: true });
  const goldMat = new THREE.MeshLambertMaterial({ color: '#facc15', flatShading: true });

  for (const side of [-1, 1]) {
    const startPost = new THREE.Mesh(postGeo, startMat);
    startPost.position.set(map.waypoints[0].x + side * (map.edgeBehavior === 'fall' ? map.waypoints[0].halfWidth - 0.5 : 16), (map.edgeBehavior === 'fall' ? map.waypoints[0].y + 2.5 : 2.5), map.startZ + 4);
    group.add(startPost);

    const finishPost = new THREE.Mesh(postGeo, finishMat);
    finishPost.position.set(map.finishX + side * map.finishRadius, map.finishY + 2.8, map.finishZ);
    group.add(finishPost);
  }

  const bannerGeo = trackGeo(new THREE.BoxGeometry(map.finishRadius * 2 + 1.4, 1.4, 0.8));
  const finishBanner = new THREE.Mesh(bannerGeo, goldMat);
  finishBanner.position.set(map.finishX, map.finishY + 5.6, map.finishZ);
  group.add(finishBanner);

  const finishRingGeo = trackGeo(
    new THREE.RingGeometry(map.finishRadius - 0.6, map.finishRadius, 32)
  );
  finishRingGeo.rotateX(-Math.PI / 2);
  const finishRingMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78
  });
  const finishRing = map.edgeBehavior === 'fall'
    ? clippedDeckMesh(map.waypoints, ringPolygons(map.finishX, map.finishZ, map.finishRadius - 0.6, map.finishRadius), finishRingMat, trackGeo)
    : new THREE.Mesh(finishRingGeo, finishRingMat);
  if (map.edgeBehavior !== 'fall') finishRing.position.set(map.finishX, map.finishY - 0.02, map.finishZ);
  group.add(finishRing);

  const cpBuoyGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.56, 2.0, 8));

  for (let idx = 0; idx < map.checkpoints.length; idx++) {
    const cp = map.checkpoints[idx];
    const cpRingGeo = trackGeo(new THREE.RingGeometry(Math.max(1.2, cp.radius - 0.52), cp.radius, 28));
    cpRingGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    const ring = map.edgeBehavior === 'fall'
      ? clippedDeckMesh(map.waypoints, ringPolygons(cp.x, cp.z, Math.max(1.2, cp.radius - 0.52), cp.radius), ringMat, trackGeo)
      : new THREE.Mesh(cpRingGeo, ringMat);
    if (map.edgeBehavior !== 'fall') ring.position.set(cp.x, cp.y + 0.02, cp.z);
    group.add(ring);
    checkpointRings.push(ring);

    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(cpBuoyGeo, goldMat);
      b.position.set(cp.x + side * cp.radius * 0.92, cp.y + 0.65, cp.z);
      group.add(b);
    }

    // Floating crisp checkpoint number badge directly above ring
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 128;
    badgeCanvas.height = 128;
    const bCtx = badgeCanvas.getContext('2d')!;
    bCtx.fillStyle = '#0f172a';
    bCtx.beginPath();
    bCtx.arc(64, 64, 54, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.lineWidth = 8;
    bCtx.strokeStyle = '#facc15';
    bCtx.stroke();
    bCtx.fillStyle = '#fef08a';
    bCtx.font = 'bold 64px system-ui, -apple-system, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText(`${idx + 1}`, 64, 68);
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    const badgeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: badgeTex, transparent: true })
    );
    badgeSprite.position.set(cp.x, cp.y + 3.2, cp.z);
    badgeSprite.scale.set(2.4, 2.4, 1);
    group.add(badgeSprite);
  }

  // Large, non-colliding course banners introduce the next challenge before it arrives.
  for (const sign of map.challengeSigns ?? []) {
    const label = document.createElement('canvas');
    label.width = 768;
    label.height = 192;
    const ctx = label.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, label.width, label.height);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, label.width - 16, label.height - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(sign.name, label.width / 2, 64, label.width - 40);
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(sign.hint, label.width / 2, 132, label.width - 40);
    const tex = new THREE.CanvasTexture(label);
    tex.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: tex, transparent: false, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(sign.x, sign.y + 6.0, sign.z);
    sprite.scale.set(11, 2.75, 1);
    signTextures.push(tex);
    signMaterials.push(material);
    group.add(sprite);
  }

  // 4. Interactive & moving obstacles
  for (const obs of map.obstacles) {
    buildObstacleVisual(group, obs, updaters, trackGeo, map.edgeBehavior === 'fall' ? map : undefined);
  }

  const update = (timeSec: number, checkpointIndex: number): void => {
    for (const u of updaters) {
      u.update(timeSec);
    }
    const pulse = 1 + Math.sin(timeSec * 5.2) * 0.055;
    for (let i = 0; i < checkpointRings.length; i++) {
      const ring = checkpointRings[i];
      const mat = ring.material as THREE.MeshBasicMaterial;
      if (i < checkpointIndex) {
        mat.color.set('#22c55e');
        mat.opacity = 0.82;
        ring.scale.setScalar(1);
      } else if (i === checkpointIndex) {
        mat.color.set('#facc15');
        mat.opacity = 0.82 + Math.sin(timeSec * 6) * 0.16;
        ring.scale.setScalar(map.edgeBehavior === 'fall' ? 1 : pulse);
      } else {
        mat.color.set('#38bdf8');
        mat.opacity = 0.45;
        ring.scale.setScalar(1);
      }
    }
  };

  const dispose = (): void => {
    for (const tex of signTextures) tex.dispose();
    for (const mat of signMaterials) mat.dispose();
    for (const geo of disposables) {
      geo.dispose();
    }
  };

  return { group, update, dispose };
}

function buildInstancedScenery(
  group: THREE.Group,
  map: GameMapDef,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): void {
  const samplesPerSegment = 4;
  const maxItems = (map.waypoints.length - 1) * samplesPerSegment * 2;

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.55, 3.8, 6));
  const crownGeo = trackGeo(new THREE.ConeGeometry(2.1, 4.2, 7));
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.9, 0));

  const trunkMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
  const crownMat = new THREE.MeshLambertMaterial({ color: '#16a34a', flatShading: true });
  const boulderMat = new THREE.MeshLambertMaterial({ color: '#78716c', flatShading: true });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxItems);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, maxItems);
  const boulders = new THREE.InstancedMesh(rockGeo, boulderMat, maxItems);
  const dummy = new THREE.Object3D();

  let idx = 0;
  for (let i = 0; i < map.waypoints.length - 1; i++) {
    const a = map.waypoints[i];
    const b = map.waypoints[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.max(1, Math.hypot(dx, dz));
    const rx = -dz / len;
    const rz = dx / len;

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = (s + 0.5) / samplesPerSegment;
      const cx = a.x + dx * t;
      const cy = a.y + (b.y - a.y) * t;
      const cz = a.z + dz * t;
      const hw = a.halfWidth + (b.halfWidth - a.halfWidth) * t;

      for (const side of [-1, 1]) {
        const offset = hw + 4.5 + ((idx * 19) % 7);
        const px = cx + side * rx * offset;
        const pz = cz + side * rz * offset;
        const sc = 0.9 + ((idx * 11) % 5) * 0.16;

        dummy.position.set(px, cy + 2.4 * sc, pz);
        dummy.scale.setScalar(sc);
        dummy.rotation.y = (idx * 1.3) % (Math.PI * 2);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(px, cy + 4.9 * sc, pz);
        dummy.updateMatrix();
        crowns.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(px - side * rx * 2.4, cy + 1.2, pz - side * rz * 2.4);
        dummy.scale.set(sc * 1.1, sc * 0.75, sc);
        dummy.updateMatrix();
        boulders.setMatrixAt(idx, dummy.matrix);

        idx++;
      }
    }
  }

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  boulders.instanceMatrix.needsUpdate = true;
  group.add(trunks, crowns, boulders);
}

function ringPolygons(x: number, z: number, inner: number, outer: number, segments = 32): {x: number; z: number}[][] {
  const polygons: {x: number; z: number}[][] = [];
  const at = (angle: number, radius: number) => ({ x: x + Math.cos(angle) * radius, z: z + Math.sin(angle) * radius });
  for (let i = 0; i < segments; i++) {
    const a = i * Math.PI * 2 / segments, b = (i + 1) * Math.PI * 2 / segments;
    polygons.push([at(a, inner), at(a, outer), at(b, outer), at(b, inner)]);
  }
  return polygons;
}

function clippedDeckMesh(
  waypoints: readonly RiverWaypoint[],
  polygons: readonly (readonly { x: number; z: number }[])[],
  material: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  yOffset = -0.065
): THREE.Mesh {
  const vertices: number[] = [];
  for (const polygon of polygons) for (const triangle of clipOpenRiverDeck(waypoints, polygon)) {
    for (const p of triangle) vertices.push(p.x, p.y + yOffset, p.z);
  }
  const geometry = trackGeo(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function buildObstacleVisual(
  group: THREE.Group,
  obs: ObstacleDef,
  updaters: DynamicObstacleUpdater[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  openMap?: GameMapDef
): void {
  const baseY = obs.type === 'swinging_pendulum' ? (obs.pivotY ?? 0) : (obs.y ?? 0);

  if (obs.type === 'static_box') {
    const mat =
      obs.kind === 'cliff'
        ? MATS.cliff
        : obs.kind === 'pool_barrier'
        ? MATS.poolBarrier
        : obs.kind === 'shipwreck'
        ? MATS.shipwreck
        : MATS.rock;
    const h = obs.kind === 'cliff' ? 5.2 : obs.kind === 'shipwreck' ? 3.2 : 2.4;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width, h, obs.depth)), mat);
    mesh.position.set(obs.x, baseY + h * 0.35, obs.z);
    mesh.rotation.y = obs.angle ?? 0;
    group.add(mesh);

    if (obs.kind === 'shipwreck') {
      const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 5.5, 6)), MATS.log);
      mast.position.set(obs.x, baseY + 3.4, obs.z);
      mast.rotation.z = 0.25;
      const sail = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 3.0)), MATS.sail);
      sail.position.set(obs.x + 0.6, baseY + 4.4, obs.z);
      sail.rotation.y = obs.angle ?? 0;
      group.add(mast, sail);
    }
    return;
  }

  if (obs.type === 'static_circle') {
    const mat = obs.kind === 'bamboo_gate' ? MATS.bamboo : MATS.rock;
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(obs.radius * 0.85, obs.radius, 2.6, 7)),
      mat
    );
    mesh.position.set(obs.x, baseY + 0.8, obs.z);
    group.add(mesh);
    if (isDangerousObstacle(obs)) {
      const danger = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(obs.radius * 1.15, 0.12, 5, 18)), MATS.warning);
      danger.rotation.x = -Math.PI / 2;
      danger.position.set(obs.x, baseY + 0.06, obs.z);
      group.add(danger);
    }
    return;
  }

  if (obs.type === 'archway') {
    const archGroup = new THREE.Group();
    archGroup.position.set(obs.x, baseY, obs.z);
    archGroup.rotation.y = obs.angle ?? 0;

    const halfOpen = obs.openingWidth * 0.5;
    const pillarOffset = halfOpen + obs.pillarWidth * 0.5;
    const pillarGeo = trackGeo(new THREE.BoxGeometry(obs.pillarWidth, 7.2, obs.depth));
    const mat = obs.kind === 'skull_cave' ? MATS.cliff : MATS.arch;

    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, mat);
      p.position.set(side * pillarOffset, 3.2, 0);
      archGroup.add(p);
    }

    const spanW = obs.openingWidth + obs.pillarWidth * 2;
    const lintel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spanW, 2.6, obs.depth + 0.6)),
      mat
    );
    lintel.position.set(0, 7.5, 0);
    archGroup.add(lintel);

    if (obs.kind === 'skull_cave') {
      const cranium = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(3.4, 0)), MATS.skull);
      cranium.scale.set(1.25, 1.0, 0.85);
      cranium.position.set(0, 8.8, 0.6);
      archGroup.add(cranium);

      const eyeGeo = trackGeo(new THREE.SphereGeometry(0.75, 7, 7));
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, MATS.skullEye);
        eye.position.set(side * 1.4, 9.0, 2.8);
        archGroup.add(eye);
      }
    }

    group.add(archGroup);
    return;
  }

  if (obs.type === 'rotating_bar') {
    const dangerous = isDangerousObstacle(obs);
    const barGroup = new THREE.Group();
    barGroup.position.set(obs.x, baseY + 0.35, obs.z);

    if (obs.kind === 'log') {
      const logGeo = trackGeo(
        new THREE.CylinderGeometry(obs.thickness * 0.5, obs.thickness * 0.5, obs.length, 8)
      );
      logGeo.rotateZ(Math.PI / 2);
      barGroup.add(new THREE.Mesh(logGeo, MATS.log));

      const moss = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(obs.length * 0.3, obs.thickness * 0.9, obs.thickness * 1.05)),
        dangerous ? MATS.hazardOrange : MATS.logBand
      );
      barGroup.add(moss);
    } else {
      const blade = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(obs.length, 1.0, obs.thickness)),
        MATS.paddle
      );
      const hub = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 1.5, 10)),
        MATS.paddleHub
      );
      barGroup.add(blade, hub);
    }

    if (dangerous) {
      const tipGeo = trackGeo(new THREE.ConeGeometry(obs.thickness * 0.52, 0.9, 6));
      for (const side of [-1, 1]) {
        const cap = new THREE.Mesh(tipGeo, MATS.warning);
        cap.position.set(side * (obs.length * 0.5 + 0.25), 0.1, 0);
        cap.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        barGroup.add(cap);
      }
    }

    group.add(barGroup);
    updaters.push({
      update: (t) => {
        barGroup.rotation.y = evaluateRotatingBar(obs, t).angle;
      }
    });
    return;
  }

  if (obs.type === 'moving_box') {
    const dangerous = isDangerousObstacle(obs);
    const mat =
      dangerous
        ? MATS.hazardOrange
        : obs.kind === 'log'
        ? MATS.log
        : obs.kind === 'platform'
        ? MATS.platform
        : MATS.poolBarrier;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width, 1.8, obs.depth)), mat);
    mesh.position.set(obs.x, baseY + 0.5, obs.z);
    if (dangerous) {
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(obs.width * 0.88, 0.28, obs.depth * 1.06)),
        MATS.warning
      );
      stripe.position.y = 0.85;
      mesh.add(stripe);
    }
    group.add(mesh);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateMovingBox(obs, t);
        mesh.position.set(evaluated.x, evaluated.y + 0.5, evaluated.z);
      }
    });
    return;
  }

  if (obs.type === 'swinging_pendulum') {
    const rig = new THREE.Group();
    const beam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(obs.armLength * 2.1, 0.5, 0.5)),
      MATS.shipwreck
    );
    beam.position.set(obs.pivotX, baseY + 8.4, obs.pivotZ);
    rig.add(beam);

    const ropeMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 7.2, 6)),
      MATS.rope
    );
    ropeMesh.position.set(obs.pivotX, baseY + 4.8, obs.pivotZ);
    rig.add(ropeMesh);

    const mat =
      obs.kind === 'inflatable'
        ? MATS.inflatable
        : obs.kind === 'hammer'
        ? MATS.hazardOrange
        : MATS.barrel;
    const payload = new THREE.Mesh(
      trackGeo(
        obs.kind === 'inflatable'
          ? new THREE.SphereGeometry(obs.radius, 10, 8)
          : obs.kind === 'hammer'
          ? new THREE.CylinderGeometry(obs.radius * 0.72, obs.radius * 0.72, 3.4, 10)
          : new THREE.CylinderGeometry(obs.radius * 0.85, obs.radius * 0.85, 2.3, 10)
      ),
      mat
    );
    if (obs.kind === 'hammer') {
      payload.rotation.z = Math.PI / 2;
    }
    const dangerBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(obs.radius * 0.8, 0.16, 7, 16)),
      MATS.warning
    );
    payload.add(dangerBand);
    payload.position.set(obs.pivotX, baseY + 0.85, obs.pivotZ);
    rig.add(payload);
    group.add(rig);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateSwingingPendulum(obs, t);
        const dx = evaluated.x - obs.pivotX;
        const lift = Math.abs(Math.sin(evaluated.swingAngle)) * 0.8;
        payload.position.set(evaluated.x, baseY + 0.85 + lift, obs.pivotZ);
        ropeMesh.position.set(obs.pivotX + dx * 0.5, baseY + 4.8 + lift * 0.5, obs.pivotZ);
        ropeMesh.rotation.z = -evaluated.swingAngle * 0.65;
      }
    });
    return;
  }

  if (obs.type === 'drifting_circle') {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(obs.radius, obs.radius * 0.9, 0.9, 9)),
      obs.kind === 'barrel' ? MATS.barrel : MATS.debris
    );
    mesh.position.set(obs.startX, baseY + 0.25, obs.z);
    group.add(mesh);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateDriftingCircle(obs, t);
        mesh.position.set(evaluated.x, baseY + 0.25, evaluated.z);
        mesh.rotation.y = t * 0.9;
      }
    });
    return;
  }

  if (obs.type === 'timed_gate') {
    const mat =
      obs.kind === 'pool_gate'
        ? MATS.poolBarrier
        : obs.kind === 'pirate_gate'
        ? MATS.shipwreck
        : MATS.bamboo;
    const leftMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.leafWidth, 2.1, obs.depth)), mat);
    const rightMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.leafWidth, 2.1, obs.depth)), mat);
    const warnGeo = trackGeo(new THREE.SphereGeometry(0.42, 7, 7));
    const leftWarn = new THREE.Mesh(warnGeo, MATS.warning);
    const rightWarn = new THREE.Mesh(warnGeo, MATS.warning);
    group.add(leftMesh, rightMesh, leftWarn, rightWarn);

    updaters.push({
      update: (t) => {
        const gate = evaluateTimedGate(obs, t);
        leftMesh.position.set(gate.leftBox.x, baseY + 0.75, gate.leftBox.z);
        rightMesh.position.set(gate.rightBox.x, baseY + 0.75, gate.rightBox.z);
        leftWarn.position.set(gate.leftBox.x + obs.leafWidth * 0.42, baseY + 2.0, gate.leftBox.z);
        rightWarn.position.set(gate.rightBox.x - obs.leafWidth * 0.42, baseY + 2.0, gate.rightBox.z);
      }
    });
    return;
  }

  if (obs.type === 'bouncing_bumper') {
    const mat = obs.kind === 'inflatable' ? MATS.hazardOrange : MATS.bumper;
    const mesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(obs.radius, 12, 10)), mat);
    mesh.scale.set(1, 0.78, 1);
    const dangerHalo = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(obs.radius * 0.92, 0.16, 7, 18)),
      MATS.warning
    );
    dangerHalo.rotation.x = Math.PI / 2;
    mesh.add(dangerHalo);
    group.add(mesh);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateBouncingBumper(obs, t);
        mesh.position.set(evaluated.x, evaluated.y + 0.55, evaluated.z);
      }
    });
    return;
  }

  if (obs.type === 'falling_rock') {
    const rock = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(obs.radius * 0.9, 0)),
      MATS.fallingRock
    );
    const warnGeo = trackGeo(new THREE.RingGeometry(obs.radius * 0.55, obs.radius * 1.15, 20));
    warnGeo.rotateX(-Math.PI / 2);
    const warnMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    });
    const warnRing = new THREE.Mesh(warnGeo, warnMat);
    warnRing.position.set(obs.x, baseY + 0.05, obs.z);
    group.add(rock, warnRing);

    updaters.push({
      update: (t) => {
        const evalRock = evaluateFallingRock(obs, t);
        rock.position.set(evalRock.x, baseY + evalRock.dropHeight + 0.8, evalRock.z);
        rock.rotation.x = t * 1.6;
        rock.rotation.z = t * 1.1;
        warnMat.opacity = evalRock.warningAlpha * 0.85;
      }
    });
    return;
  }

  if (obs.type === 'mine') {
    const mineGroup = new THREE.Group();
    const sphere = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(obs.radius * 0.78, 0)),
      MATS.mineBody
    );
    const spike = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(obs.radius * 0.36, 7, 7)),
      MATS.mineSpike
    );
    spike.position.y = obs.radius * 0.78;
    const haloGeo = trackGeo(new THREE.RingGeometry(obs.radius * 0.85, obs.radius * 1.18, 20));
    haloGeo.rotateX(-Math.PI / 2);
    const halo = new THREE.Mesh(haloGeo, MATS.hazardGlow);
    halo.position.y = -0.22;
    mineGroup.add(sphere, spike, halo);
    group.add(mineGroup);

    updaters.push({
      update: (t) => {
        const m = evaluateMine(obs, t);
        mineGroup.position.set(m.x, m.y + 0.35, m.z);
        mineGroup.rotation.y = t * 1.4;
      }
    });
    return;
  }

  if (obs.type === 'ramp') {
    // 3D wedge ramp sloping upward from +length/2 toward -length/2
    const halfW = obs.width * 0.5;
    const halfL = obs.length * 0.5;
    const verts = [
      // Sloped top deck
      -halfW, 0, halfL, halfW, 0, halfL, halfW, obs.height, -halfL,
      -halfW, 0, halfL, halfW, obs.height, -halfL, -halfW, obs.height, -halfL,
      // Back vertical face
      -halfW, 0, -halfL, -halfW, obs.height, -halfL, halfW, obs.height, -halfL,
      -halfW, 0, -halfL, halfW, obs.height, -halfL, halfW, 0, -halfL
    ];
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const rampMesh = new THREE.Mesh(geo, MATS.ramp);
    rampMesh.position.set(obs.x, baseY - 0.1, obs.z);
    rampMesh.rotation.y = obs.angle ?? 0;

    const stripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(obs.width * 0.65, 0.12, 0.8)),
      MATS.rampStripe
    );
    stripe.position.set(0, obs.height * 0.88, -halfL * 0.7);
    rampMesh.add(stripe);
    group.add(rampMesh);
    return;
  }

  if (obs.type === 'current_zone') {
    const mat =
      obs.kind === 'boost'
        ? MATS.boost
        : obs.kind === 'waterfall'
        ? MATS.waterfall
        : obs.kind === 'wave'
        ? MATS.wave
        : MATS.current;
    if (openMap) {
      const x1 = obs.x - obs.width / 2, x2 = obs.x + obs.width / 2;
      const z1 = obs.z - obs.depth / 2, z2 = obs.z + obs.depth / 2;
      group.add(clippedDeckMesh(openMap.waypoints, [[{x:x1,z:z1},{x:x2,z:z1},{x:x2,z:z2},{x:x1,z:z2}]], mat, trackGeo));
      return;
    }
    const zoneGeo = trackGeo(new THREE.PlaneGeometry(obs.width, obs.depth));
    zoneGeo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(zoneGeo, mat);
    mesh.position.set(obs.x, baseY - 0.04, obs.z);
    group.add(mesh);
    return;
  }

  if (obs.type === 'whirlpool') {
    if (openMap) {
      group.add(clippedDeckMesh(openMap.waypoints, ringPolygons(obs.x, obs.z, obs.radius * 0.45, obs.radius * 0.95), MATS.whirlpoolOuter, trackGeo));
      group.add(clippedDeckMesh(openMap.waypoints, ringPolygons(obs.x, obs.z, 0.8, obs.radius * 0.42), MATS.whirlpoolInner, trackGeo, -0.045));
      return;
    }
    const whirlGroup = new THREE.Group();
    whirlGroup.position.set(obs.x, baseY - 0.03, obs.z);

    const outerGeo = trackGeo(new THREE.RingGeometry(obs.radius * 0.45, obs.radius * 0.95, 24));
    outerGeo.rotateX(-Math.PI / 2);
    const outer = new THREE.Mesh(outerGeo, MATS.whirlpoolOuter);

    const innerGeo = trackGeo(new THREE.RingGeometry(0.8, obs.radius * 0.42, 20));
    innerGeo.rotateX(-Math.PI / 2);
    const inner = new THREE.Mesh(innerGeo, MATS.whirlpoolInner);
    inner.position.y = 0.01;

    whirlGroup.add(outer, inner);
    group.add(whirlGroup);

    updaters.push({
      update: (t) => {
        whirlGroup.rotation.y = t * obs.swirlDir * 2.5;
      }
    });
  }
}
