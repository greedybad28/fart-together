import type { ObstacleDef } from './obstacles.js';

export type MapId = 'tropical_trouble' | 'waterpark_chaos' | 'frozen_farts' | 'pirate_panic';

export interface CheckpointDef {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface MapTheme {
  skyColor: string;
  fogColor: string;
  waterColor: string;
  bankColor: string;
  sceneryKind: 'jungle' | 'waterpark' | 'arctic' | 'pirate';
}

export interface GameMapDef {
  id: MapId;
  name: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Chaos';
  summary: string;
  riverHalfWidth: number;
  startZ: number;
  finishZ: number;
  finishRadius: number;
  waterDragMultiplier: number;
  angularDragMultiplier: number;
  theme: MapTheme;
  checkpoints: readonly CheckpointDef[];
  obstacles: readonly ObstacleDef[];
}

export const GAME_MAPS: readonly GameMapDef[] = [
  {
    id: 'tropical_trouble',
    name: 'Tropical Trouble',
    difficulty: 'Easy',
    summary: 'Jungle river with rotating logs, bamboo gates, currents, and narrow rock channels.',
    riverHalfWidth: 22,
    startZ: 0,
    finishZ: -156,
    finishRadius: 8.5,
    waterDragMultiplier: 1.0,
    angularDragMultiplier: 1.0,
    theme: {
      skyColor: '#38bdf8',
      fogColor: '#7dd3fc',
      waterColor: '#0284c7',
      bankColor: '#15803d',
      sceneryKind: 'jungle'
    },
    checkpoints: [
      { id: 'tt-cp1', x: 0, z: -42, radius: 9.5 },
      { id: 'tt-cp2', x: 4, z: -86, radius: 9.5 },
      { id: 'tt-cp3', x: -3, z: -124, radius: 9.5 }
    ],
    obstacles: [
      // Gentle downstream current
      {
        id: 'tt-cur1',
        type: 'current_zone',
        kind: 'current',
        x: 0,
        z: -26,
        width: 16,
        depth: 26,
        forceX: 0,
        forceZ: -55
      },
      // Rotating jungle log
      {
        id: 'tt-log1',
        type: 'rotating_bar',
        kind: 'log',
        x: 0,
        z: -32,
        length: 13,
        thickness: 1.6,
        speed: 0.85,
        phase: 0.4
      },
      // Narrow rock passage forcing angled steering
      {
        id: 'tt-rock-l1',
        type: 'static_box',
        kind: 'rock',
        x: -14.5,
        z: -60,
        width: 15,
        depth: 6
      },
      {
        id: 'tt-rock-r1',
        type: 'static_box',
        kind: 'rock',
        x: 15.5,
        z: -60,
        width: 13,
        depth: 6
      },
      // Cross current pushing sideways before bamboo gate
      {
        id: 'tt-cur2',
        type: 'current_zone',
        kind: 'current',
        x: 0,
        z: -74,
        width: 26,
        depth: 16,
        forceX: 68,
        forceZ: -20
      },
      // Periodically opening bamboo gate
      {
        id: 'tt-gate1',
        type: 'timed_gate',
        kind: 'bamboo_gate',
        x: 0,
        z: -98,
        maxGap: 14,
        leafWidth: 13,
        depth: 2.0,
        period: 5.5,
        phase: 0
      },
      // Final twin rotating logs
      {
        id: 'tt-log2',
        type: 'rotating_bar',
        kind: 'log',
        x: -8,
        z: -130,
        length: 10.5,
        thickness: 1.5,
        speed: -1.1,
        phase: 0
      },
      {
        id: 'tt-log3',
        type: 'rotating_bar',
        kind: 'log',
        x: 8,
        z: -136,
        length: 10.5,
        thickness: 1.5,
        speed: 1.1,
        phase: 1.2
      }
    ]
  },
  {
    id: 'waterpark_chaos',
    name: 'Waterpark Chaos',
    difficulty: 'Medium',
    summary: 'Turbo slide speed boosts, spinning waterwheel paddles, and sliding pool barriers.',
    riverHalfWidth: 23,
    startZ: 0,
    finishZ: -168,
    finishRadius: 8.5,
    waterDragMultiplier: 0.92,
    angularDragMultiplier: 0.95,
    theme: {
      skyColor: '#60a5fa',
      fogColor: '#bfdbfe',
      waterColor: '#06b6d4',
      bankColor: '#f59e0b',
      sceneryKind: 'waterpark'
    },
    checkpoints: [
      { id: 'wp-cp1', x: -5, z: -46, radius: 9.5 },
      { id: 'wp-cp2', x: 5, z: -92, radius: 9.5 },
      { id: 'wp-cp3', x: 0, z: -136, radius: 9.5 }
    ],
    obstacles: [
      // Speed boost slide pads
      {
        id: 'wp-boost1',
        type: 'current_zone',
        kind: 'boost',
        x: -6,
        z: -22,
        width: 9,
        depth: 18,
        forceX: 0,
        forceZ: -175
      },
      {
        id: 'wp-boost2',
        type: 'current_zone',
        kind: 'boost',
        x: 7,
        z: -68,
        width: 9,
        depth: 20,
        forceX: 0,
        forceZ: -185
      },
      {
        id: 'wp-boost3',
        type: 'current_zone',
        kind: 'boost',
        x: 0,
        z: -120,
        width: 10,
        depth: 20,
        forceX: 0,
        forceZ: -195
      },
      // Colorful ramp divider wall
      {
        id: 'wp-div1',
        type: 'static_box',
        kind: 'pool_barrier',
        x: 2,
        z: -36,
        width: 6,
        depth: 10
      },
      // Rotating waterwheel paddles
      {
        id: 'wp-pad1',
        type: 'rotating_bar',
        kind: 'paddle',
        x: 0,
        z: -56,
        length: 14,
        thickness: 1.5,
        speed: 1.25,
        phase: 0
      },
      // Side-to-side moving pool barriers
      {
        id: 'wp-mov1',
        type: 'moving_box',
        kind: 'pool_barrier',
        x: 0,
        z: -82,
        width: 11,
        depth: 2.6,
        ampX: 11,
        ampZ: 0,
        speed: 1.35,
        phase: 0
      },
      {
        id: 'wp-mov2',
        type: 'moving_box',
        kind: 'pool_barrier',
        x: 0,
        z: -106,
        width: 11,
        depth: 2.6,
        ampX: 11,
        ampZ: 0,
        speed: 1.5,
        phase: Math.PI
      },
      // Timed splash gate before finish
      {
        id: 'wp-gate1',
        type: 'timed_gate',
        kind: 'bamboo_gate',
        x: 0,
        z: -146,
        maxGap: 13.5,
        leafWidth: 14,
        depth: 2.2,
        period: 4.5,
        phase: 0.7
      }
    ]
  },
  {
    id: 'frozen_farts',
    name: 'Frozen Farts',
    difficulty: 'Hard',
    summary: 'Slick icy water with low drag, drifting ice floes, moving icebergs, and tight glacial gaps.',
    riverHalfWidth: 21,
    startZ: 0,
    finishZ: -162,
    finishRadius: 8.5,
    // Reduced water resistance creates dramatic ice drift & momentum
    waterDragMultiplier: 0.42,
    angularDragMultiplier: 0.55,
    theme: {
      skyColor: '#bae6fd',
      fogColor: '#e0f2fe',
      waterColor: '#0369a1',
      bankColor: '#f1f5f9',
      sceneryKind: 'arctic'
    },
    checkpoints: [
      { id: 'ff-cp1', x: 4, z: -44, radius: 9.5 },
      { id: 'ff-cp2', x: -5, z: -90, radius: 9.5 },
      { id: 'ff-cp3', x: 0, z: -132, radius: 9.5 }
    ],
    obstacles: [
      // Narrow icy chicane
      {
        id: 'ff-icew1',
        type: 'static_box',
        kind: 'ice_wall',
        x: -11,
        z: -28,
        width: 18,
        depth: 5.5,
        angle: 0.18
      },
      {
        id: 'ff-icew2',
        type: 'static_box',
        kind: 'ice_wall',
        x: 11,
        z: -54,
        width: 18,
        depth: 5.5,
        angle: -0.18
      },
      // Moving icebergs
      {
        id: 'ff-berg1',
        type: 'moving_box',
        kind: 'iceberg',
        x: 0,
        z: -74,
        width: 10,
        depth: 4.2,
        ampX: 9.5,
        ampZ: 0,
        speed: 1.05,
        phase: 0
      },
      // Drifting floating ice obstacles
      {
        id: 'ff-floe1',
        type: 'drifting_circle',
        kind: 'ice_floe',
        startX: -19,
        endX: 19,
        z: -102,
        radius: 2.4,
        speed: 0.18,
        phase: 0.1
      },
      {
        id: 'ff-floe2',
        type: 'drifting_circle',
        kind: 'ice_floe',
        startX: 19,
        endX: -19,
        z: -116,
        radius: 2.6,
        speed: 0.21,
        phase: 0.4
      },
      // Tight final icy corridor
      {
        id: 'ff-narrow-l',
        type: 'static_box',
        kind: 'ice_wall',
        x: -14.5,
        z: -142,
        width: 13,
        depth: 7
      },
      {
        id: 'ff-narrow-r',
        type: 'static_box',
        kind: 'ice_wall',
        x: 14.5,
        z: -142,
        width: 13,
        depth: 7
      }
    ]
  },
  {
    id: 'pirate_panic',
    name: 'Pirate Panic',
    difficulty: 'Chaos',
    summary: 'Pirate cove featuring shipwrecks, swinging barrels, drifting debris, and swirling whirlpools.',
    riverHalfWidth: 24,
    startZ: 0,
    finishZ: -170,
    finishRadius: 8.5,
    waterDragMultiplier: 0.95,
    angularDragMultiplier: 0.9,
    theme: {
      skyColor: '#38bdf8',
      fogColor: '#bae6fd',
      waterColor: '#0f766e',
      bankColor: '#ca8a04',
      sceneryKind: 'pirate'
    },
    checkpoints: [
      { id: 'pp-cp1', x: -6, z: -44, radius: 9.5 },
      { id: 'pp-cp2', x: 6, z: -92, radius: 9.5 },
      { id: 'pp-cp3', x: 0, z: -138, radius: 9.5 }
    ],
    obstacles: [
      // Sunken shipwreck hull obstacle
      {
        id: 'pp-wreck1',
        type: 'static_box',
        kind: 'shipwreck',
        x: 6,
        z: -28,
        width: 13,
        depth: 5,
        angle: -0.35
      },
      // Swirling whirlpool pulling & spinning the boat
      {
        id: 'pp-whirl1',
        type: 'whirlpool',
        kind: 'whirlpool',
        x: -5,
        z: -58,
        radius: 13.5,
        pullForce: 135,
        swirlForce: 185,
        swirlDir: 1
      },
      // Swinging pirate barrels
      {
        id: 'pp-swing1',
        type: 'swinging_pendulum',
        kind: 'barrel',
        pivotX: 0,
        pivotZ: -80,
        armLength: 14,
        maxAngle: 0.85,
        speed: 1.55,
        radius: 2.1,
        phase: 0
      },
      // Drifting barrel & plank debris
      {
        id: 'pp-deb1',
        type: 'drifting_circle',
        kind: 'debris',
        startX: -20,
        endX: 20,
        z: -102,
        radius: 2.1,
        speed: 0.22,
        phase: 0.2
      },
      {
        id: 'pp-deb2',
        type: 'drifting_circle',
        kind: 'debris',
        startX: 20,
        endX: -20,
        z: -114,
        radius: 2.3,
        speed: 0.19,
        phase: 0.7
      },
      // Second whirlpool + shipwreck gauntlet near finish
      {
        id: 'pp-whirl2',
        type: 'whirlpool',
        kind: 'whirlpool',
        x: 6,
        z: -132,
        radius: 13,
        pullForce: 140,
        swirlForce: 195,
        swirlDir: -1
      },
      {
        id: 'pp-wreck2',
        type: 'static_box',
        kind: 'shipwreck',
        x: -10,
        z: -148,
        width: 12,
        depth: 4.8,
        angle: 0.28
      }
    ]
  }
];

export const DEFAULT_MAP_ID: MapId = 'tropical_trouble';

export function getMapById(id: string | undefined): GameMapDef {
  return GAME_MAPS.find((m) => m.id === id) ?? GAME_MAPS[0];
}
