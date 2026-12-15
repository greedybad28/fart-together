import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalPredictor } from '../src/client/prediction.js';
import {
  BUOY_RING_RADIUS,
  COMBINED_BUOY_RADIUS,
  EFFECTIVE_BUOY_DIAMETER,
  FIXED_DT,
  PLAYER_PHYSICS,
  RAFT
} from '../src/shared/constants.js';
import { GAME_MAPS, getMapById } from '../src/shared/maps.js';
import { validateMap } from '../src/shared/mapValidator.js';
import {
  computeObstacleForces,
  evaluateBouncingBumper,
  evaluateDriftingCircle,
  evaluateFallingRock,
  evaluateMine,
  evaluateMovingBox,
  evaluateRotatingBar,
  evaluateSwingingPendulum,
  evaluateTimedGate,
  isDangerousObstacle,
  resolveObstacleCollisions
} from '../src/shared/obstacles.js';
import { type PlayerNetState } from '../src/shared/protocol.js';
import { computePolylineLength, sampleRiverCorridors } from '../src/shared/river.js';
import {
  clampAngleToArc,
  createInitialRaftState,
  createPlayerSpawnInSector,
  getSectorBounds,
  normalizeAngle,
  stepPlayerInSector,
  stepRaftPhysics,
  stepRaftPhysicsDetailed
} from '../src/shared/simulation.js';

const TEST_PLAYER_COUNTS = [2, 3, 4, 5, 6, 8] as const;

test('hollow floating ring dimensions and 2, 3, 4, 5, 6, 8 player arc angles match spec', () => {
  assert.ok(BUOY_RING_RADIUS < COMBINED_BUOY_RADIUS);
  assert.equal(RAFT.radius, COMBINED_BUOY_RADIUS);

  for (const count of TEST_PLAYER_COUNTS) {
    const expectedDeg = 360 / count;
    for (let i = 0; i < count; i++) {
      const bounds = getSectorBounds(i, count);
      assert.ok(Math.abs(bounds.spanDegrees - expectedDeg) < 1e-9);
    }
  }
});

test('players hang strictly on outer perimeter and cannot enter ring or another player arc', () => {
  const dirs = [
    { moveX: 1, moveZ: 0 },
    { moveX: -1, moveZ: 0 },
    { moveX: 0, moveZ: 1 },
    { moveX: 0, moveZ: -1 },
    { moveX: 1, moveZ: 1 },
    { moveX: -1, moveZ: 1 },
    { moveX: 1, moveZ: -1 },
    { moveX: -1, moveZ: -1 }
  ];

  for (const count of TEST_PLAYER_COUNTS) {
    for (let sector = 0; sector < count; sector++) {
      const bounds = getSectorBounds(sector, count);
      let player = createPlayerSpawnInSector(sector, count);

      for (const dir of dirs) {
        for (let step = 0; step < 90; step++) {
          player = stepPlayerInSector(
            player,
            { moveX: dir.moveX, moveZ: dir.moveZ, fart: false },
            sector,
            count,
            FIXED_DT
          );

          // Must remain strictly on outer grip circumference (never inside hollow ring)
          const radius = Math.hypot(player.localX, player.localZ);
          assert.ok(
            Math.abs(radius - RAFT.gripRadius) < 1e-6,
            `Player left outer circumference: r=${radius}, grip=${RAFT.gripRadius}`
          );

          // Must remain strictly inside assigned angular arc
          const rel = normalizeAngle(player.arcAngle - bounds.centerAngle);
          assert.ok(
            Math.abs(rel) <= bounds.spanRadians * 0.5 - RAFT.playerArcMarginRad + 1e-5,
            `Player escaped arc ${sector}/${count}: rel=${rel}`
          );
        }
      }
    }
  }
});

