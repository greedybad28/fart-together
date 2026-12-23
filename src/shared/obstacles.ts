import {
  MIN_OBSTACLE_KNOCKBACK_SPEED,
  PLAYER_HANG_EXTENT,
  RAFT
} from './constants.js';
import type { RaftState } from './protocol.js';

export type ObstacleVisualKind =
  | 'rock'
  | 'cliff'
  | 'archway'
  | 'skull_cave'
  | 'log'
  | 'vine_log'
  | 'hammer'
  | 'bamboo_gate'
  | 'pool_gate'
  | 'pirate_gate'
  | 'paddle'
  | 'pool_barrier'
  | 'platform'
  | 'inflatable'
  | 'bumper'
  | 'ramp'
  | 'shipwreck'
  | 'barrel'
  | 'chain_barrel'
  | 'debris'
  | 'falling_rock'
  | 'mine'
  | 'current'
  | 'waterfall'
  | 'boost'
  | 'wave'
  | 'whirlpool';

export type ObstacleDef =
  | {
      id: string;
      type: 'static_box';
      kind: ObstacleVisualKind;
      x: number;
      y?: number;
      z: number;
      width: number;
      depth: number;
      height?: number;
      angle?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'static_circle';
      kind: ObstacleVisualKind;
      x: number;
      y?: number;
      z: number;
      radius: number;
      height?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'archway';
      kind: 'archway' | 'skull_cave';
      x: number;
      y?: number;
      z: number;
      openingWidth: number;
      pillarWidth: number;
      depth: number;
      angle?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'rotating_bar';
      kind: ObstacleVisualKind;
      x: number;
      y?: number;
      z: number;
      length: number;
      thickness: number;
      speed: number;
      phase?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'moving_box';
      kind: ObstacleVisualKind;
      x: number;
      y?: number;
      z: number;
      width: number;
      depth: number;
      ampX: number;
      ampY?: number;
      ampZ: number;
      speed: number;
      phase?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'swinging_pendulum';
      kind: ObstacleVisualKind;
      pivotX: number;
      pivotY?: number;
      pivotZ: number;
      armLength: number;
      maxAngle: number;
      speed: number;
      radius: number;
      phase?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'drifting_circle';
      kind: ObstacleVisualKind;
      startX: number;
      endX: number;
      y?: number;
      z: number;
      radius: number;
      speed: number;
      phase?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'timed_gate';
      kind: ObstacleVisualKind;
      x: number;
      y?: number;
      z: number;
      maxGap: number;
      leafWidth: number;
      depth: number;
      period: number;
      phase?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'bouncing_bumper';
      kind: 'bumper' | 'inflatable';
      x: number;
      y?: number;
      z: number;
      radius: number;
      ampX?: number;
      ampZ?: number;
      speed?: number;
      phase?: number;
      bounceSpeed: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'falling_rock';
      kind: 'falling_rock';
      x: number;
      y?: number;
      z: number;
      radius: number;
      period: number;
      phase?: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'mine';
      kind: 'mine';
      x: number;
      y?: number;
      z: number;
      radius: number;
      ampX?: number;
      ampZ?: number;
      speed?: number;
      phase?: number;
      knockbackSpeed: number;
      dangerous?: boolean;
    }
  | {
      id: string;
      type: 'ramp';
      kind: 'ramp';
      x: number;
      y?: number;
      z: number;
      width: number;
      length: number;
      height: number;
      angle?: number;
      launchVy: number;
      boostSpeed: number;
    }
  | {
      id: string;
      type: 'current_zone';
      kind: 'current' | 'waterfall' | 'boost' | 'wave';
      x: number;
      y?: number;
      z: number;
      width: number;
      depth: number;
      forceX: number;
      forceZ: number;
      waveFreq?: number;
    }
  | {
      id: string;
      type: 'whirlpool';
      kind: 'whirlpool';
      x: number;
      y?: number;
      z: number;
      radius: number;
      pullForce: number;
      swirlForce: number;
      swirlDir: 1 | -1;
    };

export function isCollidableObstacle(obs: ObstacleDef): boolean {
  switch (obs.type) {
    case 'static_box':
    case 'static_circle':
    case 'archway':
    case 'rotating_bar':
    case 'moving_box':
    case 'swinging_pendulum':
    case 'drifting_circle':
    case 'timed_gate':
    case 'bouncing_bumper':
    case 'falling_rock':
    case 'mine':
      return true;
    case 'ramp':
    case 'current_zone':
    case 'whirlpool':
      return false;
  }
}

