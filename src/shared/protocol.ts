import {
  AccessoryId,
  AnimalSpecies,
  BUOY_SKINS,
  BuoySkinId,
  PLAYER_COLOR_PALETTE
} from './constants.js';
import { GAME_MAPS, type MapId } from './maps.js';

export type MatchPhase = 'lobby' | 'countdown' | 'racing' | 'gameover';
export type RaceResult = 'won' | 'lost' | null;

export interface LobbySettings {
  livesMax: number;
  damageEnabled: boolean;
}

export interface PlayerCustomization {
  name: string;
  species: AnimalSpecies;
  color: string;
  accessory: AccessoryId;
}

export interface InputState {
  moveX: number;
  moveZ: number;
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
  falling?: boolean;
  fallStartY?: number;
  respawnCount?: number;
}

export interface PlayerSimState {
  arcAngle: number;
  aimOffset: number;
  localX: number;
  localZ: number;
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
  species: AnimalSpecies;
  accessory: AccessoryId;
  ready: boolean;
  spectating: boolean;
  pingMs: number;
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
  collisionCount: number;
  totalFartMs: number;
}

export const CHAT_MAX_CHARS = 180;
export const CHAT_HISTORY_LIMIT = 50;

export interface RoomChatMessage {
  id: number;
  senderId: number;
  senderName: string;
  senderColor: string;
  text: string;
  sentAt: number;
}

export interface LobbySummary {
  code: string;
  name: string;
  playerCount: number;
  maxPlayers: number;
  phase: MatchPhase;
  buoySkin: BuoySkinId;
  hostName: string;
  mapId: MapId;
}

export type ClientMessage =
  | {
      type: 'list_lobbies';
    }
  | {
      type: 'create_lobby';
      lobbyName?: string;
      sessionId: string;
      customization: PlayerCustomization;
    }
  | {
      type: 'join_lobby';
      roomCode: string;
      sessionId: string;
      customization: PlayerCustomization;
    }
  | {
      type: 'leave_lobby';
    }
  | {
      type: 'send_chat';
      text: string;
    }
  | {
      type: 'customize';
      customization: Partial<PlayerCustomization>;
    }
  | {
      type: 'set_ready';
      ready: boolean;
    }
  | {
      type: 'select_map';
      mapId: MapId;
    }
  | {
      type: 'select_skin';
      buoySkin: BuoySkinId;
    }
  | {
      type: 'update_lobby_name';
      name: string;
    }
  | {
      type: 'update_settings';
      settings: Partial<LobbySettings>;
    }
  | {
      type: 'transfer_host';
      targetPlayerId: number;
    }
  | {
      type: 'kick_player';
      targetPlayerId: number;
    }
  | {
      type: 'start_match';
    }
  | {
      type: 'restart_match';
    }
  | {
      type: 'return_to_lobby';
    }
  | {
      type: 'input';
      seq: number;
      moveX: number;
      moveZ: number;
      fart: boolean;
    }
  | {
      type: 'ping';
      clientTime: number;
      measuredPingMs?: number;
    };

export type ErrorCode =
  | 'ROOM_FULL'
  | 'ROOM_NOT_FOUND'
  | 'INVALID_NAME'
  | 'ALREADY_JOINED'
  | 'BAD_MESSAGE'
  | 'NOT_HOST'
  | 'NOT_READY'
  | 'NEED_MORE_PLAYERS'
  | 'KICKED'
  | 'INVALID_TARGET'
  | 'CHAT_RATE_LIMIT';

