import { RAFT } from './constants.js';
import type { RaftState } from './protocol.js';

export type ObstacleVisualKind =
  | 'rock'
  | 'log'
  | 'bamboo_gate'
  | 'paddle'
  | 'pool_barrier'
  | 'iceberg'
  | 'ice_wall'
  | 'ice_floe'
  | 'shipwreck'
  | 'barrel'
  | 'debris'
  | 'current'
  | 'boost'
  | 'whirlpool';

export type ObstacleDef =
  | {
      id: string;
      type: 'static_box';
      kind: ObstacleVisualKind;
      x: number;
      z: number;
      width: number;
      depth: number;
      angle?: number;
    }
  | {
      id: string;
      type: 'static_circle';
      kind: ObstacleVisualKind;
      x: number;
      z: number;
      radius: number;
    }
  | {
      id: string;
      type: 'rotating_bar';
      kind: ObstacleVisualKind;
      x: number;
      z: number;
      length: number;
      thickness: number;
      speed: number;
      phase?: number;
    }
  | {
      id: string;
      type: 'moving_box';
      kind: ObstacleVisualKind;
      x: number;
      z: number;
      width: number;
      depth: number;
      ampX: number;
      ampZ: number;
      speed: number;
      phase?: number;
    }
  | {
      id: string;
      type: 'swinging_pendulum';
      kind: ObstacleVisualKind;
      pivotX: number;
      pivotZ: number;
      armLength: number;
      maxAngle: number;
      speed: number;
      radius: number;
      phase?: number;
    }
  | {
      id: string;
      type: 'drifting_circle';
      kind: ObstacleVisualKind;
      startX: number;
      endX: number;
      z: number;
      radius: number;
      speed: number;
      phase?: number;
    }
  | {
      id: string;
      type: 'timed_gate';
      kind: ObstacleVisualKind;
      x: number;
      z: number;
      maxGap: number;
      leafWidth: number;
      depth: number;
      period: number;
      phase?: number;
    }
  | {
      id: string;
      type: 'current_zone';
      kind: 'current' | 'boost';
      x: number;
      z: number;
      width: number;
      depth: number;
      forceX: number;
      forceZ: number;
    }
  | {
      id: string;
      type: 'whirlpool';
      kind: 'whirlpool';
      x: number;
      z: number;
      radius: number;
      pullForce: number;
      swirlForce: number;
      swirlDir: 1 | -1;
    };

export interface EvaluatedBox {
  x: number;
  z: number;
  width: number;
  depth: number;
  angle: number;
  vx: number;
  vz: number;
  omega: number;
}

export interface EvaluatedCircle {
  x: number;
  z: number;
  radius: number;
  vx: number;
  vz: number;
}

export function evaluateRotatingBar(
  obs: Extract<ObstacleDef, { type: 'rotating_bar' }>,
  timeSec: number
): EvaluatedBox {
  const angle = (obs.phase ?? 0) + obs.speed * timeSec;
  return {
    x: obs.x,
    z: obs.z,
    width: obs.length,
    depth: obs.thickness,
    angle,
    vx: 0,
    vz: 0,
    omega: obs.speed
  };
}

export function evaluateMovingBox(
  obs: Extract<ObstacleDef, { type: 'moving_box' }>,
  timeSec: number
): EvaluatedBox {
  const theta = timeSec * obs.speed + (obs.phase ?? 0);
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  return {
    x: obs.x + sin * obs.ampX,
    z: obs.z + sin * obs.ampZ,
    width: obs.width,
    depth: obs.depth,
    angle: 0,
    vx: cos * obs.ampX * obs.speed,
    vz: cos * obs.ampZ * obs.speed,
    omega: 0
  };
}

export function evaluateSwingingPendulum(
  obs: Extract<ObstacleDef, { type: 'swinging_pendulum' }>,
  timeSec: number
): EvaluatedCircle & { swingAngle: number } {
  const phase = obs.phase ?? 0;
  const swingAngle = Math.sin(timeSec * obs.speed + phase) * obs.maxAngle;
  const dAngleDt = Math.cos(timeSec * obs.speed + phase) * obs.maxAngle * obs.speed;
  const x = obs.pivotX + Math.sin(swingAngle) * obs.armLength;
  const vx = Math.cos(swingAngle) * obs.armLength * dAngleDt;
  return {
    x,
    z: obs.pivotZ,
    radius: obs.radius,
    vx,
    vz: 0,
    swingAngle
  };
}