export function isDangerousObstacle(obs: ObstacleDef): boolean {
  if ('dangerous' in obs && typeof obs.dangerous === 'boolean') {
    return obs.dangerous;
  }
  switch (obs.type) {
    case 'mine':
    case 'falling_rock':
    case 'bouncing_bumper':
    case 'swinging_pendulum':
    case 'rotating_bar':
      return true;
    case 'moving_box':
      return obs.kind === 'pirate_gate' || obs.kind === 'pool_barrier';
    case 'static_box':
    case 'static_circle':
      return obs.kind === 'chain_barrel';
    case 'archway':
    case 'drifting_circle':
    case 'timed_gate':
    case 'ramp':
    case 'current_zone':
    case 'whirlpool':
      return false;
  }
}

export interface EvaluatedBox {
  x: number;
  y: number;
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
  y: number;
  z: number;
  radius: number;
  vx: number;
  vz: number;
}

export interface FallingRockEval {
  x: number;
  z: number;
  radius: number;
  dropHeight: number;
  warningAlpha: number;
  isDangerous: boolean;
}

export function evaluateRotatingBar(
  obs: Extract<ObstacleDef, { type: 'rotating_bar' }>,
  timeSec: number
): EvaluatedBox {
  return {
    x: obs.x,
    y: obs.y ?? 0,
    z: obs.z,
    width: obs.length,
    depth: obs.thickness,
    angle: (obs.phase ?? 0) + obs.speed * timeSec,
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
    y: (obs.y ?? 0) + sin * (obs.ampY ?? 0),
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
    y: obs.pivotY ?? 0,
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
    y: obs.y ?? 0,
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
  // Plateaued wave holds full open & full closed smoothly so traversal windows stay fair
  const openRatio = Math.max(0, Math.min(1, 0.5 + 0.72 * Math.sin(timeSec * omega + (obs.phase ?? 0))));
  const halfGap = obs.maxGap * 0.5 * openRatio + 0.35;
  const offsetCenter = halfGap + obs.leafWidth * 0.5;
  return {
    openRatio,
    leftBox: {
      x: obs.x - offsetCenter,
      y: obs.y ?? 0,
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
      y: obs.y ?? 0,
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

export function evaluateBouncingBumper(
  obs: Extract<ObstacleDef, { type: 'bouncing_bumper' }>,
  timeSec: number
): EvaluatedCircle {
  const speed = obs.speed ?? 0;
  const theta = timeSec * speed + (obs.phase ?? 0);
  const ampX = obs.ampX ?? 0;
  const ampZ = obs.ampZ ?? 0;
  return {
    x: obs.x + Math.sin(theta) * ampX,
    y: (obs.y ?? 0) + Math.abs(Math.sin(timeSec * 3.5 + (obs.phase ?? 0))) * 0.25,
    z: obs.z + Math.sin(theta) * ampZ,
    radius: obs.radius,
    vx: Math.cos(theta) * ampX * speed,
    vz: Math.cos(theta) * ampZ * speed
  };
}

export function evaluateMine(
  obs: Extract<ObstacleDef, { type: 'mine' }>,
  timeSec: number
): EvaluatedCircle {
  const speed = obs.speed ?? 1.0;
  const theta = timeSec * speed + (obs.phase ?? 0);
  const ampX = obs.ampX ?? 0;
  const ampZ = obs.ampZ ?? 0;
  return {
    x: obs.x + Math.sin(theta) * ampX,
    y: (obs.y ?? 0) + Math.sin(timeSec * 2.8 + (obs.phase ?? 0)) * 0.14,
    z: obs.z + Math.cos(theta) * ampZ,
    radius: obs.radius,
    vx: Math.cos(theta) * ampX * speed,
    vz: -Math.sin(theta) * ampZ * speed
  };
}

export function evaluateFallingRock(
  obs: Extract<ObstacleDef, { type: 'falling_rock' }>,
  timeSec: number
): FallingRockEval {
  const cycle = (((timeSec + (obs.phase ?? 0)) / obs.period) % 1 + 1) % 1;
  // 0..0.45: high & quiet, 0.45..0.75: warning + falling, 0.75..0.90: splash impact, 0.90..1: sink
  let dropHeight = 14;
  let warningAlpha = 0;
  let isDangerous = false;

  if (cycle >= 0.45 && cycle < 0.75) {
    const f = (cycle - 0.45) / 0.3;
    warningAlpha = Math.min(1, 0.25 + f * 0.75);
    dropHeight = 14 * (1 - f * f);
    if (dropHeight <= 1.8) {
      isDangerous = true;
    }
  } else if (cycle >= 0.75 && cycle < 0.9) {
    dropHeight = 0;
    warningAlpha = 1;
    isDangerous = true;
  } else if (cycle >= 0.9) {
    const f = (cycle - 0.9) / 0.1;
    dropHeight = -2.5 * f;
    warningAlpha = Math.max(0, 1 - f);
    if (dropHeight >= -1.2) {
      isDangerous = true;
    }
  }

  return {
    x: obs.x,
    z: obs.z,
    radius: obs.radius,
    dropHeight,
    warningAlpha,
    isDangerous
  };
}

export interface CollisionOutcome {
  raft: RaftState;
  hitDamage: boolean;
  hitObstacleId: string | null;
  fellOff?: boolean;
  impactPoint: { x: number; z: number } | null;
}

interface CraftCollider {
  x: number;
  z: number;
  radius: number;
}

type ObstacleColliderShape =
  | {
      kind: 'circle';
      cx: number;
      cz: number;
      radius: number;
      vx: number;
      vz: number;
      knockbackSpeed: number;
    }
  | {
      kind: 'box';
      box: EvaluatedBox;
      knockbackSpeed: number;
    };

function buildCraftColliders(
  raft: RaftState,
  attachedPlayers: readonly { localX: number; localZ: number }[]
): CraftCollider[] {
  const colliders: CraftCollider[] = [{ x: raft.x, z: raft.z, radius: RAFT.radius }];
  if (attachedPlayers.length === 0) return colliders;

  const cos = Math.cos(raft.angle);
  const sin = Math.sin(raft.angle);
  const swimmerRadius = PLAYER_HANG_EXTENT * 0.65;
  for (const p of attachedPlayers) {
    const wx = p.localX * cos + p.localZ * sin;
    const wz = -p.localX * sin + p.localZ * cos;
    colliders.push({
      x: raft.x + wx * 1.18,
      z: raft.z + wz * 1.18,
      radius: swimmerRadius
    });
  }
  return colliders;
}

function applyCentralizedObstacleResponse(
  raft: RaftState,
  obsId: string,
  nx: number,
  nz: number,
  penetration: number,
  obsVx: number,
  obsVz: number,
  obsOmega: number,
  contactX: number,
  contactZ: number,
  requestedKnockbackSpeed: number,
  recoveryTarget?: { x: number; z: number }
): CollisionOutcome {
  // Separate buoy cleanly out of the obstacle so one impact never stays overlapped
  const sep = Math.max(0, penetration) + 0.06;
  const x = raft.x + nx * sep;
  const z = raft.z + nz * sep;

  const rvx = raft.vx - obsVx;
  const rvz = raft.vz - obsVz;
  const vn = rvx * nx + rvz * nz;
  const vt = -rvx * nz + rvz * nx;

  // Blend knockback gently toward river centerline if near cliff banks so buoy never traps against walls
  let kx = nx;
  let kz = nz;
  if (recoveryTarget) {
    const toCenterX = recoveryTarget.x - x;
    const toCenterZ = recoveryTarget.z - z;
    const len = Math.hypot(toCenterX, toCenterZ);
    if (len > 0.25) {
      kx = nx * 0.78 + (toCenterX / len) * 0.22;
      kz = nz * 0.78 + (toCenterZ / len) * 0.22;
      const kLen = Math.hypot(kx, kz) || 1;
      kx /= kLen;
      kz /= kLen;
    }
  }

  const baseKnockback = Math.max(MIN_OBSTACLE_KNOCKBACK_SPEED, requestedKnockbackSpeed);
  const reflectedSpeed = vn < 0 ? -vn * 0.65 : 0;
  const launchSpeed = Math.max(baseKnockback, reflectedSpeed);

  const vx = kx * launchSpeed;
  const vz = kz * launchSpeed;
  const spinBias = Math.sin(contactX + contactZ) >= 0 ? 1 : -1;
  const omega = raft.omega * 0.4 + vt * 0.12 + obsOmega * 0.16 + spinBias * 1.8;

  return {
    raft: { ...raft, x, z, vx, vz, omega },
    hitDamage: true,
    hitObstacleId: obsId,
    impactPoint: { x: contactX, z: contactZ }
  };
}

function resolveCentralizedCircleHit(
  raft: RaftState,
  obsId: string,
  shape: Extract<ObstacleColliderShape, { kind: 'circle' }>,
  colliders: readonly CraftCollider[],
  recoveryTarget?: { x: number; z: number }
): CollisionOutcome | null {
  let bestPen = 0;
  let bestNx = 0;
  let bestNz = 1;

  for (const col of colliders) {
    const dx = col.x - shape.cx;
    const dz = col.z - shape.cz;
    const dist = Math.hypot(dx, dz);
    const minDist = col.radius + shape.radius;
    if (dist < minDist) {
      const pen = minDist - dist;
      if (pen > bestPen) {
        bestPen = pen;
        if (dist > 1e-4) {
          bestNx = dx / dist;
          bestNz = dz / dist;
        } else {
          // Use buoy center vector fallback if swimmer center coincides with obstacle center
          const rx = raft.x - shape.cx;
          const rz = raft.z - shape.cz;
          const rDist = Math.hypot(rx, rz);
          bestNx = rDist > 1e-4 ? rx / rDist : 0;
          bestNz = rDist > 1e-4 ? rz / rDist : 1;
        }
      }
    }
  }

  if (bestPen <= 0) return null;

  return applyCentralizedObstacleResponse(
    raft,
    obsId,
    bestNx,
    bestNz,
    bestPen,
    shape.vx,
    shape.vz,
    0,
    shape.cx + bestNx * shape.radius,
    shape.cz + bestNz * shape.radius,
    shape.knockbackSpeed,
    recoveryTarget
  );
}

function resolveCentralizedBoxHit(
  raft: RaftState,
  obsId: string,
  shape: Extract<ObstacleColliderShape, { kind: 'box' }>,
  colliders: readonly CraftCollider[],
  recoveryTarget?: { x: number; z: number }
): CollisionOutcome | null {
  const { box } = shape;
  const cos = Math.cos(box.angle);
  const sin = Math.sin(box.angle);
  const halfW = box.width * 0.5;
  const halfD = box.depth * 0.5;

  let bestPen = 0;
  let bestNx = 0;
  let bestNz = 1;
  let bestContactX = box.x;
  let bestContactZ = box.z;
  let bestObsVx = box.vx;
  let bestObsVz = box.vz;

  for (const col of colliders) {
    const relX = col.x - box.x;
    const relZ = col.z - box.z;
    const localX = relX * cos - relZ * sin;
    const localZ = relX * sin + relZ * cos;

    const clampedX = Math.max(-halfW, Math.min(halfW, localX));
    const clampedZ = Math.max(-halfD, Math.min(halfD, localZ));

    const diffX = localX - clampedX;
    const diffZ = localZ - clampedZ;
    const dist = Math.hypot(diffX, diffZ);

    if (dist >= col.radius) continue;

    let localNx = 0;
    let localNz = 1;
    let penetration = col.radius;

    if (dist > 1e-4) {
      localNx = diffX / dist;
      localNz = diffZ / dist;
      penetration = col.radius - dist;
    } else {
      const penX = halfW - Math.abs(localX);
      const penZ = halfD - Math.abs(localZ);
      if (penX < penZ) {
        localNx = localX >= 0 ? 1 : -1;
        localNz = 0;
        penetration = col.radius + penX;
      } else {
        localNx = 0;
        localNz = localZ >= 0 ? 1 : -1;
        penetration = col.radius + penZ;
      }
    }

    if (penetration > bestPen) {
      bestPen = penetration;
      bestNx = localNx * cos + localNz * sin;
      bestNz = -localNx * sin + localNz * cos;
      bestContactX = box.x + clampedX * cos + clampedZ * sin;
      bestContactZ = box.z - clampedX * sin + clampedZ * cos;
      const rContactX = bestContactX - box.x;
      const rContactZ = bestContactZ - box.z;
      bestObsVx = box.vx + box.omega * rContactZ;
      bestObsVz = box.vz - box.omega * rContactX;
    }
  }

  if (bestPen <= 0) return null;

  return applyCentralizedObstacleResponse(
    raft,
    obsId,
    bestNx,
    bestNz,
    bestPen,
    bestObsVx,
    bestObsVz,
    box.omega,
    bestContactX,
    bestContactZ,
    shape.knockbackSpeed,
    recoveryTarget
  );
}

function getObstacleColliderShapes(
  obs: ObstacleDef,
  timeSec: number,
  heightAboveWater: number
): ObstacleColliderShape[] {
  switch (obs.type) {
    case 'static_box':
      return [
        {
          kind: 'box',
          box: {
            x: obs.x,
            y: obs.y ?? 0,
            z: obs.z,
            width: obs.width,
            depth: obs.depth,
            angle: obs.angle ?? 0,
            vx: 0,
            vz: 0,
            omega: 0
          },
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED
        }
      ];
    case 'static_circle':
      return [
        {
          kind: 'circle',
          cx: obs.x,
          cz: obs.z,
          radius: obs.radius,
          vx: 0,
          vz: 0,
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED
        }
      ];
    case 'archway': {
      const halfOpen = obs.openingWidth * 0.5;
      const offset = halfOpen + obs.pillarWidth * 0.5;
      const angle = obs.angle ?? 0;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return [-1, 1].map((side) => ({
        kind: 'box' as const,
        box: {
          x: obs.x + side * offset * cos,
          y: obs.y ?? 0,
          z: obs.z - side * offset * sin,
          width: obs.pillarWidth,
          depth: obs.depth,
          angle,
          vx: 0,
          vz: 0,
          omega: 0
        },
        knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED
      }));
    }
    case 'rotating_bar':
      if (heightAboveWater >= 2.4) return [];
      return [
        {
          kind: 'box',
          box: evaluateRotatingBar(obs, timeSec),
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED + 0.8
        }
      ];
    case 'moving_box':
      if (heightAboveWater >= 2.4) return [];
      return [
        {
          kind: 'box',
          box: evaluateMovingBox(obs, timeSec),
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED + 0.5
        }
      ];
    case 'swinging_pendulum': {
      const ball = evaluateSwingingPendulum(obs, timeSec);
      return [
        {
          kind: 'circle',
          cx: ball.x,
          cz: ball.z,
          radius: ball.radius,
          vx: ball.vx,
          vz: ball.vz,
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED + 1.0
        }
      ];
    }
    case 'drifting_circle': {
      if (heightAboveWater >= 2.2) return [];
      const item = evaluateDriftingCircle(obs, timeSec);
      return [
        {
          kind: 'circle',
          cx: item.x,
          cz: item.z,
          radius: item.radius,
          vx: item.vx,
          vz: item.vz,
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED
        }
      ];
    }
    case 'timed_gate': {
      const gate = evaluateTimedGate(obs, timeSec);
      return [
        { kind: 'box', box: gate.leftBox, knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED },
        { kind: 'box', box: gate.rightBox, knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED }
      ];
    }
    case 'bouncing_bumper': {
      const bumper = evaluateBouncingBumper(obs, timeSec);
      return [
        {
          kind: 'circle',
          cx: bumper.x,
          cz: bumper.z,
          radius: bumper.radius,
          vx: bumper.vx,
          vz: bumper.vz,
          knockbackSpeed: Math.max(MIN_OBSTACLE_KNOCKBACK_SPEED, obs.bounceSpeed)
        }
      ];
    }
    case 'mine': {
      const mine = evaluateMine(obs, timeSec);
      return [
        {
          kind: 'circle',
          cx: mine.x,
          cz: mine.z,
          radius: mine.radius,
          vx: mine.vx,
          vz: mine.vz,
          knockbackSpeed: Math.max(MIN_OBSTACLE_KNOCKBACK_SPEED, obs.knockbackSpeed)
        }
      ];
    }
    case 'falling_rock': {
      const rock = evaluateFallingRock(obs, timeSec);
      if (!rock.isDangerous) return [];
      return [
        {
          kind: 'circle',
          cx: rock.x,
          cz: rock.z,
          radius: rock.radius,
          vx: 0,
          vz: 0,
          knockbackSpeed: MIN_OBSTACLE_KNOCKBACK_SPEED + 0.5
        }
      ];
    }
    case 'ramp':
    case 'current_zone':
    case 'whirlpool':
      return [];
  }
}

export interface EnvironmentalForces {
  forceX: number;
  forceZ: number;
  torqueY: number;
  rampHeightOffset: number;
  rampLaunchVy: number;
  rampBoostX: number;
  rampBoostZ: number;
}

export function computeObstacleForces(
  raft: RaftState,
  obstacles: readonly ObstacleDef[],
  waterY: number
): EnvironmentalForces {
  let forceX = 0;
  let forceZ = 0;
  let torqueY = 0;
  let rampHeightOffset = 0;
  let rampLaunchVy = 0;
  let rampBoostX = 0;
  let rampBoostZ = 0;

  for (const obs of obstacles) {
    if (obs.type === 'current_zone') {
      const halfW = obs.width * 0.5;
      const halfD = obs.depth * 0.5;
      if (Math.abs(raft.x - obs.x) <= halfW && Math.abs(raft.z - obs.z) <= halfD) {
        if (obs.kind === 'wave') {
          const wave = Math.sin(raft.time * (obs.waveFreq ?? 2.5));
          forceX += obs.forceX * wave;
          forceZ += obs.forceZ * (0.4 + 0.6 * Math.abs(wave));
        } else {
          forceX += obs.forceX;
          forceZ += obs.forceZ;
        }
      }
    } else if (obs.type === 'whirlpool') {
      const dx = obs.x - raft.x;
      const dz = obs.z - raft.z;
      const dist = Math.hypot(dx, dz);
      if (dist < obs.radius && dist > 0.2) {
        const falloff = 1 - dist / obs.radius;
        const nx = dx / dist;
        const nz = dz / dist;
        forceX += nx * obs.pullForce * falloff + -nz * obs.swirlDir * obs.swirlForce * falloff;
        forceZ += nz * obs.pullForce * falloff + nx * obs.swirlDir * obs.swirlForce * falloff;
        torqueY += obs.swirlDir * obs.swirlForce * 0.85 * falloff;
      }
    } else if (obs.type === 'ramp') {
      const angle = obs.angle ?? 0;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const relX = raft.x - obs.x;
      const relZ = raft.z - obs.z;
      const localX = relX * cos - relZ * sin;
      const localZ = relX * sin + relZ * cos;

      const halfW = obs.width * 0.5;
      const halfL = obs.length * 0.5;
      if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfL) {
        // Ramp slopes up from +halfL (entrance) toward -halfL (lip)
        const t = (halfL - localZ) / obs.length;
        const surfaceOffset = Math.max(0, t * obs.height);
        rampHeightOffset = Math.max(rampHeightOffset, surfaceOffset);

        // Launch off the upper lip when moving forward onto the crest
        if (t > 0.72 && raft.y <= waterY + surfaceOffset + 0.45 && raft.vy < obs.launchVy * 0.65) {
          rampLaunchVy = Math.max(rampLaunchVy, obs.launchVy);
          rampBoostX += -sin * obs.boostSpeed;
          rampBoostZ += -cos * obs.boostSpeed;
        }
      }
    }
  }

  return {
    forceX,
    forceZ,
    torqueY,
    rampHeightOffset,
    rampLaunchVy,
    rampBoostX,
    rampBoostZ
  };
}

export function resolveObstacleCollisionsDetailed(
  raft: RaftState,
  obstacles: readonly ObstacleDef[],
  waterY: number,
  recoveryTarget?: { x: number; z: number },
  attachedPlayers: readonly { localX: number; localZ: number }[] = []
): CollisionOutcome {
  let next = raft;
  let hitDamage = false;
  let hitObstacleId: string | null = null;
  let impactPoint: { x: number; z: number } | null = null;

  const heightAboveWater = next.y - waterY;

  for (const obs of obstacles) {
    const shapes = getObstacleColliderShapes(obs, next.time, heightAboveWater);
    if (shapes.length === 0) continue;

    for (const shape of shapes) {
      const colliders = buildCraftColliders(next, attachedPlayers);
      const outcome =
        shape.kind === 'circle'
          ? resolveCentralizedCircleHit(next, obs.id, shape, colliders, recoveryTarget)
          : resolveCentralizedBoxHit(next, obs.id, shape, colliders, recoveryTarget);

      if (outcome) {
        next = outcome.raft;
        if (outcome.hitDamage) {
          hitDamage = true;
          hitObstacleId = outcome.hitObstacleId;
          impactPoint = outcome.impactPoint;
        }
      }
    }
  }

  return { raft: next, hitDamage, hitObstacleId, impactPoint };
}

export function resolveObstacleCollisions(
  raft: RaftState,
  obstacles: readonly ObstacleDef[],
  waterY: number
): RaftState {
  return resolveObstacleCollisionsDetailed(raft, obstacles, waterY).raft;
}