export type ServerMessage =
  | {
      type: 'lobbies_list';
      lobbies: LobbySummary[];
    }
  | {
      type: 'welcome';
      roomCode: string;
      lobbyName: string;
      playerId: number;
      hostPlayerId: number;
      sessionId: string;
      tickRate: number;
      maxPlayers: number;
      serverTime: number;
      phase: MatchPhase;
      mapId: MapId;
      buoySkin: BuoySkinId;
      settings: LobbySettings;
      lives: number;
      maxLives: number;
      countdownMs: number;
      checkpointIndex: number;
      raceProgress: number;
      distanceTravelled: number;
      sectorCount: number;
      player: PlayerNetState;
      raft: RaftState;
      chatHistory: RoomChatMessage[];
    }
  | {
      type: 'snapshot';
      tick: number;
      serverTime: number;
      actualTickRate: number;
      roomCode: string;
      lobbyName: string;
      hostPlayerId: number;
      phase: MatchPhase;
      raceResult: RaceResult;
      mapId: MapId;
      buoySkin: BuoySkinId;
      settings: LobbySettings;
      lives: number;
      maxLives: number;
      invulnerableMs: number;
      countdownMs: number;
      checkpointIndex: number;
      raceProgress: number;
      distanceTravelled: number;
      matchElapsedMs: number;
      finishTimeMs: number | null;
      sectorCount: number;
      raft: RaftState;
      players: PlayerNetState[];
    }
  | {
      type: 'room_chat';
      roomCode: string;
      message: RoomChatMessage;
    }
  | {
      type: 'notification';
      kind: 'host_changed' | 'life_lost' | 'player_joined' | 'player_left' | 'player_reconnected' | 'settings_changed';
      message: string;
    }
  | {
      type: 'left_lobby';
      reason: 'left' | 'kicked';
      message: string;
    }
  | {
      type: 'pong';
      clientTime: number;
      serverTime: number;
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

const VALID_SPECIES: ReadonlySet<string> = new Set([
  'pig',
  'duck',
  'frog',
  'fox',
  'bunny',
  'bear',
  'cat',
  'panda'
]);

const VALID_ACCESSORIES: ReadonlySet<string> = new Set([
  'none',
  'sunglasses',
  'snorkel',
  'bandana',
  'propeller'
]);

const VALID_SKINS: ReadonlySet<string> = new Set(BUOY_SKINS.map((s) => s.id));

const VALID_COLORS: ReadonlySet<string> = new Set(PLAYER_COLOR_PALETTE);

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // Keep Unicode, including emoji and Malayalam; strip control and bidi override
  // characters and collapse line breaks so a message can't impersonate a header.
  const clean = raw.replace(/[\x00-\x1F\x7F-\x9F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g, ' ').trim();
  return Array.from(clean).slice(0, CHAT_MAX_CHARS).join('');
}

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 16);
}

export function sanitizeLobbyName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 24);
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function sanitizeSessionId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
}

export function sanitizeCustomization(
  raw: unknown,
  fallback: PlayerCustomization
): PlayerCustomization {
  if (typeof raw !== 'object' || raw === null) return fallback;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? sanitizeNickname(obj.name) || fallback.name : fallback.name;
  const species =
    typeof obj.species === 'string' && VALID_SPECIES.has(obj.species)
      ? (obj.species as AnimalSpecies)
      : fallback.species;
  const color =
    typeof obj.color === 'string' && VALID_COLORS.has(obj.color) ? obj.color : fallback.color;
  const accessory =
    typeof obj.accessory === 'string' && VALID_ACCESSORIES.has(obj.accessory)
      ? (obj.accessory as AccessoryId)
      : fallback.accessory;
  return { name, species, color, accessory };
}

function clampAxis(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-1, Math.min(1, v));
}

