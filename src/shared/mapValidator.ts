import { EFFECTIVE_BUOY_DIAMETER, EFFECTIVE_BUOY_RADIUS } from './constants.js';
import type { GameMapDef } from './maps.js';
import {
  evaluateBouncingBumper,
  evaluateDriftingCircle,
  evaluateFallingRock,
  evaluateMine,
  evaluateMovingBox,
  evaluateRotatingBar,
  evaluateSwingingPendulum,
  evaluateTimedGate,
  isDangerousObstacle,
  ObstacleDef
} from './obstacles.js';
import { sampleRiverCorridors } from './river.js';

export const MIN_OBSTACLE_PASSAGE_RATIO = 1.35;
export const RECOMMENDED_PASSAGE_RATIO = 1.5;
export const MIN_CHALLENGING_RIVER_RATIO = 1.8;
export const MIN_NORMAL_RIVER_RATIO = 2.5;
// Precision courses have less spare steering room, but must still fit the
// full crew diameter plus a real margin; the time-expanded route test checks
// consecutive moving hazards instead of treating each obstacle in isolation.
export const MIN_PRECISION_RIVER_RATIO = 1.3;
export const MIN_PRECISION_OBSTACLE_RATIO = 1.15;

export interface MapValidationIssue {
  severity: 'error' | 'warning';
  code:
    | 'narrow_corridor'
    | 'narrow_obstacle_opening'
    | 'timed_obstacle_insufficient_window'
    | 'unreachable_checkpoint'
    | 'oversized_checkpoint'
    | 'unreachable_finish';
  targetId: string;
  message: string;
  measuredMeters: number;
  requiredMeters: number;
}

export interface ObstacleClearanceReport {
  id: string;
  type: ObstacleDef['type'];
  dangerous: boolean;
  worstPassableWidth: number;
  bestPassableWidth: number;
  openFractionAboveMin: number;
  minRequiredWidth: number;
}

export interface MapValidationReport {
  mapId: string;
  effectiveBuoyDiameter: number;
  minPassageRequired: number;
  minChallengingRiverWidth: number;
  valid: boolean;
  issues: MapValidationIssue[];
  obstacleClearances: ObstacleClearanceReport[];
}

function getCrossRiverSpan(obs: ObstacleDef, timeSec: number): {
  refX: number;
  refZ: number;
  kind: 'single' | 'opening' | 'none';
  minOffset: number;
  maxOffset: number;
  openingWidth?: number;
} {
  switch (obs.type) {
    case 'static_box':
      return {
        refX: obs.x,
        refZ: obs.z,
        kind: 'single',
        minOffset: -obs.width * 0.5,
        maxOffset: obs.width * 0.5
      };
    case 'static_circle':
      return {
        refX: obs.x,
        refZ: obs.z,
        kind: 'single',
        minOffset: -obs.radius,
        maxOffset: obs.radius
      };
    case 'archway':
      return {
        refX: obs.x,
        refZ: obs.z,
        kind: 'opening',
        minOffset: -obs.openingWidth * 0.5,
        maxOffset: obs.openingWidth * 0.5,
        openingWidth: obs.openingWidth
      };
    case 'rotating_bar': {
      const box = evaluateRotatingBar(obs, timeSec);
      const halfSpan =
        Math.abs(box.width * 0.5 * Math.cos(box.angle)) +
        Math.abs(box.depth * 0.5 * Math.sin(box.angle));
      return {
        refX: box.x,
        refZ: box.z,
        kind: 'single',
        minOffset: -halfSpan,
        maxOffset: halfSpan
      };
    }
    case 'moving_box': {
      const box = evaluateMovingBox(obs, timeSec);
      return {
        refX: box.x,
        refZ: box.z,
        kind: 'single',
        minOffset: -box.width * 0.5,
        maxOffset: box.width * 0.5
      };
    }
    case 'swinging_pendulum': {
      const ball = evaluateSwingingPendulum(obs, timeSec);
      return {
        refX: ball.x,
        refZ: ball.z,
        kind: 'single',
        minOffset: -ball.radius,
        maxOffset: ball.radius
      };
    }
    case 'drifting_circle': {
      const c = evaluateDriftingCircle(obs, timeSec);
      return {
        refX: c.x,
        refZ: c.z,
        kind: 'single',
        minOffset: -c.radius,
        maxOffset: c.radius
      };
    }
    case 'bouncing_bumper': {
      const c = evaluateBouncingBumper(obs, timeSec);
      return {
        refX: c.x,
        refZ: c.z,
        kind: 'single',
        minOffset: -c.radius,
        maxOffset: c.radius
      };
    }
    case 'mine': {
      const c = evaluateMine(obs, timeSec);
      return {
        refX: c.x,
        refZ: c.z,
        kind: 'single',
        minOffset: -c.radius,
        maxOffset: c.radius
      };
    }
    case 'falling_rock': {
      const r = evaluateFallingRock(obs, timeSec);
      if (!r.isDangerous) {
        return { refX: r.x, refZ: r.z, kind: 'none', minOffset: 0, maxOffset: 0 };
      }
      return {
        refX: r.x,
        refZ: r.z,
        kind: 'single',
        minOffset: -r.radius,
        maxOffset: r.radius
      };
    }
    case 'timed_gate': {
      const gate = evaluateTimedGate(obs, timeSec);
      const gap = gate.rightBox.x - gate.rightBox.width * 0.5 - (gate.leftBox.x + gate.leftBox.width * 0.5);
      return {
        refX: obs.x,
        refZ: obs.z,
        kind: 'opening',
        minOffset: -gap * 0.5,
        maxOffset: gap * 0.5,
        openingWidth: Math.max(0, gap)
      };
    }
    case 'ramp':
    case 'current_zone':
    case 'whirlpool':
      return { refX: obs.x, refZ: obs.z, kind: 'none', minOffset: 0, maxOffset: 0 };
  }
}

