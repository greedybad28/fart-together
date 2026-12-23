import { CLIFF_EDGE_SUPPORT_MARGIN, PLAYER_PHYSICS, RAFT } from './constants.js';
import type { GameMapDef } from './maps.js';
import {
  CollisionOutcome,
  computeObstacleForces,
  resolveObstacleCollisionsDetailed
} from './obstacles.js';
import type { InputState, PlayerSimState, RaftState } from './protocol.js';
import { applyRiverBankContainment, sampleRiverCorridors } from './river.js';

export interface SectorBounds {
  index: number;
  count: number;
  startAngle: number;
  endAngle: number;
  centerAngle: number;
  spanRadians: number;
  spanDegrees: number;
}

export interface RaftForceSample {
  localX: number;
  localZ: number;
  localFacing: number;
  isFarting: boolean;
}

export function getSectorBounds(sectorIndex: number, sectorCount: number): SectorBounds {
  const safeCount = Math.max(1, sectorCount);
  const safeIndex = ((sectorIndex % safeCount) + safeCount) % safeCount;
  const spanRadians = (Math.PI * 2) / safeCount;
  const startAngle = safeIndex * spanRadians;
  const endAngle = startAngle + spanRadians;
  return {
    index: safeIndex,
    count: safeCount,
    startAngle,
    endAngle,
    centerAngle: startAngle + spanRadians * 0.5,
    spanRadians,
    spanDegrees: 360 / safeCount
  };
}

export function raftLocalToWorld(
  localX: number,
  localZ: number,
  raftAngle: number
): { x: number; z: number } {
  const cos = Math.cos(raftAngle);
  const sin = Math.sin(raftAngle);
  return {
    x: localX * cos + localZ * sin,
    z: -localX * sin + localZ * cos
  };
}

export function worldToRaftLocal(
  worldX: number,
  worldZ: number,
  raftAngle: number
): { x: number; z: number } {
  const cos = Math.cos(raftAngle);
  const sin = Math.sin(raftAngle);
  return {
    x: worldX * cos - worldZ * sin,
    z: worldX * sin + worldZ * cos
  };
}

