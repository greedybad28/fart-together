import { AccessoryId, AnimalSpecies, INTERPOLATION_DELAY_MS } from '../shared/constants.js';
import type { PlayerNetState, RaftState } from '../shared/protocol.js';
import { createInitialRaftState, normalizeAngle } from '../shared/simulation.js';

export interface RenderablePlayer {
  id: number;
  name: string;
  color: string;
  species: AnimalSpecies;
  accessory: AccessoryId;
  spectating: boolean;
  sectorIndex: number;
  sectorCount: number;
  connected: boolean;
  arcAngle: number;
  aimOffset: number;
  localX: number;
  localZ: number;
  localFacing: number;
  moveSpeedNorm: number;
  gas: number;
  isFarting: boolean;
  isLocal: boolean;
}

interface WorldSnapshotSample {
  serverTime: number;
  raft: RaftState;
  players: Map<number, PlayerNetState>;
}

const MAX_SNAPSHOT_HISTORY = 24;
const MAX_EXTRAPOLATION_MS = 100;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngleShortest(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return normalizeAngle(a + diff * t);
}

export class RemoteInterpolator {
  private readonly samples: WorldSnapshotSample[] = [];
  private clockOffsetMs: number | null = null;

  pushSnapshot(
    serverTime: number,
    raft: RaftState,
    players: PlayerNetState[],
    localPlayerId: number | null
  ): void {
    const localNow = performance.now();
    const measuredOffset = serverTime - localNow;

    if (this.clockOffsetMs === null) {
      this.clockOffsetMs = measuredOffset;
    } else {
      const diff = measuredOffset - this.clockOffsetMs;
      if (Math.abs(diff) > 250) {
        this.clockOffsetMs = measuredOffset;
      } else {
        this.clockOffsetMs += diff * 0.1;
      }
    }

    const playerMap = new Map<number, PlayerNetState>();
    for (const p of players) {
      if (p.id !== localPlayerId && !p.spectating) {
        playerMap.set(p.id, p);
      }
    }

    let last: WorldSnapshotSample | undefined = this.samples[this.samples.length - 1];
    // Snap on checkpoint recovery or a map restart; interpolating would fly the raft
    // across a long stretch of canyon and briefly mislead the follow camera.
    if (last && (raft.respawnCount !== last.raft.respawnCount || raft.time + 0.1 < last.raft.time)) {
      this.samples.length = 0;
      last = undefined;
    }
    if (!last || serverTime > last.serverTime) {
      this.samples.push({ serverTime, raft, players: playerMap });
      if (this.samples.length > MAX_SNAPSHOT_HISTORY) {
        this.samples.shift();
      }
    }
  }

  clear(): void {
    this.samples.length = 0;
    this.clockOffsetMs = null;
  }

  sampleWorld(): { raft: RaftState; remotePlayers: RenderablePlayer[] } {
    if (this.clockOffsetMs === null || this.samples.length === 0) {
      return { raft: createInitialRaftState(), remotePlayers: [] };
    }

    const renderTime = performance.now() + this.clockOffsetMs - INTERPOLATION_DELAY_MS;

    while (this.samples.length >= 2 && this.samples[1].serverTime <= renderTime) {
      this.samples.shift();
    }

    if (this.samples.length === 1) {
      const only = this.samples[0];
      return {
        raft: only.raft,
        remotePlayers: Array.from(only.players.values(), (p) => ({ ...p, isLocal: false }))
      };
    }

    const older = this.samples[0];
    const newer = this.samples[1];

    if (renderTime <= older.serverTime) {
      return {
        raft: older.raft,
        remotePlayers: Array.from(older.players.values(), (p) => ({ ...p, isLocal: false }))
      };
    }

    if (renderTime <= newer.serverTime) {
      const span = newer.serverTime - older.serverTime;
      const t = Math.max(0, Math.min(1, span > 0 ? (renderTime - older.serverTime) / span : 1));

      const raft: RaftState = {
        x: lerp(older.raft.x, newer.raft.x, t),
        y: lerp(older.raft.y, newer.raft.y, t),
        z: lerp(older.raft.z, newer.raft.z, t),
        vx: lerp(older.raft.vx, newer.raft.vx, t),
        vy: lerp(older.raft.vy, newer.raft.vy, t),
        vz: lerp(older.raft.vz, newer.raft.vz, t),
        angle: lerpAngleShortest(older.raft.angle, newer.raft.angle, t),
        omega: lerp(older.raft.omega, newer.raft.omega, t),
        tiltX: lerp(older.raft.tiltX, newer.raft.tiltX, t),
        tiltZ: lerp(older.raft.tiltZ, newer.raft.tiltZ, t),
        time: lerp(older.raft.time, newer.raft.time, t),
        falling: newer.raft.falling,
        fallStartY: newer.raft.fallStartY,
        respawnCount: newer.raft.respawnCount
      };

      const remotePlayers: RenderablePlayer[] = [];
      for (const b of newer.players.values()) {
        const a = older.players.get(b.id);
        if (!a) {
          remotePlayers.push({ ...b, isLocal: false });
          continue;
        }
        remotePlayers.push({
          id: b.id,
          name: b.name,
          color: b.color,
          species: b.species,
          accessory: b.accessory,
          spectating: b.spectating,
          sectorIndex: b.sectorIndex,
          sectorCount: b.sectorCount,
          connected: b.connected,
          arcAngle: lerpAngleShortest(a.arcAngle, b.arcAngle, t),
          aimOffset: lerp(a.aimOffset, b.aimOffset, t),
          localX: lerp(a.localX, b.localX, t),
          localZ: lerp(a.localZ, b.localZ, t),
          localFacing: lerpAngleShortest(a.localFacing, b.localFacing, t),
          moveSpeedNorm: lerp(a.moveSpeedNorm, b.moveSpeedNorm, t),
          gas: lerp(a.gas, b.gas, t),
          isFarting: a.isFarting || b.isFarting,
          isLocal: false
        });
      }

      return { raft, remotePlayers };
    }

    const latest = this.samples[this.samples.length - 1];
    const extrapSec = Math.min(MAX_EXTRAPOLATION_MS, renderTime - latest.serverTime) / 1000;
    const raft: RaftState = {
      ...latest.raft,
      x: latest.raft.x + latest.raft.vx * extrapSec,
      z: latest.raft.z + latest.raft.vz * extrapSec,
      angle: normalizeAngle(latest.raft.angle + latest.raft.omega * extrapSec)
    };

    return {
      raft,
      remotePlayers: Array.from(latest.players.values(), (p) => ({ ...p, isLocal: false }))
    };
  }
}
