export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const MIN_MATCH_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const DEFAULT_PORT = 3000;
export const WS_PATH = '/ws';

// Hollow floating ring / buoy dimensions (configurable for balancing)
export const BUOY_RING_RADIUS = 2.05;
export const BUOY_TUBE_RADIUS = 0.42;
export const BUOY_GRIP_RADIUS = BUOY_RING_RADIUS + BUOY_TUBE_RADIUS * 0.9; // ~2.43 m outer rim
export const PLAYER_HANG_EXTENT = 0.92; // Hanging swimmer body extension into surrounding water

// Combined collision radius of buoy + hanging outer players (~6.7 m total diameter)
export const COMBINED_BUOY_RADIUS = BUOY_GRIP_RADIUS + PLAYER_HANG_EXTENT;

export const RAFT = {
  ringRadius: BUOY_RING_RADIUS,
  tubeRadius: BUOY_TUBE_RADIUS,
  gripRadius: BUOY_GRIP_RADIUS,
  // Combined footprint used for bank & obstacle collisions
  radius: COMBINED_BUOY_RADIUS,
  thickness: 0.42,
  characterScale: 0.56,
  playerArcMarginRad: 0.14,
  mass: 12,
  // Thin hollow ring inertia: M * R^2
  inertia: 12 * BUOY_RING_RADIUS * BUOY_RING_RADIUS,
  waterLinearDrag: 10.2,
  waterQuadDrag: 1.3,
  waterAngularDrag: 62,
  waterQuadAngularDrag: 20,
  gravityY: 28,
  arenaLimit: 1600
} as const;

export const PLAYER_PHYSICS = {
  // Tangential swim speed along outer perimeter (rad/s = moveSpeed / gripRadius)
  arcMoveSpeed: 2.35,
  aimMaxOffsetRad: 0.55,
  aimTurnSpeed: 9.0,
  maxGas: 100,
  // ~12.0s continuous fart propulsion, ~6.0s full regeneration
  fartCostPerSecond: 100 / 12,
  fartMinGasToStart: 3,
  fartThrustForce: 160,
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
  distance: 25.5,
  height: 19.2,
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