export function createInitialRaftState(mapDef?: GameMapDef): RaftState {
  const startZ = mapDef?.startZ ?? 0;
  const start = mapDef ? sampleRiverCorridors(mapDef.waypoints[0].x, startZ, mapDef.waypoints) : null;
  return {
    x: start?.centerX ?? 0,
    y: start?.waterY ?? 18,
    z: startZ,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    omega: 0,
    tiltX: 0,
    tiltZ: 0,
    time: 0
  };
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clampAngleToArc(
  arcAngle: number,
  sectorIndex: number,
  sectorCount: number
): number {
  if (sectorCount <= 1) {
    let wrapped = arcAngle % (Math.PI * 2);
    if (wrapped < 0) wrapped += Math.PI * 2;
    return wrapped;
  }

  const bounds = getSectorBounds(sectorIndex, sectorCount);
  const margin = Math.min(RAFT.playerArcMarginRad, bounds.spanRadians * 0.28);
  const maxOffset = Math.max(0.01, bounds.spanRadians * 0.5 - margin);
  const rel = normalizeAngle(arcAngle - bounds.centerAngle);
  const clampedRel = Math.max(-maxOffset, Math.min(maxOffset, rel));
  return bounds.centerAngle + clampedRel;
}

export function derivePerimeterPose(
  arcAngle: number,
  aimOffset: number
): { localX: number; localZ: number; localFacing: number } {
  return {
    localX: RAFT.gripRadius * Math.cos(arcAngle),
    localZ: RAFT.gripRadius * Math.sin(arcAngle),
    localFacing: normalizeAngle(arcAngle + Math.PI + aimOffset)
  };
}

export function createPlayerSpawnInSector(sectorIndex: number, sectorCount: number): PlayerSimState {
  const bounds = getSectorBounds(sectorIndex, sectorCount);
  const arcAngle = bounds.centerAngle;
  const pose = derivePerimeterPose(arcAngle, 0);

  return {
    arcAngle,
    aimOffset: 0,
    localX: pose.localX,
    localZ: pose.localZ,
    localFacing: pose.localFacing,
    moveSpeedNorm: 0,
    gas: PLAYER_PHYSICS.maxGas,
    isFarting: false,
    fartLockedOut: false
  };
}

export function clampPlayerToSectorArc(
  state: PlayerSimState,
  sectorIndex: number,
  sectorCount: number
): PlayerSimState {
  const arcAngle = clampAngleToArc(state.arcAngle, sectorIndex, sectorCount);
  const pose = derivePerimeterPose(arcAngle, state.aimOffset);
  return {
    ...state,
    arcAngle,
    localX: pose.localX,
    localZ: pose.localZ,
    localFacing: pose.localFacing
  };
}

function approach(current: number, target: number, maxStep: number): number {
  if (current < target) return Math.min(current + maxStep, target);
  if (current > target) return Math.max(current - maxStep, target);
  return target;
}

/**
 * Restricted perimeter movement: players hang onto the outer circumference of the floating ring
 * and can only slide and angle their kick/aim along their assigned angular arc.
 */
export function stepPlayerInSector(
  prev: PlayerSimState,
  input: InputState,
  sectorIndex: number,
  sectorCount: number,
  dt: number
): PlayerSimState {
  let moveX = input.moveX;
  let moveZ = input.moveZ;
  const mag = Math.hypot(moveX, moveZ);
  if (mag > 1) {
    moveX /= mag;
    moveZ /= mag;
  }

  const moveMag = Math.min(1, mag);

  // Project joystick intent onto the ring perimeter tangent at current arcAngle
  const tangentX = -Math.sin(prev.arcAngle);
  const tangentZ = Math.cos(prev.arcAngle);
  const tangentDot = moveX * tangentX + moveZ * tangentZ;

  const rawArc = prev.arcAngle + tangentDot * PLAYER_PHYSICS.arcMoveSpeed * dt;
  const arcAngle = clampAngleToArc(rawArc, sectorIndex, sectorCount);

  const targetAim = moveMag > 0.08 ? -tangentDot * PLAYER_PHYSICS.aimMaxOffsetRad : 0;
  const aimOffset = approach(prev.aimOffset, targetAim, PLAYER_PHYSICS.aimTurnSpeed * dt);
  const pose = derivePerimeterPose(arcAngle, aimOffset);

  let gas = prev.gas;
  let fartLockedOut = prev.fartLockedOut;
  if (!input.fart) {
    fartLockedOut = false;
  }

  let isFarting = false;
  if (input.fart && !fartLockedOut && gas > 0) {
    const canFart = prev.isFarting || gas >= PLAYER_PHYSICS.fartMinGasToStart;
    if (canFart) {
      isFarting = true;
      gas = Math.max(0, gas - PLAYER_PHYSICS.fartCostPerSecond * dt);
      if (gas <= 0) {
        fartLockedOut = true;
      }
    }
  }

  if (!isFarting) {
    gas = Math.min(PLAYER_PHYSICS.maxGas, gas + PLAYER_PHYSICS.gasRegenIdle * dt);
  }

  return {
    arcAngle,
    aimOffset,
    localX: pose.localX,
    localZ: pose.localZ,
    localFacing: pose.localFacing,
    moveSpeedNorm: Math.min(1, Math.abs(tangentDot) + (moveMag > 0.1 ? 0.25 : 0)),
    gas,
    isFarting,
    fartLockedOut
  };
}

export function stepRaftPhysicsDetailed(
  prev: RaftState,
  players: readonly RaftForceSample[],
  dt: number,
  mapDef?: GameMapDef
): CollisionOutcome {
  // A raft that passes over an exposed edge is airborne: ignore thrust and river
  // containment until it drops far enough for the authoritative server to respawn it.
  if (mapDef?.edgeBehavior === 'fall' && prev.falling) {
    const vy = prev.vy - RAFT.gravityY * dt;
    const y = prev.y + vy * dt;
    const fallStartY = prev.fallStartY ?? prev.y;
    const raft = { ...prev, x: prev.x + prev.vx * dt, y, z: prev.z + prev.vz * dt,
      vy, fallStartY, angle: normalizeAngle(prev.angle + prev.omega * dt),
      tiltX: Math.max(-0.6, prev.tiltX - dt * 0.7), tiltZ: Math.min(0.8, prev.tiltZ + dt * 0.8), time: prev.time + dt };
    return { raft, hitDamage: false, hitObstacleId: null, impactPoint: null, fellOff: y <= fallStartY - 8 };
  }
  let totalForceX = 0;
  let totalForceZ = 0;
  let totalTorqueY = 0;

  for (const player of players) {
    if (!player.isFarting) continue;

    const offset = raftLocalToWorld(player.localX, player.localZ, prev.angle);
    const localDirX = Math.cos(player.localFacing);
    const localDirZ = Math.sin(player.localFacing);
    const worldDir = raftLocalToWorld(localDirX, localDirZ, prev.angle);

    const fx = worldDir.x * PLAYER_PHYSICS.fartThrustForce;
    const fz = worldDir.z * PLAYER_PHYSICS.fartThrustForce;

    totalForceX += fx;
    totalForceZ += fz;
    totalTorqueY += offset.z * fx - offset.x * fz;
  }

  const riverSample = mapDef
    ? sampleRiverCorridors(prev.x, prev.z, mapDef.waypoints, mapDef.shortcutWaypoints)
    : null;

  const waterY = riverSample ? riverSample.waterY : 0;
  if (riverSample) {
    totalForceX += riverSample.slopeForceX;
    totalForceZ += riverSample.slopeForceZ;
  }

  const env = mapDef ? computeObstacleForces(prev, mapDef.obstacles, waterY) : null;
  if (env) {
    totalForceX += env.forceX;
    totalForceZ += env.forceZ;
    totalTorqueY += env.torqueY;
  }

  const dragMult = mapDef?.waterDragMultiplier ?? 1;
  const angularDragMult = mapDef?.angularDragMultiplier ?? 1;

  const speed = Math.hypot(prev.vx, prev.vz);
  const dragX = -(RAFT.waterLinearDrag + RAFT.waterQuadDrag * speed) * dragMult * prev.vx;
  const dragZ = -(RAFT.waterLinearDrag + RAFT.waterQuadDrag * speed) * dragMult * prev.vz;

  const ax = (totalForceX + dragX) / RAFT.mass;
  const az = (totalForceZ + dragZ) / RAFT.mass;

  let vx = prev.vx + ax * dt + (env?.rampBoostX ?? 0);
  let vz = prev.vz + az * dt + (env?.rampBoostZ ?? 0);

  let x = prev.x + vx * dt;
  let z = prev.z + vz * dt;

  const time = prev.time + dt;
  const bobOffset = Math.sin(time * 2.4) * 0.055 + Math.cos(x * 0.2 + z * 0.15 + time * 1.8) * 0.025;
  const targetSurfaceY = waterY + (env?.rampHeightOffset ?? 0) + bobOffset;

  let vy = prev.vy - RAFT.gravityY * dt;
  let y = prev.y + vy * dt;

  if (env && env.rampLaunchVy > 0) {
    vy = env.rampLaunchVy;
    y = Math.max(y, targetSurfaceY + 0.05);
  } else if (y <= targetSurfaceY) {
    y = targetSurfaceY;
    vy = Math.max(0, (targetSurfaceY - prev.y) * 0.25);
  }

  if (mapDef) {
    if (z > mapDef.startZ + 14) {
      z = mapDef.startZ + 14;
      if (vz > 0) vz = -vz * 0.35;
    } else if (z < mapDef.finishZ - 14) {
      z = mapDef.finishZ - 14;
      if (vz < 0) vz = -vz * 0.35;
    }
  } else {
    const distFromOrigin = Math.hypot(x, z);
    if (distFromOrigin > RAFT.arenaLimit) {
      const nx = x / distFromOrigin;
      const nz = z / distFromOrigin;
      x = nx * RAFT.arenaLimit;
      z = nz * RAFT.arenaLimit;
      const radialVel = vx * nx + vz * nz;
      if (radialVel > 0) {
        vx -= 1.4 * radialVel * nx;
        vz -= 1.4 * radialVel * nz;
      }
    }
  }

  const angularDrag =
    -(RAFT.waterAngularDrag + RAFT.waterQuadAngularDrag * Math.abs(prev.omega)) *
    angularDragMult *
    prev.omega;
  const alpha = (totalTorqueY + angularDrag) / RAFT.inertia;

  const omega = prev.omega + alpha * dt;
  const angle = normalizeAngle(prev.angle + omega * dt);

  const localAccel = worldToRaftLocal(ax, az, angle);
  const rampPitch = env && env.rampHeightOffset > 0.05 ? 0.14 : 0;
  const targetTiltX = Math.max(-0.18, Math.min(0.18, localAccel.z * 0.008 + rampPitch));
  const targetTiltZ = Math.max(-0.12, Math.min(0.12, -localAccel.x * 0.008));
  const tiltLerp = Math.min(1, 7 * dt);
  const tiltX = prev.tiltX + (targetTiltX - prev.tiltX) * tiltLerp;
  const tiltZ = prev.tiltZ + (targetTiltZ - prev.tiltZ) * tiltLerp;

  let next: RaftState = {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    angle,
    omega,
    tiltX,
    tiltZ,
    time,
    respawnCount: prev.respawnCount
  };

  if (mapDef) {
    const updatedSample = sampleRiverCorridors(next.x, next.z, mapDef.waypoints, mapDef.shortcutWaypoints);
    const outside = (raft: RaftState, sample: ReturnType<typeof sampleRiverCorridors>) =>
      Math.hypot(raft.x - sample.centerX, raft.z - sample.centerZ) > sample.halfWidth - CLIFF_EDGE_SUPPORT_MARGIN;
    const beginFall = (raft: RaftState): CollisionOutcome => ({
      raft: { ...raft, falling: true, fallStartY: raft.y, vy: Math.min(raft.vy, -1) },
      hitDamage: false, hitObstacleId: null, impactPoint: null
    });
    if (mapDef.edgeBehavior === 'fall') {
      if (outside(next, updatedSample)) return beginFall(next);
    } else next = applyRiverBankContainment(next, updatedSample);
    const obstacleOutcome = resolveObstacleCollisionsDetailed(
      next,
      mapDef.obstacles,
      updatedSample.waterY,
      { x: updatedSample.centerX, z: updatedSample.centerZ },
      players
    );
    const postSample = sampleRiverCorridors(
      obstacleOutcome.raft.x,
      obstacleOutcome.raft.z,
      mapDef.waypoints,
      mapDef.shortcutWaypoints
    );
    if (mapDef.edgeBehavior === 'fall') {
      // One edge fall is one life lost, even when a bumper knocked the raft off.
      return outside(obstacleOutcome.raft, postSample) ? beginFall(obstacleOutcome.raft) : obstacleOutcome;
    }
    return {
      ...obstacleOutcome,
      raft: applyRiverBankContainment(obstacleOutcome.raft, postSample)
    };
  }

  return { raft: next, hitDamage: false, hitObstacleId: null, impactPoint: null };
}

export function stepRaftPhysics(
  prev: RaftState,
  players: readonly RaftForceSample[],
  dt: number,
  mapDef?: GameMapDef
): RaftState {
  return stepRaftPhysicsDetailed(prev, players, dt, mapDef).raft;
}
