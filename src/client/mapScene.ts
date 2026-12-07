import * as THREE from 'three';
import type { GameMapDef } from '../shared/maps.js';
import {
  ObstacleDef,
  evaluateDriftingCircle,
  evaluateMovingBox,
  evaluateRotatingBar,
  evaluateSwingingPendulum,
  evaluateTimedGate
} from '../shared/obstacles.js';

interface DynamicObstacleUpdater {
  update: (timeSec: number) => void;
}

export interface MapSceneHandle {
  group: THREE.Group;
  update: (timeSec: number, checkpointIndex: number) => void;
  dispose: () => void;
}

const MATS = {
  rock: new THREE.MeshLambertMaterial({ color: '#64748b' }),
  log: new THREE.MeshLambertMaterial({ color: '#78350f' }),
  logBand: new THREE.MeshLambertMaterial({ color: '#15803d' }),
  bamboo: new THREE.MeshLambertMaterial({ color: '#65a30d' }),
  paddle: new THREE.MeshLambertMaterial({ color: '#f43f5e' }),
  paddleHub: new THREE.MeshLambertMaterial({ color: '#facc15' }),
  poolBarrier: new THREE.MeshLambertMaterial({ color: '#ec4899' }),
  iceWall: new THREE.MeshLambertMaterial({ color: '#bae6fd' }),
  iceberg: new THREE.MeshLambertMaterial({ color: '#e0f2fe' }),
  iceFloe: new THREE.MeshLambertMaterial({ color: '#f8fafc' }),
  shipwreck: new THREE.MeshLambertMaterial({ color: '#713f12' }),
  barrel: new THREE.MeshLambertMaterial({ color: '#b45309' }),
  debris: new THREE.MeshLambertMaterial({ color: '#92400e' }),
  rope: new THREE.MeshLambertMaterial({ color: '#e7d3a1' }),
  current: new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.42
  }),
  boost: new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.72
  }),
  whirlpoolOuter: new THREE.MeshBasicMaterial({
    color: '#99f6e4',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide
  }),
  whirlpoolInner: new THREE.MeshBasicMaterial({
    color: '#0d9488',
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide
  })
};

