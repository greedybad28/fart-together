import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalPredictor } from '../src/client/prediction.js';
import { FIXED_DT, PLAYER_PHYSICS, RAFT } from '../src/shared/constants.js';
import { GAME_MAPS, getMapById } from '../src/shared/maps.js';
import {
  computeObstacleForces,
  evaluateRotatingBar,
  evaluateTimedGate,
  resolveObstacleCollisions
} from '../src/shared/obstacles.js';
import { type PlayerNetState } from '../src/shared/protocol.js';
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

test('dynamic sector angles equal 360 / N for 2, 3, 4, 6, and 8 players', () => {
  for (const count of TEST_PLAYER_COUNTS) {
    const expectedDeg = 360 / count;
    for (let i = 0; i < count; i++) {
      const bounds = getSectorBounds(i, count);
      assert.ok(Math.abs(bounds.spanDegrees - expectedDeg) < 1e-9);
      assert.ok(Math.abs(bounds.startAngle - i * ((Math.PI * 2) / count)) < 1e-9);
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
          assert.ok(
            radius <= RAFT.playerMaxRadius + 1e-6,
            `Radius exceeded max for count=${count}, sector=${sector}: ${radius}`
          );

          let angle = Math.atan2(player.localZ, player.localX);
          if (angle < 0) angle += Math.PI * 2;
          // Handle slight floating epsilon near 2*PI wrap
          const rel = normalizeAngle(angle - bounds.centerAngle);
          assert.ok(
            Math.abs(rel) <= bounds.spanRadians * 0.5 + 1e-4,
            `Player escaped sector ${sector}/${count}: rel=${rel}, halfSpan=${bounds.spanRadians * 0.5}`
          );
        }
      }
    }
  }
});

test('raft physics produces linear acceleration, torque, opposing cancellation, and damping', () => {
  // 1. Single player at East (+X, 0) aiming North (-Z) produces linear -Z accel AND +Y CCW torque
  let raft = createInitialRaftState();
  for (let i = 0; i < 30; i++) {
    raft = stepRaftPhysics(
      raft,
      [{ localX: 3.5, localZ: 0, localFacing: -Math.PI / 2, isFarting: true }],
      FIXED_DT
    );
  }
  assert.ok(raft.vz < -0.5, `Expected forward -Z velocity, got ${raft.vz}`);
  assert.ok(raft.omega > 0.1, `Expected positive CCW angular velocity, got ${raft.omega}`);

  // 2. Opposing force cancellation: two opposite players pushing toward center cancel motion & torque
  let balanced = createInitialRaftState();
  for (let i = 0; i < 60; i++) {
    balanced = stepRaftPhysics(
      balanced,
      [
        { localX: 3.0, localZ: 0, localFacing: Math.PI, isFarting: true },
        { localX: -3.0, localZ: 0, localFacing: 0, isFarting: true }
      ],
      FIXED_DT
    );
  }
  assert.ok(Math.abs(balanced.vx) < 1e-6);
  assert.ok(Math.abs(balanced.vz) < 1e-6);
  assert.ok(Math.abs(balanced.omega) < 1e-6);

  // 3. Pure torque couple: opposite players pushing tangentially in same spin sense
  let spinning = createInitialRaftState();
  for (let i = 0; i < 45; i++) {
    spinning = stepRaftPhysics(
      spinning,
      [
        { localX: 3.5, localZ: 0, localFacing: -Math.PI / 2, isFarting: true },
        { localX: -3.5, localZ: 0, localFacing: Math.PI / 2, isFarting: true }
      ],
      FIXED_DT
    );
  }
  assert.ok(Math.abs(spinning.vx) < 0.05);
  assert.ok(Math.abs(spinning.vz) < 0.05);
  assert.ok(spinning.omega > 0.5, `Expected strong spin omega, got ${spinning.omega}`);

  // 4. Water resistance & angular damping bleed off momentum when farting stops
  const peakSpeed = Math.hypot(raft.vx, raft.vz);
  const peakOmega = Math.abs(raft.omega);
  for (let i = 0; i < 180; i++) {
    raft = stepRaftPhysics(raft, [], FIXED_DT);
  }
  assert.ok(Math.hypot(raft.vx, raft.vz) < peakSpeed * 0.2);
  assert.ok(Math.abs(raft.omega) < peakOmega * 0.2);
});

