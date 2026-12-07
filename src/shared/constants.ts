export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const MIN_MATCH_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const DEFAULT_PORT = 3000;
export const WS_PATH = '/ws';

export const BOAT_RADIUS = 3.2;

export const RAFT = {
  radius: BOAT_RADIUS,
  thickness: 0.42,
  playerMaxRadius: BOAT_RADIUS * 0.85,
  playerColliderRadius: 0.22,
  characterScale: 0.62,
  mass: 12,
  // Solid disk moment of inertia: 0.5 * M * R^2
  inertia: 0.5 * 12 * BOAT_RADIUS * BOAT_RADIUS,
  waterLinearDrag: 10.5,
  waterQuadDrag: 1.35,
  waterAngularDrag: 82,
  waterQuadAngularDrag: 26,
  gravityY: 28,
  arenaLimit: 1200
} as const;

export const PLAYER_PHYSICS = {
  moveSpeed: 3.8,
  turnSpeed: 12,
  maxGas: 100,
  // ~12.0s continuous fart propulsion, ~6.0s full regeneration
  fartCostPerSecond: 100 / 12,
  fartMinGasToStart: 3,
  fartThrustForce: 155,
  gasRegenIdle: 100 / 6
} as const;

export interface CameraConfig {
  distance: number;
  height: number;
  fov: number;
  lookAheadFactor: number;
  forwardTargetOffset: number;
}

export const CAMERA_DEFAULTS: CameraConfig = {
  distance: 25.0,
  height: 18.8,
  fov: 60,
  lookAheadFactor: 0.68,
  forwardTargetOffset: 11.5
};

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