export function createMapScene(map: GameMapDef): MapSceneHandle {
  const group = new THREE.Group();
  const disposables: THREE.BufferGeometry[] = [];
  const updaters: DynamicObstacleUpdater[] = [];
  const checkpointRings: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // 1. Riverbanks flanking the playable river corridor
  const bankWidth = 28;
  const courseLen = Math.abs(map.finishZ - map.startZ) + 70;
  const bankCenterZ = (map.startZ + map.finishZ) * 0.5 - 6;
  const bankGeo = trackGeo(new THREE.BoxGeometry(bankWidth, 1.4, courseLen));
  const bankMat = new THREE.MeshLambertMaterial({ color: map.theme.bankColor });

  for (const side of [-1, 1]) {
    const bank = new THREE.Mesh(bankGeo, bankMat);
    bank.position.set(side * (map.riverHalfWidth + bankWidth * 0.5), 0.15, bankCenterZ);
    group.add(bank);
  }

  // 2. Repeated shoreline scenery via InstancedMesh (mobile-optimized low draw calls)
  buildInstancedScenery(group, map, trackGeo);

  // 3. Start gate, ordered checkpoints, and Finish gate
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 5.4, 8));
  const startMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
  const finishMat = new THREE.MeshLambertMaterial({ color: '#22c55e' });
  const bannerMat = new THREE.MeshLambertMaterial({ color: '#facc15' });

  for (const side of [-1, 1]) {
    const startPost = new THREE.Mesh(postGeo, startMat);
    startPost.position.set(side * (map.riverHalfWidth - 2), 2.4, map.startZ + 4);
    group.add(startPost);

    const finishPost = new THREE.Mesh(postGeo, finishMat);
    finishPost.position.set(side * map.finishRadius, 2.7, map.finishZ);
    group.add(finishPost);
  }

  const bannerGeo = trackGeo(new THREE.BoxGeometry(map.finishRadius * 2 + 1.2, 1.2, 0.7));
  const finishBanner = new THREE.Mesh(bannerGeo, bannerMat);
  finishBanner.position.set(0, 5.4, map.finishZ);
  group.add(finishBanner);

  const finishRingGeo = trackGeo(
    new THREE.RingGeometry(map.finishRadius - 0.55, map.finishRadius, 36)
  );
  finishRingGeo.rotateX(-Math.PI / 2);
  const finishRingMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72
  });
  const finishRing = new THREE.Mesh(finishRingGeo, finishRingMat);
  finishRing.position.set(0, -0.04, map.finishZ);
  group.add(finishRing);

  const cpBuoyGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.46, 1.5, 8));
  const cpRingGeo = trackGeo(new THREE.RingGeometry(7.2, 8.0, 28));
  cpRingGeo.rotateX(-Math.PI / 2);

  for (const cp of map.checkpoints) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55
    });
    const ring = new THREE.Mesh(cpRingGeo, ringMat);
    ring.position.set(cp.x, -0.05, cp.z);
    group.add(ring);
    checkpointRings.push(ring);

    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(cpBuoyGeo, bannerMat);
      b.position.set(cp.x + side * cp.radius * 0.9, 0.45, cp.z);
      group.add(b);
    }
  }

  // 4. Interactive & moving obstacles
  for (const obs of map.obstacles) {
    buildObstacleVisual(group, obs, updaters, trackGeo);
  }

  const update = (timeSec: number, checkpointIndex: number): void => {
    for (const u of updaters) {
      u.update(timeSec);
    }
    for (let i = 0; i < checkpointRings.length; i++) {
      const mat = checkpointRings[i].material as THREE.MeshBasicMaterial;
      if (i < checkpointIndex) {
        mat.color.set('#22c55e');
        mat.opacity = 0.75;
      } else if (i === checkpointIndex) {
        mat.color.set('#facc15');
        mat.opacity = 0.65;
      } else {
        mat.color.set('#94a3b8');
        mat.opacity = 0.28;
      }
    }
  };

  const dispose = (): void => {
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
  const countPerSide = 16;
  const total = countPerSide * 2;

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.48, 3.2, 6));
  const crownGeo = trackGeo(
    map.theme.sceneryKind === 'arctic'
      ? new THREE.ConeGeometry(1.7, 3.8, 7)
      : map.theme.sceneryKind === 'waterpark'
      ? new THREE.ConeGeometry(2.1, 1.3, 8)
      : new THREE.DodecahedronGeometry(1.65, 0)
  );

  const trunkMat = new THREE.MeshLambertMaterial({
    color: map.theme.sceneryKind === 'waterpark' ? '#f8fafc' : '#78350f'
  });
  const crownMat = new THREE.MeshLambertMaterial({
    color:
      map.theme.sceneryKind === 'arctic'
        ? '#0f766e'
        : map.theme.sceneryKind === 'waterpark'
        ? '#f43f5e'
        : map.theme.sceneryKind === 'pirate'
        ? '#65a30d'
        : '#16a34a'
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, total);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, total);
  const dummy = new THREE.Object3D();

  let idx = 0;
  for (let i = 0; i < countPerSide; i++) {
    const z = map.startZ + 8 - (i / (countPerSide - 1)) * (Math.abs(map.finishZ) + 18);
    for (const side of [-1, 1]) {
      const jitterX = ((i * 37) % 7) * 0.9;
      const x = side * (map.riverHalfWidth + 3.2 + jitterX);
      const scale = 0.85 + ((i * 13) % 5) * 0.14;

      dummy.position.set(x, 1.8 * scale, z);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = (i * 1.1) % (Math.PI * 2);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, (map.theme.sceneryKind === 'waterpark' ? 3.5 : 3.9) * scale, z);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  group.add(trunks, crowns);
}

