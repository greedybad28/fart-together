import { BuoySkinId, PING_INTERVAL_MS } from '../shared/constants.js';
import { getWebSocketUrl } from './config.js';
import type { MapId } from '../shared/maps.js';
import {
  ClientMessage,
  LobbySettings,
  LobbySummary,
  PlayerCustomization,
  SequencedInput,
  ServerMessage,
  parseServerMessage
} from '../shared/protocol.js';

export interface NetClientCallbacks {
  onLobbiesList: (lobbies: LobbySummary[]) => void;
  onWelcome: (msg: Extract<ServerMessage, { type: 'welcome' }>) => void;
  onSnapshot: (msg: Extract<ServerMessage, { type: 'snapshot' }>) => void;
  onRoomChat: (msg: Extract<ServerMessage, { type: 'room_chat' }>) => void;
  onNotification: (msg: Extract<ServerMessage, { type: 'notification' }>) => void;
  onLeftLobby: (msg: Extract<ServerMessage, { type: 'left_lobby' }>) => void;
  onPingUpdate: (pingMs: number) => void;
  onServerError: (code: string, message: string) => void;
  onDisconnect: (reason: string) => void;
}

export class NetClient {
  private ws: WebSocket | null = null;
  private pingTimer: number | null = null;
  private readonly callbacks: NetClientCallbacks;
  private intentionalClose = false;
  private lastPingMs = 0;

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureConnected(onOpenAction: () => void): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      onOpenAction();
      return;
    }

    this.disconnect();
    this.intentionalClose = false;

    const url = getWebSocketUrl();
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      onOpenAction();
      this.sendPing();
      this.pingTimer = window.setInterval(() => this.sendPing(), PING_INTERVAL_MS);
    });

    ws.addEventListener('message', (event) => {
      if (this.ws !== ws || typeof event.data !== 'string') return;
      const msg = parseServerMessage(event.data);
      if (!msg) return;

      switch (msg.type) {
        case 'lobbies_list':
          this.callbacks.onLobbiesList(msg.lobbies);
          break;
        case 'welcome':
          this.callbacks.onWelcome(msg);
          break;
        case 'snapshot':
          this.callbacks.onSnapshot(msg);
          break;
        case 'room_chat':
          this.callbacks.onRoomChat(msg);
          break;
        case 'notification':
          this.callbacks.onNotification(msg);
          break;
        case 'left_lobby':
          this.callbacks.onLeftLobby(msg);
          break;
        case 'pong': {
          const rtt = Math.max(0, Math.round(performance.now() - msg.clientTime));
          this.lastPingMs = rtt;
          this.callbacks.onPingUpdate(rtt);
          break;
        }
        case 'error':
          this.callbacks.onServerError(msg.code, msg.message);
          break;
      }
    });

    ws.addEventListener('close', (event) => {
      this.clearPingTimer();
      if (this.ws === ws) {
        this.ws = null;
      }
      if (!this.intentionalClose) {
        this.callbacks.onDisconnect(event.reason || 'Lost connection to the game server.');
      }
    });

    ws.addEventListener('error', () => {
      // Handled cleanly by close
    });
  }

  requestLobbies(): void {
    this.ensureConnected(() => this.send({ type: 'list_lobbies' }));
  }

  createLobby(
    lobbyName: string | undefined,
    sessionId: string,
    customization: PlayerCustomization
  ): void {
    this.ensureConnected(() =>
      this.send({ type: 'create_lobby', lobbyName, sessionId, customization })
    );
  }

  joinLobby(
    roomCode: string,
    sessionId: string,
    customization: PlayerCustomization
  ): void {
    this.ensureConnected(() =>
      this.send({ type: 'join_lobby', roomCode, sessionId, customization })
    );
  }

  leaveLobby(): void {
    this.send({ type: 'leave_lobby' });
  }

  sendChat(text: string): boolean {
    if (!this.isOpen()) return false;
    this.send({ type: 'send_chat', text });
    return true;
  }

  sendCustomize(customization: Partial<PlayerCustomization>): void {
    this.send({ type: 'customize', customization });
  }

  sendReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  sendSelectMap(mapId: MapId): void {
    this.send({ type: 'select_map', mapId });
  }

  sendSelectSkin(buoySkin: BuoySkinId): void {
    this.send({ type: 'select_skin', buoySkin });
  }

  sendUpdateLobbyName(name: string): void {
    this.send({ type: 'update_lobby_name', name });
  }

  sendUpdateSettings(settings: Partial<LobbySettings>): void {
    this.send({ type: 'update_settings', settings });
  }

  sendTransferHost(targetPlayerId: number): void {
    this.send({ type: 'transfer_host', targetPlayerId });
  }

  sendKickPlayer(targetPlayerId: number): void {
    this.send({ type: 'kick_player', targetPlayerId });
  }

  sendStartMatch(): void {
    this.send({ type: 'start_match' });
  }

  sendRestartMatch(): void {
    this.send({ type: 'restart_match' });
  }

  sendReturnToLobby(): void {
    this.send({ type: 'return_to_lobby' });
  }

  sendInput(input: SequencedInput): void {
    this.send({
      type: 'input',
      seq: input.seq,
      moveX: input.moveX,
      moveZ: input.moveZ,
      fart: input.fart
    });
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.clearPingTimer();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }

  isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private sendPing(): void {
    this.send({
      type: 'ping',
      clientTime: performance.now(),
      measuredPingMs: this.lastPingMs
    });
  }

  private clearPingTimer(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }
}
