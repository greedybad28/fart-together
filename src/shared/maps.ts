import type { ObstacleDef } from './obstacles.js';
import type { RiverWaypoint } from './river.js';

export type MapId = 'cliffhanger' | 'skyfall_ridge';

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface ChallengeSign { name: string; hint: string; x: number; y: number; z: number; }

export interface MapTheme {
  skyColor: string;
  fogColor: string;
  waterColor: string;
  bankColor: string;
  cliffColor: string;
  sceneryKind: 'canyon' | 'skyfall';
}

export interface GameMapDef {
  id: MapId;
  name: string;
  difficulty: 'Hard' | 'Extreme';
  targetTime: string;
  sectionCount: number;
  summary: string;
  startZ: number;
  edgeBehavior?: 'bounce' | 'fall';
  /** Explicit advanced course: tight gaps, checked against crew collision diameter. */
  precisionPassages?: boolean;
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
  challengeSigns?: readonly ChallengeSign[];
  obstacles: readonly ObstacleDef[];
}

/**
 * Map 01: "Cliffhanger"
 * 22 distinct canyon river sections (~1,160 m winding route, 18 m elevation drop),
 * precision corridors sized around the 6.75m combined buoy + hanging swimmers.
 */
export const GAME_MAPS: readonly GameMapDef[] = [
  {
    id: 'cliffhanger',
    name: 'Cliffhanger',
    precisionPassages: true,
    difficulty: 'Hard',
    targetTime: '10–15 min',
    sectionCount: 22,
    summary:
      'A 22-section precision canyon gauntlet: tight chicanes, slalom switchbacks, narrow timed locks, staggered sweepers, whirlpools, hammers and a falling-rock cave.',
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
      // 1. Narrowing starting lane (y = 18m) and early timed lock
      { x: 0, y: 18, z: 12, halfWidth: 7.4 },
      { x: 0, y: 18, z: -38, halfWidth: 6.0 },
      { x: -4, y: 18, z: -58, halfWidth: 5.5 },
      { x: 7, y: 18, z: -73, halfWidth: 5.25 },
      // 2. Precision cliff passage (~10.2m width)
      { x: 14, y: 18, z: -85, halfWidth: 5.1 },
      { x: 24, y: 18, z: -130, halfWidth: 5.1 },
      // 3. Moving wooden barriers + recovery widening
      { x: 14, y: 18, z: -175, halfWidth: 6.6 },
      // 4. Sharp bends with dangerous obstacles (rocks + mines)
      { x: -16, y: 18, z: -225, halfWidth: 6.1 },
      { x: -24, y: 18, z: -270, halfWidth: 6.0 },
      // 5. Rotating wooden logs (wide canyon arena)
      { x: -12, y: 18, z: -320, halfWidth: 6.8 },
      // 6. Waterfall-powered currents (18m -> 13m)
      { x: 6, y: 13, z: -370, halfWidth: 6.4, isWaterfall: true },
      // 7. Narrow rocky slalom with a small recovery eddy
      { x: 20, y: 13, z: -425, halfWidth: 5.25 },
      { x: 18, y: 13, z: -465, halfWidth: 6.5 },
      // 8. Swinging wooden hammers
      { x: 4, y: 13, z: -515, halfWidth: 6.35 },
      // 9. Downhill water slide (13m -> 8m)
      { x: -16, y: 8, z: -570, halfWidth: 5.4, isSlide: true },
      // 10. Alternating moving gates + recovery
      { x: -20, y: 8, z: -620, halfWidth: 6.4 },
      // 11. Floating barrels
      { x: -10, y: 8, z: -668, halfWidth: 6.35 },
      // 12. Cliffside hairpin turns
      { x: 8, y: 8, z: -695, halfWidth: 5.65 },
      { x: 22, y: 8, z: -720, halfWidth: 5.4 },
      { x: 26, y: 8, z: -768, halfWidth: 5.5 },
      { x: 4, y: 8, z: -815, halfWidth: 5.6 },
      { x: -7, y: 8, z: -836, halfWidth: 5.15 },
      // 13. Whirlpool chamber (wide cavern pool)
      { x: -14, y: 8, z: -865, halfWidth: 7.2 },
      // 14. Moving platforms + recovery
      { x: -20, y: 8, z: -915, halfWidth: 6.4 },
      // 15. Dark, narrow cave passage (8m -> 4m)
      { x: -10, y: 6, z: -965, halfWidth: 5.5, isCave: true },
      { x: 4, y: 4, z: -1012, halfWidth: 5.4, isCave: true },
      // 16. Rotating paddles + calm pool
      { x: 18, y: 4, z: -1052, halfWidth: 6.5 },
      // 17. Narrow passage with alternating obstacles
      { x: 20, y: 4, z: -1088, halfWidth: 5.1 },
      // 18-19. Ramp jump (4m -> 0m) + strong sideways water currents
      { x: 10, y: 0, z: -1118, halfWidth: 6.4, isWaterfall: true },
      // 20-22. Combined gauntlet -> final cliffside sprint -> finish gate
      { x: 6, y: 0, z: -1155, halfWidth: 7.4 }
    ],
    challengeSigns: [
      { name: '01  THE SQUEEZE', hint: 'Brake for the lock, then weave', x: 0, y: 18, z: -34 },
      { name: '02  SWEEPER ALLEY', hint: 'Time the moving logs', x: 20, y: 18, z: -139 },
      { name: '03  RIVER RAPIDS', hint: 'Fight the sideways current', x: -4, y: 17, z: -337 },
      { name: '04  HAMMER TIME', hint: 'Wait for the swing', x: 16, y: 13, z: -475 },
      { name: '05  LOCK GATES', hint: 'Push only when the gap opens', x: -16, y: 8, z: -575 },
      { name: '06  SNAKE BEND', hint: 'Take turns steering', x: -6, y: 8, z: -688 },
      { name: '07  WHIRLPOOL CAVE', hint: 'Keep momentum, dodge falling rocks', x: -7, y: 8, z: -836 },
      { name: '08  FINAL GAUNTLET', hint: 'Watch the paddles and bumpers', x: 7, y: 4, z: -1023 }
    ],
    checkpoints: [
      { id: 'ch-cp1', x: 18, y: 18, z: -145, radius: 4.0 },
      { id: 'ch-cp2', x: -20, y: 18, z: -292, radius: 4.0 },
      { id: 'ch-cp3', x: 18, y: 13, z: -460, radius: 4.2 },
      { id: 'ch-cp4', x: -18, y: 8, z: -612, radius: 4.0 },
      { id: 'ch-cp5', x: 14, y: 8, z: -792, radius: 4.0 },
      { id: 'ch-cp6', x: -18, y: 8, z: -908, radius: 4.0 },
      { id: 'ch-cp7', x: 14, y: 4, z: -1042, radius: 4.0 },
      { id: 'ch-cp8', x: 11, y: 0, z: -1115, radius: 4.2 }
    ],
    obstacles: [
      { id: 'ch-intro-lock', type: 'timed_gate', kind: 'bamboo_gate', x: 0, y: 18, z: -28, maxGap: 9.0, leafWidth: 8.8, depth: 1.5, period: 8.2, phase: 0.9, dangerous: true },
      // Warm-up slalom: opposite-bank hazards force two deliberate steering changes.
      { id: 'ch-s1-rock-left', type: 'static_circle', kind: 'rock', x: -6.0, y: 18, z: -48, radius: 1.45, dangerous: true },
      { id: 'ch-s1-rock-right', type: 'static_circle', kind: 'rock', x: 10.3, y: 18, z: -69, radius: 1.4, dangerous: true },
      // S2: Narrow winding cliff passage marker
      { id: 'ch-s2-rock', type: 'static_circle', kind: 'rock', x: 23.0, y: 18, z: -106, radius: 1.25, dangerous: true },
      // S3: Moving wooden barriers (timed, ample side clearance)
      { id: 'ch-s3-bar1', type: 'moving_box', kind: 'log', x: 14.6, y: 18, z: -158, width: 4.6, depth: 1.5, ampX: 5.2, ampZ: 0, speed: 1.15, phase: 0, dangerous: true },
      { id: 'ch-s3-bar2', type: 'moving_box', kind: 'log', x: 11.9, y: 18, z: -184, width: 4.2, depth: 1.5, ampX: 5.2, ampZ: 0, speed: 1.2, phase: 2.0, dangerous: true },
      { id: 'ch-s3-sweeper', type: 'rotating_bar', kind: 'log', x: 5.5, y: 18, z: -201, length: 5.8, thickness: 1.1, speed: 0.92, phase: 1.5, dangerous: true },
      // S4: Sharp bends (rock + bright dangerous sweeping mine)
      { id: 'ch-s4-rock1', type: 'static_circle', kind: 'rock', x: -5.5, y: 18, z: -215, radius: 1.5, dangerous: true },
      { id: 'ch-s4-mine1', type: 'mine', kind: 'mine', x: -20, y: 18, z: -248, radius: 1.35, ampX: 4.5, ampZ: 0, speed: 1.25, phase: 0, knockbackSpeed: 10.5, dangerous: true },
      // S5: Rotating wooden logs (offset from centerline to force deliberate steering)
      { id: 'ch-s5-log1', type: 'rotating_bar', kind: 'log', x: -12.6, y: 18, z: -294, length: 6.8, thickness: 1.2, speed: 0.9, phase: 0, dangerous: true },
      { id: 'ch-s5-log2', type: 'rotating_bar', kind: 'log', x: -5.4, y: 18, z: -322, length: 6.8, thickness: 1.2, speed: -0.95, phase: 1.1, dangerous: true },
      // S6: Waterfall-powered currents
      { id: 'ch-s6-wf', type: 'current_zone', kind: 'waterfall', x: -2, y: 15.5, z: -348, width: 14, depth: 36, forceX: 35, forceZ: -120 },
      // S7: Narrow rocky slalom (boulders tucked into the route to force alternating steering)
      { id: 'ch-s7-sl1', type: 'static_circle', kind: 'rock', x: 9.9, y: 13, z: -400, radius: 1.25, dangerous: true },
      { id: 'ch-s7-sl2', type: 'static_circle', kind: 'rock', x: 23.5, y: 13, z: -422, radius: 1.25, dangerous: true },
      { id: 'ch-s7-sl3', type: 'static_circle', kind: 'rock', x: 15.6, y: 13, z: -442, radius: 1.25, dangerous: true },
      { id: 'ch-s7-cross-current', type: 'current_zone', kind: 'wave', x: 18, y: 13, z: -435, width: 14, depth: 23, forceX: 75, forceZ: -12, waveFreq: 1.5 },
      // S8: Swinging spiked hammers (dangerous)
      { id: 'ch-s8-ham1', type: 'swinging_pendulum', kind: 'hammer', pivotX: 11, pivotY: 13, pivotZ: -492, armLength: 8.6, maxAngle: 0.82, speed: 1.35, radius: 1.55, phase: 0, dangerous: true },
      { id: 'ch-s8-ham2', type: 'swinging_pendulum', kind: 'hammer', pivotX: 2, pivotY: 13, pivotZ: -520, armLength: 8.6, maxAngle: 0.82, speed: 1.4, radius: 1.55, phase: 1.8, dangerous: true },
      // S9: Downhill water slide boost
      { id: 'ch-s9-slide', type: 'current_zone', kind: 'boost', x: -8, y: 10.5, z: -545, width: 12, depth: 40, forceX: -48, forceZ: -155 },
      // S10: Alternating moving bamboo gates (9.7m fully open)
      { id: 'ch-s10-gate1', type: 'timed_gate', kind: 'bamboo_gate', x: -18, y: 8, z: -592, maxGap: 9.0, leafWidth: 8.8, depth: 1.6, period: 6.2, phase: 0, dangerous: true },
      { id: 'ch-s10-gate2', type: 'timed_gate', kind: 'bamboo_gate', x: -18, y: 8, z: -624, maxGap: 9.0, leafWidth: 8.8, depth: 1.6, period: 7.0, phase: Math.PI, dangerous: true },
      // S11: Floating barrels (moving hazards)
      { id: 'ch-s11-bar1', type: 'drifting_circle', kind: 'barrel', startX: -22, endX: -2, y: 8, z: -654, radius: 1.4, speed: 0.22, phase: 0.1, dangerous: true },
      { id: 'ch-s11-bar2', type: 'drifting_circle', kind: 'barrel', startX: 2, endX: -18, y: 8, z: -676, radius: 1.4, speed: 0.24, phase: 0.5, dangerous: true },
      // Third staggered gate, then a tight alternating-bank hairpin.
      { id: 'ch-s12-gate', type: 'timed_gate', kind: 'pirate_gate', x: 8, y: 8, z: -695, maxGap: 9.0, leafWidth: 8.8, depth: 1.4, period: 8.1, phase: 0.8, dangerous: true },
      // S12: Cliffside hairpin turn rocks
      { id: 'ch-s12-rock1', type: 'static_circle', kind: 'rock', x: 26.8, y: 8, z: -726, radius: 1.5, dangerous: true },
      { id: 'ch-s12-rock2', type: 'static_circle', kind: 'rock', x: 14.5, y: 8, z: -782, radius: 1.5, dangerous: true },
      { id: 'ch-s12-rock3', type: 'static_circle', kind: 'rock', x: 1.5, y: 8, z: -830, radius: 1.5, dangerous: true },
      // S13: Whirlpool chamber
      { id: 'ch-s13-whirl', type: 'whirlpool', kind: 'whirlpool', x: -12, y: 8, z: -855, radius: 10.5, pullForce: 95, swirlForce: 145, swirlDir: 1 },
      // S14: Moving barriers
      { id: 'ch-s14-plat1', type: 'moving_box', kind: 'platform', x: -18, y: 8, z: -896, width: 5.2, depth: 2.6, ampX: 5.2, ampZ: 0, speed: 1.15, phase: 0, dangerous: true },
      { id: 'ch-s14-plat2', type: 'moving_box', kind: 'platform', x: -14.8, y: 8, z: -926, width: 5.2, depth: 2.6, ampX: 5.2, ampZ: 0, speed: 1.25, phase: 2.1, dangerous: true },
      // S15: Dark cave passage (wide skull cave mouth + timed falling rocks with clear bypass)
      { id: 'ch-s15-arch', type: 'archway', kind: 'skull_cave', x: -12.6, y: 6.5, z: -952, openingWidth: 10.8, pillarWidth: 3.2, depth: 4.2, angle: 0.2, dangerous: true },
      { id: 'ch-s15-frock1', type: 'falling_rock', kind: 'falling_rock', x: -6.2, y: 5.2, z: -980, radius: 1.5, period: 4.5, phase: 0.3, dangerous: true },
      { id: 'ch-s15-frock2', type: 'falling_rock', kind: 'falling_rock', x: 2.5, y: 4.2, z: -1005, radius: 1.5, period: 4.5, phase: 2.1, dangerous: true },
      { id: 'ch-s15-frock3', type: 'falling_rock', kind: 'falling_rock', x: 0.9, y: 4.8, z: -992, radius: 1.35, period: 5.2, phase: 3.1, dangerous: true },
      // S16: Rotating paddles (dangerous, offset from centerline to leave a timed route)
      { id: 'ch-s16-pad1', type: 'rotating_bar', kind: 'paddle', x: 6.4, y: 4, z: -1036, length: 6.8, thickness: 1.25, speed: 1.25, phase: 0, dangerous: true },
      { id: 'ch-s16-pad2', type: 'rotating_bar', kind: 'paddle', x: 22.8, y: 4, z: -1060, length: 6.8, thickness: 1.25, speed: -1.25, phase: 0.9, dangerous: true },
      // S17: Narrow passage with alternating dangerous obstacles and timed openings
      { id: 'ch-s17-mine', type: 'mine', kind: 'mine', x: 23.0, y: 4, z: -1078, radius: 1.25, ampX: 3.4, ampZ: 0, speed: 1.45, phase: 0, knockbackSpeed: 9.5, dangerous: true },
      { id: 'ch-s17-bar', type: 'moving_box', kind: 'pool_barrier', x: 14.2, y: 4, z: -1094, width: 3.8, depth: 1.3, ampX: 3.0, ampZ: 0, speed: 1.35, phase: 1.4, dangerous: true },
      // S18: Ramp jump (4m -> 0m)
      { id: 'ch-s18-ramp', type: 'ramp', kind: 'ramp', x: 14, y: 3.0, z: -1104, width: 9.2, length: 8.5, height: 1.7, angle: -0.22, launchVy: 10.5, boostSpeed: 8.0 },
      // S19: Strong sideways water currents
      { id: 'ch-s19-side', type: 'current_zone', kind: 'wave', x: 9, y: 0, z: -1122, width: 17, depth: 18, forceX: 110, forceZ: -45, waveFreq: 2.2 },
      // S20: Combined moving obstacle gauntlet (dangerous inflatable bumper)
      { id: 'ch-s20-bmp', type: 'bouncing_bumper', kind: 'inflatable', x: 7.5, y: 0, z: -1134, radius: 1.55, ampX: 5.0, ampZ: 0, speed: 1.45, phase: 0.4, bounceSpeed: 9.2, dangerous: true },
      // S21: Final cliffside sprint -> S22 Finish gate at z = -1150
      { id: 'ch-s21-boost', type: 'current_zone', kind: 'boost', x: 6, y: 0, z: -1142, width: 10, depth: 14, forceX: 0, forceZ: -140 }
    ]
  },
  {
    id: 'skyfall_ridge',
    name: 'Skyfall Ridge',
    precisionPassages: true,
    difficulty: 'Extreme',
    targetTime: '9–13 min',
    sectionCount: 20,
    summary: 'A merciless narrow cliffside water trail with razor turns, moving mines, tight closing locks, crosswind slaloms, falling boulders and a final downhill sprint. Fall off and lose one shared life before returning to the last checkpoint.',
    startZ: 0,
    edgeBehavior: 'fall',
    finishX: 4,
    finishY: 12,
    finishZ: -720,
    finishRadius: 6.2,
    waterDragMultiplier: 1.03,
    angularDragMultiplier: 1.04,
    theme: {
      skyColor: '#f8cda1', fogColor: '#e7b4ba', waterColor: '#16b8c5',
      bankColor: '#b45309', cliffColor: '#864657', sceneryKind: 'skyfall'
    },
    waypoints: [
      { x: 0, y: 38, z: 15, halfWidth: 7.2 },
      { x: 0, y: 38, z: -35, halfWidth: 5.9 },
      { x: -16, y: 38, z: -75, halfWidth: 4.9 },
      { x: -23, y: 38, z: -113, halfWidth: 5.05 },
      { x: -20, y: 38, z: -129, halfWidth: 5.55 },
      { x: 5, y: 38, z: -157, halfWidth: 5.1 },
      { x: 26, y: 37, z: -201, halfWidth: 6.5 },
      { x: 24, y: 34, z: -243, halfWidth: 4.9, isSlide: true },
      { x: -5, y: 31, z: -286, halfWidth: 6.3, isWaterfall: true },
      { x: -21, y: 31, z: -309, halfWidth: 5.55 },
      { x: -29, y: 31, z: -329, halfWidth: 5.1 },
      { x: -8, y: 31, z: -378, halfWidth: 6.6 },
      { x: 12, y: 30, z: -406, halfWidth: 5.3 },
      { x: 25, y: 29, z: -429, halfWidth: 4.9 },
      { x: 30, y: 27, z: -468, halfWidth: 5.1 },
      { x: 6, y: 25, z: -516, halfWidth: 5.8 },
      { x: -5, y: 25, z: -532, halfWidth: 5.4 },
      { x: -24, y: 25, z: -561, halfWidth: 5.0 },
      { x: -27, y: 21, z: -603, halfWidth: 6.0, isWaterfall: true },
      { x: -19, y: 19, z: -620, halfWidth: 5.4 },
      { x: 3, y: 15, z: -652, halfWidth: 5.6, isSlide: true },
      { x: 14, y: 12, z: -690, halfWidth: 5.0 },
      { x: 4, y: 12, z: -725, halfWidth: 7.1 }
    ],
    challengeSigns: [
      { name: 'SKYFALL RIDGE', hint: 'No walls. Stay in the middle!', x: 0, y: 38, z: -24 },
      { name: 'THE RAZOR BEND', hint: 'Keep the ring in the channel', x: -23, y: 38, z: -113 },
      { name: 'GUST ALLEY', hint: 'Steer against the crosswind', x: 26, y: 37, z: -201 },
      { name: 'LOCK OF DOOM', hint: 'Wait for the opening', x: -8, y: 31, z: -378 },
      { name: 'SNAKE RIDGE', hint: 'Tight turns and open drops', x: 30, y: 27, z: -468 },
      { name: 'THE LAST LEAP', hint: 'Survive the downhill sprint', x: -27, y: 21, z: -603 },
      { name: 'FIRST LOCK', hint: 'Brake before the gate', x: -23, y: 38, z: -116 },
      { name: 'MINEFIELD', hint: 'Cross one opening at a time', x: 18, y: 34, z: -243 },
      { name: 'BOULDER GAUNTLET', hint: 'Avoid glowing impact markers', x: -24, y: 25, z: -561 },
      { name: 'LAST CHANCE', hint: 'Line up with the finish gate', x: 14, y: 12, z: -690 }
    ],
    checkpoints: [
      { id: 'sf-cp1', x: -23, y: 38, z: -113, radius: 3.8 },
      { id: 'sf-cp2', x: 26, y: 37, z: -201, radius: 3.8 },
      { id: 'sf-cp3', x: -29, y: 31, z: -329, radius: 3.8 },
      { id: 'sf-cp4', x: 30, y: 27, z: -468, radius: 3.8 },
      { id: 'sf-cp5', x: -24, y: 25, z: -561, radius: 3.8 },
      { id: 'sf-cp6', x: 14, y: 12, z: -690, radius: 3.8 }
    ],
    obstacles: [
      { id: 'sf-intro-lock', type: 'timed_gate', kind: 'pirate_gate', x: 0, y: 38, z: -27, maxGap: 9.0, leafWidth: 8.8, depth: 1.5, period: 8.2, phase: 0.9, dangerous: true },
      { id: 'sf-rock-1', type: 'static_circle', kind: 'rock', x: -7.5, y: 38, z: -66, radius: 1.3, dangerous: true },
      { id: 'sf-rock-2', type: 'static_circle', kind: 'rock', x: -25.0, y: 38, z: -99, radius: 1.3, dangerous: true },
      { id: 'sf-sweeper', type: 'rotating_bar', kind: 'paddle', x: 15.2, y: 38, z: -163, length: 5.2, thickness: 1.0, speed: 1.2, phase: 0.5, dangerous: true },
      { id: 'sf-bumper-1', type: 'bouncing_bumper', kind: 'inflatable', x: 21, y: 37, z: -186, radius: 1.25, ampX: 3.8, speed: 1.15, bounceSpeed: 9.4, dangerous: true },
      { id: 'sf-gust-1', type: 'current_zone', kind: 'wave', x: 25, y: 35, z: -225, width: 16, depth: 32, forceX: 84, forceZ: -38, waveFreq: 1.5 },
      { id: 'sf-slide', type: 'current_zone', kind: 'waterfall', x: 10, y: 33, z: -263, width: 14, depth: 25, forceX: -39, forceZ: -116 },
      { id: 'sf-hammer', type: 'swinging_pendulum', kind: 'hammer', pivotX: -23, pivotY: 31, pivotZ: -304, armLength: 6.8, maxAngle: 0.7, speed: 1.2, radius: 1.3, phase: 1.2, dangerous: true },
      { id: 'sf-rock-3', type: 'static_circle', kind: 'rock', x: -28.5, y: 31, z: -341, radius: 1.3, dangerous: true },
      { id: 'sf-gate-1', type: 'timed_gate', kind: 'pirate_gate', x: -15, y: 31, z: -362, maxGap: 9.0, leafWidth: 8.8, depth: 1.5, period: 6.5, phase: 0, dangerous: true },
      { id: 'sf-whirl', type: 'whirlpool', kind: 'whirlpool', x: 0, y: 30, z: -393, radius: 9, pullForce: 74, swirlForce: 118, swirlDir: -1 },
      { id: 'sf-gust-2', type: 'current_zone', kind: 'wave', x: 21, y: 29, z: -419, width: 14, depth: 23, forceX: -87, forceZ: -20, waveFreq: 1.85 },
      { id: 'sf-rock-4', type: 'static_circle', kind: 'rock', x: 32.1, y: 28, z: -450, radius: 1.2, dangerous: true },
      { id: 'sf-gate-2', type: 'timed_gate', kind: 'bamboo_gate', x: 15, y: 26, z: -498, maxGap: 9.0, leafWidth: 8.8, depth: 1.6, period: 7.8, phase: 2.1, dangerous: true },
      { id: 'sf-paddle-2', type: 'rotating_bar', kind: 'log', x: 0, y: 25, z: -535, length: 5.3, thickness: 1, speed: -1.4, phase: 0.7, dangerous: true },
      { id: 'sf-boulder', type: 'falling_rock', kind: 'falling_rock', x: -29, y: 23, z: -580, radius: 1.4, period: 5.2, phase: 0.4, dangerous: true },
      { id: 'sf-downhill', type: 'current_zone', kind: 'boost', x: -12, y: 18, z: -628, width: 16, depth: 30, forceX: 45, forceZ: -132 },
      { id: 'sf-final-bumper', type: 'bouncing_bumper', kind: 'inflatable', x: 9, y: 14, z: -666, radius: 1.2, ampX: 4.2, speed: 1.5, phase: 0.7, bounceSpeed: 9.8, dangerous: true },
      { id: 'sf-final-rock', type: 'static_circle', kind: 'rock', x: 6.3, y: 12, z: -704, radius: 1.2, dangerous: true },
      // Extra hazards alternate sides, with enough space between encounters for co-op steering.
      { id: 'sf-warmup-log', type: 'moving_box', kind: 'log', x: -8.5, y: 38, z: -47, width: 3.8, depth: 1.3, ampX: 3.2, ampZ: 0, speed: 1.4, phase: 0.2, dangerous: true },
      { id: 'sf-first-lock', type: 'timed_gate', kind: 'pirate_gate', x: -11.1, y: 38, z: -140, maxGap: 9.0, leafWidth: 8.8, depth: 1.3, period: 8.2, phase: 1.8, dangerous: true },
      { id: 'sf-mine-pass', type: 'mine', kind: 'mine', x: 28.8, y: 34, z: -248, radius: 1.15, ampX: 3.8, speed: 1.35, phase: 0.2, knockbackSpeed: 9.5, dangerous: true },
      { id: 'sf-drift-pass', type: 'drifting_circle', kind: 'barrel', startX: 9.3, endX: 16.5, y: 32, z: -270, radius: 1.1, speed: 0.21, phase: 0.45, dangerous: true },
      { id: 'sf-crossing-log', type: 'moving_box', kind: 'log', x: 1.4, y: 30, z: -402, width: 3.8, depth: 1.4, ampX: 3.7, ampZ: 0, speed: 1.3, phase: 2.1, dangerous: true },
      { id: 'sf-snake-mine', type: 'mine', kind: 'mine', x: 20.7, y: 29, z: -433, radius: 1.1, ampX: 3.5, speed: 1.4, phase: 1.7, knockbackSpeed: 10, dangerous: true },
      { id: 'sf-second-hammer', type: 'swinging_pendulum', kind: 'hammer', pivotX: 27.6, pivotY: 26.8, pivotZ: -481, armLength: 6.2, maxAngle: 0.68, speed: 1.14, radius: 1.25, phase: 2.2, dangerous: true },
      { id: 'sf-fall-rock-2', type: 'falling_rock', kind: 'falling_rock', x: 3, y: 25, z: -517, radius: 1.35, period: 5.8, phase: 1.8, dangerous: true },
      { id: 'sf-boulder-2', type: 'falling_rock', kind: 'falling_rock', x: -22.5, y: 22, z: -594, radius: 1.25, period: 5.2, phase: 3.0, dangerous: true },
      { id: 'sf-last-gust', type: 'current_zone', kind: 'wave', x: -25.5, y: 21, z: -607, width: 17, depth: 16, forceX: 75, forceZ: -18, waveFreq: 1.6 },
      { id: 'sf-final-lock', type: 'timed_gate', kind: 'bamboo_gate', x: -8.8, y: 17, z: -636, maxGap: 9.0, leafWidth: 8.8, depth: 1.4, period: 8.4, phase: 2.6, dangerous: true },
      { id: 'sf-last-mine', type: 'mine', kind: 'mine', x: 7.8, y: 14, z: -678, radius: 1.1, ampX: 3.2, speed: 1.2, phase: 0.8, knockbackSpeed: 9.5, dangerous: true }
    ]
  }
];

export const DEFAULT_MAP_ID: MapId = 'cliffhanger';

export function getMapById(id: string | undefined): GameMapDef {
  return GAME_MAPS.find((m) => m.id === id) ?? GAME_MAPS[0];
}
