import type { ObstacleDef } from './obstacles.js';
import type { RiverWaypoint } from './river.js';

export type MapId = 'cliffhanger';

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
  sceneryKind: 'canyon';
}

export interface GameMapDef {
  id: MapId;
  name: string;
  difficulty: 'Hard';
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

/**
 * Map 01 (Sole Playable Adventure): "Cliffhanger"
 * 22 distinct canyon river sections (~1,160 m winding route, 18 m elevation drop),
 * sized around COMBINED_BUOY_RADIUS = 3.35 m (6.7 m combined buoy + hanging players diameter).
 */
export const GAME_MAPS: readonly GameMapDef[] = [
  {
    id: 'cliffhanger',
    name: 'Cliffhanger',
    difficulty: 'Hard',
    targetTime: '10–15 min',
    sectionCount: 22,
    summary:
      'Massive 22-section canyon river adventure with narrow cliff passages, waterfalls, swinging wooden hammers, downhill slides, dark caves, whirlpools, and ramp jumps.',
    startZ: 0,
    finishX: 6,
    finishY: 0,
    finishZ: -1150,
    finishRadius: 9.0,
    waterDragMultiplier: 0.96,
    angularDragMultiplier: 0.94,
    theme: {
      skyColor: '#38bdf8',
      fogColor: '#bae6fd',
      waterColor: '#0284c7',
      bankColor: '#84cc16',
      cliffColor: '#78716c',
      sceneryKind: 'canyon'
    },
    waypoints: [
      // 1. Calm starting area (y = 18m)
      { x: 0, y: 18, z: 12, halfWidth: 10.5 },
      { x: 0, y: 18, z: -38, halfWidth: 10.0 },
      // 2. Narrow winding cliff passage (1.5x combined diameter -> halfWidth ~5.1m)
      { x: 14, y: 18, z: -85, halfWidth: 5.2 },
      { x: 24, y: 18, z: -130, halfWidth: 5.4 },
      // 3. Moving wooden barriers + recovery widening
      { x: 14, y: 18, z: -175, halfWidth: 8.2 },
      // 4. Sharp bends with dangerous obstacles (rocks + mines)
      { x: -16, y: 18, z: -225, halfWidth: 7.8 },
      { x: -26, y: 18, z: -270, halfWidth: 7.6 },
      // 5. Rotating wooden logs
      { x: -12, y: 18, z: -320, halfWidth: 8.4 },
      // 6. Waterfall-powered currents (18m -> 13m)
      { x: 6, y: 13, z: -370, halfWidth: 7.8, isWaterfall: true },
      // 7. Narrow rocky slalom + calm eddy
      { x: 20, y: 13, z: -425, halfWidth: 5.8 },
      { x: 18, y: 13, z: -465, halfWidth: 9.2 }, // Recovery pool
      // 8. Swinging wooden hammers
      { x: 4, y: 13, z: -515, halfWidth: 8.4 },
      // 9. Downhill water slide (13m -> 8m)
      { x: -16, y: 8, z: -570, halfWidth: 6.4, isSlide: true },
      // 10. Alternating moving gates + recovery
      { x: -22, y: 8, z: -620, halfWidth: 8.5 },
      // 11. Floating barrels
      { x: -10, y: 8, z: -668, halfWidth: 8.8 },
      // 12. Cliffside hairpin turns
      { x: 24, y: 8, z: -720, halfWidth: 6.8 },
      { x: 30, y: 8, z: -768, halfWidth: 6.8 },
      { x: 4, y: 8, z: -815, halfWidth: 8.2 },
      // 13. Whirlpool chamber (wide cavern pool)
      { x: -14, y: 8, z: -865, halfWidth: 10.2 },
      // 14. Moving platforms + recovery
      { x: -22, y: 8, z: -915, halfWidth: 8.4 },
      // 15. Dark cave passage (8m -> 4m, narrow cave with falling rocks)
      { x: -12, y: 6, z: -965, halfWidth: 5.3, isCave: true },
      { x: 4, y: 4, z: -1012, halfWidth: 5.3, isCave: true },
      // 16. Rotating paddles + calm pool
      { x: 18, y: 4, z: -1052, halfWidth: 8.5 },
      // 17. Narrow passage with alternating obstacles
      { x: 22, y: 4, z: -1088, halfWidth: 5.5 },
      // 18-19. Ramp jump (4m -> 0m) + strong sideways water currents
      { x: 10, y: 0, z: -1118, halfWidth: 9.0, isWaterfall: true },
      // 20-22. Combined gauntlet -> final cliffside sprint -> finish gate
      { x: 6, y: 0, z: -1155, halfWidth: 10.5 }
    ],
    checkpoints: [
      { id: 'ch-cp1', x: 18, y: 18, z: -145, radius: 7.5 },
      { id: 'ch-cp2', x: -18, y: 18, z: -295, radius: 8.0 },
      { id: 'ch-cp3', x: 18, y: 13, z: -458, radius: 8.5 },
      { id: 'ch-cp4', x: -20, y: 8, z: -612, radius: 8.0 },
      { id: 'ch-cp5', x: 14, y: 8, z: -790, radius: 8.0 },
      { id: 'ch-cp6', x: -20, y: 8, z: -905, radius: 8.0 },
      { id: 'ch-cp7', x: 14, y: 4, z: -1042, radius: 8.0 },
      { id: 'ch-cp8', x: 12, y: 0, z: -1115, radius: 8.5 }
    ],
    obstacles: [
      // S2: Narrow winding cliff passage markers
      { id: 'ch-s2-rock', type: 'static_circle', kind: 'rock', x: 18, y: 18, z: -106, radius: 1.5 },
      // S3: Moving wooden barriers
      { id: 'ch-s3-bar1', type: 'moving_box', kind: 'log', x: 16, y: 18, z: -158, width: 6.2, depth: 1.6, ampX: 5.5, ampZ: 0, speed: 1.25, phase: 0 },
      { id: 'ch-s3-bar2', type: 'moving_box', kind: 'log', x: 6, y: 18, z: -182, width: 6.2, depth: 1.6, ampX: 5.5, ampZ: 0, speed: 1.35, phase: 2.0 },
      // S4: Sharp bends with dangerous obstacles (rocks + mine)
      { id: 'ch-s4-rock1', type: 'static_circle', kind: 'rock', x: -12, y: 18, z: -215, radius: 1.9 },
      { id: 'ch-s4-mine1', type: 'mine', kind: 'mine', x: -22, y: 18, z: -248, radius: 1.55, ampX: 3.8, ampZ: 0, speed: 1.4, phase: 0, knockbackSpeed: 11 },
      // S5: Rotating wooden logs
      { id: 'ch-s5-log1', type: 'rotating_bar', kind: 'log', x: -19, y: 18, z: -294, length: 9.2, thickness: 1.25, speed: 0.95, phase: 0 },
      { id: 'ch-s5-log2', type: 'rotating_bar', kind: 'log', x: -8, y: 18, z: -322, length: 9.2, thickness: 1.25, speed: -1.05, phase: 1.1 },
      // S6: Waterfall-powered currents
      { id: 'ch-s6-wf', type: 'current_zone', kind: 'waterfall', x: -2, y: 15.5, z: -348, width: 12, depth: 36, forceX: 35, forceZ: -120 },
      // S7: Narrow rocky slalom
      { id: 'ch-s7-sl1', type: 'static_circle', kind: 'rock', x: 14, y: 13, z: -400, radius: 1.6 },
      { id: 'ch-s7-sl2', type: 'static_circle', kind: 'rock', x: 22, y: 13, z: -422, radius: 1.6 },
      { id: 'ch-s7-sl3', type: 'static_circle', kind: 'rock', x: 16, y: 13, z: -442, radius: 1.5 },
      // S8: Swinging wooden hammers
      { id: 'ch-s8-ham1', type: 'swinging_pendulum', kind: 'hammer', pivotX: 11, pivotY: 13, pivotZ: -492, armLength: 9.5, maxAngle: 0.85, speed: 1.45, radius: 1.75, phase: 0 },
      { id: 'ch-s8-ham2', type: 'swinging_pendulum', kind: 'hammer', pivotX: 0, pivotY: 13, pivotZ: -520, armLength: 9.5, maxAngle: 0.85, speed: 1.55, radius: 1.75, phase: 1.8 },
      // S9: Downhill water slide boost
      { id: 'ch-s9-slide', type: 'current_zone', kind: 'boost', x: -8, y: 10.5, z: -545, width: 10, depth: 40, forceX: -48, forceZ: -155 },
      // S10: Alternating moving gates
      { id: 'ch-s10-gate1', type: 'timed_gate', kind: 'bamboo_gate', x: -19, y: 8, z: -592, maxGap: 9.6, leafWidth: 8.5, depth: 1.7, period: 4.5, phase: 0 },
      { id: 'ch-s10-gate2', type: 'timed_gate', kind: 'bamboo_gate', x: -20, y: 8, z: -624, maxGap: 9.6, leafWidth: 8.5, depth: 1.7, period: 4.5, phase: Math.PI },
      // S11: Floating barrels
      { id: 'ch-s11-bar1', type: 'drifting_circle', kind: 'barrel', startX: -22, endX: 0, y: 8, z: -654, radius: 1.6, speed: 0.22, phase: 0.1 },
      { id: 'ch-s11-bar2', type: 'drifting_circle', kind: 'barrel', startX: 4, endX: -18, y: 8, z: -676, radius: 1.6, speed: 0.25, phase: 0.5 },
      // S12: Cliffside hairpin turn rocks
      { id: 'ch-s12-rock1', type: 'static_circle', kind: 'cliff', x: 22, y: 8, z: -726, radius: 1.9 },
      { id: 'ch-s12-rock2', type: 'static_circle', kind: 'cliff', x: 16, y: 8, z: -782, radius: 1.9 },
      // S13: Whirlpool chamber
      { id: 'ch-s13-whirl', type: 'whirlpool', kind: 'whirlpool', x: -12, y: 8, z: -855, radius: 10.5, pullForce: 95, swirlForce: 145, swirlDir: 1 },
      // S14: Moving platforms
      { id: 'ch-s14-plat1', type: 'moving_box', kind: 'platform', x: -19, y: 8, z: -896, width: 6.4, depth: 3.0, ampX: 5.0, ampZ: 0, speed: 1.2, phase: 0 },
      { id: 'ch-s14-plat2', type: 'moving_box', kind: 'platform', x: -18, y: 8, z: -926, width: 6.4, depth: 3.0, ampX: 5.0, ampZ: 0, speed: 1.3, phase: 2.1 },
      // S15: Dark cave passage (skull/cave entrance + falling rocks with warning rings)
      { id: 'ch-s15-arch', type: 'archway', kind: 'skull_cave', x: -14, y: 6.5, z: -952, openingWidth: 9.8, pillarWidth: 4.0, depth: 4.5, angle: 0.28 },
      { id: 'ch-s15-frock1', type: 'falling_rock', kind: 'falling_rock', x: -6, y: 5.2, z: -980, radius: 1.9, period: 4.0, phase: 0.3 },
      { id: 'ch-s15-frock2', type: 'falling_rock', kind: 'falling_rock', x: 2, y: 4.2, z: -1005, radius: 1.9, period: 4.0, phase: 2.1 },
      // S16: Rotating paddles
      { id: 'ch-s16-pad1', type: 'rotating_bar', kind: 'paddle', x: 14, y: 4, z: -1036, length: 9.4, thickness: 1.3, speed: 1.35, phase: 0 },
      { id: 'ch-s16-pad2', type: 'rotating_bar', kind: 'paddle', x: 20, y: 4, z: -1060, length: 9.4, thickness: 1.3, speed: -1.35, phase: 0.9 },
      // S17: Narrow passage with alternating obstacles
      { id: 'ch-s17-mine', type: 'mine', kind: 'mine', x: 20, y: 4, z: -1078, radius: 1.45, ampX: 2.6, ampZ: 0, speed: 1.6, phase: 0, knockbackSpeed: 10.5 },
      { id: 'ch-s17-bar', type: 'moving_box', kind: 'pool_barrier', x: 18, y: 4, z: -1094, width: 5.0, depth: 1.4, ampX: 3.0, ampZ: 0, speed: 1.45, phase: 1.2 },
      // S18: Ramp jump (4m -> 0m)
      { id: 'ch-s18-ramp', type: 'ramp', kind: 'ramp', x: 13, y: 3.0, z: -1104, width: 8.6, length: 8.5, height: 1.7, angle: -0.22, launchVy: 10.5, boostSpeed: 8.0 },
      // S19: Strong sideways water currents
      { id: 'ch-s19-side', type: 'current_zone', kind: 'wave', x: 9, y: 0, z: -1122, width: 16, depth: 18, forceX: 110, forceZ: -45, waveFreq: 2.2 },
      // S20: Combined moving obstacle gauntlet
      { id: 'ch-s20-bmp', type: 'bouncing_bumper', kind: 'inflatable', x: 7, y: 0, z: -1134, radius: 1.8, ampX: 4.5, ampZ: 0, speed: 1.5, phase: 0.4, bounceSpeed: 9.5 },
      // S21: Final cliffside sprint -> S22 Finish gate at z = -1150
      { id: 'ch-s21-boost', type: 'current_zone', kind: 'boost', x: 6, y: 0, z: -1142, width: 9, depth: 14, forceX: 0, forceZ: -140 }
    ]
  }
];

export const DEFAULT_MAP_ID: MapId = 'cliffhanger';

export function getMapById(id: string | undefined): GameMapDef {
  return GAME_MAPS.find((m) => m.id === id) ?? GAME_MAPS[0];
}
