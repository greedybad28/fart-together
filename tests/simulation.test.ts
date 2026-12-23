import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalPredictor } from '../src/client/prediction.js';
import {
  BUOY_RING_RADIUS,
  COLLISION_INVULN_MS,
  COMBINED_BUOY_RADIUS,
  EFFECTIVE_BUOY_DIAMETER,
  FIXED_DT,
  MIN_OBSTACLE_KNOCKBACK_SPEED,
  PLAYER_PHYSICS,
  RAFT
} from '../src/shared/constants.js';
import { GAME_MAPS, getMapById } from '../src/shared/maps.js';
import { validateMap } from '../src/shared/mapValidator.js';
import {
  ObstacleDef,
  computeObstacleForces,
  evaluateBouncingBumper,
  evaluateDriftingCircle,
  evaluateFallingRock,
  evaluateMine,
  evaluateMovingBox,
  evaluateRotatingBar,
  evaluateSwingingPendulum,
  evaluateTimedGate,
  isCollidableObstacle,
  resolveObstacleCollisions,
  resolveObstacleCollisionsDetailed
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

test('Cliffhanger remains available with 22 sections and physically traversable passages', () => {
  assert.equal(GAME_MAPS.length, 2);
  const map = getMapById('cliffhanger');
  assert.equal(map.id, 'cliffhanger');
  assert.equal(map.name, 'Cliffhanger');
  assert.ok(map.sectionCount >= 20 && map.sectionCount <= 25);
  assert.ok(map.checkpoints.length >= 8);
  assert.equal(map.challengeSigns?.length, 8);
  assert.ok(map.obstacles.length >= 40, 'Expanded canyon gauntlet should have at least 40 challenge elements');
  assert.equal(map.obstacles.filter((o) => o.type === 'timed_gate').length, 4);
  for (const sign of map.challengeSigns ?? []) {
    assert.ok(sign.name && sign.hint && Number.isFinite(sign.z));
  }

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
      obsReport.bestPassableWidth + 0.01 >= report.minPassageRequired,
      `Obstacle ${obsReport.id} max clearance ${obsReport.bestPassableWidth}m < configured precision clearance`
    );
  }
});

test('river boundaries and canyon walls never consume shared lives', () => {
  const map = getMapById('cliffhanger');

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

  const hitStartWall = {
    ...createInitialRaftState(),
    x: 0,
    y: 18,
    z: map.startZ + 16,
    vz: 8
  };
  const startWallOutcome = stepRaftPhysicsDetailed(hitStartWall, [], FIXED_DT, map);
  assert.equal(startWallOutcome.hitDamage, false);
});

