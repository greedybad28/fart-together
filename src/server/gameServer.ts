import { WebSocket, WebSocketServer } from 'ws';
import {
  AccessoryId,
  AnimalSpecies,
  BuoySkinId,
  COLLISION_INVULN_MS,
  COUNTDOWN_DURATION_MS,
  FIXED_DT,
  HOST_MIGRATION_GRACE_MS,
  MAX_PLAYERS,
  MIN_MATCH_PLAYERS,
  PLAYER_COLOR_PALETTE,
  PLAYER_THEMES,
  RAFT,
  SHARED_LIVES_DEFAULT,
  TICK_RATE
} from '../shared/constants.js';
import { DEFAULT_MAP_ID, GameMapDef, MapId, getMapById } from '../shared/maps.js';
import type { CollisionOutcome } from '../shared/obstacles.js';
import {
  CHAT_HISTORY_LIMIT,
  EMPTY_INPUT,
  InputState,
  LobbySettings,
  LobbySummary,
  MatchPhase,
  PlayerCustomization,
  PlayerNetState,
  PlayerSimState,
  RaceResult,
  RaftState,
  RoomChatMessage,
  SequencedInput,
  ServerMessage,
  parseClientMessage,
  sanitizeLobbyName,
  sanitizeRoomCode,
  sanitizeSessionId
} from '../shared/protocol.js';
import { sampleRiverCorridors } from '../shared/river.js';
import {
  clampPlayerToSectorArc,
  createInitialRaftState,
  createPlayerSpawnInSector,
  raftLocalToWorld,
  stepPlayerInSector,
  stepRaftPhysicsDetailed
} from '../shared/simulation.js';

interface PlayerSlot {
  id: number;
  joinSeq: number;
  connectedSeq: number;
  sessionId: string;
  ws: WebSocket | null;
  connected: boolean;
  spectating: boolean;
  ready: boolean;
  pingMs: number;
  name: string;
  color: string;
  species: AnimalSpecies;
  accessory: AccessoryId;
  sectorIndex: number;
  state: PlayerSimState;
  inputQueue: SequencedInput[];
  lastInput: InputState;
  lastInputReceivedAt: number;
  lastProcessedInputSeq: number;
  collisionCount: number;
  totalFartMs: number;
  chatTimes: number[];
}

interface LobbyRoom {
  code: string;
  name: string;
  hostPlayerId: number;
  hostGraceDeadlineMs: number | null;
  phase: MatchPhase;
  raceResult: RaceResult;
  mapId: MapId;
  buoySkin: BuoySkinId;
  settings: LobbySettings;
  lives: number;
  invulnerableMs: number;
  countdownMs: number;
  sectorCount: number;
  raft: RaftState;
  checkpointIndex: number;
  distanceTravelled: number;
  matchStartTimeMs: number;
  finishTimeMs: number | null;
  players: Map<number, PlayerSlot>;
  nextPlayerId: number;
  nextJoinSeq: number;
  nextConnectSeq: number;
  emptySinceMs: number | null;
  chatHistory: RoomChatMessage[];
  nextChatId: number;
}

interface SocketMeta {
  roomCode: string | null;
  playerId: number | null;
  isAlive: boolean;
}

export interface GameServerOptions {
  hostMigrationGraceMs?: number;
  minMatchPlayers?: number;
}

