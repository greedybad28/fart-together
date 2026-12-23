import assert from 'node:assert/strict';
import test from 'node:test';
import { CLIFF_EDGE_SUPPORT_MARGIN, FIXED_DT, RAFT } from '../src/shared/constants.js';
import { GAME_MAPS, getMapById } from '../src/shared/maps.js';
import { validateMap } from '../src/shared/mapValidator.js';
import { isCollidableObstacle, resolveObstacleCollisionsDetailed } from '../src/shared/obstacles.js';
import { sampleRiverCorridors } from '../src/shared/river.js';
import { createInitialRaftState, stepRaftPhysicsDetailed } from '../src/shared/simulation.js';

const map = getMapById('skyfall_ridge');
const start = createInitialRaftState(map);
// Dense perimeter collider ring conservatively covers all possible attached swimmers.
const attached = Array.from({ length: 16 }, (_, n) => ({
  localX: RAFT.gripRadius * Math.cos(n * Math.PI / 8),
  localZ: RAFT.gripRadius * Math.sin(n * Math.PI / 8)
}));

test('Skyfall extreme challenges leave viable openings and safe checkpoint respawns', () => {
  assert.equal(map.edgeBehavior, 'fall');
  assert.ok(map.waypoints.some(wp => wp.halfWidth <= 6.25));
  assert.ok(map.obstacles.length >= 30);
  assert.ok(map.obstacles.filter(obs => obs.type === 'timed_gate').length >= 4);
  assert.ok(map.obstacles.filter(obs => obs.type === 'mine').length >= 3);
  assert.ok(map.obstacles.filter(obs => obs.type === 'falling_rock').length >= 3);
  assert.equal(validateMap(map).issues.length, 0, JSON.stringify(validateMap(map).issues));
  // Sample all hazard phases for every respawn point to avoid a death loop.
  for (const cp of map.checkpoints) {
    const sample = sampleRiverCorridors(cp.x, cp.z, map.waypoints);
    assert.equal(sample.hitBank, false, cp.id);
    for (let time = 0; time < 30; time += 0.1) {
      const raft = { ...start, x: cp.x, y: sample.waterY, z: cp.z, time };
      const out = resolveObstacleCollisionsDetailed(raft, map.obstacles, sample.waterY, cp, attached);
      assert.equal(out.hitDamage, false, `${cp.id} unsafe from ${out.hitObstacleId} at ${time}s`);
    }
  }
});

test('Skyfall has a continuous timed collision-free route from start to finish', () => {
  // Kinematic route search, not a player controller: advance 2 m every 0.5 s,
  // steer laterally or wait. Use the real river and obstacle collision functions
  // to verify an attainable geometry and timing route exists.
  const offsets = [-3, -2, -1, 0, 1, 2, 3];
  const rows = Math.ceil((map.startZ - map.finishZ) / 2);
  const collidables = map.obstacles.filter(isCollidableObstacle);
  function centerAt(z: number): number {
    const i = map.waypoints.findIndex((wp, n) => n + 1 < map.waypoints.length && z <= wp.z && z >= map.waypoints[n + 1].z);
    const a = map.waypoints[Math.max(0, i)];
    const b = map.waypoints[Math.max(0, i) + 1];
    return a.x + (b.x - a.x) * ((z - a.z) / (b.z - a.z));
  }
  const points = Array.from({ length: rows + 1 }, (_, row) => {
    const z = map.startZ - row * 2;
    const cx = centerAt(z);
    const nearestCheckpoint = map.checkpoints.find(cp => Math.abs(cp.z - z) <= 1);
    return offsets.map(offset => {
      const x = cx + offset;
      const river = sampleRiverCorridors(x, z, map.waypoints);
      const edgeDistance = river.halfWidth - Math.hypot(x - river.centerX, z - river.centerZ);
      return { x, z, viable: edgeDistance >= RAFT.radius - 0.15 &&
        (!nearestCheckpoint || Math.abs(x - nearestCheckpoint.x) <= nearestCheckpoint.radius) };
    });
  });
  const key = (row: number, col: number) => row * offsets.length + col;
  let frontier = new Set<number>([key(0, 3)]);
  let furthest = 0;
  // Build a time-expanded route with a small rolling frontier. The search may
  // pause before a gate but never teleports, crosses the cliff or skips forward.
  for (let tick = 0; tick < 1200 && frontier.size; tick++) {
    const next = new Set<number>();
    const time = tick * 0.5;
    const cached = new Map<string, boolean>();
    const edgeValid = (row: number, col: number, r2: number, c2: number) => {
      const a = points[row][col];
      const b = points[r2][c2];
      if (!b.viable || Math.hypot(a.x-b.x, a.z-b.z) > 2.75) return false;
      const near = collidables.filter(obs => Math.abs(('pivotZ' in obs ? obs.pivotZ : obs.z) - b.z) < 12);
      for (const fraction of [0.5, 1]) {
        const x = a.x + (b.x-a.x)*fraction;
        const z = a.z + (b.z-a.z)*fraction;
        const key = `${x.toFixed(4)}:${z.toFixed(4)}:${fraction}`;
        let clear = cached.get(key);
        if (clear === undefined) {
          const river = sampleRiverCorridors(x, z, map.waypoints);
          clear = river.halfWidth - Math.hypot(x-river.centerX,z-river.centerZ) >= RAFT.radius - 0.15;
          if (clear && near.length) {
            const raft = { ...start, x, y: river.waterY, z, time: time + 0.5*fraction };
            clear = !resolveObstacleCollisionsDetailed(raft, near, river.waterY, undefined, attached).hitDamage;
          }
          cached.set(key, clear);
        }
        if (!clear) return false;
      }
      return true;
    };
    for (const state of frontier) {
      const row = Math.floor(state / offsets.length);
      const col = state % offsets.length;
      for (const r2 of [row, Math.min(rows, row + 1)]) {
        for (let c2 = Math.max(0,col-1); c2 <= Math.min(offsets.length-1,col+1); c2++) {
          if (!edgeValid(row,col,r2,c2)) continue;
          if (r2 === rows) return;
          furthest = Math.max(furthest,r2);
          next.add(key(r2,c2));
        }
      }
    }
    frontier = new Set([...next].filter(state => Math.floor(state/offsets.length) >= furthest-16));
  }
  assert.fail(`No timed route; progress ${furthest*2} / ${rows*2} m`);
});