test('floating ring physics produces linear acceleration, torque, cancellation, and damping', () => {
  // Off-center angled thrust produces both linear velocity and spin torque
  let ring = createInitialRaftState();
  for (let i = 0; i < 30; i++) {
    ring = stepRaftPhysics(
      ring,
      [{ localX: RAFT.gripRadius, localZ: 0, localFacing: -Math.PI * 0.7, isFarting: true }],
      FIXED_DT
    );
  }
  assert.ok(ring.vx < -0.5);
  assert.ok(ring.vz < -0.5);
  assert.ok(ring.omega > 0.2);

  // Opposing inward swimmers cancel linear motion & torque
  let balanced = createInitialRaftState();
  for (let i = 0; i < 60; i++) {
    balanced = stepRaftPhysics(
      balanced,
      [
        { localX: RAFT.gripRadius, localZ: 0, localFacing: Math.PI, isFarting: true },
        { localX: -RAFT.gripRadius, localZ: 0, localFacing: 0, isFarting: true }
      ],
      FIXED_DT
    );
  }
  assert.ok(Math.abs(balanced.vx) < 1e-6);
  assert.ok(Math.abs(balanced.vz) < 1e-6);
  assert.ok(Math.abs(balanced.omega) < 1e-6);

  // Water resistance & angular damping bleed off momentum
  const peakSpeed = Math.hypot(ring.vx, ring.vz);
  const peakOmega = Math.abs(ring.omega);
  for (let i = 0; i < 180; i++) {
    ring = stepRaftPhysics(ring, [], FIXED_DT);
  }
  assert.ok(Math.hypot(ring.vx, ring.vz) < peakSpeed * 0.2);
  assert.ok(Math.abs(ring.omega) < peakOmega * 0.2);
});

test('sustained fart duration lasts ~12 seconds and full regeneration takes ~6 seconds', () => {
  let player = createPlayerSpawnInSector(0, 2);
  let fartTicks = 0;

  for (let i = 0; i < 730; i++) {
    player = stepPlayerInSector(player, { moveX: 0, moveZ: 0, fart: true }, 0, 2, FIXED_DT);
    if (player.isFarting) fartTicks++;
  }

  const fartSeconds = fartTicks * FIXED_DT;
  assert.ok(fartSeconds >= 11.4 && fartSeconds <= 12.6, `Expected ~12s fart, got ${fartSeconds}s`);

  let empty = { ...createPlayerSpawnInSector(0, 2), gas: 0 };
  let regenTicks = 0;
  while (empty.gas < PLAYER_PHYSICS.maxGas && regenTicks < 600) {
    empty = stepPlayerInSector(empty, { moveX: 0, moveZ: 0, fart: false }, 0, 2, FIXED_DT);
    regenTicks++;
  }
  const regenSeconds = regenTicks * FIXED_DT;
  assert.ok(regenSeconds >= 5.5 && regenSeconds <= 6.5, `Expected ~6s regen, got ${regenSeconds}s`);
});

test('Cliffhanger is the sole playable map with 22 sections and physically traversable passages', () => {
  assert.equal(GAME_MAPS.length, 1);
  const map = getMapById('cliffhanger');
  assert.equal(map.id, 'cliffhanger');
  assert.equal(map.name, 'Cliffhanger');
  assert.ok(map.sectionCount >= 20 && map.sectionCount <= 25);
  assert.ok(map.checkpoints.length >= 8);

  const length = computePolylineLength(map.waypoints);
  assert.ok(length >= 1100, `Expected massive route >= 1100m, got ${length}m`);

  // Combined buoy + hanging players diameter
  const combinedDiameter = COMBINED_BUOY_RADIUS * 2;
  for (const wp of map.waypoints) {
    const passageWidth = wp.halfWidth * 2;
    assert.ok(
      passageWidth >= combinedDiameter * 1.3,
      `Passage too narrow (${passageWidth}m < 1.3x combined ${combinedDiameter}m)`
    );
  }

  for (const obs of map.obstacles) {
    if (obs.type === 'archway') {
      assert.ok(
        obs.openingWidth >= combinedDiameter * 1.3,
        `Archway ${obs.id} opening (${obs.openingWidth}m) too narrow`
      );
    } else if (obs.type === 'timed_gate') {
      assert.ok(
        obs.maxGap >= combinedDiameter * 1.3,
        `Gate ${obs.id} gap (${obs.maxGap}m) too narrow`
      );
    }
  }
});