export function computeObstacleClearance(
  map: GameMapDef,
  obs: ObstacleDef,
  minRequiredWidth = MIN_OBSTACLE_PASSAGE_RATIO * EFFECTIVE_BUOY_DIAMETER
): ObstacleClearanceReport {
  const sampleCount = 36;
  const duration =
    obs.type === 'timed_gate' || obs.type === 'falling_rock'
      ? Math.max(1, obs.period)
      : obs.type === 'drifting_circle'
        ? 1 / Math.max(0.05, Math.abs(obs.speed))
        : obs.type === 'rotating_bar' ||
            obs.type === 'moving_box' ||
            obs.type === 'swinging_pendulum' ||
            obs.type === 'bouncing_bumper' ||
            obs.type === 'mine'
          ? (Math.PI * 2) / Math.max(0.1, Math.abs(obs.speed ?? 1))
          : 1;

  const isStatic =
    obs.type === 'static_box' || obs.type === 'static_circle' || obs.type === 'archway';
  const steps = isStatic ? 1 : sampleCount;

  let worstPassableWidth = Infinity;
  let bestPassableWidth = 0;
  let passableSamples = 0;

  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * duration;
    const span = getCrossRiverSpan(obs, t);
    const river = sampleRiverCorridors(span.refX, span.refZ, map.waypoints, map.shortcutWaypoints);
    const totalCorridorWidth = river.halfWidth * 2;

    let passableWidth = totalCorridorWidth;
    if (span.kind === 'opening') {
      passableWidth = Math.min(totalCorridorWidth, span.openingWidth ?? totalCorridorWidth);
    } else if (span.kind === 'single') {
      const leftBank = river.centerX - river.halfWidth;
      const rightBank = river.centerX + river.halfWidth;
      const obsLeft = span.refX + span.minOffset;
      const obsRight = span.refX + span.maxOffset;
      const leftGap = Math.max(0, obsLeft - leftBank);
      const rightGap = Math.max(0, rightBank - obsRight);
      passableWidth = Math.min(totalCorridorWidth, Math.max(leftGap, rightGap));
    }

    worstPassableWidth = Math.min(worstPassableWidth, passableWidth);
    bestPassableWidth = Math.max(bestPassableWidth, passableWidth);
    if (passableWidth >= minRequiredWidth) {
      passableSamples += 1;
    }
  }

  return {
    id: obs.id,
    type: obs.type,
    dangerous: isDangerousObstacle(obs),
    worstPassableWidth: Number(worstPassableWidth.toFixed(2)),
    bestPassableWidth: Number(bestPassableWidth.toFixed(2)),
    openFractionAboveMin: Number((passableSamples / steps).toFixed(2)),
    minRequiredWidth: Number(minRequiredWidth.toFixed(2))
  };
}

