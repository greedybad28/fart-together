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

// The exposed deck is a continuous, triangulated ribbon. The game renderer and
// the authoritative/predicted physics both use these exact edge vertices.
export interface RiverDeckVertex { x: number; y: number; z: number; }
export type RiverDeckTriangle = readonly [RiverDeckVertex, RiverDeckVertex, RiverDeckVertex];
export interface OpenRiverDeck {
  left: readonly RiverDeckVertex[];
  right: readonly RiverDeckVertex[];
  triangles: readonly RiverDeckTriangle[];
}
const openDeckCache = new WeakMap<readonly RiverWaypoint[], OpenRiverDeck>();

export function getOpenRiverDeck(waypoints: readonly RiverWaypoint[]): OpenRiverDeck {
  const cached = openDeckCache.get(waypoints);
  if (cached) return cached;
  const left: RiverDeckVertex[] = [], right: RiverDeckVertex[] = [];
  const triangles: RiverDeckTriangle[] = [];
  for (let i = 0; i < waypoints.length; i++) {
    const p = waypoints[i], a = waypoints[Math.max(0, i - 1)], b = waypoints[Math.min(waypoints.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.max(0.001, Math.hypot(dx, dz));
    const rx = -dz / length * p.halfWidth, rz = dx / length * p.halfWidth;
    left.push({ x: p.x - rx, y: p.y, z: p.z - rz });
    right.push({ x: p.x + rx, y: p.y, z: p.z + rz });
  }
  for (let i = 0; i < waypoints.length - 1; i++) {
    triangles.push([left[i], right[i], right[i + 1]], [left[i], right[i + 1], left[i + 1]]);
  }
  const deck = { left, right, triangles };
  openDeckCache.set(waypoints, deck);
  return deck;
}

function crossXZ(a: Pick<RiverDeckVertex, 'x' | 'z'>, b: Pick<RiverDeckVertex, 'x' | 'z'>, p: Pick<RiverDeckVertex, 'x' | 'z'>): number {
  return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
}

/** Includes the visible edge itself. Falling begins only outside the rendered surface. */
export function isOnOpenRiverDeck(x: number, z: number, waypoints: readonly RiverWaypoint[]): boolean {
  const point = { x, z };
  for (const [a, b, c] of getOpenRiverDeck(waypoints).triangles) {
    if (z < Math.min(a.z, b.z, c.z) - 0.00001 || z > Math.max(a.z, b.z, c.z) + 0.00001 ||
        x < Math.min(a.x, b.x, c.x) - 0.00001 || x > Math.max(a.x, b.x, c.x) + 0.00001) continue;
    const sign = Math.sign(crossXZ(a, b, c));
    if (sign && crossXZ(a, b, point) * sign >= -0.00001 &&
        crossXZ(b, c, point) * sign >= -0.00001 &&
        crossXZ(c, a, point) * sign >= -0.00001) return true;
  }
  return false;
}

/** Clip a flat decal to the real water ribbon, preserving the deck's slope at each vertex. */
export function clipOpenRiverDeck(
  waypoints: readonly RiverWaypoint[],
  polygon: readonly Pick<RiverDeckVertex, 'x' | 'z'>[]
): RiverDeckTriangle[] {
  if (polygon.length < 3) return [];
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    area += a.x * b.z - a.z * b.x;
  }
  const sign = Math.sign(area);
  if (!sign) return [];
  const result: RiverDeckTriangle[] = [];
  for (const triangle of getOpenRiverDeck(waypoints).triangles) {
    let vertices: RiverDeckVertex[] = [...triangle];
    for (let i = 0; i < polygon.length && vertices.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const next: RiverDeckVertex[] = [];
      for (let j = 0; j < vertices.length; j++) {
        const p = vertices[j], q = vertices[(j + 1) % vertices.length];
        const dp = crossXZ(a, b, p) * sign, dq = crossXZ(a, b, q) * sign;
        const pInside = dp >= -0.0000001, qInside = dq >= -0.0000001;
        if (pInside) next.push(p);
        if (pInside !== qInside) {
          const t = Math.max(0, Math.min(1, dp / (dp - dq)));
          next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
        }
      }
      vertices = next;
    }
    for (let i = 1; i + 1 < vertices.length; i++) {
      if (Math.abs(crossXZ(vertices[0], vertices[i], vertices[i + 1])) > 1e-8) result.push([vertices[0], vertices[i], vertices[i + 1]]);
    }
  }
  return result;
}