test('reusable obstacle mechanics (ramps, mines, falling rocks, gates, bars) remain intact', () => {
  const ramp = {
    id: 'test-ramp',
    type: 'ramp' as const,
    kind: 'ramp' as const,
    x: 0,
    y: 0,
    z: -10,
    width: 10,
    length: 10,
    height: 2.0,
    launchVy: 10.5,
    boostSpeed: 8.0
  };
  const onCrest = { ...createInitialRaftState(), x: 0, y: 1.5, z: -13.5, vz: -6 };
  const rampForces = computeObstacleForces(onCrest, [ramp], 0);
  assert.ok(rampForces.rampLaunchVy >= 10);

  const mine = {
    id: 'test-mine',
    type: 'mine' as const,
    kind: 'mine' as const,
    x: 0,
    z: -20,
    radius: 1.7,
    knockbackSpeed: 12.5
  };
  const hittingMine = { ...createInitialRaftState(), x: 0, z: -16.5, vz: -6 };
  const afterMine = resolveObstacleCollisions(hittingMine, [mine], 0);
  assert.ok(afterMine.vz > 5);

  const frock = {
    id: 'test-frock',
    type: 'falling_rock' as const,
    kind: 'falling_rock' as const,
    x: 0,
    z: -30,
    radius: 2.0,
    period: 4,
    phase: 0
  };
  const warn = evaluateFallingRock(frock, 2.4);
  assert.ok(warn.warningAlpha > 0 && !warn.isDangerous);
  assert.equal(evaluateFallingRock(frock, 3.2).isDangerous, true);

  assert.equal(
    evaluateRotatingBar(
      { id: 'r', type: 'rotating_bar', kind: 'log', x: 0, z: 0, length: 10, thickness: 1, speed: 1 },
      0
    ).angle,
    0
  );
  assert.ok(
    evaluateTimedGate(
      { id: 'g', type: 'timed_gate', kind: 'bamboo_gate', x: 0, z: 0, maxGap: 12, leafWidth: 10, depth: 2, period: 4 },
      1
    ).openRatio > 0.9
  );
});

test('client-side prediction reconciles cleanly along perimeter arc', () => {
  const spawn = createPlayerSpawnInSector(1, 5);
  const netInitial: PlayerNetState = {
    id: 2,
    sessionId: 'sess_test',
    name: 'Duck',
    color: '#38BDF8',
    species: 'duck',
    accessory: 'none',
    ready: true,
    spectating: false,
    pingMs: 1,
    sectorIndex: 1,
    sectorCount: 5,
    connected: true,
    ...spawn,
    lastProcessedInputSeq: 0,
    collisionCount: 0,
    totalFartMs: 0
  };

  const predictor = new LocalPredictor(netInitial);
  let serverState = { ...spawn };
  const inputs = [];

  for (let i = 0; i < 12; i++) {
    const input = { moveX: -0.7, moveZ: 0.4, fart: i >= 4 };
    inputs.push(predictor.applyLocalInput(input));
  }

  for (let i = 0; i < 7; i++) {
    serverState = stepPlayerInSector(serverState, inputs[i], 1, 5, FIXED_DT);
  }

  predictor.reconcile({
    ...netInitial,
    ...serverState,
    lastProcessedInputSeq: 7
  });
  assert.equal(predictor.getPendingCount(), 5);

  for (let i = 7; i < 12; i++) {
    serverState = stepPlayerInSector(serverState, inputs[i], 1, 5, FIXED_DT);
  }

  const predicted = predictor.getRenderState();
  assert.ok(Math.abs(predicted.localX - serverState.localX) < 1e-4);
  assert.ok(Math.abs(predicted.localZ - serverState.localZ) < 1e-4);
  assert.ok(Math.abs(predicted.arcAngle - clampAngleToArc(predicted.arcAngle, 1, 5)) < 1e-6);
});

test('damaging mine and high-speed obstacle hits report hitDamage and impactPoint for shared 3-life tracking', () => {
  const map = getMapById('cliffhanger');
  const mine = map.obstacles.find((o) => o.type === 'mine')!;
  assert.ok(mine && mine.type === 'mine');

  const hitState = {
    ...createInitialRaftState(),
    x: mine.x,
    y: 18,
    z: mine.z + RAFT.radius + mine.radius - 0.5,
    vz: -5
  };
  const outcome = stepRaftPhysicsDetailed(hitState, [], FIXED_DT, map);
  assert.equal(outcome.hitDamage, true);
  assert.ok(outcome.impactPoint !== null);
});