export function validateMap(map: GameMapDef): MapValidationReport {
  const issues: MapValidationIssue[] = [];
  const passageRatio = map.precisionPassages ? MIN_PRECISION_OBSTACLE_RATIO : MIN_OBSTACLE_PASSAGE_RATIO;
  const riverRatio = map.precisionPassages ? MIN_PRECISION_RIVER_RATIO : MIN_CHALLENGING_RIVER_RATIO;
  const minPassageRequired = passageRatio * EFFECTIVE_BUOY_DIAMETER;
  const minChallengingRiverWidth = riverRatio * EFFECTIVE_BUOY_DIAMETER;

  map.waypoints.forEach((wp, idx) => {
    const width = wp.halfWidth * 2;
    if (width + 0.01 < minChallengingRiverWidth) {
      issues.push({
        severity: 'error',
        code: 'narrow_corridor',
        targetId: `waypoint-${idx}`,
        message: `Waypoint #${idx} corridor width (${width.toFixed(2)}m) is narrower than ${riverRatio}x effective buoy diameter (${minChallengingRiverWidth.toFixed(2)}m).`,
        measuredMeters: width,
        requiredMeters: minChallengingRiverWidth
      });
    }
  });

  const obstacleClearances: ObstacleClearanceReport[] = [];
  for (const obs of map.obstacles) {
    const report = computeObstacleClearance(map, obs, minPassageRequired);
    obstacleClearances.push(report);

    const isStatic =
      obs.type === 'static_box' || obs.type === 'static_circle' || obs.type === 'archway';
    if (isStatic && report.worstPassableWidth + 0.01 < minPassageRequired) {
      issues.push({
        severity: 'error',
        code: 'narrow_obstacle_opening',
        targetId: obs.id,
        message: `Static obstacle "${obs.id}" (${obs.type}) leaves only ${report.worstPassableWidth.toFixed(2)}m clear passage (needs >= ${minPassageRequired.toFixed(2)}m).`,
        measuredMeters: report.worstPassableWidth,
        requiredMeters: minPassageRequired
      });
    } else if (!isStatic) {
      if (report.bestPassableWidth + 0.01 < minPassageRequired) {
        issues.push({
          severity: 'error',
          code: 'narrow_obstacle_opening',
          targetId: obs.id,
          message: `Moving obstacle "${obs.id}" (${obs.type}) never opens >= ${minPassageRequired.toFixed(2)}m (max ${report.bestPassableWidth.toFixed(2)}m).`,
          measuredMeters: report.bestPassableWidth,
          requiredMeters: minPassageRequired
        });
      } else if (report.openFractionAboveMin < 0.35) {
        issues.push({
          severity: 'error',
          code: 'timed_obstacle_insufficient_window',
          targetId: obs.id,
          message: `Moving obstacle "${obs.id}" is passable only ${Math.round(report.openFractionAboveMin * 100)}% of cycle (needs >= 35%).`,
          measuredMeters: report.openFractionAboveMin,
          requiredMeters: 0.35
        });
      }
    }
  }

  for (const cp of map.checkpoints) {
    const river = sampleRiverCorridors(cp.x, cp.z, map.waypoints, map.shortcutWaypoints);
    const maxSafeDist = Math.max(0.5, river.halfWidth - EFFECTIVE_BUOY_RADIUS * 0.4);
    const distFromCenter = Math.hypot(cp.x - river.centerX, cp.z - river.centerZ);
    if (distFromCenter > maxSafeDist) {
      issues.push({
        severity: 'error',
        code: 'unreachable_checkpoint',
        targetId: cp.id,
        message: `Checkpoint "${cp.id}" sits ${distFromCenter.toFixed(2)}m from river center (max ${maxSafeDist.toFixed(2)}m).`,
        measuredMeters: distFromCenter,
        requiredMeters: maxSafeDist
      });
    }
    if (cp.radius > 5.5) {
      issues.push({
        severity: 'warning',
        code: 'oversized_checkpoint',
        targetId: cp.id,
        message: `Checkpoint "${cp.id}" radius (${cp.radius.toFixed(2)}m) is much larger than the buoy.`,
        measuredMeters: cp.radius,
        requiredMeters: 4.5
      });
    }
  }

  const finishRiver = sampleRiverCorridors(
    map.finishX,
    map.finishZ,
    map.waypoints,
    map.shortcutWaypoints
  );
  const finishDist = Math.hypot(map.finishX - finishRiver.centerX, map.finishZ - finishRiver.centerZ);
  if (finishDist > finishRiver.halfWidth) {
    issues.push({
      severity: 'error',
      code: 'unreachable_finish',
      targetId: 'finish',
      message: `Finish gate sits ${finishDist.toFixed(2)}m outside river corridor (halfWidth ${finishRiver.halfWidth.toFixed(2)}m).`,
      measuredMeters: finishDist,
      requiredMeters: finishRiver.halfWidth
    });
  }

  return {
    mapId: map.id,
    effectiveBuoyDiameter: EFFECTIVE_BUOY_DIAMETER,
    minPassageRequired,
    minChallengingRiverWidth,
    valid: issues.every((issue) => issue.severity !== 'error'),
    issues,
    obstacleClearances
  };
}
