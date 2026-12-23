export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const MIN_MATCH_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const DEFAULT_PORT = 3000;
export const WS_PATH = '/ws';

export const SHARED_LIVES_DEFAULT = 3;
export const COLLISION_INVULN_MS = 1000;
export const DAMAGE_SPEED_THRESHOLD = 2.2;
export const MIN_OBSTACLE_KNOCKBACK_SPEED = 9.0;
export const COUNTDOWN_DURATION_MS = 3000;
export const HOST_MIGRATION_GRACE_MS = 5000;

// Hollow floating ring / buoy dimensions (configurable for balancing)
export const BUOY_RING_RADIUS = 2.05;
export const BUOY_TUBE_RADIUS = 0.44;
export const BUOY_GRIP_RADIUS = BUOY_RING_RADIUS + BUOY_TUBE_RADIUS * 0.92; // ~2.45 m outer rim
export const PLAYER_HANG_EXTENT = 0.92;

// Combined collision radius & effective diameter of buoy + hanging outer swimmers (~6.75 m total diameter)
export const COMBINED_BUOY_RADIUS = BUOY_GRIP_RADIUS + PLAYER_HANG_EXTENT;
export const EFFECTIVE_BUOY_RADIUS = COMBINED_BUOY_RADIUS;
export const EFFECTIVE_BUOY_DIAMETER = EFFECTIVE_BUOY_RADIUS * 2;
// The buoy tips once its centre is within this distance of an exposed lip.
export const CLIFF_EDGE_SUPPORT_MARGIN = COMBINED_BUOY_RADIUS * 0.45;

export const RAFT = {
  ringRadius: BUOY_RING_RADIUS,
  tubeRadius: BUOY_TUBE_RADIUS,
  gripRadius: BUOY_GRIP_RADIUS,
  radius: COMBINED_BUOY_RADIUS,
  effectiveDiameter: EFFECTIVE_BUOY_DIAMETER,
  thickness: 0.44,
  characterScale: 0.78,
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
  distance: 8.0,
  height: 7.2,
  fov: 48,
  lookAheadFactor: 0.24,
  forwardTargetOffset: 2.15
};

export type AnimalSpecies = 'pig' | 'duck' | 'frog' | 'fox' | 'bunny' | 'bear' | 'cat' | 'panda';
export type AccessoryId = 'none' | 'sunglasses' | 'snorkel' | 'bandana' | 'propeller';
export type BuoySkinId = 'classic' | 'flamingo' | 'donut' | 'vada' | 'hazard' | 'pirate_wheel' | 'watermelon' | 'space_ring' | 'choco_waffle';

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
    accentColor: '#ef4444'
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
    tagline: 'Pink icing & sprinkles',
    baseColor: '#d97706',
    accentColor: '#f472b6'
  },
  {
    id: 'vada',
    name: 'Crispy Vada',
    tagline: 'Golden fried medu vada!',
    baseColor: '#b45309',
    accentColor: '#fde68a'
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
  },
  { id: 'watermelon', name: 'Watermelon Splash', tagline: 'Juicy pink with green rind', baseColor: '#16a34a', accentColor: '#fb7185' },
  { id: 'space_ring', name: 'Cosmic UFO', tagline: 'Alien party saucer', baseColor: '#312e81', accentColor: '#22d3ee' },
  { id: 'choco_waffle', name: 'Choco Waffle', tagline: 'Toasty chocolate dip', baseColor: '#92400e', accentColor: '#fbbf24' }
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
