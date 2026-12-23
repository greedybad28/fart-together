import { FartAudioEvent, FartAudioPlayer, FartAudioScheduler, FART_AUDIO_PATH, FART_PROFILES, fartPlaybackRate } from '../shared/fartSound.js';

type LegacyAudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

export class FartAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private readonly scheduler = new FartAudioScheduler();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private enabled = true;
  private downloads: Promise<ArrayBuffer | null>[] | null = null;
  private readonly buffers = new Map<number, AudioBuffer>();
  private decoding = false;
  private decoded = false;

  constructor() {
    try { this.enabled = localStorage.getItem('ft_fart_audio') !== 'off'; } catch { /* storage can be disabled */ }
    if (this.enabled) this.preload();
    // Chrome/Safari require a user interaction before playing audio.
    window.addEventListener('pointerdown', this.unlock, { passive: true, capture: true });
    window.addEventListener('keydown', this.unlock, { passive: true, capture: true });
  }

  isEnabled(): boolean { return this.enabled; }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    try { localStorage.setItem('ft_fart_audio', enabled ? 'on' : 'off'); } catch { /* optional */ }
    if (!enabled) this.stop();
    if (enabled) { this.preload(); this.unlock(); }
  }

  private preload(): void {
    if (this.downloads) return;
    this.downloads = FART_PROFILES.map(profile =>
      fetch(FART_AUDIO_PATH + profile.file)
        .then(response => response.ok ? response.arrayBuffer() : null)
        .catch(() => null));
  }

  private decode(ctx: AudioContext): void {
    if (this.decoding || this.decoded) return;
    this.preload();
    this.decoding = true;
    const downloads = this.downloads!;
    void Promise.all(downloads.map(async (download, index) => {
      try {
        const bytes = await download;
        if (bytes) this.buffers.set(index, await ctx.decodeAudioData(bytes.slice(0)));
      } catch { /* A bad clip must not silence the other recordings. */ }
    })).then(() => {
      this.decoding = false;
      this.decoded = this.buffers.size > 0;
      // If every clip failed (e.g. temporary network outage), retry on next gesture.
      if (!this.decoded) this.downloads = null;
    });
  }

  private unlock = (): void => {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AudioContextClass = window.AudioContext || (window as LegacyAudioWindow).webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        this.ctx = ctx;
        const master = ctx.createGain();
        master.gain.value = 0.62;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 16;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.12;
        master.connect(compressor);
        compressor.connect(ctx.destination);
        this.master = master;
        this.compressor = compressor;
      }
      this.decode(this.ctx);
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    } catch { /* Audio has no impact on gameplay if unsupported. */ }
  };

  private play(event: FartAudioEvent): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running' || this.voices.size >= 12) return;
    try {
      // Samples are decoded once, not downloaded or synthesized during gameplay.
      const available = Array.from(this.buffers.values());
      const buffer = this.buffers.get(event.profile) ?? available[event.seed % available.length];
      if (!buffer) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = event.isLocal ? 0.40 : 0.27;
      source.buffer = buffer;
      source.playbackRate.value = fartPlaybackRate(event.seed);
      source.connect(gain);
      gain.connect(this.master);
      this.voices.add(source);
      source.onended = () => { this.voices.delete(source); source.disconnect(); gain.disconnect(); };
      source.start();
    } catch { /* Keep animation and connection unaffected by audio failures. */ }
  }

  update(players: readonly FartAudioPlayer[], nowMs: number, active: boolean): void {
    if (!this.enabled || !active || document.hidden || this.ctx?.state !== 'running' || !this.buffers.size) {
      if (this.voices.size) this.stop();
      else this.scheduler.reset();
      return;
    }
    for (const event of this.scheduler.update(players, nowMs)) this.play(event);
  }

  private stop(): void {
    for (const voice of this.voices) {
      try { voice.stop(); } catch { /* Already finished. */ }
    }
    this.voices.clear();
    this.scheduler.reset();
  }
}
