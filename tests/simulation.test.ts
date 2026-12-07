import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalPredictor } from '../src/client/prediction.js';
import { FIXED_DT, RAFT } from '../src/shared/constants.js';
import { EMPTY_INPUT, type PlayerNetState } from '../src/shared/protocol.js';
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
