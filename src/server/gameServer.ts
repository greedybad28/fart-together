import { WebSocket, WebSocketServer } from 'ws';
import {
  FIXED_DT,
  MAX_PLAYERS,
  PLAYER_THEMES,
  RAFT,
  TICK_RATE
} from '../shared/constants.js';
import { DEFAULT_MAP_ID, GameMapDef, MapId, getMapById } from '../shared/maps.js';
import {
  EMPTY_INPUT,
  InputState,
  MatchPhase,
  PlayerNetState,
  PlayerSimState,
  RaftState,
  SequencedInput,
  ServerMessage,
  parseClientMessage,
  sanitizeNickname,
  sanitizeSessionId
} from '../shared/protocol.js';
import {
  clampPositionToSector,
  createInitialRaftState,
  createPlayerSpawnInSector,
  stepPlayerInSector,
  stepRaftPhysics
} from '../shared/simulation.js';
import { sampleRiverCorridors } from '../shared/river.js';

interface PlayerSlot {
  id: number;
  sessionId: string;
  ws: WebSocket | null;
  connected: boolean;
  name: string;
  color: string;
  species: string;
  sectorIndex: number;
  state: PlayerSimState;
  inputQueue: SequencedInput[];
  lastInput: InputState;
  lastInputReceivedAt: number;
  lastProcessedInputSeq: number;
}

interface SocketMeta {
  playerId: number | null;
  isAlive: boolean;
}

const MAX_BUFFERED_INPUTS = 30;
const STALE_INPUT_TIMEOUT_MS = 250;
const HEARTBEAT_INTERVAL_MS = 5000;

export class GameServer {
  private readonly wss: WebSocketServer;
  private readonly players = new Map<number, PlayerSlot>();
  private readonly sockets = new Map<WebSocket, SocketMeta>();
  private nextPlayerId = 1;
  private tick = 0;
  private running = false;
  private loopTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private lastLoopNs = 0n;
  private accumulatorSec = 0;

  private phase: MatchPhase = 'waiting';
  private mapId: MapId = DEFAULT_MAP_ID;
  private sectorCount = 1;
  private raft: RaftState = createInitialRaftState();
  private checkpointIndex = 0;
  private matchStartTimeMs = 0;
  private finishTimeMs: number | null = null;

  private tickWindowCount = 0;
  private tickWindowStartMs = Date.now();
  private measuredTickRate = TICK_RATE;

  constructor(wss: WebSocketServer) {
    this.wss = wss;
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
    this.players.clear();
    this.sockets.clear();
  }

  getPlayerCount(): number {
    let count = 0;
    for (const p of this.players.values()) {
      if (p.connected) count += 1;
    }
    return count;
  }

  getHostPlayerId(): number {
    let lowest = Number.MAX_SAFE_INTEGER;
    for (const p of this.players.values()) {
      if (p.connected && p.id < lowest) {
        lowest = p.id;
      }
    }
    return lowest === Number.MAX_SAFE_INTEGER ? 0 : lowest;
  }

  getMapId(): MapId {
    return this.mapId;
  }

  getSectorCount(): number {
    return this.sectorCount;
  }

  getPhase(): MatchPhase {
    return this.phase;
  }

  getTickRate(): number {
    return this.measuredTickRate;
  }

  getRaftState(): RaftState {
    return this.raft;
  }

  private getCurrentMap(): GameMapDef {
    return getMapById(this.mapId);
  }

  private computeRaceProgress(map: GameMapDef): number {
    return sampleRiverCorridors(
      this.raft.x,
      this.raft.z,
      map.waypoints,
      map.shortcutWaypoints
    ).progress;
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
      this.stepSimulationTick();
      this.accumulatorSec -= FIXED_DT;
      stepped = true;
    }

