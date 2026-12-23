/** Locally bundled, CC0 recorded fart clips. See docs/fart-audio-credits.md. */
export const FART_PROFILES = [
  { name: 'poot', duration: 0.864, file: 'poot.mp3' },
  { name: 'rattle', duration: 1.128, file: 'rattle.mp3' },
  { name: 'rasp', duration: 0.96, file: 'rasp.mp3' },
  { name: 'burst', duration: 1.248, file: 'burst.mp3' },
  { name: 'squeak', duration: 0.288, file: 'squeak.mp3' },
  { name: 'pop', duration: 0.36, file: 'pop.mp3' },
  { name: 'blat', duration: 0.504, file: 'blat.mp3' },
  { name: 'brap', duration: 0.84, file: 'brap.mp3' },
  { name: 'rumble', duration: 2.424, file: 'rumble.mp3' },
  { name: 'flabby', duration: 1.944, file: 'flabby.mp3' },
  { name: 'toot', duration: 0.912, file: 'toot.mp3' },
  { name: 'puff', duration: 0.792, file: 'puff.mp3' },
  { name: 'sputter', duration: 0.696, file: 'sputter.mp3' }
] as const;

export const FART_AUDIO_PATH = '/audio/farts-v2/';
export function fartPlaybackRate(seed: number): number {
  return 0.94 + (seed >>> 0) / 0xffffffff * 0.12;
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
        state.nextAt = nowMs + Math.max(400, FART_PROFILES[profile].duration * 1000 / 0.94) + 180 + this.random() * 280;
      }
      state.active = player.isFarting;
      this.states.set(player.id, state);
    }
    for (const id of this.states.keys()) if (!activeIds.has(id)) this.states.delete(id);
    return events;
  }
}