test('every obstacle type and every Cliffhanger obstacle triggers centralized damage, knockback, and attached-player touch', () => {
  assert.equal(COLLISION_INVULN_MS, 1000);

  const syntheticByType: { label: string; obs: ObstacleDef; raftX: number; raftZ: number; time?: number }[] = [
    {
      label: 'static_box',
      obs: { id: 't-sbox', type: 'static_box', kind: 'shipwreck', x: 0, z: -20, width: 4, depth: 3 },
      raftX: 0,
      raftZ: -17
    },
    {
      label: 'static_circle',
      obs: { id: 't-scirc', type: 'static_circle', kind: 'rock', x: 0, z: -20, radius: 1.5 },
      raftX: 0,
      raftZ: -16
    },
    {
      label: 'archway',
      obs: { id: 't-arch', type: 'archway', kind: 'skull_cave', x: 0, z: -20, openingWidth: 10, pillarWidth: 3, depth: 3 },
      raftX: 6.5,
      raftZ: -17
    },
    {
      label: 'rotating_bar',
      obs: { id: 't-rbar', type: 'rotating_bar', kind: 'log', x: 0, z: -20, length: 8, thickness: 1.2, speed: 1, phase: 0 },
      raftX: 2.5,
      raftZ: -17.5
    },
    {
      label: 'moving_box',
      obs: { id: 't-mbox', type: 'moving_box', kind: 'log', x: 0, z: -20, width: 5, depth: 1.6, ampX: 4, ampZ: 0, speed: 1 },
      raftX: 0,
      raftZ: -17
    },
    {
      label: 'swinging_pendulum',
      obs: { id: 't-pend', type: 'swinging_pendulum', kind: 'hammer', pivotX: 0, pivotZ: -20, armLength: 8, maxAngle: 0.8, speed: 1, radius: 1.5, phase: 0 },
      raftX: 0,
      raftZ: -16
    },
    {
      label: 'drifting_circle',
      obs: { id: 't-drift', type: 'drifting_circle', kind: 'barrel', startX: -4, endX: 4, z: -20, radius: 1.4, speed: 0.2, phase: 0.5 },
      raftX: 0,
      raftZ: -16.2
    },
    {
      label: 'timed_gate',
      obs: { id: 't-gate', type: 'timed_gate', kind: 'bamboo_gate', x: 0, z: -20, maxGap: 11, leafWidth: 7, depth: 1.5, period: 4, phase: -Math.PI / 2 },
      raftX: 0,
      raftZ: -17
    },
    {
      label: 'bouncing_bumper',
      obs: { id: 't-bump', type: 'bouncing_bumper', kind: 'inflatable', x: 0, z: -20, radius: 1.5, bounceSpeed: 9.5 },
      raftX: 0,
      raftZ: -16
    },
    {
      label: 'falling_rock',
      obs: { id: 't-frock', type: 'falling_rock', kind: 'falling_rock', x: 0, z: -20, radius: 1.5, period: 4, phase: 3.2 },
      raftX: 0,
      raftZ: -16
    },
    {
      label: 'mine',
      obs: { id: 't-mine', type: 'mine', kind: 'mine', x: 0, z: -20, radius: 1.3, knockbackSpeed: 10 },
      raftX: 0,
      raftZ: -16
    }
  ];

  // Test every single obstacle type with gentle zero-speed contact + forceful knockback
  for (const tc of syntheticByType) {
    const startRaft = {
      ...createInitialRaftState(),
      x: tc.raftX,
      y: 0,
      z: tc.raftZ,
      vx: 0,
      vz: 0,
      time: tc.time ?? 0
    };
    const out = resolveObstacleCollisionsDetailed(startRaft, [tc.obs], 0);
    assert.equal(out.hitDamage, true, `${tc.label} failed to trigger hitDamage`);
    assert.equal(out.hitObstacleId, tc.obs.id, `${tc.label} did not report hitObstacleId`);
    const knockSpeed = Math.hypot(out.raft.vx, out.raft.vz);
    assert.ok(
      knockSpeed >= MIN_OBSTACLE_KNOCKBACK_SPEED - 0.05,
      `${tc.label} knockback speed ${knockSpeed.toFixed(2)} < ${MIN_OBSTACLE_KNOCKBACK_SPEED}`
    );
  }

  // Verify touching an obstacle ONLY with an attached swimmer's outer body triggers damage + knockback
  const swimmerOnlyObstacle: ObstacleDef = {
    id: 'swimmer-edge-rock',
    type: 'static_circle',
    kind: 'rock',
    x: 4.13,
    z: 0,
    radius: 0.7
  };
  const centerOnlyOutcome = resolveObstacleCollisionsDetailed(
    { ...createInitialRaftState(), y: 0, z: 0 },
    [swimmerOnlyObstacle],
    0
  );
  assert.equal(centerOnlyOutcome.hitDamage, false, 'Gap should clear bare buoy radius before attaching swimmer');

  const swimmerTouchingOutcome = resolveObstacleCollisionsDetailed(
    { ...createInitialRaftState(), y: 0, z: 0 },
    [swimmerOnlyObstacle],
    0,
    undefined,
    [{ localX: RAFT.gripRadius, localZ: 0 }]
  );
  assert.equal(swimmerTouchingOutcome.hitDamage, true, 'Attached swimmer touching obstacle must deduct a life');
  assert.ok(swimmerTouchingOutcome.raft.vx < -MIN_OBSTACLE_KNOCKBACK_SPEED + 0.5);

  // Audit EVERY collidable obstacle in Cliffhanger
  for (const map of GAME_MAPS) {
    for (const obs of map.obstacles) {
      if (!isCollidableObstacle(obs)) continue;
      let testX = 0;
      let testY = 0;
      let testZ = 0;
      let testTime = 0;

      if (obs.type === 'static_circle') {
        testX = obs.x;
        testY = obs.y ?? 0;
        testZ = obs.z + RAFT.radius + obs.radius - 0.3;
      } else if (obs.type === 'static_box') {
        testX = obs.x;
        testY = obs.y ?? 0;
        testZ = obs.z + RAFT.radius + obs.depth * 0.5 - 0.3;
      } else if (obs.type === 'archway') {
        const halfOpen = obs.openingWidth * 0.5;
        const offset = halfOpen + obs.pillarWidth * 0.5;
        const angle = obs.angle ?? 0;
        testX = obs.x + offset * Math.cos(angle);
        testY = obs.y ?? 0;
        testZ = obs.z - offset * Math.sin(angle) + RAFT.radius + obs.depth * 0.5 - 0.3;
      } else if (obs.type === 'rotating_bar') {
        const b = evaluateRotatingBar(obs, 0);
        testX = b.x;
        testY = obs.y ?? 0;
        testZ = b.z + RAFT.radius + 0.3;
      } else if (obs.type === 'moving_box') {
        const b = evaluateMovingBox(obs, 0);
        testX = b.x;
        testY = obs.y ?? 0;
        testZ = b.z + RAFT.radius + b.depth * 0.5 - 0.3;
      } else if (obs.type === 'swinging_pendulum') {
        const c = evaluateSwingingPendulum(obs, 0);
        testX = c.x;
        testY = obs.pivotY ?? 0;
        testZ = c.z + RAFT.radius + c.radius - 0.3;
      } else if (obs.type === 'drifting_circle') {
        const c = evaluateDriftingCircle(obs, 0);
        testX = c.x;
        testY = obs.y ?? 0;
        testZ = c.z + RAFT.radius + c.radius - 0.3;
      } else if (obs.type === 'timed_gate') {
        // Choose closed phase instant
        testTime = ((3 * Math.PI) / 2 - (obs.phase ?? 0)) / ((Math.PI * 2) / obs.period);
        const g = evaluateTimedGate(obs, testTime);
        testX = g.leftBox.x;
        testY = obs.y ?? 0;
        testZ = g.leftBox.z + RAFT.radius + obs.depth * 0.5 - 0.3;
      } else if (obs.type === 'bouncing_bumper') {
        const c = evaluateBouncingBumper(obs, 0);
        testX = c.x;
        testY = obs.y ?? 0;
        testZ = c.z + RAFT.radius + c.radius - 0.3;
      } else if (obs.type === 'mine') {
        const c = evaluateMine(obs, 0);
        testX = c.x;
        testY = obs.y ?? 0;
        testZ = c.z + RAFT.radius + c.radius - 0.3;
      } else if (obs.type === 'falling_rock') {
        testTime = 0.8 * obs.period - (obs.phase ?? 0);
        const c = evaluateFallingRock(obs, testTime);
        testX = c.x;
        testY = obs.y ?? 0;
        testZ = c.z + RAFT.radius + c.radius - 0.3;
      }

      const out = resolveObstacleCollisionsDetailed(
        { ...createInitialRaftState(), x: testX, y: testY, z: testZ, time: testTime },
        [obs],
        testY
      );
      assert.equal(out.hitDamage, true, `Map obstacle ${obs.id} (${obs.type}) failed to damage buoy`);
      assert.ok(
        Math.hypot(out.raft.vx, out.raft.vz) >= MIN_OBSTACLE_KNOCKBACK_SPEED - 0.05,
        `Map obstacle ${obs.id} (${obs.type}) did not forcefully knock buoy away`
      );
    }
  }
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

test('LAN / Online mode accepts only compatible server addresses and preserves both choices', async () => {
  const { normalizeServerOrigin, connectionModeForOrigin, buildModeSwitchUrl } = await import('../src/shared/connectionMode.js');
  assert.equal(connectionModeForOrigin('http://192.168.1.2:3000'), 'lan');
  assert.equal(connectionModeForOrigin('https://fart-together.onrender.com'), 'online');
  assert.equal(normalizeServerOrigin('192.168.1.2:3000', 'lan'), 'http://192.168.1.2:3000');
  assert.equal(normalizeServerOrigin('localhost:3000', 'lan'), 'http://localhost:3000');
  assert.equal(normalizeServerOrigin('http://[::1]:3000', 'lan'), 'http://[::1]:3000');
  assert.equal(normalizeServerOrigin('fart-together.onrender.com', 'online'), 'https://fart-together.onrender.com');
  assert.equal(normalizeServerOrigin('http://fart-together.onrender.com', 'online'), null);
  assert.equal(normalizeServerOrigin('https://fart-together.onrender.com', 'lan'), null);
  assert.equal(normalizeServerOrigin('http://192.168.1.2:3000', 'online'), null);
  assert.equal(normalizeServerOrigin('https://example.com/?room=ABC', 'online'), null);
  assert.equal(normalizeServerOrigin('https://user:pass@example.com', 'online'), null);
  const url = new URL(buildModeSwitchUrl('http://192.168.1.2:3000', { lan: 'http://192.168.1.2:3000', online: 'https://fart-together.onrender.com' }));
  assert.equal(url.origin, 'http://192.168.1.2:3000');
  const fragment = new URLSearchParams(url.hash.slice(1));
  assert.equal(fragment.get('ft-lan'), 'http://192.168.1.2:3000');
  assert.equal(fragment.get('ft-online'), 'https://fart-together.onrender.com');
  assert.equal(url.search, '');
});

test('recorded fart bank ships distinct local MP3 clips with safe playback rates', async () => {
  const { FART_PROFILES, FART_AUDIO_PATH, fartPlaybackRate } = await import('../src/shared/fartSound.js');
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const signatures = new Set<string>();
  let totalBytes = 0;
  assert.ok(FART_PROFILES.length >= 10);
  for (const profile of FART_PROFILES) {
    const bytes = readFileSync('dist/client' + FART_AUDIO_PATH + profile.file);
    assert.ok(bytes.length > 1000);
    assert.ok(bytes.subarray(0, 3).toString() === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
    assert.ok(profile.duration >= .2 && profile.duration <= 2.5);
    totalBytes += bytes.length;
    signatures.add(createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(signatures.size, FART_PROFILES.length);
  assert.ok(totalBytes < 200_000);
  for (const seed of [0, 1, 2048, 0x80000000, 0xffffffff]) {
    assert.ok(fartPlaybackRate(seed) >= .94 && fartPlaybackRate(seed) <= 1.06);
  }
});

test('fart sound scheduler plays local and remote onset, varies held bursts and stops on release or disconnect', async () => {
  const { FartAudioScheduler, FART_PROFILES } = await import('../src/shared/fartSound.js');
  const scheduler = new FartAudioScheduler(() => .1);
  const players = [1, 2].map(id => ({ id, connected: true, spectating: false, isFarting: true, isLocal: id === 1 }));
  const first = scheduler.update(players, 0);
  assert.equal(first.length, 2);
  assert.equal(first[0].isLocal, true);
  assert.equal(first[1].isLocal, false);
  assert.equal(scheduler.update(players, 60).length, 0);
  const next = scheduler.update(players, 2000);
  assert.equal(next.length, 2);
  assert.notEqual(first[0].profile, next[0].profile);
  assert.ok(next.every(event => event.profile < FART_PROFILES.length));
  assert.equal(scheduler.update(players.map(p => ({...p, isFarting: false})), 2020).length, 0);
  const repressed = scheduler.update([{ ...players[0] }, {...players[1], connected: false}], 2250);
  assert.equal(repressed.length, 1);
  assert.equal(repressed[0].playerId, 1);
  assert.equal(scheduler.update([{...players[0], spectating: true}], 5000).length, 0);
});

test('Skyfall Ridge is distinct, has navigable passages, and airborne raft drops instead of bouncing', () => {
  const map = getMapById('skyfall_ridge');
  assert.equal(map.edgeBehavior, 'fall');
  assert.equal(map.theme.sceneryKind, 'skyfall');
  assert.notEqual(map.finishZ, getMapById('cliffhanger').finishZ);
  assert.equal(map.checkpoints.length, 6);
  assert.ok(map.obstacles.length >= 18);
  const validation = validateMap(map);
  assert.equal(validation.valid, true, JSON.stringify(validation.issues));
  assert.equal(validation.issues.length, 0, JSON.stringify(validation.issues));
  let raft = createInitialRaftState(map);
  assert.equal(raft.y, 38);
  // A significant overhang at the exposed lip enters a ballistic fall.
  raft = { ...raft, x: 14, vx: 3, z: -10 };
  let outcome = stepRaftPhysicsDetailed(raft, [], FIXED_DT, map);
  assert.ok(outcome.raft.falling);
  assert.ok(outcome.raft.x > 13);
  assert.equal(outcome.hitDamage, false);
  for (let i = 0; i < 120 && !outcome.fellOff; i++) {
    outcome = stepRaftPhysicsDetailed(outcome.raft, [], FIXED_DT, map);
  }
  assert.equal(outcome.fellOff, true);
  assert.ok(outcome.raft.y < 30);
  // Old map still has its containment and does not fall off.
  const old = stepRaftPhysicsDetailed({ ...createInitialRaftState(), x: 14, vx: 3, z: -10 }, [], FIXED_DT, getMapById('cliffhanger'));
  assert.equal(old.raft.falling, undefined);
  assert.ok(old.raft.x < 14);
});

test('chat sanitization preserves Unicode, bounds message length and ignores forged metadata', async () => {
  const { CHAT_MAX_CHARS, parseClientMessage, parseServerMessage, sanitizeChatText } = await import('../src/shared/protocol.js');
  assert.equal(sanitizeChatText('  ഹായ് 💨  '), 'ഹായ് 💨');
  assert.equal(sanitizeChatText('one\u202Etwo\nthree'), 'one two three');
  assert.equal(Array.from(sanitizeChatText('💨'.repeat(500))).length, CHAT_MAX_CHARS);
  assert.equal(parseClientMessage(JSON.stringify({type:'send_chat', text: '\n  '})), null);
  assert.deepEqual(parseClientMessage(JSON.stringify({type:'send_chat', text:'hello', name:'spoof', roomCode:'fake'})), {type:'send_chat',text:'hello'});
  assert.equal(parseServerMessage(JSON.stringify({type:'room_chat', roomCode:'ABCD', message:{senderName:'fake'}})), null);
});