test('precision courses have real narrow routes and timed gates cannot be bypassed at the banks', () => {
  for (const course of GAME_MAPS) {
    const widths = course.waypoints.map(wp => wp.halfWidth * 2);
    assert.ok(Math.min(...widths) <= 10.3);
    assert.ok(widths.reduce((a, b) => a + b, 0) / widths.length <= 12.1);
    assert.ok(widths.every(width => width >= RAFT.effectiveDiameter * 1.3));
    const gates = course.obstacles.filter(o => o.type === 'timed_gate');
    assert.ok(gates.length >= 4);
    assert.ok(gates.some(g => g.z > -35));
    let staticCenterBlocks = 0;
    const origin = createInitialRaftState(course);
    for (const rock of course.obstacles.filter(o => o.type === 'static_circle')) {
      const r = sampleRiverCorridors(rock.x, rock.z, course.waypoints);
      const onCenter = { ...origin, x: r.centerX, y: r.waterY, z: r.centerZ };
      if (resolveObstacleCollisionsDetailed(onCenter, [rock], r.waterY, undefined, attached).hitDamage) {
        staticCenterBlocks++;
      }
    }
    assert.ok(staticCenterBlocks >= 4, course.id + ' has too few rocks requiring steering');
    for (const gate of gates) {
      let open = 0, closed = 0, paths = 0;
      // Scan every quarter metre across the safe physical corridor using
      // actual obstacle shapes, including the positions by the open cliff lip.
      for (let x = gate.x - 15; x <= gate.x + 15; x += 0.25) {
        const r = sampleRiverCorridors(x, gate.z, course.waypoints);
        const margin = course.edgeBehavior === 'fall' ? CLIFF_EDGE_SUPPORT_MARGIN : RAFT.radius;
        if (Math.hypot(x - r.centerX, gate.z - r.centerZ) > r.halfWidth - margin) continue;
        paths++;
        const testPhase = (angle: number) => {
          const time = ((angle - (gate.phase ?? 0) + Math.PI * 2) % (Math.PI * 2)) * gate.period / (Math.PI * 2);
          return resolveObstacleCollisionsDetailed({ ...origin, x, y: r.waterY, z: gate.z, time }, [gate], r.waterY, undefined, attached).hitDamage;
        };
        if (!testPhase(Math.PI / 2)) open++;
        if (!testPhase(Math.PI * 1.5)) closed++;
      }
      assert.ok(paths > 10, gate.id);
      assert.ok(open >= 5 && open < paths, gate.id + ' must open a tight, usable lane');
      assert.equal(closed, 0, gate.id + ' has a bypass at a closed phase');
    }
  }
});

test('Skyfall tips at the exposed lip, not only after the ring has floated past it', () => {
  const z = -10;
  const r = sampleRiverCorridors(0, z, map.waypoints);
  const safe = { ...start, x: r.halfWidth - CLIFF_EDGE_SUPPORT_MARGIN - 0.3, z, y: r.waterY };
  const lip = { ...safe, x: r.halfWidth - CLIFF_EDGE_SUPPORT_MARGIN + 0.3 };
  assert.equal(stepRaftPhysicsDetailed(safe, [], FIXED_DT, map).raft.falling, undefined);
  assert.equal(stepRaftPhysicsDetailed(lip, [], FIXED_DT, map).raft.falling, true);
});
