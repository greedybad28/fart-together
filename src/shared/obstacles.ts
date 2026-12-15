import { DAMAGE_SPEED_THRESHOLD, RAFT } from './constants.js';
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
  } else if (cycle >= 0.75 && cycle < 0.9) {
    dropHeight = 0;
    warningAlpha = 1;
    isDangerous = true;
  } else if (cycle >= 0.9) {
    const f = (cycle - 0.9) / 0.1;
    dropHeight = -2.5 * f;
    warningAlpha = Math.max(0, 1 - f);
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
  impactPoint: { x: number; z: number } | null;
}

function resolveBoatVsCircle(
  raft: RaftState,
  cx: number,
  cz: number,
  cRadius: number,
  cvx: number,
  cvz: number,
  restitution = 0.45,
  extraKnockbackSpeed = 0,
  forceDamage = false,
  isDangerous = false,
  recoveryTarget?: { x: number; z: number }
): CollisionOutcome {
  const dx = raft.x - cx;
  const dz = raft.z - cz;
  const dist = Math.hypot(dx, dz);
  const minDist = RAFT.radius + cRadius;
  if (dist >= minDist) return { raft, hitDamage: false, impactPoint: null };

  const nx = dist > 1e-4 ? dx / dist : 0;
  const nz = dist > 1e-4 ? dz / dist : 1;
  const penetration = minDist - dist;

  const x = raft.x + nx * penetration;
  const z = raft.z + nz * penetration;
  let vx = raft.vx;
  let vz = raft.vz;
  let omega = raft.omega;

  const rvx = vx - cvx;
  const rvz = vz - cvz;
  const vn = rvx * nx + rvz * nz;
  const hitDamage = isDangerous && (forceDamage || vn < -DAMAGE_SPEED_THRESHOLD * 0.75);

  if (vn < 0) {
    const impulse = -(1 + restitution) * vn;
    vx += impulse * nx;
    vz += impulse * nz;

    const vt = -rvx * nz + rvz * nx;
    omega += vt * 0.1;
  }

  if (extraKnockbackSpeed > 0) {
    // Steer knockback slightly toward river centerline if near cliff edges so players never get trapped
    let kx = nx;
    let kz = nz;
    if (recoveryTarget) {
      const toCenterX = recoveryTarget.x - x;
      const toCenterZ = recoveryTarget.z - z;
      const len = Math.hypot(toCenterX, toCenterZ);
      if (len > 0.2) {
        const cxn = toCenterX / len;
        const czn = toCenterZ / len;
        kx = nx * 0.72 + cxn * 0.28;
        kz = nz * 0.72 + czn * 0.28;
        const kLen = Math.hypot(kx, kz) || 1;
        kx /= kLen;
        kz /= kLen;
      }
    }
    vx = kx * extraKnockbackSpeed;
    vz = kz * extraKnockbackSpeed;
    omega += (Math.sin(cx + cz) >= 0 ? 1 : -1) * 2.2;
  }

  return {
    raft: { ...raft, x, z, vx, vz, omega },
    hitDamage,
    impactPoint: { x: cx + nx * cRadius, z: cz + nz * cRadius }
  };
}