export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof data !== 'object' || data === null) return null;
  const msg = data as Record<string, unknown>;

  if (msg.type === 'list_lobbies') {
    return { type: 'list_lobbies' };
  }

  if (msg.type === 'create_lobby') {
    const sessionId = typeof msg.sessionId === 'string' ? sanitizeSessionId(msg.sessionId) : '';
    const lobbyName = typeof msg.lobbyName === 'string' ? sanitizeLobbyName(msg.lobbyName) : undefined;
    const customization = sanitizeCustomization(msg.customization, {
      name: '',
      species: 'pig',
      color: PLAYER_COLOR_PALETTE[0],
      accessory: 'none'
    });
    return { type: 'create_lobby', lobbyName, sessionId, customization };
  }

  if (msg.type === 'join_lobby') {
    const roomCode = sanitizeRoomCode(msg.roomCode);
    if (!roomCode) return null;
    const sessionId = typeof msg.sessionId === 'string' ? sanitizeSessionId(msg.sessionId) : '';
    const customization = sanitizeCustomization(msg.customization, {
      name: '',
      species: 'duck',
      color: PLAYER_COLOR_PALETTE[1],
      accessory: 'none'
    });
    return { type: 'join_lobby', roomCode, sessionId, customization };
  }

  if (msg.type === 'send_chat') {
    const text = sanitizeChatText(msg.text);
    return text ? { type: 'send_chat', text } : null;
  }

  if (msg.type === 'leave_lobby') {
    return { type: 'leave_lobby' };
  }

  if (msg.type === 'customize') {
    if (typeof msg.customization !== 'object' || msg.customization === null) return null;
    const rawCust = msg.customization as Record<string, unknown>;
    const partial: Partial<PlayerCustomization> = {};
    if (typeof rawCust.name === 'string') partial.name = sanitizeNickname(rawCust.name);
    if (typeof rawCust.species === 'string' && VALID_SPECIES.has(rawCust.species)) {
      partial.species = rawCust.species as AnimalSpecies;
    }
    if (typeof rawCust.color === 'string' && VALID_COLORS.has(rawCust.color)) {
      partial.color = rawCust.color;
    }
    if (typeof rawCust.accessory === 'string' && VALID_ACCESSORIES.has(rawCust.accessory)) {
      partial.accessory = rawCust.accessory as AccessoryId;
    }
    return { type: 'customize', customization: partial };
  }

  if (msg.type === 'set_ready') {
    if (typeof msg.ready !== 'boolean') return null;
    return { type: 'set_ready', ready: msg.ready };
  }

  if (msg.type === 'select_map') {
    if (typeof msg.mapId !== 'string' || !GAME_MAPS.some((map) => map.id === msg.mapId)) return null;
    return { type: 'select_map', mapId: msg.mapId as MapId };
  }

  if (msg.type === 'select_skin') {
    if (typeof msg.buoySkin !== 'string' || !VALID_SKINS.has(msg.buoySkin)) return null;
    return { type: 'select_skin', buoySkin: msg.buoySkin as BuoySkinId };
  }

  if (msg.type === 'update_lobby_name') {
    if (typeof msg.name !== 'string') return null;
    return { type: 'update_lobby_name', name: sanitizeLobbyName(msg.name) };
  }

  if (msg.type === 'update_settings') {
    if (typeof msg.settings !== 'object' || msg.settings === null) return null;
    const s = msg.settings as Record<string, unknown>;
    const out: Partial<LobbySettings> = {};
    if (typeof s.livesMax === 'number' && Number.isInteger(s.livesMax)) {
      out.livesMax = Math.max(1, Math.min(5, s.livesMax));
    }
    if (typeof s.damageEnabled === 'boolean') {
      out.damageEnabled = s.damageEnabled;
    }
    return { type: 'update_settings', settings: out };
  }

  if (msg.type === 'transfer_host') {
    if (typeof msg.targetPlayerId !== 'number' || !Number.isInteger(msg.targetPlayerId)) return null;
    return { type: 'transfer_host', targetPlayerId: msg.targetPlayerId };
  }

  if (msg.type === 'kick_player') {
    if (typeof msg.targetPlayerId !== 'number' || !Number.isInteger(msg.targetPlayerId)) return null;
    return { type: 'kick_player', targetPlayerId: msg.targetPlayerId };
  }

  if (msg.type === 'start_match') return { type: 'start_match' };
  if (msg.type === 'restart_match') return { type: 'restart_match' };
  if (msg.type === 'return_to_lobby') return { type: 'return_to_lobby' };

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

  if (msg.type === 'ping') {
    if (typeof msg.clientTime !== 'number' || !Number.isFinite(msg.clientTime)) return null;
    return {
      type: 'ping',
      clientTime: msg.clientTime,
      measuredPingMs:
        typeof msg.measuredPingMs === 'number' && Number.isFinite(msg.measuredPingMs)
          ? Math.max(0, Math.min(9999, Math.round(msg.measuredPingMs)))
          : undefined
    };
  }

  return null;
}

function parseChatEntry(raw: unknown): RoomChatMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const text = sanitizeChatText(m.text);
  const name = sanitizeNickname(m.senderName);
  if (!Number.isSafeInteger(m.id) || !Number.isSafeInteger(m.senderId) ||
      typeof m.sentAt !== 'number' || !Number.isFinite(m.sentAt) ||
      typeof m.senderColor !== 'string' || !VALID_COLORS.has(m.senderColor) || !text || !name) return null;
  return { id: m.id as number, senderId: m.senderId as number, senderName: name,
    senderColor: m.senderColor, text, sentAt: m.sentAt };
}

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const data = JSON.parse(raw) as ServerMessage;
    if (!data || typeof data.type !== 'string') return null;
    if (data.type === 'room_chat') {
      const message = parseChatEntry(data.message);
      if (!message || typeof data.roomCode !== 'string') return null;
      return { type: 'room_chat', roomCode: data.roomCode, message };
    }
    if (data.type === 'welcome') {
      data.chatHistory = Array.isArray(data.chatHistory)
        ? data.chatHistory.slice(-CHAT_HISTORY_LIMIT).map(parseChatEntry).filter((m): m is RoomChatMessage => m !== null)
        : [];
    }
    return data;
  } catch {
    return null;
  }
}
