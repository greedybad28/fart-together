import { FartAudioEvent, FartAudioPlayer, FartAudioScheduler, FART_SAMPLE_RATE, synthesizeFart } from '../shared/fartSound.js';

type LegacyAudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

export class FartAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private readonly scheduler = new FartAudioScheduler();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private enabled = true;

  constructor() {
    try { this.enabled = localStorage.getItem('ft_fart_audio') !== 'off'; } catch { /* storage can be disabled */ }
    // Chrome/Safari require a user interaction before playing audio.
    window.addEventListener('pointerdown', this.unlock, { passive: true, capture: true });
    window.addEventListener('keydown', this.unlock, { passive: true, capture: true });
  }

  isEnabled(): boolean { return this.enabled; }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    try { localStorage.setItem('ft_fart_audio', enabled ? 'on' : 'off'); } catch { /* optional */ }
    if (!enabled) this.stop();
    if (enabled) this.unlock();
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
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    } catch { /* Audio has no impact on gameplay if unsupported. */ }
  };

  private play(event: FartAudioEvent): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running' || this.voices.size >= 12) return;
    try {
      const pcm = synthesizeFart(event.profile, event.seed);
      const buffer = ctx.createBuffer(1, pcm.length, FART_SAMPLE_RATE);
      buffer.getChannelData(0).set(pcm);
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = event.isLocal ? 0.40 : 0.27;
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(this.master);
      this.voices.add(source);
      source.onended = () => { this.voices.delete(source); source.disconnect(); gain.disconnect(); };
      source.start();
    } catch { /* Keep animation and connection unaffected by audio failures. */ }
  }

  update(players: readonly FartAudioPlayer[], nowMs: number, active: boolean): void {
    if (!this.enabled || !active || document.hidden || this.ctx?.state !== 'running') {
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
