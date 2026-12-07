import { PLAYER_PHYSICS, RAFT } from './constants.js';
import type { GameMapDef } from './maps.js';
import { computeObstacleForces, resolveObstacleCollisions } from './obstacles.js';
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

export function createInitialRaftState(): RaftState {
  return {
    x: 0,
    y: 0,
    z: 0,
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

export function createPlayerSpawnInSector(sectorIndex: number, sectorCount: number): PlayerSimState {
  const bounds = getSectorBounds(sectorIndex, sectorCount);
  const spawnRadius = RAFT.radius * 0.52;
  const localX = Math.cos(bounds.centerAngle) * spawnRadius;
  const localZ = Math.sin(bounds.centerAngle) * spawnRadius;
  const localFacing = normalizeAngle(bounds.centerAngle + Math.PI);

  return {
    localX,
    localZ,
    localFacing,
    moveSpeedNorm: 0,
    gas: PLAYER_PHYSICS.maxGas,
    isFarting: false,
    fartLockedOut: false
  };
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, maxStep: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxStep) return normalizeAngle(target);
  return normalizeAngle(current + Math.sign(diff) * maxStep);
}

export function clampPositionToSector(
  localX: number,
  localZ: number,
  sectorIndex: number,
  sectorCount: number
): { localX: number; localZ: number } {
  let x = localX;
  let z = localZ;

  if (sectorCount > 1) {
    const bounds = getSectorBounds(sectorIndex, sectorCount);
    const margin = RAFT.playerColliderRadius;

    const n0x = -Math.sin(bounds.startAngle);
    const n0z = Math.cos(bounds.startAngle);
    const n1x = Math.sin(bounds.endAngle);
    const n1z = -Math.cos(bounds.endAngle);

    for (let iter = 0; iter < 3; iter++) {
      const d0 = x * n0x + z * n0z;
      if (d0 < margin) {
        const push = margin - d0;
        x += n0x * push;
        z += n0z * push;
      }

      if (sectorCount > 2) {
        const d1 = x * n1x + z * n1z;
        if (d1 < margin) {
          const push = margin - d1;
          x += n1x * push;
          z += n1z * push;
        }
      }
    }
  }

  const dist = Math.hypot(x, z);
  if (dist > RAFT.playerMaxRadius) {
    const scale = RAFT.playerMaxRadius / dist;
    x *= scale;
    z *= scale;
  }

  return { localX: x, localZ: z };
}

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
  let localFacing = prev.localFacing;
  if (moveMag > 0.08) {
    const targetFacing = Math.atan2(moveZ, moveX);
    localFacing = lerpAngle(prev.localFacing, targetFacing, PLAYER_PHYSICS.turnSpeed * dt);
  }

  const rawX = prev.localX + moveX * PLAYER_PHYSICS.moveSpeed * dt;
  const rawZ = prev.localZ + moveZ * PLAYER_PHYSICS.moveSpeed * dt;
  const clamped = clampPositionToSector(rawX, rawZ, sectorIndex, sectorCount);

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
    localX: clamped.localX,
    localZ: clamped.localZ,
    localFacing,
    moveSpeedNorm: moveMag,
    gas,
    isFarting,
    fartLockedOut
  };
}

export function stepRaftPhysics(
  prev: RaftState,
  players: readonly RaftForceSample[],
  dt: number,
  mapDef?: GameMapDef
): RaftState {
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

  // Vertical ramp jump, waterfall airtime, and buoyancy bob
  const time = prev.time + dt;
  const bobOffset = Math.sin(time * 2.2) * 0.06 + Math.cos(x * 0.2 + z * 0.15 + time * 1.6) * 0.03;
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
    if (z > mapDef.startZ + 12) {
      z = mapDef.startZ + 12;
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
    time
  };

  if (mapDef) {
    const updatedSample = sampleRiverCorridors(next.x, next.z, mapDef.waypoints, mapDef.shortcutWaypoints);
    next = applyRiverBankContainment(next, updatedSample);
    next = resolveObstacleCollisions(next, mapDef.obstacles, updatedSample.waterY);
  }

  return next;
}