export function evaluateDriftingCircle(
  obs: Extract<ObstacleDef, { type: 'drifting_circle' }>,
  timeSec: number
): EvaluatedCircle {
  const span = obs.endX - obs.startX;
  const cycle = (((timeSec * obs.speed + (obs.phase ?? 0)) % 1) + 1) % 1;
  return {
    x: obs.startX + span * cycle,
    z: obs.z,
    radius: obs.radius,
    vx: span * obs.speed,
    vz: 0
  };
}

export function evaluateTimedGate(
  obs: Extract<ObstacleDef, { type: 'timed_gate' }>,
  timeSec: number
): { leftBox: EvaluatedBox; rightBox: EvaluatedBox; openRatio: number } {
  const omega = (Math.PI * 2) / Math.max(0.5, obs.period);
  const openRatio = 0.5 + 0.5 * Math.sin(timeSec * omega + (obs.phase ?? 0));
  const halfGap = (obs.maxGap * 0.5) * openRatio + 0.35;
  const offsetCenter = halfGap + obs.leafWidth * 0.5;
  return {
    openRatio,
    leftBox: {
      x: obs.x - offsetCenter,
      z: obs.z,
      width: obs.leafWidth,
      depth: obs.depth,
      angle: 0,
      vx: 0,
      vz: 0,
      omega: 0
    },
    rightBox: {
      x: obs.x + offsetCenter,
      z: obs.z,
      width: obs.leafWidth,
      depth: obs.depth,
      angle: 0,
      vx: 0,
      vz: 0,
      omega: 0
    }
  };
}

function resolveBoatVsCircle(
  raft: RaftState,
  cx: number,
  cz: number,
  cRadius: number,
  cvx: number,
  cvz: number
): RaftState {
  const dx = raft.x - cx;
  const dz = raft.z - cz;
  const dist = Math.hypot(dx, dz);
  const minDist = RAFT.radius + cRadius;
  if (dist >= minDist) return raft;

  const nx = dist > 1e-4 ? dx / dist : 0;
  const nz = dist > 1e-4 ? dz / dist : 1;
  const penetration = minDist - dist;

  let x = raft.x + nx * penetration;
  let z = raft.z + nz * penetration;
  let vx = raft.vx;
  let vz = raft.vz;
  let omega = raft.omega;

  const rvx = vx - cvx;
  const rvz = vz - cvz;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    const restitution = 0.42;
    const impulse = -(1 + restitution) * vn;
    vx += impulse * nx;
    vz += impulse * nz;

    // Tangential scrape imparts realistic spin
    const vt = -rvx * nz + rvz * nx;
    omega += vt * 0.08;
  }

  return { ...raft, x, z, vx, vz, omega };
}

function resolveBoatVsBox(raft: RaftState, box: EvaluatedBox): RaftState {
  // Transform boat center into box-local space (matching Three.js Y-rotation convention)
  const cos = Math.cos(box.angle);
  const sin = Math.sin(box.angle);
  const relX = raft.x - box.x;
  const relZ = raft.z - box.z;
  const localX = relX * cos - relZ * sin;
  const localZ = relX * sin + relZ * cos;

  const halfW = box.width * 0.5;
  const halfD = box.depth * 0.5;
  const clampedX = Math.max(-halfW, Math.min(halfW, localX));
  const clampedZ = Math.max(-halfD, Math.min(halfD, localZ));

  let diffX = localX - clampedX;
  let diffZ = localZ - clampedZ;
  let dist = Math.hypot(diffX, diffZ);

  if (dist >= RAFT.radius) return raft;

  // Center inside box fallback
  let localNx = 0;
  let localNz = 1;
  let penetration = RAFT.radius;

  if (dist > 1e-4) {
    localNx = diffX / dist;
    localNz = diffZ / dist;
    penetration = RAFT.radius - dist;
  } else {
    const penX = halfW - Math.abs(localX);
    const penZ = halfD - Math.abs(localZ);
    if (penX < penZ) {
      localNx = localX >= 0 ? 1 : -1;
      localNz = 0;
      penetration = RAFT.radius + penX;
    } else {
      localNx = 0;
      localNz = localZ >= 0 ? 1 : -1;
      penetration = RAFT.radius + penZ;
    }
  }

  // Rotate normal back to world XZ
  const nx = localNx * cos + localNz * sin;
  const nz = -localNx * sin + localNz * cos;

  const contactX = box.x + clampedX * cos + clampedZ * sin;
  const contactZ = box.z - clampedX * sin + clampedZ * cos;
  const rContactX = contactX - box.x;
  const rContactZ = contactZ - box.z;

  // Tangential velocity of rotating obstacle at contact point
  const obsSurfaceVx = box.vx + box.omega * rContactZ;
  const obsSurfaceVz = box.vz - box.omega * rContactX;

  let vx = raft.vx;
  let vz = raft.vz;
  let omega = raft.omega;

  const rvx = vx - obsSurfaceVx;
  const rvz = vz - obsSurfaceVz;
  const vn = rvx * nx + rvz * nz;

  if (vn < 0) {
    const restitution = 0.4;
    const impulse = -(1 + restitution) * vn;
    vx += impulse * nx;
    vz += impulse * nz;

    // Off-center hit or rotating bar scrape adds spin
    const vt = -rvx * nz + rvz * nx;
    omega += vt * 0.08 + box.omega * 0.12;
  }

  return {
    ...raft,
    x: raft.x + nx * penetration,
    z: raft.z + nz * penetration,
    vx,
    vz,
    omega
  };
}

