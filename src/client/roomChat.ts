import {
  CHAT_HISTORY_LIMIT, CHAT_MAX_CHARS, MatchPhase, RoomChatMessage, sanitizeChatText
} from '../shared/protocol.js';

export class RoomChat {
  private readonly overlay = document.getElementById('room-chat-overlay') as HTMLElement;
  private readonly log = document.getElementById('room-chat-log') as HTMLElement;
  private readonly subtitle = document.getElementById('room-chat-subtitle') as HTMLElement;
  private readonly liveNote = document.getElementById('room-chat-live-note') as HTMLElement;
  private readonly status = document.getElementById('room-chat-status') as HTMLElement;
  private readonly closeBtn = document.getElementById('room-chat-close') as HTMLButtonElement;
  private readonly form = document.getElementById('room-chat-form') as HTMLFormElement;
  private readonly input = document.getElementById('room-chat-input') as HTMLInputElement;
  private readonly sendBtn = document.getElementById('room-chat-send') as HTMLButtonElement;
  private readonly buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-room-chat]'));
  private roomCode = '';
  private ownId: number | null = null;
  private phase: MatchPhase = 'lobby';
  private unread = 0;
  private messages: RoomChatMessage[] = [];
  private pending: string | null = null;
  private pendingTimer: number | null = null;
  private connected = false;
  private trigger: HTMLButtonElement | null = null;

  constructor(private readonly send: (text: string) => boolean, private readonly onToggle: () => void) {
    this.input.maxLength = CHAT_MAX_CHARS;
    this.buttons.forEach(button => button.addEventListener('click', () => this.open(button)));
    this.closeBtn.addEventListener('click', () => this.close());
    this.overlay.addEventListener('click', event => { if (event.target === this.overlay) this.close(); });
    this.overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); this.close(); }
      if (event.key === 'Tab') {
        const focusable = [this.closeBtn, this.input, this.sendBtn].filter(el => !el.disabled);
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    this.form.addEventListener('submit', event => {
      event.preventDefault();
      const text = sanitizeChatText(this.input.value);
      if (!text || this.pending || !this.connected) return;
      if (!this.send(text)) { this.error('Connection lost. Your message was not sent.'); return; }
      this.pending = text;
      this.input.value = '';
      this.sendBtn.disabled = true;
      this.status.hidden = true;
      this.pendingTimer = window.setTimeout(() => this.error('No delivery confirmation. You can try again.'), 4000);
      this.input.focus({ preventScroll: true });
    });
    window.visualViewport?.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('scroll', this.resize);
    this.updateBadge();
  }

  isOpen(): boolean { return !this.overlay.hidden; }

  join(roomCode: string, ownId: number, history: RoomChatMessage[], phase: MatchPhase): void {
    if (this.roomCode !== roomCode) {
      this.leave();
    }
    this.roomCode = roomCode;
    this.ownId = ownId;
    this.connected = true;
    this.phase = phase;
    this.messages = [...new Map(history.map(message => [message.id, message])).values()]
      .sort((a, b) => a.id - b.id).slice(-CHAT_HISTORY_LIMIT);
    this.unread = 0;
    this.subtitle.textContent = `Room ${roomCode} · Only your crew can read this.`;
    this.liveNote.hidden = this.phase !== 'racing' && this.phase !== 'countdown';
    this.clearPending();
    this.status.hidden = true;
    this.renderHistory();
    this.updateBadge();
  }

  setPhase(phase: MatchPhase): void {
    if ((phase === 'countdown' || phase === 'racing') &&
        this.phase !== 'countdown' && this.phase !== 'racing') this.close(false);
    this.phase = phase;
    this.liveNote.hidden = phase !== 'racing' && phase !== 'countdown';
  }

  disconnect(): void {
    if (this.pending) this.error('Connection lost. Your message was not confirmed.');
    this.connected = false;
    this.sendBtn.disabled = true;
    this.close(false);
  }

  leave(): void {
    this.close(false);
    this.roomCode = ''; this.ownId = null; this.connected = false;
    this.messages = []; this.unread = 0; this.input.value = '';
    this.clearPending();
    this.status.hidden = true;
    this.renderHistory();
    this.updateBadge();
  }

  receive(roomCode: string, message: RoomChatMessage): void {
    if (roomCode !== this.roomCode || !this.roomCode || this.messages.some(m => m.id === message.id)) return;
    if (message.senderId === this.ownId && this.pending === message.text) this.clearPending();
    const atBottom = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 44;
    this.messages.push(message);
    if (this.messages.length > CHAT_HISTORY_LIMIT) this.messages.shift();
    this.log.querySelector('.chat-empty')?.remove();
    this.log.appendChild(this.messageElement(message));
    while (this.log.children.length > CHAT_HISTORY_LIMIT) this.log.firstElementChild?.remove();
    if (this.isOpen() && (atBottom || message.senderId === this.ownId)) this.log.scrollTop = this.log.scrollHeight;
    if (!this.isOpen() && message.senderId !== this.ownId) {
      this.unread = Math.min(99, this.unread + 1);
      this.updateBadge();
    }
  }

  error(message: string): void {
    if (this.pending && !this.input.value) this.input.value = this.pending;
    this.clearPending();
    this.status.textContent = message;
    this.status.hidden = false;
  }

  private clearPending(): void {
    if (this.pendingTimer !== null) window.clearTimeout(this.pendingTimer);
    this.pendingTimer = null; this.pending = null;
    this.sendBtn.disabled = !this.connected;
  }

  private open(button: HTMLButtonElement): void {
    if (!this.roomCode || !this.connected) return;
    this.trigger = button;
    this.overlay.hidden = false;
    this.unread = 0;
    this.updateBadge();
    this.onToggle();
    this.resize();
    this.log.scrollTop = this.log.scrollHeight;
    if (window.matchMedia('(pointer: coarse)').matches) this.closeBtn.focus({ preventScroll: true });
    else this.input.focus({ preventScroll: true });
  }

  private close(restoreFocus = true): void {
    if (this.overlay.hidden) return;
    this.input.blur();
    this.overlay.hidden = true;
    this.updateBadge();
    this.onToggle();
    if (restoreFocus && this.trigger && this.trigger.getClientRects().length > 0) this.trigger.focus({ preventScroll: true });
    this.trigger = null;
  }

  private resize = (): void => {
    if (!this.isOpen()) return;
    const viewport = window.visualViewport;
    if (viewport) {
      this.overlay.style.top = `${viewport.offsetTop}px`;
      this.overlay.style.height = `${viewport.height}px`;
      this.overlay.style.bottom = 'auto';
    }
  };

  private updateBadge(): void {
    this.buttons.forEach(button => {
      const badge = button.querySelector<HTMLElement>('.chat-unread');
      if (badge) { badge.textContent = String(this.unread); badge.hidden = !this.unread; }
      button.setAttribute('aria-expanded', String(this.isOpen()));
      button.setAttribute('aria-label', this.unread ? `Chat, ${this.unread} unread messages` : 'Crew chat');
    });
  }

  private renderHistory(): void {
    this.log.replaceChildren(...this.messages.map(message => this.messageElement(message)));
    if (!this.messages.length) {
      const empty = document.createElement('p');
      empty.className = 'chat-empty'; empty.textContent = 'No messages yet. Say hi to the crew!';
      this.log.appendChild(empty);
    }
    this.log.scrollTop = this.log.scrollHeight;
  }

  private messageElement(message: RoomChatMessage): HTMLElement {
    const item = document.createElement('article');
    const own = message.senderId === this.ownId;
    item.className = own ? 'chat-message own' : 'chat-message';
    const meta = document.createElement('div'); meta.className = 'chat-message-meta';
    const name = document.createElement('span'); name.className = 'chat-name';
    name.textContent = own ? 'You' : message.senderName;
    name.style.color = message.senderColor;
    const time = document.createElement('time'); time.className = 'chat-time';
    time.textContent = new Date(message.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    meta.append(name, time);
    const body = document.createElement('p'); body.className = 'chat-text';
    // Messages are plain text; never interpret player-supplied HTML.
    body.textContent = message.text;
    body.dir = 'auto';
    item.append(meta, body);
    return item;
  }
}
