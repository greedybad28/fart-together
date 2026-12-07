import { RAFT } from './constants.js';
import type { RaftState } from './protocol.js';

export interface RiverWaypoint {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  isCave?: boolean;
  isSlide?: boolean;
  isWaterfall?: boolean;
}

export interface RiverSample {
  waterY: number;
  centerX: number;
  centerZ: number;
  halfWidth: number;
  slopeForceX: number;
  slopeForceZ: number;
  progress: number;
  bankPushX: number;
  bankPushZ: number;
  bankNormalX: number;
  bankNormalZ: number;
  hitBank: boolean;
}

export function computePolylineLength(waypoints: readonly RiverWaypoint[]): number {
  let len = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    len += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return Math.max(1, len);
}

function closestOnCorridor(
  px: number,
  pz: number,
  waypoints: readonly RiverWaypoint[]
): {
  distToCenter: number;
  margin: number;
  waterY: number;
  centerX: number;
  centerZ: number;
  halfWidth: number;
  slopeForceX: number;
  slopeForceZ: number;
  progress: number;
} {
  let bestDistSq = Infinity;
  let bestT = 0;
  let bestSeg = 0;
  let bestCx = waypoints[0].x;
  let bestCz = waypoints[0].z;

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const segLen = Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].z - waypoints[i].z);
    segLengths.push(segLen);
    totalLen += segLen;
  }
  totalLen = Math.max(1, totalLen);

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / lenSq)) : 0;
    const cx = a.x + dx * t;
    const cz = a.z + dz * t;
    const dSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = t;
      bestSeg = i;
      bestCx = cx;
      bestCz = cz;
    }
  }

  const a = waypoints[bestSeg];
  const b = waypoints[bestSeg + 1];
  const waterY = a.y + (b.y - a.y) * bestT;
  const halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * bestT;
  const distToCenter = Math.sqrt(bestDistSq);

  let accumLen = 0;
  for (let i = 0; i < bestSeg; i++) accumLen += segLengths[i];
  accumLen += segLengths[bestSeg] * bestT;
  const progress = Math.max(0, Math.min(1, accumLen / totalLen));

  // Downhill slope acceleration when river drops in Y (waterfalls & elevated slides)
  const segHoriz = Math.max(0.5, segLengths[bestSeg]);
  const dy = b.y - a.y;
  let slopeForceX = 0;
  let slopeForceZ = 0;
  if (dy < -0.05) {
    const dirX = (b.x - a.x) / segHoriz;
    const dirZ = (b.z - a.z) / segHoriz;
    const steepness = Math.min(1.5, -dy / segHoriz);
    const mag = steepness * 260;
    slopeForceX = dirX * mag;
    slopeForceZ = dirZ * mag;
  }

  return {
    distToCenter,
    margin: halfWidth - distToCenter,
    waterY,
    centerX: bestCx,
    centerZ: bestCz,
    halfWidth,
    slopeForceX,
    slopeForceZ,
    progress
  };
}

export function sampleRiverCorridors(
  x: number,
  z: number,
  mainWaypoints: readonly RiverWaypoint[],
  shortcutWaypoints?: readonly RiverWaypoint[]
): RiverSample {
  const main = closestOnCorridor(x, z, mainWaypoints);
  let chosen = main;

  if (shortcutWaypoints && shortcutWaypoints.length >= 2) {
    const alt = closestOnCorridor(x, z, shortcutWaypoints);
    // Pick shortcut corridor if boat is inside it or closer to its navigable interior
    if (alt.margin > main.margin) {
      chosen = { ...alt, progress: main.progress };
    }
  }

  const maxAllowedOffset = Math.max(0.5, chosen.halfWidth - RAFT.radius);
  let hitBank = false;
  let bankPushX = 0;
  let bankPushZ = 0;
  let bankNormalX = 0;
  let bankNormalZ = 0;

  if (chosen.distToCenter > maxAllowedOffset && chosen.distToCenter > 1e-4) {
    hitBank = true;
    const pen = chosen.distToCenter - maxAllowedOffset;
    bankNormalX = (chosen.centerX - x) / chosen.distToCenter;
    bankNormalZ = (chosen.centerZ - z) / chosen.distToCenter;
    bankPushX = bankNormalX * pen;
    bankPushZ = bankNormalZ * pen;
  }

  return {
    waterY: chosen.waterY,
    centerX: chosen.centerX,
    centerZ: chosen.centerZ,
    halfWidth: chosen.halfWidth,
    slopeForceX: chosen.slopeForceX,
    slopeForceZ: chosen.slopeForceZ,
    progress: chosen.progress,
    bankPushX,
    bankPushZ,
    bankNormalX,
    bankNormalZ,
    hitBank
  };
}

export function applyRiverBankContainment(raft: RaftState, sample: RiverSample): RaftState {
  if (!sample.hitBank) return raft;

  const x = raft.x + sample.bankPushX;
  const z = raft.z + sample.bankPushZ;
  let vx = raft.vx;
  let vz = raft.vz;

  const vn = vx * sample.bankNormalX + vz * sample.bankNormalZ;
  if (vn < 0) {
    const bounce = 1.32 * vn;
    vx -= bounce * sample.bankNormalX;
    vz -= bounce * sample.bankNormalZ;
  }

  return { ...raft, x, z, vx, vz };
}
