import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalPredictor } from '../src/client/prediction.js';
import { BOAT_RADIUS, FIXED_DT, PLAYER_PHYSICS, RAFT } from '../src/shared/constants.js';
import { GAME_MAPS, getMapById } from '../src/shared/maps.js';
import {
  computeObstacleForces,
  evaluateFallingRock,
  evaluateRotatingBar,
  evaluateTimedGate,
  resolveObstacleCollisions
} from '../src/shared/obstacles.js';
import { type PlayerNetState } from '../src/shared/protocol.js';
import { computePolylineLength, sampleRiverCorridors } from '../src/shared/river.js';
import {
  clampPositionToSector,
  createInitialRaftState,
  createPlayerSpawnInSector,
  getSectorBounds,
  normalizeAngle,
  stepPlayerInSector,
  stepRaftPhysics
} from '../src/shared/simulation.js';

const TEST_PLAYER_COUNTS = [2, 3, 4, 6, 8] as const;

test('boat diameter is reduced by ~40% while preserving 2-8 player sector geometry', () => {
  assert.ok(BOAT_RADIUS <= 3.5 && BOAT_RADIUS >= 2.9, `Unexpected boat radius ${BOAT_RADIUS}`);
  for (const count of TEST_PLAYER_COUNTS) {
    const expectedDeg = 360 / count;
    for (let i = 0; i < count; i++) {
      const bounds = getSectorBounds(i, count);
      assert.ok(Math.abs(bounds.spanDegrees - expectedDeg) < 1e-9);
    }
  }
});

test('players stay strictly inside their assigned angular sector for 2, 3, 4, 6, and 8 players', () => {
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
          const radius = Math.hypot(player.localX, player.localZ);
          assert.ok(radius <= RAFT.playerMaxRadius + 1e-6);

          let angle = Math.atan2(player.localZ, player.localX);
          if (angle < 0) angle += Math.PI * 2;
          const rel = normalizeAngle(angle - bounds.centerAngle);
          assert.ok(Math.abs(rel) <= bounds.spanRadians * 0.5 + 1e-4);
        }
      }
    }
  }
});

test('boat physics produces linear acceleration, torque, opposing cancellation, and damping', () => {
  let raft = createInitialRaftState();
  for (let i = 0; i < 30; i++) {
    raft = stepRaftPhysics(
      raft,
      [{ localX: 2.2, localZ: 0, localFacing: -Math.PI / 2, isFarting: true }],
      FIXED_DT
    );
  }
  assert.ok(raft.vz < -0.5);
  assert.ok(raft.omega > 0.1);

  let balanced = createInitialRaftState();
  for (let i = 0; i < 60; i++) {
    balanced = stepRaftPhysics(
      balanced,
      [
        { localX: 2.0, localZ: 0, localFacing: Math.PI, isFarting: true },
        { localX: -2.0, localZ: 0, localFacing: 0, isFarting: true }
      ],
      FIXED_DT
    );
  }
  assert.ok(Math.abs(balanced.vx) < 1e-6);
  assert.ok(Math.abs(balanced.vz) < 1e-6);
  assert.ok(Math.abs(balanced.omega) < 1e-6);

  let spinning = createInitialRaftState();
  for (let i = 0; i < 45; i++) {
    spinning = stepRaftPhysics(
      spinning,
      [
        { localX: 2.2, localZ: 0, localFacing: -Math.PI / 2, isFarting: true },
        { localX: -2.2, localZ: 0, localFacing: Math.PI / 2, isFarting: true }
      ],
      FIXED_DT
    );
  }
  assert.ok(Math.abs(spinning.vx) < 0.05);
  assert.ok(Math.abs(spinning.vz) < 0.05);
  assert.ok(spinning.omega > 0.5);

  const peakSpeed = Math.hypot(raft.vx, raft.vz);
  const peakOmega = Math.abs(raft.omega);
  for (let i = 0; i < 180; i++) {
    raft = stepRaftPhysics(raft, [], FIXED_DT);
  }
  assert.ok(Math.hypot(raft.vx, raft.vz) < peakSpeed * 0.2);
  assert.ok(Math.abs(raft.omega) < peakOmega * 0.2);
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

  // Drain to 0 cleanly then time full regeneration (~6s)
  let empty = { ...createPlayerSpawnInSector(0, 2), gas: 0 };
  let regenTicks = 0;
  while (empty.gas < PLAYER_PHYSICS.maxGas && regenTicks < 600) {
    empty = stepPlayerInSector(empty, { moveX: 0, moveZ: 0, fart: false }, 0, 2, FIXED_DT);
    regenTicks++;
  }
  const regenSeconds = regenTicks * FIXED_DT;
  assert.ok(regenSeconds >= 5.5 && regenSeconds <= 6.5, `Expected ~6s regen, got ${regenSeconds}s`);
});

