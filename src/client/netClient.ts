import { PING_INTERVAL_MS, WS_PATH } from '../shared/constants.js';
import type { MapId } from '../shared/maps.js';
import {
  ClientMessage,
  SequencedInput,
  ServerMessage,
  parseServerMessage
} from '../shared/protocol.js';

export interface NetClientCallbacks {
  onWelcome: (msg: Extract<ServerMessage, { type: 'welcome' }>) => void;
  onSnapshot: (msg: Extract<ServerMessage, { type: 'snapshot' }>) => void;
  onPlayerLeft: (playerId: number) => void;
  onPingUpdate: (pingMs: number) => void;
  onServerError: (code: string, message: string) => void;
  onDisconnect: (reason: string) => void;
}

export class NetClient {
  private ws: WebSocket | null = null;
  private pingTimer: number | null = null;
  private readonly callbacks: NetClientCallbacks;
  private intentionalClose = false;

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  connectAndJoin(nickname: string, sessionId: string): void {
    this.disconnect();
    this.intentionalClose = false;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}${WS_PATH}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    let joined = false;

    ws.addEventListener('open', () => {
      this.send({ type: 'join', name: nickname, sessionId });
      this.sendPing();
      this.pingTimer = window.setInterval(() => this.sendPing(), PING_INTERVAL_MS);
    });

    ws.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return;
      const msg = parseServerMessage(event.data);
      if (!msg) return;

      switch (msg.type) {
        case 'welcome':
          joined = true;
          this.callbacks.onWelcome(msg);
          break;
        case 'snapshot':
          this.callbacks.onSnapshot(msg);
          break;
        case 'player_left':
          this.callbacks.onPlayerLeft(msg.playerId);
          break;
        case 'pong': {
          const rtt = Math.max(0, Math.round(performance.now() - msg.clientTime));
          this.callbacks.onPingUpdate(rtt);
          break;
        }
        case 'error':
          this.callbacks.onServerError(msg.code, msg.message);
          if (!joined) {
            this.disconnect();
          }
          break;
      }
    });

    ws.addEventListener('close', (event) => {
      this.clearPingTimer();
      if (this.ws === ws) {
        this.ws = null;
      }
      if (!this.intentionalClose && joined) {
        const reason = event.reason || 'Connection to the host was closed.';
        this.callbacks.onDisconnect(reason);
      } else if (!this.intentionalClose && !joined) {
        this.callbacks.onServerError('CONNECTION_FAILED', 'Could not connect to the host server.');
      }
    });

    ws.addEventListener('error', () => {
      // Handled cleanly by close
    });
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

  sendSelectMap(mapId: MapId): void {
    this.send({ type: 'select_map', mapId });
  }

  sendStartMatch(): void {
    this.send({ type: 'start_match' });
  }

  sendRestartMatch(): void {
    this.send({ type: 'restart_match' });
  }

  sendNewMatch(): void {
    this.send({ type: 'new_match' });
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
    this.send({ type: 'ping', clientTime: performance.now() });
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
