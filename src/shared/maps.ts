import type { ObstacleDef } from './obstacles.js';
import type { RiverWaypoint } from './river.js';

export type MapId = 'jungle_expedition' | 'waterpark_mayhem' | 'pirate_panic';

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface MapTheme {
  skyColor: string;
  fogColor: string;
  waterColor: string;
  bankColor: string;
  cliffColor: string;
  sceneryKind: 'jungle' | 'waterpark' | 'pirate';
}

export interface GameMapDef {
  id: MapId;
  name: string;
  difficulty: 'Easy–Medium' | 'Medium' | 'Hard';
  targetTime: string;
  sectionCount: number;
  summary: string;
  startZ: number;
  finishX: number;
  finishY: number;
  finishZ: number;
  finishRadius: number;
  waterDragMultiplier: number;
  angularDragMultiplier: number;
  theme: MapTheme;
  waypoints: readonly RiverWaypoint[];
  shortcutWaypoints?: readonly RiverWaypoint[];
  checkpoints: readonly CheckpointDef[];
  obstacles: readonly ObstacleDef[];
}

export const GAME_MAPS: readonly GameMapDef[] = [
  // =========================================================================
  // MAP 01: JUNGLE EXPEDITION (18 sections, ~680m winding river, 5-7 min)
  // =========================================================================
  {
    id: 'jungle_expedition',
    name: 'Jungle Expedition',
    difficulty: 'Easy–Medium',
    targetTime: '5–7 min',
    sectionCount: 18,
    summary:
      'Long tropical jungle river with waterfalls, bamboo gates, stone arches, swinging logs, ramps, and a giant whirlpool.',
    startZ: 0,
    finishX: 6,
    finishY: -10,
    finishZ: -640,
    finishRadius: 9.0,
    waterDragMultiplier: 1.0,
    angularDragMultiplier: 1.0,
    theme: {
      skyColor: '#67e8f9',
      fogColor: '#a5f3fc',
      waterColor: '#0ea5e9',
      bankColor: '#22c55e',
      cliffColor: '#78716c',
      sceneryKind: 'jungle'
    },
    waypoints: [
      { x: 0, y: 0, z: 10, halfWidth: 22 },
      { x: 0, y: 0, z: -30, halfWidth: 20 },
      { x: 14, y: 0, z: -75, halfWidth: 16 },
      { x: 24, y: 0, z: -120, halfWidth: 15 },
      { x: 12, y: 0, z: -165, halfWidth: 16 },
      { x: -12, y: 0, z: -210, halfWidth: 15 },
      { x: -24, y: -4.5, z: -255, halfWidth: 14 }, // Waterfall drop
      { x: -20, y: -4.5, z: -300, halfWidth: 11.5 }, // Narrow cliff passage
      { x: -6, y: -4.5, z: -345, halfWidth: 15 },
      { x: 16, y: -4.5, z: -395, halfWidth: 17 }, // Recovery pool + sliding barriers
      { x: 22, y: -4.5, z: -440, halfWidth: 18 }, // Whirlpool lagoon
      { x: 6, y: -4.5, z: -485, halfWidth: 15 }, // Bamboo slalom
      { x: -14, y: -7.5, z: -535, halfWidth: 14 }, // Second waterfall + arches
      { x: -8, y: -10, z: -585, halfWidth: 15 }, // Final sprint
      { x: 6, y: -10, z: -645, halfWidth: 21 } // Finish temple lagoon
    ],
    checkpoints: [
      { id: 'je-cp1', x: 16, y: 0, z: -85, radius: 9.5 },
      { id: 'je-cp2', x: 10, y: 0, z: -175, radius: 9.5 },
      { id: 'je-cp3', x: -22, y: -4.5, z: -270, radius: 9.5 },
      { id: 'je-cp4', x: 12, y: -4.5, z: -385, radius: 9.5 },
      { id: 'je-cp5', x: 8, y: -4.5, z: -482, radius: 9.5 },
      { id: 'je-cp6', x: -11, y: -9.5, z: -570, radius: 9.5 }
    ],
    obstacles: [
      // S2: Gentle winding river current
      { id: 'je-cur1', type: 'current_zone', kind: 'current', x: 6, y: 0, z: -52, width: 14, depth: 26, forceX: 28, forceZ: -65 },
      // S3: Moving bamboo gate
      { id: 'je-gate1', type: 'timed_gate', kind: 'bamboo_gate', x: 19, y: 0, z: -98, maxGap: 12.5, leafWidth: 11, depth: 1.8, period: 5.5, phase: 0 },
      // S4: Rotating wooden logs
      { id: 'je-log1', type: 'rotating_bar', kind: 'log', x: 22, y: 0, z: -135, length: 11.5, thickness: 1.4, speed: 0.85, phase: 0.2 },
      { id: 'je-log2', type: 'rotating_bar', kind: 'log', x: 14, y: 0, z: -158, length: 11, thickness: 1.4, speed: -0.95, phase: 1.1 },
      // S5: Rocky obstacle field
      { id: 'je-rock1', type: 'static_circle', kind: 'rock', x: -2, y: 0, z: -190, radius: 2.3 },
      { id: 'je-rock2', type: 'static_circle', kind: 'rock', x: -16, y: 0, z: -202, radius: 2.5 },
      { id: 'je-rock3', type: 'static_circle', kind: 'rock', x: -6, y: 0, z: -220, radius: 2.2 },
      // S6: Waterfall strong current
      { id: 'je-wf1', type: 'current_zone', kind: 'waterfall', x: -18, y: -2.2, z: -234, width: 16, depth: 34, forceX: -24, forceZ: -120 },
      // S7: Narrow cliff passage boulders
      { id: 'je-cliff1', type: 'static_box', kind: 'cliff', x: -30, y: -4.5, z: -292, width: 8, depth: 16 },
      { id: 'je-cliff2', type: 'static_box', kind: 'cliff', x: -10, y: -4.5, z: -292, width: 8, depth: 16 },
      // S8: Jump ramp over fallen stone
      { id: 'je-ramp1', type: 'ramp', kind: 'ramp', x: -14, y: -4.5, z: -322, width: 9.5, length: 10, height: 1.8, angle: -0.25, launchVy: 9.5, boostSpeed: 7.5 },
      { id: 'je-rock4', type: 'static_box', kind: 'rock', x: -10, y: -4.5, z: -334, width: 10, depth: 2.6, angle: -0.25 },
      // S9: Side-to-side sliding barriers
      { id: 'je-slide1', type: 'moving_box', kind: 'pool_barrier', x: 4, y: -4.5, z: -362, width: 8.5, depth: 2.2, ampX: 8, ampZ: 0, speed: 1.15, phase: 0 },
      { id: 'je-slide2', type: 'moving_box', kind: 'pool_barrier', x: 14, y: -4.5, z: -380, width: 8.5, depth: 2.2, ampX: 8, ampZ: 0, speed: 1.25, phase: 2.1 },
      // S10: Floating barrels
      { id: 'je-bar1', type: 'drifting_circle', kind: 'barrel', startX: 4, endX: 28, y: -4.5, z: -404, radius: 1.7, speed: 0.2, phase: 0.1 },
      { id: 'je-bar2', type: 'drifting_circle', kind: 'barrel', startX: 28, endX: 4, y: -4.5, z: -416, radius: 1.8, speed: 0.24, phase: 0.6 },
      // S11: Swinging jungle log
      { id: 'je-swing1', type: 'swinging_pendulum', kind: 'vine_log', pivotX: 20, pivotY: -4.5, pivotZ: -432, armLength: 11, maxAngle: 0.85, speed: 1.35, radius: 1.8, phase: 0 },
      // S12-13: Large whirlpool in calm pool
      { id: 'je-whirl1', type: 'whirlpool', kind: 'whirlpool', x: 18, y: -4.5, z: -456, radius: 12.5, pullForce: 95, swirlForce: 135, swirlDir: 1 },
      // S14: Bamboo slalom
      { id: 'je-slalom1', type: 'static_circle', kind: 'bamboo_gate', x: 12, y: -4.5, z: -478, radius: 2.0 },
      { id: 'je-slalom2', type: 'static_circle', kind: 'bamboo_gate', x: -2, y: -4.5, z: -494, radius: 2.0 },
      { id: 'je-slalom3', type: 'static_circle', kind: 'bamboo_gate', x: 4, y: -4.5, z: -510, radius: 2.0 },
      // S15: Stone archways
      { id: 'je-arch1', type: 'archway', kind: 'archway', x: -10, y: -6.8, z: -528, openingWidth: 12.5, pillarWidth: 4.5, depth: 4, angle: 0.2 },
      { id: 'je-arch2', type: 'archway', kind: 'archway', x: -12, y: -8.5, z: -556, openingWidth: 12.0, pillarWidth: 4.5, depth: 4, angle: -0.1 },
      // S16: Speed boost zone into final sprint
      { id: 'je-boost1', type: 'current_zone', kind: 'boost', x: -10, y: -10, z: -578, width: 9, depth: 20, forceX: 15, forceZ: -145 },
      // S17: Final obstacle sprint (gate + rotating log)
      { id: 'je-gate2', type: 'timed_gate', kind: 'bamboo_gate', x: -2, y: -10, z: -604, maxGap: 12.0, leafWidth: 10, depth: 1.8, period: 4.6, phase: 1.2 },
      { id: 'je-log3', type: 'rotating_bar', kind: 'log', x: 3, y: -10, z: -622, length: 11.5, thickness: 1.5, speed: 1.2, phase: 0.5 }
    ]
  },

  // =========================================================================
  // MAP 02: WATERPARK MAYHEM (19 sections, ~780m colorful slides, 7-10 min)
  // =========================================================================
  {
    id: 'waterpark_mayhem',
    name: 'Waterpark Mayhem',
    difficulty: 'Medium',
    targetTime: '7–10 min',
    sectionCount: 19,
    summary:
      'Colourful waterpark channels with elevated slides, boost ramps, spinning paddles, wave zones, and bouncing inflatables.',
    startZ: 0,
    finishX: 0,
    finishY: -18,
    finishZ: -740,
    finishRadius: 9.5,
    waterDragMultiplier: 0.88,
    angularDragMultiplier: 0.92,
    theme: {
      skyColor: '#38bdf8',
      fogColor: '#bae6fd',
      waterColor: '#06b6d4',
      bankColor: '#fbbf24',
      cliffColor: '#f43f5e',
      sceneryKind: 'waterpark'
    },
    waypoints: [
      { x: 0, y: 0, z: 10, halfWidth: 21 },
      { x: -12, y: 0, z: -40, halfWidth: 16 },
      { x: -22, y: 0, z: -90, halfWidth: 15 },
      { x: -8, y: 0, z: -140, halfWidth: 16 },
      { x: 16, y: 0, z: -190, halfWidth: 16 },
      { x: 26, y: -6, z: -250, halfWidth: 13 }, // Elevated downhill slide 1
      { x: 18, y: -8, z: -305, halfWidth: 16 },
      { x: 0, y: -8, z: -360, halfWidth: 18 }, // Wave zone pool
      { x: -20, y: -8, z: -415, halfWidth: 17 }, // Whirlpool + bouncing bumpers
      { x: -24, y: -12, z: -475, halfWidth: 12 }, // High-speed narrow flume
      { x: -10, y: -12, z: -535, halfWidth: 16 },
      { x: 16, y: -12, z: -595, halfWidth: 17 },
      { x: 14, y: -18, z: -655, halfWidth: 15 }, // Downhill slide 2 -> gauntlet
      { x: 0, y: -18, z: -745, halfWidth: 22 }
    ],
    checkpoints: [
      { id: 'wp-cp1', x: -19, y: 0, z: -95, radius: 9.5 },
      { id: 'wp-cp2', x: 16, y: 0, z: -192, radius: 9.5 },
      { id: 'wp-cp3', x: 18, y: -8, z: -305, radius: 9.5 },
      { id: 'wp-cp4', x: -16, y: -8, z: -405, radius: 9.5 },
      { id: 'wp-cp5', x: -16, y: -12, z: -515, radius: 9.5 },
      { id: 'wp-cp6', x: 14, y: -15, z: -625, radius: 9.5 }
    ],
    obstacles: [
      // S1-2: Warm-up moving logs
      { id: 'wp-mlog1', type: 'moving_box', kind: 'log', x: -8, y: 0, z: -35, width: 9, depth: 2.0, ampX: 7, ampZ: 0, speed: 1.2, phase: 0 },
      { id: 'wp-mlog2', type: 'moving_box', kind: 'log', x: -20, y: 0, z: -72, width: 9, depth: 2.0, ampX: 7, ampZ: 0, speed: 1.35, phase: 1.7 },
      // S3: Multiple rotating paddles
      { id: 'wp-pad1', type: 'rotating_bar', kind: 'paddle', x: -16, y: 0, z: -115, length: 12, thickness: 1.4, speed: 1.3, phase: 0 },
      { id: 'wp-pad2', type: 'rotating_bar', kind: 'paddle', x: 2, y: 0, z: -155, length: 12, thickness: 1.4, speed: -1.35, phase: 0.8 },
      // S4: Large boost ramp
      { id: 'wp-ramp1', type: 'ramp', kind: 'ramp', x: 12, y: 0, z: -182, width: 10, length: 11, height: 2.1, angle: -0.25, launchVy: 11.2, boostSpeed: 9.5 },
      // S5-6: Elevated water slide & downhill acceleration
      { id: 'wp-slideBoost', type: 'current_zone', kind: 'boost', x: 22, y: -3, z: -225, width: 12, depth: 36, forceX: 16, forceZ: -175 },
      // S7: Alternating opening & closing gates
      { id: 'wp-gate1', type: 'timed_gate', kind: 'pool_gate', x: 22, y: -7.2, z: -275, maxGap: 12.5, leafWidth: 11, depth: 2.0, period: 4.4, phase: 0 },
      { id: 'wp-gate2', type: 'timed_gate', kind: 'pool_gate', x: 16, y: -8, z: -312, maxGap: 12.5, leafWidth: 11, depth: 2.0, period: 4.4, phase: Math.PI },
      // S8: Moving floating platforms
      { id: 'wp-plat1', type: 'moving_box', kind: 'platform', x: 6, y: -8, z: -340, width: 8.5, depth: 4.2, ampX: 8.5, ampZ: 0, speed: 1.25, phase: 0.5 },
      // S9: Artificial wave zone
      { id: 'wp-wave1', type: 'current_zone', kind: 'wave', x: -4, y: -8, z: -372, width: 22, depth: 28, forceX: 95, forceZ: -70, waveFreq: 2.6 },
      // S10: Giant swinging inflatable obstacle
      { id: 'wp-infSwing', type: 'swinging_pendulum', kind: 'inflatable', pivotX: -14, pivotY: -8, pivotZ: -398, armLength: 12, maxAngle: 0.9, speed: 1.5, radius: 2.2, phase: 0 },
      // S11: Whirlpool splash bowl
      { id: 'wp-whirl1', type: 'whirlpool', kind: 'whirlpool', x: -20, y: -8, z: -432, radius: 13, pullForce: 105, swirlForce: 150, swirlDir: -1 },
      // S12: Bouncing inflatable bumpers
      { id: 'wp-bmp1', type: 'bouncing_bumper', kind: 'inflatable', x: -27, y: -10, z: -456, radius: 2.1, ampX: 4, ampZ: 0, speed: 1.4, phase: 0, bounceSpeed: 10.5 },
      { id: 'wp-bmp2', type: 'bouncing_bumper', kind: 'bumper', x: -18, y: -11.5, z: -472, radius: 2.1, ampX: 4, ampZ: 0, speed: 1.5, phase: 1.8, bounceSpeed: 10.5 },
      // S13: High-speed narrow flume channel
      { id: 'wp-flumeBoost', type: 'current_zone', kind: 'boost', x: -21, y: -12, z: -498, width: 11, depth: 36, forceX: 25, forceZ: -195 },
      { id: 'wp-flumeRamp', type: 'ramp', kind: 'ramp', x: -14, y: -12, z: -524, width: 10, length: 10, height: 2.0, angle: -0.35, launchVy: 10.8, boostSpeed: 9.0 },
      // S14: Multiple moving barriers
      { id: 'wp-mbar1', type: 'moving_box', kind: 'pool_barrier', x: 4, y: -12, z: -566, width: 9, depth: 2.2, ampX: 8, ampZ: 0, speed: 1.55, phase: 0 },
      { id: 'wp-mbar2', type: 'moving_box', kind: 'pool_barrier', x: 14, y: -12, z: -588, width: 9, depth: 2.2, ampX: 8, ampZ: 0, speed: 1.65, phase: 2.2 },
      // S15-16: Final downhill sprint + gauntlet (paddles + bumpers + gate)
      { id: 'wp-pad3', type: 'rotating_bar', kind: 'paddle', x: 15, y: -16, z: -640, length: 12.5, thickness: 1.5, speed: 1.45, phase: 0.3 },
      { id: 'wp-bmp3', type: 'bouncing_bumper', kind: 'bumper', x: 8, y: -18, z: -676, radius: 2.2, ampX: 6.5, ampZ: 0, speed: 1.7, phase: 0.4, bounceSpeed: 11 },
      { id: 'wp-gate3', type: 'timed_gate', kind: 'pool_gate', x: 3, y: -18, z: -708, maxGap: 12, leafWidth: 11, depth: 2.2, period: 4.0, phase: 0.5 }
    ]
  },

  // =========================================================================
  // MAP 03: PIRATE PANIC (20 sections, ~880m + hidden shortcut, 8-12 min)
  // =========================================================================
  {
    id: 'pirate_panic',
    name: 'Pirate Panic',
    difficulty: 'Hard',
    targetTime: '8–12 min',
    sectionCount: 20,
    summary:
      'Treacherous pirate cove with shipwrecks, chain barrels, skull caves, falling rocks, knockback mines, whirlpools, and a secret shortcut.',
    startZ: 0,
    finishX: 0,
    finishY: -12,
    finishZ: -840,
    finishRadius: 9.8,
    waterDragMultiplier: 0.94,
    angularDragMultiplier: 0.9,
    theme: {
      skyColor: '#38bdf8',
      fogColor: '#99f6e4',
      waterColor: '#0f766e',
      bankColor: '#d97706',
      cliffColor: '#44403c',
      sceneryKind: 'pirate'
    },
    waypoints: [
      { x: 0, y: 0, z: 12, halfWidth: 22 },
      { x: 14, y: 0, z: -45, halfWidth: 16 },
      { x: 24, y: 0, z: -100, halfWidth: 15 },
      { x: 10, y: 0, z: -160, halfWidth: 17 },
      { x: -16, y: 0, z: -220, halfWidth: 17 },
      { x: -24, y: -3, z: -280, halfWidth: 15 },
      { x: -12, y: -3, z: -340, halfWidth: 16 },
      { x: 12, y: -3, z: -400, halfWidth: 16 }, // Skull cave entrance + split before shortcut
      { x: 22, y: -3, z: -460, halfWidth: 11.5 }, // Main cave passage (falling rocks!)
      { x: 18, y: -6, z: -520, halfWidth: 12 },
      { x: 4, y: -6, z: -580, halfWidth: 17 }, // Rejoin cove + mines
      { x: -18, y: -6, z: -640, halfWidth: 18 }, // Treasure island cove
      { x: -14, y: -10, z: -705, halfWidth: 15 }, // Final pirate gauntlet
      { x: -4, y: -12, z: -770, halfWidth: 14 },
      { x: 0, y: -12, z: -845, halfWidth: 23 } // Treasure galleon finish
    ],
    // Hidden shortcut branch cutting west through a mine-lined smuggling channel
    shortcutWaypoints: [
      { x: 12, y: -3, z: -400, halfWidth: 14 },
      { x: -18, y: -3, z: -445, halfWidth: 10.5 },
      { x: -22, y: -4.5, z: -495, halfWidth: 10.5 },
      { x: -10, y: -6, z: -545, halfWidth: 11.5 },
      { x: 4, y: -6, z: -580, halfWidth: 15 }
    ],
    checkpoints: [
      { id: 'pp-cp1', x: 22, y: 0, z: -98, radius: 9.5 },
      { id: 'pp-cp2', x: -14, y: 0, z: -215, radius: 9.5 },
      { id: 'pp-cp3', x: -14, y: -3, z: -335, radius: 9.5 },
      { id: 'pp-cp4', x: 12, y: -3, z: -400, radius: 10.5 },
      { id: 'pp-cp5', x: 4, y: -6, z: -580, radius: 10.5 },
      { id: 'pp-cp6', x: -16, y: -8, z: -670, radius: 9.5 },
      { id: 'pp-cp7', x: -5, y: -12, z: -768, radius: 9.5 }
    ],
    obstacles: [
      // S1-2: Current-powered acceleration channel
      { id: 'pp-cur1', type: 'current_zone', kind: 'current', x: 8, y: 0, z: -30, width: 15, depth: 34, forceX: 35, forceZ: -120 },
      // S3: Spinning wooden logs
      { id: 'pp-log1', type: 'rotating_bar', kind: 'log', x: 21, y: 0, z: -78, length: 12, thickness: 1.5, speed: 1.15, phase: 0 },
      { id: 'pp-log2', type: 'rotating_bar', kind: 'log', x: 18, y: 0, z: -128, length: 12, thickness: 1.5, speed: -1.25, phase: 0.9 },
      // S4: Swinging barrels suspended from chains
      { id: 'pp-swing1', type: 'swinging_pendulum', kind: 'chain_barrel', pivotX: 6, pivotY: 0, pivotZ: -165, armLength: 12, maxAngle: 0.9, speed: 1.65, radius: 1.9, phase: 0 },
      // S5: Large shipwrecks & floating debris
      { id: 'pp-wreck1', type: 'static_box', kind: 'shipwreck', x: -4, y: 0, z: -195, width: 11, depth: 4.5, angle: -0.35 },
      { id: 'pp-deb1', type: 'drifting_circle', kind: 'debris', startX: -30, endX: -2, y: 0, z: -225, radius: 1.9, speed: 0.24, phase: 0.1 },
      { id: 'pp-deb2', type: 'drifting_circle', kind: 'debris', startX: -2, endX: -30, y: 0, z: -242, radius: 2.0, speed: 0.21, phase: 0.5 },
      // S6: Whirlpool + reef ramp jump
      { id: 'pp-whirl1', type: 'whirlpool', kind: 'whirlpool', x: -22, y: -2.2, z: -272, radius: 12.5, pullForce: 115, swirlForce: 165, swirlDir: 1 },
      { id: 'pp-ramp1', type: 'ramp', kind: 'ramp', x: -18, y: -3, z: -312, width: 9.5, length: 10, height: 1.9, angle: 0.3, launchVy: 10.2, boostSpeed: 8.5 },
      // S7: Moving gates & rotating paddles
      { id: 'pp-gate1', type: 'timed_gate', kind: 'pirate_gate', x: -8, y: -3, z: -348, maxGap: 11.8, leafWidth: 11, depth: 2.0, period: 4.2, phase: 0 },
      { id: 'pp-pad1', type: 'rotating_bar', kind: 'paddle', x: 4, y: -3, z: -375, length: 12, thickness: 1.5, speed: 1.4, phase: 0.4 },
      // S8-9: Skull-shaped cave entrance & narrow cave passage with falling rocks!
      { id: 'pp-skull1', type: 'archway', kind: 'skull_cave', x: 17, y: -3, z: -425, openingWidth: 12.0, pillarWidth: 5.0, depth: 5, angle: -0.15 },
      { id: 'pp-frock1', type: 'falling_rock', kind: 'falling_rock', x: 20, y: -3, z: -454, radius: 2.3, period: 4.2, phase: 0.2 },
      { id: 'pp-frock2', type: 'falling_rock', kind: 'falling_rock', x: 22, y: -4.2, z: -484, radius: 2.4, period: 4.2, phase: 2.1 },
      { id: 'pp-frock3', type: 'falling_rock', kind: 'falling_rock', x: 18, y: -5.5, z: -514, radius: 2.3, period: 3.8, phase: 1.0 },
      // S10: Hidden shortcut mines & boost reward
      { id: 'pp-shortBoost', type: 'current_zone', kind: 'boost', x: -20, y: -3.8, z: -470, width: 10, depth: 30, forceX: 0, forceZ: -170 },
      { id: 'pp-mineShort1', type: 'mine', kind: 'mine', x: -19, y: -3.5, z: -446, radius: 1.65, ampX: 4.5, ampZ: 0, speed: 1.7, phase: 0, knockbackSpeed: 12.5 },
      { id: 'pp-mineShort2', type: 'mine', kind: 'mine', x: -16, y: -5.2, z: -518, radius: 1.65, ampX: 4.5, ampZ: 0, speed: 1.8, phase: 1.4, knockbackSpeed: 12.5 },
      // S11-12: Floating cartoon mines & treasure shipwreck cove
      { id: 'pp-mine1', type: 'mine', kind: 'mine', x: 6, y: -6, z: -565, radius: 1.7, ampX: 6.5, ampZ: 0, speed: 1.4, phase: 0, knockbackSpeed: 12.5 },
      { id: 'pp-mine2', type: 'mine', kind: 'mine', x: -8, y: -6, z: -610, radius: 1.75, ampX: 7, ampZ: 0, speed: 1.5, phase: 2.0, knockbackSpeed: 12.5 },
      { id: 'pp-wreck2', type: 'static_box', kind: 'shipwreck', x: -25, y: -6, z: -638, width: 10, depth: 4.5, angle: 0.35 },
      // S13-14: Final difficult gauntlet (whirlpool + swinging barrel + rotating paddle + mines + gate)
      { id: 'pp-whirl2', type: 'whirlpool', kind: 'whirlpool', x: -16, y: -8.5, z: -685, radius: 13, pullForce: 120, swirlForce: 175, swirlDir: -1 },
      { id: 'pp-swing2', type: 'swinging_pendulum', kind: 'chain_barrel', pivotX: -12, pivotY: -10.5, pivotZ: -725, armLength: 11.5, maxAngle: 0.9, speed: 1.75, radius: 1.9, phase: 0.7 },
      { id: 'pp-pad2', type: 'rotating_bar', kind: 'paddle', x: -6, y: -12, z: -760, length: 12.5, thickness: 1.5, speed: -1.5, phase: 0.2 },
      { id: 'pp-mine3', type: 'mine', kind: 'mine', x: -2, y: -12, z: -792, radius: 1.75, ampX: 6.5, ampZ: 0, speed: 1.8, phase: 0.5, knockbackSpeed: 13 },
      { id: 'pp-gate2', type: 'timed_gate', kind: 'pirate_gate', x: -1, y: -12, z: -814, maxGap: 11.5, leafWidth: 11, depth: 2.0, period: 3.8, phase: 0.3 }
    ]
  }
];

export const DEFAULT_MAP_ID: MapId = 'jungle_expedition';

export function getMapById(id: string | undefined): GameMapDef {
  return GAME_MAPS.find((m) => m.id === id) ?? GAME_MAPS[0];
}