test('client-side prediction reconciles cleanly inside dynamic sector', () => {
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

test('sustained fart duration lasts ~8 seconds (~3x longer) and regenerates smoothly', () => {
  let player = createPlayerSpawnInSector(0, 2);
  let fartTicks = 0;

  for (let i = 0; i < 505; i++) {
    player = stepPlayerInSector(player, { moveX: 0, moveZ: 0, fart: true }, 0, 2, FIXED_DT);
    if (player.isFarting) fartTicks++;
  }

  const seconds = fartTicks * FIXED_DT;
  assert.ok(seconds >= 7.8 && seconds <= 8.8, `Expected ~8.3s continuous fart, got ${seconds}s`);
  assert.ok(player.gas < 2.0, `Expected gas depleted right after ~8.3s, got ${player.gas}`);

  // Releasing for 1 second regenerates enough gas to immediately fart again (no long cooldown)
  for (let i = 0; i < 60; i++) {
    player = stepPlayerInSector(player, { moveX: 0, moveZ: 0, fart: false }, 0, 2, FIXED_DT);
  }
  assert.ok(player.gas >= PLAYER_PHYSICS.fartMinGasToStart);
  player = stepPlayerInSector(player, { moveX: 0, moveZ: 0, fart: true }, 0, 2, FIXED_DT);
  assert.equal(player.isFarting, true);
});

test('reusable obstacle collisions, whirlpool swirl, timed gates, and icy reduced drag', () => {
  assert.equal(GAME_MAPS.length, 4);

  // Rotating bar imparts bounce & spin
  const bar = {
    id: 'test-bar',
    type: 'rotating_bar' as const,
    kind: 'log' as const,
    x: 0,
    z: -10,
    length: 12,
    thickness: 1.6,
    speed: 1.5,
    phase: 0
  };
  const evalBar = evaluateRotatingBar(bar, 0);
  assert.equal(evalBar.angle, 0);

  const collidingRaft = { ...createInitialRaftState(), x: 2, z: -6, vz: -5 };
  const afterHit = resolveObstacleCollisions(collidingRaft, [bar], 22);
  assert.ok(afterHit.z > collidingRaft.z, 'Boat should be pushed out of rotating bar');
  assert.ok(afterHit.vz > collidingRaft.vz, 'Boat forward velocity should deflect');

  // Timed gate opens and closes periodically
  const gate = {
    id: 'test-gate',
    type: 'timed_gate' as const,
    kind: 'bamboo_gate' as const,
    x: 0,
    z: -20,
    maxGap: 14,
    leafWidth: 10,
    depth: 2,
    period: 4,
    phase: 0
  };
  const midOpen = evaluateTimedGate(gate, 1);
  const closed = evaluateTimedGate(gate, 3);
  assert.ok(midOpen.openRatio > 0.9);
  assert.ok(closed.openRatio < 0.1);

  // Whirlpool pulls and spins boat
  const pirate = getMapById('pirate_panic');
  const whirl = pirate.obstacles.find((o) => o.type === 'whirlpool')!;
  assert.ok(whirl.type === 'whirlpool');
  const nearWhirl = { ...createInitialRaftState(), x: whirl.x + 4, z: whirl.z };
  const forces = computeObstacleForces(nearWhirl, [whirl]);
  assert.ok(forces.forceX < 0, 'Whirlpool pulls boat inward');
  assert.ok(Math.abs(forces.torqueY) > 10, 'Whirlpool imparts swirl torque');

  // Frozen Farts has lower water drag so coasting retains more momentum than Tropical Trouble
  const tropical = getMapById('tropical_trouble');
  const frozen = getMapById('frozen_farts');
  let rTrop = { ...createInitialRaftState(), vx: 6 };
  let rIce = { ...createInitialRaftState(), vx: 6 };
  for (let i = 0; i < 60; i++) {
    rTrop = stepRaftPhysics(rTrop, [], FIXED_DT, tropical);
    rIce = stepRaftPhysics(rIce, [], FIXED_DT, frozen);
  }
  assert.ok(rIce.vx > rTrop.vx, `Expected Frozen Farts vx (${rIce.vx}) > Tropical (${rTrop.vx})`);
});
