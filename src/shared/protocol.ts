import type { MapId } from './maps.js';

export type MatchPhase = 'waiting' | 'racing' | 'finished';

export interface InputState {
  /** Ring-local X movement intent in [-1, 1] */
  moveX: number;
  /** Ring-local Z movement intent in [-1, 1] */
  moveZ: number;
  /** Hold-to-fart trigger */
  fart: boolean;
}

export interface SequencedInput extends InputState {
  seq: number;
}

export interface RaftState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  omega: number;
  tiltX: number;
  tiltZ: number;
  time: number;
}

export interface PlayerSimState {
  /** Angular position along outer ring circumference (radians) */
  arcAngle: number;
  /** Subtle swim/aim deflection relative to inward radial direction */
  aimOffset: number;
  /** Derived ring-local grip coordinates (on outer circumference) */
  localX: number;
  localZ: number;
  /** Derived thrust/inward-facing angle in ring-local XZ */
  localFacing: number;
  moveSpeedNorm: number;
  gas: number;
  isFarting: boolean;
  fartLockedOut: boolean;
}

export interface PlayerNetState {
  id: number;
  sessionId: string;
  name: string;
  color: string;
  species: string;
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
  fartLockedOut: boolean;
  lastProcessedInputSeq: number;
}

export type ClientMessage =
  | {
      type: 'join';
      name: string;
      sessionId: string;
    }
  | {
      type: 'input';
      seq: number;
      moveX: number;
      moveZ: number;
      fart: boolean;
    }
  | {
      type: 'select_map';
      mapId: MapId;
    }
  | {
      type: 'start_match';
    }
  | {
      type: 'restart_match';
    }
  | {
      type: 'new_match';
    }
  | {
      type: 'ping';
      clientTime: number;
    };

export type ErrorCode = 'ROOM_FULL' | 'INVALID_NAME' | 'ALREADY_JOINED' | 'BAD_MESSAGE' | 'MATCH_LOCKED';

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: number;
      hostPlayerId: number;
      sessionId: string;
      tickRate: number;
      maxPlayers: number;
      serverTime: number;
      phase: MatchPhase;
      mapId: MapId;
      checkpointIndex: number;
      raceProgress: number;
      sectorCount: number;
      player: PlayerNetState;
      raft: RaftState;
    }
  | {
      type: 'snapshot';
      tick: number;
      serverTime: number;
      actualTickRate: number;
      hostPlayerId: number;
      phase: MatchPhase;
      mapId: MapId;
      checkpointIndex: number;
      raceProgress: number;
      matchElapsedMs: number;
      finishTimeMs: number | null;
      sectorCount: number;
      raft: RaftState;
      players: PlayerNetState[];
    }
  | {
      type: 'pong';
      clientTime: number;
      serverTime: number;
    }
  | {
      type: 'player_left';
      playerId: number;
    }
  | {
      type: 'error';
      code: ErrorCode;
      message: string;
    };

export const EMPTY_INPUT: InputState = {
  moveX: 0,
  moveZ: 0,
  fart: false
};

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 16);
}

export function sanitizeSessionId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
}

function clampAxis(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-1, Math.min(1, v));
}

const VALID_MAP_IDS: ReadonlySet<string> = new Set(['cliffhanger']);

export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof data !== 'object' || data === null) return null;
  const msg = data as Record<string, unknown>;

  if (msg.type === 'join') {
    if (typeof msg.name !== 'string') return null;
    const sessionId = typeof msg.sessionId === 'string' ? sanitizeSessionId(msg.sessionId) : '';
    return { type: 'join', name: msg.name, sessionId };
  }

  if (msg.type === 'input') {
    if (
      typeof msg.seq !== 'number' ||
      !Number.isInteger(msg.seq) ||
      msg.seq < 0 ||
      typeof msg.moveX !== 'number' ||
      typeof msg.moveZ !== 'number' ||
      typeof msg.fart !== 'boolean'
    ) {
      return null;
    }
    return {
      type: 'input',
      seq: msg.seq,
      moveX: clampAxis(msg.moveX),
      moveZ: clampAxis(msg.moveZ),
      fart: msg.fart
    };
  }

  if (msg.type === 'select_map') {
    if (typeof msg.mapId !== 'string' || !VALID_MAP_IDS.has(msg.mapId)) return null;
    return { type: 'select_map', mapId: msg.mapId as MapId };
  }

  if (msg.type === 'start_match') {
    return { type: 'start_match' };
  }

  if (msg.type === 'restart_match') {
    return { type: 'restart_match' };
  }

  if (msg.type === 'new_match') {
    return { type: 'new_match' };
  }

  if (msg.type === 'ping') {
    if (typeof msg.clientTime !== 'number' || !Number.isFinite(msg.clientTime)) {
      return null;
    }
    return { type: 'ping', clientTime: msg.clientTime };
  }

  return null;
}

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const data = JSON.parse(raw) as ServerMessage;
    if (!data || typeof data.type !== 'string') return null;
    return data;
  } catch {
    return null;
  }
}