function buildObstacleVisual(
  group: THREE.Group,
  obs: ObstacleDef,
  updaters: DynamicObstacleUpdater[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): void {
  if (obs.type === 'static_box') {
    const mat =
      obs.kind === 'ice_wall'
        ? MATS.iceWall
        : obs.kind === 'pool_barrier'
        ? MATS.poolBarrier
        : obs.kind === 'shipwreck'
        ? MATS.shipwreck
        : MATS.rock;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width, 2.2, obs.depth)), mat);
    mesh.position.set(obs.x, 0.7, obs.z);
    mesh.rotation.y = obs.angle ?? 0;
    group.add(mesh);
    return;
  }

  if (obs.type === 'static_circle') {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(obs.radius * 0.85, obs.radius, 2.2, 12)),
      MATS.rock
    );
    mesh.position.set(obs.x, 0.65, obs.z);
    group.add(mesh);
    return;
  }

  if (obs.type === 'rotating_bar') {
    const barGroup = new THREE.Group();
    barGroup.position.set(obs.x, 0.45, obs.z);

    if (obs.kind === 'log') {
      const logGeo = trackGeo(
        new THREE.CylinderGeometry(obs.thickness * 0.5, obs.thickness * 0.5, obs.length, 10)
      );
      logGeo.rotateZ(Math.PI / 2);
      const logMesh = new THREE.Mesh(logGeo, MATS.log);
      barGroup.add(logMesh);

      const mossGeo = trackGeo(new THREE.BoxGeometry(obs.length * 0.35, obs.thickness * 0.9, obs.thickness * 1.04));
      const moss = new THREE.Mesh(mossGeo, MATS.logBand);
      barGroup.add(moss);
    } else {
      const blade = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(obs.length, 1.0, obs.thickness)),
        MATS.paddle
      );
      const hub = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(1.1, 1.1, 1.5, 12)),
        MATS.paddleHub
      );
      barGroup.add(blade, hub);
    }

    group.add(barGroup);
    updaters.push({
      update: (t) => {
        const evaluated = evaluateRotatingBar(obs, t);
        barGroup.rotation.y = evaluated.angle;
      }
    });
    return;
  }

  if (obs.type === 'moving_box') {
    const mat = obs.kind === 'iceberg' ? MATS.iceberg : MATS.poolBarrier;
    const height = obs.kind === 'iceberg' ? 2.5 : 1.7;
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width, height, obs.depth)), mat);
    mesh.position.set(obs.x, height * 0.35, obs.z);
    group.add(mesh);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateMovingBox(obs, t);
        mesh.position.x = evaluated.x;
        mesh.position.z = evaluated.z;
      }
    });
    return;
  }

  if (obs.type === 'swinging_pendulum') {
    const rig = new THREE.Group();
    const beam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(obs.armLength * 2.2, 0.5, 0.5)),
      MATS.shipwreck
    );
    beam.position.set(obs.pivotX, 8.2, obs.pivotZ);
    rig.add(beam);

    const ropePivot = new THREE.Group();
    ropePivot.position.set(obs.pivotX, 8.0, obs.pivotZ);

    const ropeMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 7.2, 6)),
      MATS.rope
    );
    ropeMesh.position.y = -3.6;
    ropePivot.add(ropeMesh);

    const barrel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(obs.radius * 0.85, obs.radius * 0.85, 2.4, 12)),
      MATS.barrel
    );
    barrel.position.y = -7.2;
    ropePivot.add(barrel);

    rig.add(ropePivot);
    group.add(rig);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateSwingingPendulum(obs, t);
        barrel.position.x = evaluated.x - obs.pivotX;
        barrel.position.y = -7.2 + Math.abs(Math.sin(evaluated.swingAngle)) * 0.8;
        ropeMesh.position.x = barrel.position.x * 0.5;
        ropeMesh.rotation.z = -evaluated.swingAngle * 0.7;
      }
    });
    return;
  }

  if (obs.type === 'drifting_circle') {
    const mat = obs.kind === 'ice_floe' ? MATS.iceFloe : MATS.debris;
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(obs.radius, obs.radius * 0.9, 0.85, 10)),
      mat
    );
    mesh.position.set(obs.startX, 0.25, obs.z);
    group.add(mesh);

    updaters.push({
      update: (t) => {
        const evaluated = evaluateDriftingCircle(obs, t);
        mesh.position.x = evaluated.x;
        mesh.rotation.y = t * 0.9;
      }
    });
    return;
  }

  if (obs.type === 'timed_gate') {
    const leftMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(obs.leafWidth, 2.0, obs.depth)),
      MATS.bamboo
    );
    const rightMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(obs.leafWidth, 2.0, obs.depth)),
      MATS.bamboo
    );
    leftMesh.position.y = 0.7;
    rightMesh.position.y = 0.7;
    group.add(leftMesh, rightMesh);

    updaters.push({
      update: (t) => {
        const gate = evaluateTimedGate(obs, t);
        leftMesh.position.set(gate.leftBox.x, 0.7, gate.leftBox.z);
        rightMesh.position.set(gate.rightBox.x, 0.7, gate.rightBox.z);
      }
    });
    return;
  }

  if (obs.type === 'current_zone') {
    const zoneGeo = trackGeo(new THREE.PlaneGeometry(obs.width, obs.depth));
    zoneGeo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(zoneGeo, obs.kind === 'boost' ? MATS.boost : MATS.current);
    mesh.position.set(obs.x, -0.06, obs.z);
    group.add(mesh);
    return;
  }

  if (obs.type === 'whirlpool') {
    const whirlGroup = new THREE.Group();
    whirlGroup.position.set(obs.x, -0.04, obs.z);

    const outerGeo = trackGeo(new THREE.RingGeometry(obs.radius * 0.45, obs.radius * 0.95, 28));
    outerGeo.rotateX(-Math.PI / 2);
    const outer = new THREE.Mesh(outerGeo, MATS.whirlpoolOuter);

    const innerGeo = trackGeo(new THREE.RingGeometry(0.9, obs.radius * 0.42, 24));
    innerGeo.rotateX(-Math.PI / 2);
    const inner = new THREE.Mesh(innerGeo, MATS.whirlpoolInner);
    inner.position.y = 0.01;

    whirlGroup.add(outer, inner);
    group.add(whirlGroup);

    updaters.push({
      update: (t) => {
        whirlGroup.rotation.y = t * obs.swirlDir * 2.4;
      }
    });
  }
}