    if (stepped) {
      this.broadcastSnapshot();
    }
  }

  private stepSimulationTick(): void {
    this.tick += 1;
    this.tickWindowCount += 1;

    const nowMs = Date.now();
    const windowElapsedMs = nowMs - this.tickWindowStartMs;
    if (windowElapsedMs >= 1000) {
      this.measuredTickRate = Number(((this.tickWindowCount * 1000) / windowElapsedMs).toFixed(1));
      this.tickWindowCount = 0;
      this.tickWindowStartMs = nowMs;
    }

    if (this.players.size === 0) return;

    for (const player of this.players.values()) {
      if (!player.connected) {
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
        input = {
          moveX: queued.moveX,
          moveZ: queued.moveZ,
          fart: queued.fart
        };
        player.lastInput = input;
        player.lastProcessedInputSeq = queued.seq;
      } else if (nowMs - player.lastInputReceivedAt <= STALE_INPUT_TIMEOUT_MS) {
        input = player.lastInput;
      } else {
        input = EMPTY_INPUT;
      }

      player.state = stepPlayerInSector(
        player.state,
        input,
        player.sectorIndex,
        this.sectorCount,
        FIXED_DT
      );
    }

    const map = this.getCurrentMap();
    this.raft = stepRaftPhysics(
      this.raft,
      Array.from(this.players.values(), (p) => ({
        localX: p.state.localX,
        localZ: p.state.localZ,
        localFacing: p.state.localFacing,
        isFarting: p.state.isFarting
      })),
      FIXED_DT,
      map
    );

    if (this.phase === 'racing' && this.finishTimeMs === null) {
      if (this.checkpointIndex < map.checkpoints.length) {
        const cp = map.checkpoints[this.checkpointIndex];
        const dist = Math.hypot(this.raft.x - cp.x, this.raft.z - cp.z);
        if (dist <= cp.radius + RAFT.radius * 0.4) {
          this.checkpointIndex += 1;
        }
      }

      const distToFinish = Math.hypot(this.raft.x - map.finishX, this.raft.z - map.finishZ);
      if (distToFinish <= map.finishRadius + RAFT.radius * 0.35 && this.raft.z <= map.finishZ + 3) {
        this.checkpointIndex = map.checkpoints.length;
        this.finishTimeMs = nowMs - this.matchStartTimeMs;
        this.phase = 'finished';
      }
    }
  }

  private recalculateLobbySectors(respawnPlayers: boolean): void {
    const ordered = Array.from(this.players.values()).sort((a, b) => a.id - b.id);
    this.sectorCount = Math.max(1, ordered.length);

    ordered.forEach((player, index) => {
      const theme = PLAYER_THEMES[index % PLAYER_THEMES.length];
      player.sectorIndex = index;
      player.color = theme.color;
      player.species = theme.species;

      if (respawnPlayers) {
        player.state = createPlayerSpawnInSector(index, this.sectorCount);
        player.inputQueue = [];
        player.lastInput = EMPTY_INPUT;
      } else {
        const clamped = clampPositionToSector(
          player.state.localX,
          player.state.localZ,
          index,
          this.sectorCount
        );
        player.state = {
          ...player.state,
          localX: clamped.localX,
          localZ: clamped.localZ
        };
      }
    });
  }

  private handleSelectMap(requesterId: number, mapId: MapId): void {
    if (this.phase !== 'waiting') return;
    if (requesterId !== this.getHostPlayerId()) return;
    this.mapId = mapId;
    this.raft = createInitialRaftState();
    this.checkpointIndex = 0;
    this.broadcastSnapshot();
  }

  private handleStartMatch(): void {
    for (const [id, slot] of this.players.entries()) {
      if (!slot.connected) {
        this.players.delete(id);
      }
    }
    if (this.players.size === 0) return;

    this.recalculateLobbySectors(true);
    this.raft = createInitialRaftState();
    this.checkpointIndex = 0;
    this.phase = 'racing';
    this.matchStartTimeMs = Date.now();
    this.finishTimeMs = null;
    this.broadcastSnapshot();
  }

  private handleRestartMatch(): void {
    if (this.players.size === 0) return;
    for (const player of this.players.values()) {
      player.state = createPlayerSpawnInSector(player.sectorIndex, this.sectorCount);
      player.inputQueue = [];
      player.lastInput = EMPTY_INPUT;
    }
    this.raft = createInitialRaftState();
    this.checkpointIndex = 0;
    this.phase = 'racing';
    this.matchStartTimeMs = Date.now();
    this.finishTimeMs = null;
    this.broadcastSnapshot();
  }

  private handleNewMatch(): void {
    for (const [id, slot] of this.players.entries()) {
      if (!slot.connected) {
        this.players.delete(id);
      }
    }
    this.phase = 'waiting';
    this.checkpointIndex = 0;
    this.matchStartTimeMs = 0;
    this.finishTimeMs = null;
    this.raft = createInitialRaftState();
    this.recalculateLobbySectors(true);
    this.broadcastSnapshot();
  }

  private handleConnection(ws: WebSocket): void {
    const meta: SocketMeta = { playerId: null, isAlive: true };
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
        this.send(ws, {
          type: 'pong',
          clientTime: msg.clientTime,
          serverTime: Date.now()
        });
        return;
      }

      if (msg.type === 'join') {
        this.handleJoin(ws, meta, msg.name, msg.sessionId);
        return;
      }

      if (meta.playerId === null) return;
      const player = this.players.get(meta.playerId);
      if (!player) return;

      if (msg.type === 'select_map') {
        this.handleSelectMap(player.id, msg.mapId);
        return;
      }

      if (msg.type === 'start_match') {
        this.handleStartMatch();
        return;
      }

      if (msg.type === 'restart_match') {
        this.handleRestartMatch();
        return;
      }

      if (msg.type === 'new_match') {
        this.handleNewMatch();
        return;
      }

      if (msg.type === 'input') {
        if (msg.seq <= player.lastProcessedInputSeq) return;
        const lastQueued = player.inputQueue[player.inputQueue.length - 1];
        if (lastQueued && msg.seq <= lastQueued.seq) return;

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
      }
    });

    ws.on('close', () => this.handleDisconnect(ws));
    ws.on('error', () => this.handleDisconnect(ws));
  }

  private handleJoin(ws: WebSocket, meta: SocketMeta, rawName: string, rawSessionId: string): void {
    if (meta.playerId !== null) {
      this.send(ws, {
        type: 'error',
        code: 'ALREADY_JOINED',
        message: 'You are already on the boat.'
      });
      return;
    }

    const sessionId = sanitizeSessionId(rawSessionId) || `sess_${this.nextPlayerId}_${Date.now()}`;
    const cleanName = sanitizeNickname(rawName);

    for (const existing of this.players.values()) {
      if (existing.sessionId === sessionId) {
        if (existing.ws && existing.ws !== ws && existing.ws.readyState === WebSocket.OPEN) {
          const oldMeta = this.sockets.get(existing.ws);
          if (oldMeta) oldMeta.playerId = null;
          existing.ws.close();
        }

        existing.ws = ws;
        existing.connected = true;
        if (cleanName) existing.name = cleanName;
        existing.inputQueue = [];
        existing.lastInput = EMPTY_INPUT;
        existing.lastInputReceivedAt = Date.now();
        existing.lastProcessedInputSeq = 0;

        meta.playerId = existing.id;
        const map = this.getCurrentMap();

        this.send(ws, {
          type: 'welcome',
          playerId: existing.id,
          hostPlayerId: this.getHostPlayerId(),
          sessionId: existing.sessionId,
          tickRate: TICK_RATE,
          maxPlayers: MAX_PLAYERS,
          serverTime: Date.now(),
          phase: this.phase,
          mapId: this.mapId,
          checkpointIndex: this.checkpointIndex,
          raceProgress: this.computeRaceProgress(map),
          sectorCount: this.sectorCount,
          player: this.serializePlayer(existing),
          raft: this.raft
        });
        this.broadcastSnapshot();
        return;
      }
    }

    if (this.players.size >= MAX_PLAYERS) {
      this.send(ws, {
        type: 'error',
        code: 'ROOM_FULL',
        message: `Boat is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`
      });
      return;
    }

    const id = this.nextPlayerId++;
    const sectorIndex = this.players.size;
    const theme = PLAYER_THEMES[sectorIndex % PLAYER_THEMES.length];

    const slot: PlayerSlot = {
      id,
      sessionId,
      ws,
      connected: true,
      name: cleanName || theme.label,
      color: theme.color,
      species: theme.species,
      sectorIndex,
      state: createPlayerSpawnInSector(sectorIndex, Math.max(1, this.players.size + 1)),
      inputQueue: [],
      lastInput: EMPTY_INPUT,
      lastInputReceivedAt: Date.now(),
      lastProcessedInputSeq: 0
    };

    meta.playerId = id;
    this.players.set(id, slot);

    if (this.phase === 'waiting') {
      this.recalculateLobbySectors(true);
    } else {
      // Preserve existing racers' sectorIndex & reserved slots while adding the late joiner cleanly
      this.sectorCount = Math.max(1, this.players.size);
      for (const existingPlayer of this.players.values()) {
        const clamped = clampPositionToSector(
          existingPlayer.state.localX,
          existingPlayer.state.localZ,
          existingPlayer.sectorIndex,
          this.sectorCount
        );
        existingPlayer.state = {
          ...existingPlayer.state,
          localX: clamped.localX,
          localZ: clamped.localZ
        };
      }
    }

    const map = this.getCurrentMap();

    this.send(ws, {
      type: 'welcome',
      playerId: id,
      hostPlayerId: this.getHostPlayerId(),
      sessionId,
      tickRate: TICK_RATE,
      maxPlayers: MAX_PLAYERS,
      serverTime: Date.now(),
      phase: this.phase,
      mapId: this.mapId,
      checkpointIndex: this.checkpointIndex,
      raceProgress: this.computeRaceProgress(map),
      sectorCount: this.sectorCount,
      player: this.serializePlayer(slot),
      raft: this.raft
    });

    this.broadcastSnapshot();
  }

  private handleDisconnect(ws: WebSocket): void {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    this.sockets.delete(ws);

    if (meta.playerId === null) return;
    const slot = this.players.get(meta.playerId);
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

    if (this.phase === 'waiting') {
      this.players.delete(slot.id);
      this.recalculateLobbySectors(false);
      this.broadcast({ type: 'player_left', playerId: slot.id });
    } else if (this.getPlayerCount() === 0) {
      this.players.clear();
      this.phase = 'waiting';
      this.sectorCount = 1;
      this.checkpointIndex = 0;
      this.raft = createInitialRaftState();
      this.matchStartTimeMs = 0;
      this.finishTimeMs = null;
    }

    this.broadcastSnapshot();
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

  private serializePlayer(player: PlayerSlot): PlayerNetState {
    return {
      id: player.id,
      sessionId: player.sessionId,
      name: player.name,
      color: player.color,
      species: player.species,
      sectorIndex: player.sectorIndex,
      sectorCount: this.sectorCount,
      connected: player.connected,
      localX: player.state.localX,
      localZ: player.state.localZ,
      localFacing: player.state.localFacing,
      moveSpeedNorm: player.state.moveSpeedNorm,
      gas: player.state.gas,
      isFarting: player.state.isFarting,
      fartLockedOut: player.state.fartLockedOut,
      lastProcessedInputSeq: player.lastProcessedInputSeq
    };
  }

  private broadcastSnapshot(): void {
    if (this.getPlayerCount() === 0) return;

    const map = this.getCurrentMap();
    const nowMs = Date.now();
    const snapshot: ServerMessage = {
      type: 'snapshot',
      tick: this.tick,
      serverTime: nowMs,
      actualTickRate: this.measuredTickRate,
      hostPlayerId: this.getHostPlayerId(),
      phase: this.phase,
      mapId: this.mapId,
      checkpointIndex: this.checkpointIndex,
      raceProgress: this.computeRaceProgress(map),
      matchElapsedMs: this.phase === 'racing' ? nowMs - this.matchStartTimeMs : 0,
      finishTimeMs: this.finishTimeMs,
      sectorCount: this.sectorCount,
      raft: this.raft,
      players: Array.from(this.players.values(), (p) => this.serializePlayer(p))
    };

    const payload = JSON.stringify(snapshot);
    for (const player of this.players.values()) {
      if (player.ws && player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(payload);
      }
    }
  }

  private broadcast(msg: ServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const player of this.players.values()) {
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