test('Cliffhanger passes automated map validation with zero impossible obstacles or narrow passages', () => {
  const map = getMapById('cliffhanger');
  const report = validateMap(map);

  assert.equal(
    report.valid,
    true,
    `Cliffhanger map validation failed:\n${report.issues.map((i) => `- [${i.severity}] ${i.message}`).join('\n')}`
  );
  assert.equal(report.issues.length, 0, `Expected 0 issues, got: ${JSON.stringify(report.issues)}`);
  assert.ok(EFFECTIVE_BUOY_DIAMETER > 6.5);
  for (const obsReport of report.obstacleClearances) {
    assert.ok(
      obsReport.bestPassableWidth >= 1.35 * EFFECTIVE_BUOY_DIAMETER,
      `Obstacle ${obsReport.id} max clearance ${obsReport.bestPassableWidth}m < 1.35x effective diameter`
    );
  }
});

test('ordinary cliffs, boulders, and river boundaries never consume shared lives', () => {
  const map = getMapById('cliffhanger');
  const rock = map.obstacles.find((o) => o.type === 'static_circle' && !isDangerousObstacle(o));
  assert.ok(rock && rock.type === 'static_circle');

  const hitRock = {
    ...createInitialRaftState(),
    x: rock.x,
    y: rock.y ?? 18,
    z: rock.z + RAFT.radius + rock.radius - 0.35,
    vz: -8
  };
  const rockOutcome = stepRaftPhysicsDetailed(hitRock, [], FIXED_DT, map);
  assert.equal(rockOutcome.hitDamage, false);

  const hitBank = {
    ...createInitialRaftState(),
    x: 11.2,
    y: 18,
    z: -10,
    vx: 10
  };
  const bankOutcome = stepRaftPhysicsDetailed(hitBank, [], FIXED_DT, map);
  assert.equal(bankOutcome.hitDamage, false);
  assert.ok(bankOutcome.raft.x < 11.2);
});

