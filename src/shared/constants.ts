export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const MIN_MATCH_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const DEFAULT_PORT = 3000;
export const WS_PATH = '/ws';

export const RAFT = {
  radius: 5.4,
  thickness: 0.55,
  playerMaxRadius: 4.8,
  playerColliderRadius: 0.36,
  mass: 16,
  // Solid disk moment of inertia: 0.5 * M * R^2
  inertia: 0.5 * 16 * 5.4 * 5.4,
  waterLinearDrag: 14,
  waterQuadDrag: 1.8,
  waterAngularDrag: 220,
  waterQuadAngularDrag: 65,
  arenaLimit: 110
} as const;

export const PLAYER_PHYSICS = {
  moveSpeed: 5.2,
  turnSpeed: 12,
  maxGas: 100,
  fartCostPerSecond: 36,
  fartMinGasToStart: 8,
  fartThrustForce: 195,
  gasRegenIdle: 28
} as const;

export const COURSE = {
  startZ: 0,
  finishZ: -72,
  finishRadius: 7.5
} as const;

export interface AnimalTheme {
  species: 'pig' | 'duck' | 'frog' | 'fox' | 'bunny' | 'bear' | 'cat' | 'panda';
  label: string;
  color: string;
  accent: string;
}

export const PLAYER_THEMES: readonly AnimalTheme[] = [
  { species: 'pig', label: 'Piggy', color: '#FF5E7E', accent: '#FDA4AF' },
  { species: 'duck', label: 'Duck', color: '#38BDF8', accent: '#FACC15' },
  { species: 'frog', label: 'Frog', color: '#84CC16', accent: '#D9F99D' },
  { species: 'fox', label: 'Fox', color: '#FB923C', accent: '#FEF3C7' },
  { species: 'bunny', label: 'Bunny', color: '#C084FC', accent: '#F3E8FF' },
  { species: 'bear', label: 'Bear', color: '#F59E0B', accent: '#FDE68A' },
  { species: 'cat', label: 'Cat', color: '#2DD4BF', accent: '#CCFBF1' },
  { species: 'panda', label: 'Panda', color: '#F472B6', accent: '#1E293B' }
];

export const INTERPOLATION_DELAY_MS = 55;
export const PING_INTERVAL_MS = 1000;