const MAX_BUFFERED_INPUTS = 30;
const STALE_INPUT_TIMEOUT_MS = 250;
const HEARTBEAT_INTERVAL_MS = 5000;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class GameServer {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, LobbyRoom>();
  private readonly sockets = new Map<WebSocket, SocketMeta>();
  private readonly hostGraceMs: number;
  private readonly minMatchPlayers: number;

  private tick = 0;
  private running = false;
  private loopTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private lastLoopNs = 0n;
  private accumulatorSec = 0;

  private tickWindowCount = 0;
  private tickWindowStartMs = Date.now();
  private measuredTickRate = TICK_RATE;

  constructor(wss: WebSocketServer, options?: GameServerOptions) {
    this.wss = wss;
    this.hostGraceMs = options?.hostMigrationGraceMs ?? HOST_MIGRATION_GRACE_MS;
    this.minMatchPlayers = options?.minMatchPlayers ?? MIN_MATCH_PLAYERS;
    this.wss.on('connection', (ws) => this.handleConnection(ws));
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastLoopNs = process.hrtime.bigint();
    this.accumulatorSec = 0;
    this.tickWindowStartMs = Date.now();
    this.tickWindowCount = 0;

    this.scheduleLoop();
    this.heartbeatTimer = setInterval(() => this.checkHeartbeats(), HEARTBEAT_INTERVAL_MS);
  }

  stop(): void {
    this.running = false;
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const ws of this.sockets.keys()) {
      try {
        ws.terminate();
      } catch {
        // Ignore shutdown errors
      }
    }
    this.rooms.clear();
    this.sockets.clear();
  }

  getTotalPlayerCount(): number {
    let total = 0;
    for (const room of this.rooms.values()) {
      for (const p of room.players.values()) {
        if (p.connected) total++;
      }
    }
    return total;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): LobbyRoom | undefined {
    return this.rooms.get(sanitizeRoomCode(code));
  }

  getTickRate(): number {
    return this.measuredTickRate;
  }

  getLobbiesSummary(): LobbySummary[] {
    const list: LobbySummary[] = [];
    for (const room of this.rooms.values()) {
      const connectedCount = this.countConnected(room);
      if (connectedCount === 0 && room.phase === 'lobby') continue;
      const host = room.players.get(room.hostPlayerId);
      list.push({
        code: room.code,
        name: room.name,
        playerCount: this.countActiveParticipants(room),
        maxPlayers: MAX_PLAYERS,
        phase: room.phase,
        buoySkin: room.buoySkin,
        hostName: host?.name ?? 'Party',
        mapId: room.mapId
      });
    }
    return list;
  }

  private countConnected(room: LobbyRoom): number {
    let count = 0;
    for (const p of room.players.values()) {
      if (p.connected) count++;
    }
    return count;
  }

  private countActiveParticipants(room: LobbyRoom): number {
    let count = 0;
    for (const p of room.players.values()) {
      if (!p.spectating) count++;
    }
    return count;
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  private scheduleLoop(): void {
    if (!this.running) return;
    this.loopTimer = setTimeout(() => {
      this.pumpSimulation();
      this.scheduleLoop();
    }, 4);
  }

  private pumpSimulation(): void {
    const nowNs = process.hrtime.bigint();
    const elapsedSec = Number(nowNs - this.lastLoopNs) / 1e9;
    this.lastLoopNs = nowNs;

    this.accumulatorSec += Math.min(elapsedSec, 0.1);

    let stepped = false;
    while (this.accumulatorSec >= FIXED_DT) {
      this.stepAllRooms();
      this.accumulatorSec -= FIXED_DT;
      stepped = true;
    }

    if (stepped) {
      for (const room of this.rooms.values()) {
        this.broadcastSnapshot(room);
      }
    }
  }

  private stepAllRooms(): void {
    this.tick += 1;
    this.tickWindowCount += 1;

    const nowMs = Date.now();
    const windowElapsedMs = nowMs - this.tickWindowStartMs;
    if (windowElapsedMs >= 1000) {
      this.measuredTickRate = Number(((this.tickWindowCount * 1000) / windowElapsedMs).toFixed(1));
      this.tickWindowCount = 0;
      this.tickWindowStartMs = nowMs;
    }

    for (const [code, room] of this.rooms.entries()) {
      this.processHostMigration(room, nowMs);

      if (this.countConnected(room) === 0) {
        if (room.emptySinceMs === null) {
          room.emptySinceMs = nowMs;
        } else if (nowMs - room.emptySinceMs > this.hostGraceMs + 10000) {
          this.rooms.delete(code);
        }
        continue;
      }
      room.emptySinceMs = null;

      if (room.phase === 'countdown') {
        room.countdownMs = Math.max(0, room.countdownMs - FIXED_DT * 1000);
        if (room.countdownMs <= 0) {
          room.phase = 'racing';
          room.matchStartTimeMs = nowMs;
          room.finishTimeMs = null;
        }
        continue;
      }

      if (room.phase === 'gameover') {
        continue;
      }

      // Active simulation in 'lobby' (preview sandbox) and 'racing'
      for (const player of room.players.values()) {
        if (player.spectating) continue;
        if (!player.connected) {
          // Temporary disconnect: remain attached to buoy arc with propulsion & movement disabled
          player.state = {
            ...player.state,
            moveSpeedNorm: 0,
            isFarting: false
          };
          continue;
        }

        let input: InputState;
        const queued = player.inputQueue.shift();
        if (queued) {
          input = { moveX: queued.moveX, moveZ: queued.moveZ, fart: queued.fart };
          player.lastInput = input;
          player.lastProcessedInputSeq = queued.seq;
        } else if (nowMs - player.lastInputReceivedAt <= STALE_INPUT_TIMEOUT_MS) {
          input = player.lastInput;
        } else {
          input = EMPTY_INPUT;
        }

        player.state = stepPlayerInSector(
          player.state,
          room.raft.falling ? EMPTY_INPUT : input,
          player.sectorIndex,
          room.sectorCount,
          FIXED_DT
        );

        if (room.phase === 'racing' && player.state.isFarting) {
          player.totalFartMs += FIXED_DT * 1000;
        }
      }

      const map = getMapById(room.mapId);
      const prevX = room.raft.x;
      const prevZ = room.raft.z;

      const participants = Array.from(room.players.values()).filter((p) => !p.spectating);
      const outcome = stepRaftPhysicsDetailed(
        room.raft,
        participants.map((p) => ({
          localX: p.state.localX,
          localZ: p.state.localZ,
          localFacing: p.state.localFacing,
          isFarting: p.state.isFarting
        })),
        FIXED_DT,
        map
      );
      room.raft = outcome.raft;

      if (outcome.fellOff) {
        if (room.phase === 'racing') this.handleCliffFall(room, map, nowMs);
        else room.raft = createInitialRaftState(map);
        continue;
      }

      if (room.phase === 'racing') {
        room.distanceTravelled += Math.hypot(room.raft.x - prevX, room.raft.z - prevZ);
        room.invulnerableMs = Math.max(0, room.invulnerableMs - FIXED_DT * 1000);
        if (room.invulnerableMs < 0.05) {
          room.invulnerableMs = 0;
        }

        if (room.raft.falling) continue;

        const triggeredGameOver = this.applyCentralizedObstacleDamage(room, outcome, nowMs);
        if (triggeredGameOver) {
          continue;
        }

        if (room.checkpointIndex < map.checkpoints.length) {
          const cp = map.checkpoints[room.checkpointIndex];
          const dist = Math.hypot(room.raft.x - cp.x, room.raft.z - cp.z);
          if (dist <= cp.radius + RAFT.radius * 0.4) {
            room.checkpointIndex += 1;
          }
        }

        const distToFinish = Math.hypot(room.raft.x - map.finishX, room.raft.z - map.finishZ);
        if (distToFinish <= map.finishRadius + RAFT.radius * 0.35 && room.raft.z <= map.finishZ + 3) {
          room.checkpointIndex = map.checkpoints.length;
          room.phase = 'gameover';
          room.raceResult = 'won';
          room.finishTimeMs = nowMs - room.matchStartTimeMs;
        }
      }
    }
  }

  /** Exposed cliff edges consume one shared life after the visible fall. */
  private handleCliffFall(room: LobbyRoom, map: GameMapDef, nowMs: number): void {
    room.lives = Math.max(0, room.lives - 1);
    room.invulnerableMs = COLLISION_INVULN_MS;
    this.broadcastNotification(room, 'life_lost', `Over the cliff! ${room.lives} ${room.lives === 1 ? 'life' : 'lives'} left`);
    if (room.lives === 0) {
      room.phase = 'gameover';
      room.raceResult = 'lost';
      room.finishTimeMs = nowMs - room.matchStartTimeMs;
      return;
    }
    const checkpoint = room.checkpointIndex > 0 ? map.checkpoints[room.checkpointIndex - 1] : undefined;
    const safe = createInitialRaftState(map);
    room.raft = { ...safe, ...(checkpoint ? { x: checkpoint.x, y: checkpoint.y, z: checkpoint.z } : {}),
      time: room.raft.time, respawnCount: (room.raft.respawnCount ?? 0) + 1 };
    for (const player of room.players.values()) {
      player.state.isFarting = false;
      player.lastInput = EMPTY_INPUT;
      player.inputQueue = [];
    }
    this.broadcastSnapshot(room);
  }

  /**
   * Centralized authoritative server handler for obstacle damage.
   * Deduces exactly 1 shared life per cooldown window, prevents duplicate/rapid drains,
   * and triggers team Game Over immediately when shared lives reach 0.
   */
  private applyCentralizedObstacleDamage(
    room: LobbyRoom,
    outcome: CollisionOutcome,
    nowMs: number
  ): boolean {
    if (!outcome.hitDamage || room.invulnerableMs > 0 || room.lives <= 0) {
      return false;
    }

    room.lives = Math.max(0, room.lives - 1);
    room.invulnerableMs = COLLISION_INVULN_MS;

    const culprit = this.attributeCollisionToPlayer(room, outcome.impactPoint);
    if (culprit) {
      culprit.collisionCount += 1;
    }

    const culpritLabel = culprit ? `${culprit.name} hit an obstacle!` : 'Obstacle hit!';
    this.broadcastNotification(
      room,
      'life_lost',
      `${culpritLabel} ${room.lives} ${room.lives === 1 ? 'life' : 'lives'} left`
    );

    if (room.lives <= 0) {
      room.phase = 'gameover';
      room.raceResult = 'lost';
      room.finishTimeMs = nowMs - room.matchStartTimeMs;
      return true;
    }

    return false;
  }

  private attributeCollisionToPlayer(
    room: LobbyRoom,
    impactPoint: { x: number; z: number } | null
  ): PlayerSlot | null {
    const candidates = Array.from(room.players.values()).filter(
      (p) => !p.spectating && p.connected
    );
    if (candidates.length === 0) return null;
    if (!impactPoint) return candidates[0];

    let best: PlayerSlot = candidates[0];
    let bestDistSq = Infinity;
    for (const p of candidates) {
      const worldOffset = raftLocalToWorld(p.state.localX, p.state.localZ, room.raft.angle);
      const px = room.raft.x + worldOffset.x;
      const pz = room.raft.z + worldOffset.z;
      const dSq = (px - impactPoint.x) ** 2 + (pz - impactPoint.z) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = p;
      }
    }
    return best;
  }

  private processHostMigration(room: LobbyRoom, nowMs: number): void {
    if (room.hostGraceDeadlineMs === null || nowMs < room.hostGraceDeadlineMs) return;

    const currentHost = room.players.get(room.hostPlayerId);
    if (currentHost && currentHost.connected) {
      room.hostGraceDeadlineMs = null;
      return;
    }

    const successor = this.findLongestConnectedPlayer(room, room.hostPlayerId);
    room.hostGraceDeadlineMs = null;
    if (!successor) return;

    room.hostPlayerId = successor.id;
    this.broadcastNotification(room, 'host_changed', `${successor.name} is now the party host!`);
  }

  private findLongestConnectedPlayer(room: LobbyRoom, excludeId: number): PlayerSlot | null {
    let best: PlayerSlot | null = null;
    for (const p of room.players.values()) {
      if (!p.connected || p.id === excludeId) continue;
      if (
        !best ||
        (best.spectating && !p.spectating) ||
        (best.spectating === p.spectating && p.connectedSeq < best.connectedSeq)
      ) {
        best = p;
      }
    }
    return best;
  }

  private recalculateLobbyArcs(room: LobbyRoom, respawnPlayers: boolean): void {
    const participants = Array.from(room.players.values())
      .filter((p) => !p.spectating)
      .sort((a, b) => a.joinSeq - b.joinSeq);
    room.sectorCount = Math.max(1, participants.length);

    participants.forEach((player, index) => {
      player.sectorIndex = index;
      if (respawnPlayers) {
        player.state = createPlayerSpawnInSector(index, room.sectorCount);
        player.inputQueue = [];
        player.lastInput = EMPTY_INPUT;
      } else {
        player.state = clampPlayerToSectorArc(player.state, index, room.sectorCount);
      }
    });
  }

  private handleConnection(ws: WebSocket): void {
    const meta: SocketMeta = { roomCode: null, playerId: null, isAlive: true };
    this.sockets.set(ws, meta);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      meta.isAlive = true;
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      const msg = parseClientMessage(text);
      if (!msg) {
        this.send(ws, { type: 'error', code: 'BAD_MESSAGE', message: 'Invalid message payload.' });
        return;
      }

      if (msg.type === 'ping') {
        if (meta.roomCode && meta.playerId !== null && msg.measuredPingMs !== undefined) {
          const p = this.rooms.get(meta.roomCode)?.players.get(meta.playerId);
          if (p) p.pingMs = msg.measuredPingMs;
        }
        this.send(ws, { type: 'pong', clientTime: msg.clientTime, serverTime: Date.now() });
        return;
      }

      if (msg.type === 'list_lobbies') {
        this.send(ws, { type: 'lobbies_list', lobbies: this.getLobbiesSummary() });
        return;
      }

      if (msg.type === 'create_lobby') {
        this.handleCreateLobby(ws, meta, msg.lobbyName, msg.sessionId, msg.customization);
        return;
      }

      if (msg.type === 'join_lobby') {
        this.handleJoinLobby(ws, meta, msg.roomCode, msg.sessionId, msg.customization);
        return;
      }

      if (!meta.roomCode || meta.playerId === null) {
        if (msg.type === 'send_chat') this.send(ws, { type: 'error', code: 'BAD_MESSAGE', message: 'Join a room before chatting.' });
        return;
      }
      const room = this.rooms.get(meta.roomCode);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player || player.ws !== ws || !player.connected) return;

      switch (msg.type) {
        case 'send_chat':
          this.handleRoomChat(room, player, ws, msg.text);
          break;
        case 'leave_lobby':
          this.removePlayerFromRoom(ws, meta, room, player, 'left');
          break;
        case 'customize':
          if (room.phase !== 'lobby') return;
          if (msg.customization.name !== undefined && msg.customization.name.length > 0) {
            player.name = msg.customization.name;
          }
          if (msg.customization.species) player.species = msg.customization.species;
          if (msg.customization.color) player.color = msg.customization.color;
          if (msg.customization.accessory) player.accessory = msg.customization.accessory;
          this.broadcastSnapshot(room);
          break;
        case 'set_ready':
          if (room.phase !== 'lobby' || player.spectating) return;
          player.ready = msg.ready;
          this.broadcastSnapshot(room);
          break;
        case 'select_map':
          if (!this.requireHost(room, player, ws)) return;
          if (room.phase !== 'lobby' || room.mapId === msg.mapId) return;
          room.mapId = msg.mapId;
          room.raft = createInitialRaftState(getMapById(room.mapId));
          room.checkpointIndex = 0;
          room.distanceTravelled = 0;
          for (const p of room.players.values()) p.ready = false;
          this.broadcastNotification(room, 'settings_changed', `Map selected: ${getMapById(room.mapId).name}. Ready up again!`);
          this.broadcastSnapshot(room);
          break;
        case 'select_skin':
          if (!this.requireHost(room, player, ws)) return;
          if (room.phase !== 'lobby' && room.phase !== 'gameover') return;
          room.buoySkin = msg.buoySkin;
          this.broadcastSnapshot(room);
          break;
        case 'update_lobby_name':
          if (!this.requireHost(room, player, ws)) return;
          if (msg.name.length > 0) room.name = msg.name;
          this.broadcastSnapshot(room);
          break;
        case 'update_settings':
          if (!this.requireHost(room, player, ws)) return;
          if (room.phase !== 'lobby') return;
          room.settings = { ...room.settings, ...msg.settings };
          room.lives = room.settings.livesMax;
          for (const p of room.players.values()) {
            p.ready = false;
          }
          this.broadcastNotification(
            room,
            'settings_changed',
            'Lobby rules updated — players must ready up again.'
          );
          this.broadcastSnapshot(room);
          break;
        case 'transfer_host':
          this.handleTransferHost(room, player, ws, msg.targetPlayerId);
          break;
        case 'kick_player':
          this.handleKickPlayer(room, player, ws, msg.targetPlayerId);
          break;
        case 'start_match':
          this.handleStartMatch(room, player, ws);
          break;
        case 'restart_match':
          if (!this.requireHost(room, player, ws)) return;
          this.beginRaceCountdown(room, false);
          break;
        case 'return_to_lobby':
          if (!this.requireHost(room, player, ws)) return;
          this.handleReturnToLobby(room);
          break;
        case 'input':
          if (player.spectating) return;
          if (msg.seq <= player.lastProcessedInputSeq) return;
          if (
            player.inputQueue.length > 0 &&
            msg.seq <= player.inputQueue[player.inputQueue.length - 1].seq
          ) {
            return;
          }
          if (player.inputQueue.length >= MAX_BUFFERED_INPUTS) {
            player.inputQueue.shift();
          }
          player.inputQueue.push({
            seq: msg.seq,
            moveX: msg.moveX,
            moveZ: msg.moveZ,
            fart: msg.fart
          });
          player.lastInputReceivedAt = Date.now();
          break;
      }
    });

    ws.on('close', () => this.handleDisconnect(ws));
    ws.on('error', () => this.handleDisconnect(ws));
  }

  private requireHost(room: LobbyRoom, actor: PlayerSlot, ws: WebSocket): boolean {
    if (room.hostPlayerId !== actor.id) {
      this.send(ws, {
        type: 'error',
        code: 'NOT_HOST',
        message: 'Only the party host can perform this action.'
      });
      return false;
    }
    return true;
  }

  private handleCreateLobby(
    ws: WebSocket,
    meta: SocketMeta,
    rawLobbyName: string | undefined,
    rawSessionId: string,
    cust: PlayerCustomization
  ): void {
    if (meta.roomCode && meta.playerId !== null) {
      const prevRoom = this.rooms.get(meta.roomCode);
      const prevPlayer = prevRoom?.players.get(meta.playerId);
      if (prevRoom && prevPlayer) {
        this.removePlayerFromRoom(ws, meta, prevRoom, prevPlayer, 'left');
      }
    }

    const code = this.generateUniqueRoomCode();
    const cleanCreatorName = cust.name || 'Host';
    const roomName = sanitizeLobbyName(rawLobbyName) || `${cleanCreatorName}'s Party`;

    const room: LobbyRoom = {
      code,
      name: roomName,
      hostPlayerId: 1,
      hostGraceDeadlineMs: null,
      phase: 'lobby',
      raceResult: null,
      mapId: DEFAULT_MAP_ID,
      buoySkin: 'classic',
      settings: { livesMax: SHARED_LIVES_DEFAULT, damageEnabled: true },
      lives: SHARED_LIVES_DEFAULT,
      invulnerableMs: 0,
      countdownMs: 0,
      sectorCount: 1,
      raft: createInitialRaftState(),
      checkpointIndex: 0,
      distanceTravelled: 0,
      matchStartTimeMs: 0,
      finishTimeMs: null,
      players: new Map(),
      nextPlayerId: 1,
      nextJoinSeq: 1,
      nextConnectSeq: 1,
      emptySinceMs: null,
      chatHistory: [],
      nextChatId: 1
    };

    this.rooms.set(code, room);
    this.addNewPlayerToRoom(ws, meta, room, rawSessionId, { ...cust, name: cleanCreatorName }, false);
  }

  private handleJoinLobby(
    ws: WebSocket,
    meta: SocketMeta,
    rawRoomCode: string,
    rawSessionId: string,
    cust: PlayerCustomization
  ): void {
    const code = sanitizeRoomCode(rawRoomCode);
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, {
        type: 'error',
        code: 'ROOM_NOT_FOUND',
        message: `Lobby "${code}" was not found.`
      });
      return;
    }

    const sessionId = sanitizeSessionId(rawSessionId);
    // A socket can belong to exactly one room. Never leave a stale member behind
    // that would receive private room chat after switching rooms.
    if (meta.roomCode && meta.playerId !== null) {
      const activeSlot = this.rooms.get(meta.roomCode)?.players.get(meta.playerId);
      if (meta.roomCode !== code || activeSlot?.sessionId !== sessionId) {
        this.send(ws, { type: 'error', code: 'ALREADY_JOINED', message: 'Leave your current room before joining another.' });
        return;
      }
    }

    // Check if player is reconnecting with persistent session token
    if (sessionId) {
      for (const existing of room.players.values()) {
        if (existing.sessionId === sessionId) {
          if (existing.ws && existing.ws !== ws && existing.ws.readyState === WebSocket.OPEN) {
            const oldMeta = this.sockets.get(existing.ws);
            if (oldMeta) {
              oldMeta.roomCode = null;
              oldMeta.playerId = null;
            }
            existing.ws.close();
          }

          existing.ws = ws;
          existing.connected = true;
          existing.connectedSeq = room.nextConnectSeq++;
          if (room.phase === 'lobby' && cust.name) {
            existing.name = cust.name;
          }
          existing.inputQueue = [];
          existing.lastInput = EMPTY_INPUT;
          existing.lastInputReceivedAt = Date.now();
          existing.lastProcessedInputSeq = 0;

          meta.roomCode = room.code;
          meta.playerId = existing.id;

          // If host reconnected within grace window, cancel migration
          if (existing.id === room.hostPlayerId && room.hostGraceDeadlineMs !== null) {
            room.hostGraceDeadlineMs = null;
          }

          this.sendWelcome(ws, room, existing);
          this.broadcastNotification(room, 'player_reconnected', `${existing.name} reconnected!`);
          this.broadcastSnapshot(room);
          return;
        }
      }
    }

    if (this.countActiveParticipants(room) >= MAX_PLAYERS && room.phase === 'lobby') {
      this.send(ws, {
        type: 'error',
        code: 'ROOM_FULL',
        message: `Lobby ${room.code} is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`
      });
      return;
    }

    // Active race: do not allow new players to alter locked arcs; admit as Spectator cleanly
    const asSpectator = room.phase === 'countdown' || room.phase === 'racing';
    if (!asSpectator && room.players.size >= MAX_PLAYERS) {
      this.send(ws, {
        type: 'error',
        code: 'ROOM_FULL',
        message: `Lobby ${room.code} is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`
      });
      return;
    }

    this.addNewPlayerToRoom(ws, meta, room, rawSessionId, cust, asSpectator);
    this.broadcastNotification(
      room,
      'player_joined',
      asSpectator
        ? `${cust.name || 'Player'} joined as spectator`
        : `${cust.name || 'Player'} joined the party!`
    );
  }

  private addNewPlayerToRoom(
    ws: WebSocket,
    meta: SocketMeta,
    room: LobbyRoom,
    rawSessionId: string,
    cust: PlayerCustomization,
    spectating: boolean
  ): void {
    const id = room.nextPlayerId++;
    const joinSeq = room.nextJoinSeq++;
    const connectedSeq = room.nextConnectSeq++;
    const sessionId = sanitizeSessionId(rawSessionId) || `sess_${room.code}_${id}_${Date.now()}`;
    const defaultTheme = PLAYER_THEMES[(id - 1) % PLAYER_THEMES.length];

    const slot: PlayerSlot = {
      id,
      joinSeq,
      connectedSeq,
      sessionId,
      ws,
      connected: true,
      spectating,
      ready: false,
      pingMs: 0,
      name: cust.name || defaultTheme.label,
      color: cust.color || PLAYER_COLOR_PALETTE[(id - 1) % PLAYER_COLOR_PALETTE.length],
      species: cust.species || defaultTheme.species,
      accessory: cust.accessory || 'none',
      sectorIndex: 0,
      state: createPlayerSpawnInSector(0, 1),
      inputQueue: [],
      lastInput: EMPTY_INPUT,
      lastInputReceivedAt: Date.now(),
      lastProcessedInputSeq: 0,
      collisionCount: 0,
      totalFartMs: 0,
      chatTimes: []
    };

    meta.roomCode = room.code;
    meta.playerId = id;
    room.players.set(id, slot);
    room.emptySinceMs = null;

    if (!spectating) {
      this.recalculateLobbyArcs(room, room.phase === 'lobby');
    }

    this.sendWelcome(ws, room, slot);
    this.broadcastSnapshot(room);
  }

  private handleTransferHost(
    room: LobbyRoom,
    actor: PlayerSlot,
    ws: WebSocket,
    targetPlayerId: number
  ): void {
    if (!this.requireHost(room, actor, ws)) return;
    const target = room.players.get(targetPlayerId);
    if (!target || !target.connected || target.id === actor.id) {
      this.send(ws, {
        type: 'error',
        code: 'INVALID_TARGET',
        message: 'Cannot transfer host to that player.'
      });
      return;
    }

    room.hostPlayerId = target.id;
    room.hostGraceDeadlineMs = null;
    this.broadcastNotification(room, 'host_changed', `${target.name} is now the party host!`);
    this.broadcastSnapshot(room);
  }

  private handleKickPlayer(
    room: LobbyRoom,
    actor: PlayerSlot,
    ws: WebSocket,
    targetPlayerId: number
  ): void {
    if (!this.requireHost(room, actor, ws)) return;
    const target = room.players.get(targetPlayerId);
    if (!target || target.id === actor.id) {
      this.send(ws, {
        type: 'error',
        code: 'INVALID_TARGET',
        message: 'Cannot remove that player.'
      });
      return;
    }

    const targetWs = target.ws;
    const targetMeta = targetWs ? this.sockets.get(targetWs) : undefined;
    if (targetWs && targetMeta) {
      this.removePlayerFromRoom(targetWs, targetMeta, room, target, 'kicked');
    } else {
      room.players.delete(target.id);
      if (room.phase === 'lobby') {
        this.recalculateLobbyArcs(room, true);
      }
      this.broadcastSnapshot(room);
    }
  }

  private handleStartMatch(room: LobbyRoom, actor: PlayerSlot, ws: WebSocket): void {
    if (!this.requireHost(room, actor, ws)) return;
    if (room.phase !== 'lobby') return;

    const connectedParticipants = Array.from(room.players.values()).filter(
      (p) => p.connected && !p.spectating
    );

    if (connectedParticipants.length < this.minMatchPlayers) {
      this.send(ws, {
        type: 'error',
        code: 'NEED_MORE_PLAYERS',
        message: `Need at least ${this.minMatchPlayers} connected players to start.`
      });
      return;
    }

    const notReady = connectedParticipants.filter((p) => !p.ready);
    if (notReady.length > 0) {
      this.send(ws, {
        type: 'error',
        code: 'NOT_READY',
        message: 'All players must be Ready before starting.'
      });
      return;
    }

    this.beginRaceCountdown(room, true);
  }

  private beginRaceCountdown(room: LobbyRoom, pruneDisconnected: boolean): void {
    if (pruneDisconnected) {
      for (const [id, slot] of room.players.entries()) {
        if (!slot.connected) {
          room.players.delete(id);
        } else {
          slot.spectating = false;
        }
      }
      this.recalculateLobbyArcs(room, true);
    } else {
      // Restart keeping existing locked sector assignments & participants
      for (const slot of room.players.values()) {
        if (slot.spectating) continue;
        slot.state = createPlayerSpawnInSector(slot.sectorIndex, room.sectorCount);
        slot.inputQueue = [];
        slot.lastInput = EMPTY_INPUT;
      }
    }

    for (const slot of room.players.values()) {
      slot.collisionCount = 0;
      slot.totalFartMs = 0;
    }

    room.raft = createInitialRaftState(getMapById(room.mapId));
    room.checkpointIndex = 0;
    room.distanceTravelled = 0;
    room.lives = room.settings.livesMax;
    room.invulnerableMs = 0;
    room.raceResult = null;
    room.finishTimeMs = null;
    room.matchStartTimeMs = 0;
    room.phase = 'countdown';
    room.countdownMs = COUNTDOWN_DURATION_MS;
    this.broadcastSnapshot(room);
  }

  private handleReturnToLobby(room: LobbyRoom): void {
    for (const [id, slot] of room.players.entries()) {
      if (!slot.connected) {
        room.players.delete(id);
        continue;
      }
      if (slot.spectating && this.countActiveParticipants(room) < MAX_PLAYERS) {
        slot.spectating = false;
      }
      slot.ready = false;
      slot.collisionCount = 0;
      slot.totalFartMs = 0;
    }

    room.phase = 'lobby';
    room.raceResult = null;
    room.checkpointIndex = 0;
    room.distanceTravelled = 0;
    room.lives = room.settings.livesMax;
    room.invulnerableMs = 0;
    room.countdownMs = 0;
    room.matchStartTimeMs = 0;
    room.finishTimeMs = null;
    room.raft = createInitialRaftState(getMapById(room.mapId));
    this.recalculateLobbyArcs(room, true);
    this.broadcastSnapshot(room);
  }

  private removePlayerFromRoom(
    ws: WebSocket,
    meta: SocketMeta,
    room: LobbyRoom,
    player: PlayerSlot,
    reason: 'left' | 'kicked'
  ): void {
    meta.roomCode = null;
    meta.playerId = null;
    room.players.delete(player.id);

    this.send(ws, {
      type: 'left_lobby',
      reason,
      message:
        reason === 'kicked' ? 'You were removed from the lobby by the host.' : 'Left the lobby.'
    });

    if (room.hostPlayerId === player.id) {
      const successor = this.findLongestConnectedPlayer(room, player.id);
      room.hostGraceDeadlineMs = null;
      if (successor) {
        room.hostPlayerId = successor.id;
        this.broadcastNotification(room, 'host_changed', `${successor.name} is now the party host!`);
      }
    }

    if (room.phase === 'lobby' && !player.spectating) {
      this.recalculateLobbyArcs(room, false);
    }

    if (this.countConnected(room) === 0 && room.phase === 'lobby') {
      this.rooms.delete(room.code);
      return;
    }

    this.broadcastNotification(room, 'player_left', `${player.name} left the party.`);
    this.broadcastSnapshot(room);
  }

  private handleDisconnect(ws: WebSocket): void {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    this.sockets.delete(ws);

    if (!meta.roomCode || meta.playerId === null) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return;
    const slot = room.players.get(meta.playerId);
    if (!slot || slot.ws !== ws) return;

    slot.ws = null;
    slot.connected = false;
    slot.inputQueue = [];
    slot.lastInput = EMPTY_INPUT;
    slot.state = {
      ...slot.state,
      moveSpeedNorm: 0,
      isFarting: false
    };

    // Host disconnected -> start 5-second reconnection grace period before automatic migration
    if (slot.id === room.hostPlayerId && this.countConnected(room) > 0) {
      room.hostGraceDeadlineMs = Date.now() + this.hostGraceMs;
    }

    if (room.phase === 'lobby' && slot.id !== room.hostPlayerId) {
      room.players.delete(slot.id);
      if (!slot.spectating) {
        this.recalculateLobbyArcs(room, false);
      }
    } else if (this.countConnected(room) === 0) {
      room.emptySinceMs = Date.now();
    }

    this.broadcastSnapshot(room);
  }

  private checkHeartbeats(): void {
    for (const [ws, meta] of this.sockets.entries()) {
      if (!meta.isAlive) {
        try {
          ws.terminate();
        } catch {
          // Ignore terminate error
        }
        this.handleDisconnect(ws);
        continue;
      }
      meta.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.ping();
        } catch {
          // Ignore ping error
        }
      }
    }
  }

  private serializePlayer(room: LobbyRoom, player: PlayerSlot): PlayerNetState {
    return {
      id: player.id,
      sessionId: player.sessionId,
      name: player.name,
      color: player.color,
      species: player.species,
      accessory: player.accessory,
      ready: player.ready,
      spectating: player.spectating,
      pingMs: player.pingMs,
      sectorIndex: player.sectorIndex,
      sectorCount: room.sectorCount,
      connected: player.connected,
      arcAngle: player.state.arcAngle,
      aimOffset: player.state.aimOffset,
      localX: player.state.localX,
      localZ: player.state.localZ,
      localFacing: player.state.localFacing,
      moveSpeedNorm: player.state.moveSpeedNorm,
      gas: player.state.gas,
      isFarting: player.state.isFarting,
      fartLockedOut: player.state.fartLockedOut,
      lastProcessedInputSeq: player.lastProcessedInputSeq,
      collisionCount: player.collisionCount,
      totalFartMs: Math.round(player.totalFartMs)
    };
  }

  private computeRaceProgress(room: LobbyRoom, map: GameMapDef): number {
    return sampleRiverCorridors(
      room.raft.x,
      room.raft.z,
      map.waypoints,
      map.shortcutWaypoints
    ).progress;
  }

  private sendWelcome(ws: WebSocket, room: LobbyRoom, slot: PlayerSlot): void {
    const map = getMapById(room.mapId);
    this.send(ws, {
      type: 'welcome',
      roomCode: room.code,
      lobbyName: room.name,
      playerId: slot.id,
      hostPlayerId: room.hostPlayerId,
      sessionId: slot.sessionId,
      tickRate: TICK_RATE,
      maxPlayers: MAX_PLAYERS,
      serverTime: Date.now(),
      phase: room.phase,
      mapId: room.mapId,
      buoySkin: room.buoySkin,
      settings: room.settings,
      lives: room.lives,
      maxLives: room.settings.livesMax,
      countdownMs: room.countdownMs,
      checkpointIndex: room.checkpointIndex,
      raceProgress: this.computeRaceProgress(room, map),
      distanceTravelled: Math.round(room.distanceTravelled),
      sectorCount: room.sectorCount,
      player: this.serializePlayer(room, slot),
      raft: room.raft,
      chatHistory: room.chatHistory
    });
  }

  private broadcastSnapshot(room: LobbyRoom): void {
    if (this.countConnected(room) === 0) return;
    const map = getMapById(room.mapId);
    const nowMs = Date.now();
    const snapshot: ServerMessage = {
      type: 'snapshot',
      tick: this.tick,
      serverTime: nowMs,
      actualTickRate: this.measuredTickRate,
      roomCode: room.code,
      lobbyName: room.name,
      hostPlayerId: room.hostPlayerId,
      phase: room.phase,
      raceResult: room.raceResult,
      mapId: room.mapId,
      buoySkin: room.buoySkin,
      settings: room.settings,
      lives: room.lives,
      maxLives: room.settings.livesMax,
      invulnerableMs: Math.round(room.invulnerableMs),
      countdownMs: Math.round(room.countdownMs),
      checkpointIndex: room.checkpointIndex,
      raceProgress: this.computeRaceProgress(room, map),
      distanceTravelled: Math.round(room.distanceTravelled),
      matchElapsedMs:
        room.phase === 'racing'
          ? nowMs - room.matchStartTimeMs
          : room.finishTimeMs ?? 0,
      finishTimeMs: room.finishTimeMs,
      sectorCount: room.sectorCount,
      raft: room.raft,
      players: Array.from(room.players.values(), (p) => this.serializePlayer(room, p))
    };

    const payload = JSON.stringify(snapshot);
    for (const player of room.players.values()) {
      if (player.ws && player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(payload);
      }
    }
  }

  private handleRoomChat(room: LobbyRoom, sender: PlayerSlot, ws: WebSocket, text: string): void {
    const now = Date.now();
    sender.chatTimes = sender.chatTimes.filter(at => now - at < 8000);
    const last = sender.chatTimes[sender.chatTimes.length - 1] ?? -Infinity;
    if (sender.chatTimes.length >= 5 || now - last < 350) {
      this.send(ws, { type: 'error', code: 'CHAT_RATE_LIMIT', message: 'Slow down a little before sending another message.' });
      return;
    }
    sender.chatTimes.push(now);
    const message: RoomChatMessage = {
      id: room.nextChatId++, senderId: sender.id, senderName: sender.name,
      senderColor: sender.color, text, sentAt: now
    };
    room.chatHistory.push(message);
    if (room.chatHistory.length > CHAT_HISTORY_LIMIT) room.chatHistory.shift();
    const payload = JSON.stringify({ type: 'room_chat', roomCode: room.code, message } satisfies ServerMessage);
    for (const recipient of room.players.values()) {
      if (!recipient.connected || !recipient.ws || recipient.ws.readyState !== WebSocket.OPEN) continue;
      const membership = this.sockets.get(recipient.ws);
      if (membership?.roomCode === room.code && membership.playerId === recipient.id) recipient.ws.send(payload);
    }
  }

  private broadcastNotification(
    room: LobbyRoom,
    kind: Extract<ServerMessage, { type: 'notification' }>['kind'],
    message: string
  ): void {
    const payload = JSON.stringify({ type: 'notification', kind, message } satisfies ServerMessage);
    for (const player of room.players.values()) {
      if (player.ws && player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(payload);
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
}
