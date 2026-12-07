export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const MIN_MATCH_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const DEFAULT_PORT = 3000;
export const WS_PATH = '/ws';

export const SHARED_LIVES_DEFAULT = 3;
export const COLLISION_INVULN_MS = 1600;
export const DAMAGE_SPEED_THRESHOLD = 2.2;
export const COUNTDOWN_DURATION_MS = 3000;
export const HOST_MIGRATION_GRACE_MS = 5000;

// Hollow floating ring / buoy dimensions (configurable for balancing)
export const BUOY_RING_RADIUS = 2.05;
export const BUOY_TUBE_RADIUS = 0.42;
export const BUOY_GRIP_RADIUS = BUOY_RING_RADIUS + BUOY_TUBE_RADIUS * 0.9; // ~2.43 m outer rim
export const PLAYER_HANG_EXTENT = 0.92;

// Combined collision radius of buoy + hanging outer players (~6.7 m total diameter)
export const COMBINED_BUOY_RADIUS = BUOY_GRIP_RADIUS + PLAYER_HANG_EXTENT;

export const RAFT = {
  ringRadius: BUOY_RING_RADIUS,
  tubeRadius: BUOY_TUBE_RADIUS,
  gripRadius: BUOY_GRIP_RADIUS,
  radius: COMBINED_BUOY_RADIUS,
  thickness: 0.42,
  characterScale: 0.56,
  playerArcMarginRad: 0.14,
  mass: 12,
  inertia: 12 * BUOY_RING_RADIUS * BUOY_RING_RADIUS,
  waterLinearDrag: 10.2,
  waterQuadDrag: 1.3,
  waterAngularDrag: 62,
  waterQuadAngularDrag: 20,
  gravityY: 28,
  arenaLimit: 1600
} as const;

export const PLAYER_PHYSICS = {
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

export type AnimalSpecies = 'pig' | 'duck' | 'frog' | 'fox' | 'bunny' | 'bear' | 'cat' | 'panda';
export type AccessoryId = 'none' | 'sunglasses' | 'snorkel' | 'bandana' | 'propeller';
export type BuoySkinId = 'classic' | 'flamingo' | 'donut' | 'hazard' | 'pirate_wheel';

export interface BuoySkinDef {
  id: BuoySkinId;
  name: string;
  tagline: string;
  baseColor: string;
  accentColor: string;
}

export const BUOY_SKINS: readonly BuoySkinDef[] = [
  {
    id: 'classic',
    name: 'Classic Lifebuoy',
    tagline: 'Bright white & rope trim',
    baseColor: '#f8fafc',
    accentColor: '#fef08a'
  },
  {
    id: 'flamingo',
    name: 'Pink Flamingo',
    tagline: 'Pool party floatie',
    baseColor: '#f472b6',
    accentColor: '#fb7185'
  },
  {
    id: 'donut',
    name: 'Sprinkle Donut',
    tagline: 'Glazed & sugary',
    baseColor: '#d97706',
    accentColor: '#fbcfe8'
  },
  {
    id: 'hazard',
    name: 'Toxic Tube',
    tagline: 'Caution-striped rubber',
    baseColor: '#facc15',
    accentColor: '#1e293b'
  },
  {
    id: 'pirate_wheel',
    name: 'Captain Ring',
    tagline: 'Oak planks & brass pegs',
    baseColor: '#78350f',
    accentColor: '#f59e0b'
  }
];

export interface AnimalTheme {
  species: AnimalSpecies;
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

export const PLAYER_COLOR_PALETTE: readonly string[] = [
  '#FF5E7E',
  '#38BDF8',
  '#84CC16',
  '#FB923C',
  '#C084FC',
  '#FACC15',
  '#2DD4BF',
  '#F472B6',
  '#EF4444',
  '#6366F1'
];

export const ACCESSORY_LIST: readonly { id: AccessoryId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'sunglasses', label: 'Shades' },
  { id: 'snorkel', label: 'Snorkel' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'propeller', label: 'Cap' }
];

export const INTERPOLATION_DELAY_MS = 55;
export const PING_INTERVAL_MS = 1000;
