/** Tiny procedural sound bank: no downloads, files or WebSocket audio payloads. */
export const FART_PROFILES = [
  { name: 'squeaky', duration: 0.28, pitch: 185, fall: 0.52, rasp: 0.21, flutter: 29 },
  { name: 'bass blast', duration: 0.68, pitch: 58, fall: 0.31, rasp: 0.37, flutter: 18 },
  { name: 'raspberry', duration: 0.49, pitch: 99, fall: 0.20, rasp: 0.54, flutter: 38 },
  { name: 'sputter', duration: 0.78, pitch: 76, fall: 0.40, rasp: 0.48, flutter: 13 },
  { name: 'pop', duration: 0.20, pitch: 148, fall: 0.66, rasp: 0.32, flutter: 46 },
  { name: 'trumpet', duration: 0.95, pitch: 115, fall: 0.18, rasp: 0.29, flutter: 24 }
] as const;

export const FART_SAMPLE_RATE = 24000;

function seededRandom(seed: number): () => number {
  let state = (seed | 0) || 0x13579bdf;
  return () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/** Fundamental, harmonics, noisy reed and irregular air-pressure flutter. */
export function synthesizeFart(profileIndex: number, seed: number): Float32Array {
  const profile = FART_PROFILES[profileIndex] ?? FART_PROFILES[0];
  const random = seededRandom(seed);
  const duration = profile.duration * (0.83 + 0.34 * random());
  const pitch = profile.pitch * (0.82 + 0.38 * random());
  const samples = new Float32Array(Math.ceil(duration * FART_SAMPLE_RATE));
  let phase = 0;
  let rumble = 0;
  let flutterPhase = random() * Math.PI * 2;
  let pressure = 0;
  for (let n = 0; n < samples.length; n++) {
    const t = n / FART_SAMPLE_RATE;
    const progress = n / Math.max(1, samples.length - 1);
    const noise = random() * 2 - 1;
    rumble += (noise - rumble) * 0.18;
    pressure += (noise - pressure) * 0.013;
    const f = Math.max(26, pitch * (1 - profile.fall * progress) * (1 + pressure * 0.8 + 0.035 * Math.sin(t * 31)));
    phase += Math.PI * 2 * f / FART_SAMPLE_RATE;
    flutterPhase += Math.PI * 2 * profile.flutter * (1 + pressure * 0.65) / FART_SAMPLE_RATE;
    const pulsation = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(flutterPhase), profileIndex === 3 ? 3 : 1.5);
    const buzz = Math.tanh(2.15 * (Math.sin(phase) + 0.48 * Math.sin(phase * 2.02) + 0.21 * Math.sin(phase * 3.03)));
    const attack = Math.min(1, t / 0.025);
    const tail = Math.pow(Math.max(0, 1 - progress), 0.62);
    const endFade = Math.min(1, (samples.length - 1 - n) / (FART_SAMPLE_RATE * 0.035));
    samples[n] = Math.max(-0.85, Math.min(0.85,
      (buzz * (1 - profile.rasp) + rumble * profile.rasp * 2.2) * pulsation * attack * tail * endFade));
  }
  return samples;
}

export interface FartAudioPlayer { id: number; isFarting: boolean; connected: boolean; spectating: boolean; isLocal: boolean; }
export interface FartAudioEvent { playerId: number; profile: number; seed: number; isLocal: boolean; }
interface AudioState { active: boolean; lastAt: number; nextAt: number; profile: number; }

/** Emit one randomized sound on onset and further varied bursts while held. */
export class FartAudioScheduler {
  private readonly states = new Map<number, AudioState>();
  constructor(private readonly random: () => number = Math.random) {}

  reset(): void { this.states.clear(); }

  update(players: readonly FartAudioPlayer[], nowMs: number): FartAudioEvent[] {
    const events: FartAudioEvent[] = [];
    const activeIds = new Set<number>();
    for (const player of players) {
      if (!player.connected || player.spectating) continue;
      activeIds.add(player.id);
      const state = this.states.get(player.id) ?? { active: false, lastAt: -Infinity, nextAt: 0, profile: -1 };
      if (player.isFarting && ((!state.active && nowMs - state.lastAt >= 130) || nowMs >= state.nextAt)) {
        const total = FART_PROFILES.length;
        const candidate = Math.floor(this.random() * (state.profile < 0 ? total : total - 1));
        const profile = state.profile < 0 || candidate < state.profile ? candidate : candidate + 1;
        events.push({ playerId: player.id, profile, seed: Math.floor(this.random() * 0xffffffff), isLocal: player.isLocal });
        state.profile = profile;
        state.lastAt = nowMs;
        state.nextAt = nowMs + Math.max(400, FART_PROFILES[profile].duration * 1050) + 180 + this.random() * 280;
      }
      state.active = player.isFarting;
      this.states.set(player.id, state);
    }
    for (const id of this.states.keys()) if (!activeIds.has(id)) this.states.delete(id);
    return events;
  }
}