test('all 3 adventure maps have 15-25 sections, winding routes, elevation drops, and traversable passages', () => {
  assert.equal(GAME_MAPS.length, 3);
  const boatDiameter = RAFT.radius * 2;

  for (const map of GAME_MAPS) {
    assert.ok(map.sectionCount >= 15 && map.sectionCount <= 25, `${map.id} sections=${map.sectionCount}`);
    assert.ok(map.checkpoints.length >= 6, `${map.id} checkpoints=${map.checkpoints.length}`);

    const length = computePolylineLength(map.waypoints);
    assert.ok(length >= 600, `${map.id} too short: ${length}m`);

    // Must have lateral curves and vertical elevation changes
    const xs = map.waypoints.map((w) => w.x);
    const ys = map.waypoints.map((w) => w.y);
    assert.ok(Math.max(...xs) - Math.min(...xs) >= 30, `${map.id} lacks lateral curves`);
    assert.ok(Math.max(...ys) - Math.min(...ys) >= 8, `${map.id} lacks elevation changes`);

    for (const wp of map.waypoints) {
      assert.ok(
        wp.halfWidth * 2 >= boatDiameter + 12,
        `${map.id} river corridor too narrow: ${wp.halfWidth * 2}`
      );
    }

    for (const obs of map.obstacles) {
      if (obs.type === 'archway') {
        assert.ok(obs.openingWidth >= boatDiameter + 4, `${map.id} archway ${obs.id} too narrow`);
      } else if (obs.type === 'timed_gate') {
        assert.ok(obs.maxGap >= boatDiameter + 4, `${map.id} gate ${obs.id} gap too narrow`);
      }
    }
  }
});

test('reusable ramps, mines, falling rocks, whirlpools, timed gates, and hidden shortcuts work', () => {
  // Jump ramp launches boat vertically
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
  assert.ok(rampForces.rampHeightOffset > 1.4);
  assert.ok(rampForces.rampLaunchVy >= 10);

  // Cartoon mine knocks boat backward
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
  assert.ok(afterMine.vz > 5, `Mine should knock boat back (+Z), got vz=${afterMine.vz}`);

  // Falling rock warns before dangerous impact
  const frock = {
    id: 'test-frock',
    type: 'falling_rock' as const,
    kind: 'falling_rock' as const,
    x: 0,
    z: -30,
    radius: 2.3,
    period: 4,
    phase: 0
  };
  const warningEval = evaluateFallingRock(frock, 2.4);
  assert.ok(warningEval.warningAlpha > 0 && !warningEval.isDangerous);
  const impactEval = evaluateFallingRock(frock, 3.2);
  assert.equal(impactEval.isDangerous, true);

  // Rotating bar & timed gate
  assert.equal(
    evaluateRotatingBar(
      { id: 'r', type: 'rotating_bar', kind: 'log', x: 0, z: 0, length: 10, thickness: 1, speed: 1 },
      0
    ).angle,
    0
  );
  const gateOpen = evaluateTimedGate(
    { id: 'g', type: 'timed_gate', kind: 'bamboo_gate', x: 0, z: 0, maxGap: 12, leafWidth: 10, depth: 2, period: 4 },
    1
  );
  assert.ok(gateOpen.openRatio > 0.9);

  // Pirate Panic hidden shortcut corridor switches containment smoothly
  const pirate = getMapById('pirate_panic');
  assert.ok(pirate.shortcutWaypoints && pirate.shortcutWaypoints.length >= 4);
  const inShortcut = sampleRiverCorridors(-20, -470, pirate.waypoints, pirate.shortcutWaypoints);
  assert.equal(inShortcut.hitBank, false);
});

test('client-side prediction reconciles cleanly inside smaller sector', () => {
  const spawn = createPlayerSpawnInSector(1, 4);
  const netInitial: PlayerNetState = {
    id: 2,
    sessionId: 'sess_test',
    name: 'Duck',
    color: '#38BDF8',
    species: 'duck',
    sectorIndex: 1,
    sectorCount: 4,
    connected: true,
    ...spawn,
    lastProcessedInputSeq: 0
  };

  const predictor = new LocalPredictor(netInitial);
  let serverState = { ...spawn };
  const inputs = [];

  for (let i = 0; i < 12; i++) {
    const input = { moveX: -0.7, moveZ: 0.4, fart: i >= 4 };
    inputs.push(predictor.applyLocalInput(input));
  }

  for (let i = 0; i < 7; i++) {
    serverState = stepPlayerInSector(serverState, inputs[i], 1, 4, FIXED_DT);
  }

  predictor.reconcile({
    ...netInitial,
    ...serverState,
    lastProcessedInputSeq: 7
  });
  assert.equal(predictor.getPendingCount(), 5);

  for (let i = 7; i < 12; i++) {
    serverState = stepPlayerInSector(serverState, inputs[i], 1, 4, FIXED_DT);
  }

  const predicted = predictor.getRenderState();
  assert.ok(Math.abs(predicted.localX - serverState.localX) < 1e-4);
  assert.ok(Math.abs(predicted.localZ - serverState.localZ) < 1e-4);
  assert.ok(Math.abs(predicted.gas - serverState.gas) < 1e-4);

  const clamped = clampPositionToSector(predicted.localX, predicted.localZ, 1, 4);
  assert.ok(Math.abs(clamped.localX - predicted.localX) < 1e-4);
});