function resolveBoatVsBox(
  raft: RaftState,
  box: EvaluatedBox,
  isDangerous = false,
  recoveryTarget?: { x: number; z: number }
): CollisionOutcome {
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

  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const dist = Math.hypot(diffX, diffZ);

  if (dist >= RAFT.radius) return { raft, hitDamage: false, impactPoint: null };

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

  const nx = localNx * cos + localNz * sin;
  const nz = -localNx * sin + localNz * cos;

  const contactX = box.x + clampedX * cos + clampedZ * sin;
  const contactZ = box.z - clampedX * sin + clampedZ * cos;
  const rContactX = contactX - box.x;
  const rContactZ = contactZ - box.z;

  const obsSurfaceVx = box.vx + box.omega * rContactZ;
  const obsSurfaceVz = box.vz - box.omega * rContactX;

  let vx = raft.vx;
  let vz = raft.vz;
  let omega = raft.omega;

  const rvx = vx - obsSurfaceVx;
  const rvz = vz - obsSurfaceVz;
  const vn = rvx * nx + rvz * nz;
  const hitDamage = isDangerous && vn < -DAMAGE_SPEED_THRESHOLD * 0.7;

  if (vn < 0) {
    const restitution = isDangerous ? 0.65 : 0.42;
    const impulse = -(1 + restitution) * vn;
    vx += impulse * nx;
    vz += impulse * nz;

    const vt = -rvx * nz + rvz * nx;
    omega += vt * 0.1 + box.omega * 0.16;
  }

  if (isDangerous && hitDamage && recoveryTarget) {
    const toCenterX = recoveryTarget.x - (raft.x + nx * penetration);
    const toCenterZ = recoveryTarget.z - (raft.z + nz * penetration);
    const len = Math.hypot(toCenterX, toCenterZ);
    if (len > 0.25) {
      vx += (toCenterX / len) * 2.2;
      vz += (toCenterZ / len) * 2.2;
    }
  }

  return {
    raft: {
      ...raft,
      x: raft.x + nx * penetration,
      z: raft.z + nz * penetration,
      vx,
      vz,
      omega
    },
    hitDamage,
    impactPoint: { x: contactX, z: contactZ }
  };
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
  recoveryTarget?: { x: number; z: number }
): CollisionOutcome {
  let next = raft;
  let hitDamage = false;
  let impactPoint: { x: number; z: number } | null = null;

  const applyOutcome = (out: CollisionOutcome) => {
    next = out.raft;
    if (out.hitDamage) {
      hitDamage = true;
      impactPoint = out.impactPoint;
    }
  };

  // Airborne boats clear low surface logs/barriers above 1.7m height
  const heightAboveWater = next.y - waterY;

  for (const obs of obstacles) {
    const danger = isDangerousObstacle(obs);
    switch (obs.type) {
      case 'static_box':
        applyOutcome(
          resolveBoatVsBox(
            next,
            {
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
            danger,
            recoveryTarget
          )
        );
        break;
      case 'static_circle':
        applyOutcome(
          resolveBoatVsCircle(next, obs.x, obs.z, obs.radius, 0, 0, 0.45, 0, false, danger, recoveryTarget)
        );
        break;
      case 'archway': {
        const halfOpen = obs.openingWidth * 0.5;
        const offset = halfOpen + obs.pillarWidth * 0.5;
        const angle = obs.angle ?? 0;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        for (const side of [-1, 1]) {
          applyOutcome(
            resolveBoatVsBox(
              next,
              {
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
              danger,
              recoveryTarget
            )
          );
        }
        break;
      }
      case 'rotating_bar':
        if (heightAboveWater < 1.35) {
          applyOutcome(
            resolveBoatVsBox(next, evaluateRotatingBar(obs, next.time), danger, recoveryTarget)
          );
        }
        break;
      case 'moving_box':
        if (heightAboveWater < 1.55) {
          applyOutcome(
            resolveBoatVsBox(next, evaluateMovingBox(obs, next.time), danger, recoveryTarget)
          );
        }
        break;
      case 'swinging_pendulum': {
        const ball = evaluateSwingingPendulum(obs, next.time);
        applyOutcome(
          resolveBoatVsCircle(
            next,
            ball.x,
            ball.z,
            ball.radius,
            ball.vx,
            ball.vz,
            0.7,
            danger ? 7.2 : 0,
            danger,
            danger,
            recoveryTarget
          )
        );
        break;
      }
      case 'drifting_circle': {
        if (heightAboveWater < 1.2) {
          const item = evaluateDriftingCircle(obs, next.time);
          applyOutcome(
            resolveBoatVsCircle(
              next,
              item.x,
              item.z,
              item.radius,
              item.vx,
              item.vz,
              0.45,
              0,
              false,
              danger,
              recoveryTarget
            )
          );
        }
        break;
      }
      case 'timed_gate': {
        const gate = evaluateTimedGate(obs, next.time);
        applyOutcome(resolveBoatVsBox(next, gate.leftBox, danger, recoveryTarget));
        applyOutcome(resolveBoatVsBox(next, gate.rightBox, danger, recoveryTarget));
        break;
      }
      case 'bouncing_bumper': {
        const bumper = evaluateBouncingBumper(obs, next.time);
        applyOutcome(
          resolveBoatVsCircle(
            next,
            bumper.x,
            bumper.z,
            bumper.radius,
            bumper.vx,
            bumper.vz,
            1.35,
            obs.bounceSpeed,
            danger,
            danger,
            recoveryTarget
          )
        );
        break;
      }
      case 'mine': {
        const mine = evaluateMine(obs, next.time);
        applyOutcome(
          resolveBoatVsCircle(
            next,
            mine.x,
            mine.z,
            mine.radius,
            mine.vx,
            mine.vz,
            0.9,
            obs.knockbackSpeed,
            true,
            danger,
            recoveryTarget
          )
        );
        break;
      }
      case 'falling_rock': {
        const rock = evaluateFallingRock(obs, next.time);
        if (rock.isDangerous) {
          applyOutcome(
            resolveBoatVsCircle(
              next,
              rock.x,
              rock.z,
              rock.radius,
              0,
              0,
              0.85,
              8.5,
              true,
              danger,
              recoveryTarget
            )
          );
        }
        break;
      }
      case 'ramp':
      case 'current_zone':
      case 'whirlpool':
        break;
    }
  }

  return { raft: next, hitDamage, impactPoint };
}

export function resolveObstacleCollisions(
  raft: RaftState,
  obstacles: readonly ObstacleDef[],
  waterY: number
): RaftState {
  return resolveObstacleCollisionsDetailed(raft, obstacles, waterY).raft;
}