export interface EnvironmentalForces {
  forceX: number;
  forceZ: number;
  torqueY: number;
}

export function computeObstacleForces(
  raft: RaftState,
  obstacles: readonly ObstacleDef[]
): EnvironmentalForces {
  let forceX = 0;
  let forceZ = 0;
  let torqueY = 0;

  for (const obs of obstacles) {
    if (obs.type === 'current_zone') {
      const halfW = obs.width * 0.5;
      const halfD = obs.depth * 0.5;
      if (Math.abs(raft.x - obs.x) <= halfW && Math.abs(raft.z - obs.z) <= halfD) {
        forceX += obs.forceX;
        forceZ += obs.forceZ;
      }
    } else if (obs.type === 'whirlpool') {
      const dx = obs.x - raft.x;
      const dz = obs.z - raft.z;
      const dist = Math.hypot(dx, dz);
      if (dist < obs.radius && dist > 0.2) {
        const falloff = 1 - dist / obs.radius;
        const nx = dx / dist;
        const nz = dz / dist;
        // Pull toward center + tangential swirl
        forceX += nx * obs.pullForce * falloff + -nz * obs.swirlDir * obs.swirlForce * falloff;
        forceZ += nz * obs.pullForce * falloff + nx * obs.swirlDir * obs.swirlForce * falloff;
        torqueY += obs.swirlDir * obs.swirlForce * 1.45 * falloff;
      }
    }
  }

  return { forceX, forceZ, torqueY };
}

export function resolveObstacleCollisions(
  raft: RaftState,
  obstacles: readonly ObstacleDef[],
  riverHalfWidth: number
): RaftState {
  let next = raft;

  // Riverbank lateral corridor bounds
  const maxBankX = riverHalfWidth - RAFT.radius;
  if (next.x < -maxBankX) {
    next = {
      ...next,
      x: -maxBankX,
      vx: next.vx < 0 ? -next.vx * 0.35 : next.vx
    };
  } else if (next.x > maxBankX) {
    next = {
      ...next,
      x: maxBankX,
      vx: next.vx > 0 ? -next.vx * 0.35 : next.vx
    };
  }

  for (const obs of obstacles) {
    switch (obs.type) {
      case 'static_box':
        next = resolveBoatVsBox(next, {
          x: obs.x,
          z: obs.z,
          width: obs.width,
          depth: obs.depth,
          angle: obs.angle ?? 0,
          vx: 0,
          vz: 0,
          omega: 0
        });
        break;
      case 'static_circle':
        next = resolveBoatVsCircle(next, obs.x, obs.z, obs.radius, 0, 0);
        break;
      case 'rotating_bar':
        next = resolveBoatVsBox(next, evaluateRotatingBar(obs, next.time));
        break;
      case 'moving_box':
        next = resolveBoatVsBox(next, evaluateMovingBox(obs, next.time));
        break;
      case 'swinging_pendulum': {
        const ball = evaluateSwingingPendulum(obs, next.time);
        next = resolveBoatVsCircle(next, ball.x, ball.z, ball.radius, ball.vx, ball.vz);
        break;
      }
      case 'drifting_circle': {
        const item = evaluateDriftingCircle(obs, next.time);
        next = resolveBoatVsCircle(next, item.x, item.z, item.radius, item.vx, item.vz);
        break;
      }
      case 'timed_gate': {
        const gate = evaluateTimedGate(obs, next.time);
        next = resolveBoatVsBox(next, gate.leftBox);
        next = resolveBoatVsBox(next, gate.rightBox);
        break;
      }
      case 'current_zone':
      case 'whirlpool':
        break;
    }
  }

  return next;
}