test('physics-based full traversal across Cliffhanger succeeds for 2, 3, and 8 players', () => {
  const map = getMapById('cliffhanger');

  for (const playerCount of [2, 3, 8]) {
    let raft = {
      ...createInitialRaftState(),
      x: map.waypoints[0].x,
      y: map.waypoints[0].y,
      z: map.startZ
    };
    const swimmers = Array.from({ length: playerCount }, (_, idx) =>
      createPlayerSpawnInSector(idx, playerCount)
    );
    const hitCheckpoints = new Set<string>();
    let targetWpIndex = 1;
    let finished = false;

    const maxTicks = Math.round(380 / FIXED_DT);
    for (let tick = 0; tick < maxTicks; tick++) {
      // Advance waypoint target once buoy passes within 8m or downstream of waypoint
      while (
        targetWpIndex < map.waypoints.length - 1 &&
        (raft.z <= map.waypoints[targetWpIndex].z + 5 ||
          Math.hypot(raft.x - map.waypoints[targetWpIndex].x, raft.z - map.waypoints[targetWpIndex].z) < 7)
      ) {
        targetWpIndex++;
      }

      const wp = map.waypoints[targetWpIndex];
      const lookRiver = sampleRiverCorridors(raft.x, raft.z - 8, map.waypoints, map.shortcutWaypoints);
      let steerX = wp.x - raft.x + (lookRiver.centerX - raft.x) * 0.45;
      let steerZ = wp.z - raft.z;

      // Steer around upcoming solid obstacles inside next 16m toward wider river gap
      for (const obs of map.obstacles) {
        let ox = 0;
        let oz = 0;
        let r = 0;
        if (obs.type === 'static_circle') {
          ox = obs.x;
          oz = obs.z;
          r = obs.radius;
        } else if (obs.type === 'moving_box') {
          const b = evaluateMovingBox(obs, raft.time);
          ox = b.x;
          oz = b.z;
          r = b.width * 0.5;
        } else if (obs.type === 'rotating_bar') {
          const b = evaluateRotatingBar(obs, raft.time);
          ox = b.x;
          oz = b.z;
          r = b.width * 0.45;
        } else if (obs.type === 'swinging_pendulum') {
          const c = evaluateSwingingPendulum(obs, raft.time);
          ox = c.x;
          oz = c.z;
          r = c.radius;
        } else if (obs.type === 'drifting_circle') {
          const c = evaluateDriftingCircle(obs, raft.time);
          ox = c.x;
          oz = c.z;
          r = c.radius;
        } else if (obs.type === 'mine') {
          const c = evaluateMine(obs, raft.time);
          ox = c.x;
          oz = c.z;
          r = c.radius;
        } else if (obs.type === 'bouncing_bumper') {
          const c = evaluateBouncingBumper(obs, raft.time);
          ox = c.x;
          oz = c.z;
          r = c.radius;
        } else if (obs.type === 'falling_rock') {
          const c = evaluateFallingRock(obs, raft.time);
          ox = c.x;
          oz = c.z;
          r = c.radius;
        } else {
          continue;
        }

        const dz = oz - raft.z;
        const dx = ox - raft.x;
        if (dz <= 4 && dz >= -18 && r > 0) {
          const avoidDist = r + RAFT.radius + 1.8;
          if (Math.abs(dx) < avoidDist) {
            const obsRiver = sampleRiverCorridors(ox, oz, map.waypoints, map.shortcutWaypoints);
            const leftGap = ox - r - (obsRiver.centerX - obsRiver.halfWidth);
            const rightGap = obsRiver.centerX + obsRiver.halfWidth - (ox + r);
            const pushSide = rightGap >= leftGap ? 1 : -1;
            steerX += pushSide * 26;
          }
        }
      }

      const steerLen = Math.hypot(steerX, steerZ) || 1;
      const desiredDirX = steerX / steerLen;
      const desiredDirZ = steerZ / steerLen;

      // Command each swimmer cleanly inside its assigned perimeter arc
      for (let i = 0; i < swimmers.length; i++) {
        const worldPosAngle = swimmers[i].arcAngle - raft.angle;
        const thrustDirX = Math.cos(worldPosAngle + Math.PI);
        const thrustDirZ = Math.sin(worldPosAngle + Math.PI);
        const align = thrustDirX * desiredDirX + thrustDirZ * desiredDirZ;

        // Swimmer whose thrust aligns with desired course direction farts; others conserve gas
        const tangentX = -Math.sin(swimmers[i].arcAngle);
        const tangentZ = Math.cos(swimmers[i].arcAngle);
        const desiredAngle = Math.atan2(desiredDirZ, desiredDirX) + Math.PI + raft.angle;
        const deltaAngle = normalizeAngle(desiredAngle - swimmers[i].arcAngle);
        const moveScale = Math.max(-1, Math.min(1, deltaAngle * 2.5));

        swimmers[i] = stepPlayerInSector(
          swimmers[i],
          {
            moveX: tangentX * moveScale,
            moveZ: tangentZ * moveScale,
            fart: align > 0.25 && swimmers[i].gas > 8
          },
          i,
          playerCount,
          FIXED_DT
        );
      }

      const outcome = stepRaftPhysicsDetailed(raft, swimmers, FIXED_DT, map);
      raft = outcome.raft;

      for (const cp of map.checkpoints) {
        if (Math.hypot(raft.x - cp.x, raft.z - cp.z) <= cp.radius + RAFT.radius * 0.85) {
          hitCheckpoints.add(cp.id);
        }
      }

      if (raft.z <= map.finishZ + map.finishRadius * 0.5) {
        finished = true;
        break;
      }
    }

    assert.equal(
      finished,
      true,
      `Traversal failed to reach Cliffhanger finish for ${playerCount} players (stuck at x=${raft.x.toFixed(1)}, z=${raft.z.toFixed(1)})`
    );
    assert.ok(
      hitCheckpoints.size >= map.checkpoints.length - 1,
      `Expected >= ${map.checkpoints.length - 1} checkpoints hit for ${playerCount} players, hit ${hitCheckpoints.size}: ${[...hitCheckpoints].join(', ')}`
    );
  }
});
