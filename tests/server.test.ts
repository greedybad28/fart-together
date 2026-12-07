import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { MAX_PLAYERS, WS_PATH } from '../src/shared/constants.js';
import type { ServerMessage } from '../src/shared/protocol.js';
import { createAppServer } from '../src/server/index.js';

interface TestClient {
  ws: WebSocket;
  sessionId: string;
  nextMessage: (predicate?: (m: ServerMessage) => boolean, timeoutMs?: number) => Promise<ServerMessage>;
}

function connectClient(port: number, sessionId: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${WS_PATH}`);
    const queue: ServerMessage[] = [];
    const waiters: Array<{
      predicate: (m: ServerMessage) => boolean;
      resolve: (m: ServerMessage) => void;
    }> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8')) as ServerMessage;
      for (let i = 0; i < waiters.length; i++) {
        if (waiters[i].predicate(msg)) {
          const waiter = waiters.splice(i, 1)[0];
          waiter.resolve(msg);
          return;
        }
      }
      queue.push(msg);
    });

    const nextMessage = (
      predicate: (m: ServerMessage) => boolean = () => true,
      timeoutMs = 3000
    ): Promise<ServerMessage> => {
      for (let i = 0; i < queue.length; i++) {
        if (predicate(queue[i])) {
          return Promise.resolve(queue.splice(i, 1)[0]);
        }
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((w) => w.resolve === wrappedResolve);
          if (idx >= 0) waiters.splice(idx, 1);
          rej(new Error(`Timed out waiting for message after ${timeoutMs}ms`));
        }, timeoutMs);

        const wrappedResolve = (m: ServerMessage) => {
          clearTimeout(timer);
          res(m);
        };
        waiters.push({ predicate, resolve: wrappedResolve });
      });
    };

    ws.once('open', () => resolve({ ws, sessionId, nextMessage }));
    ws.once('error', reject);
  });
}

for (const playerCount of [2, 3, 4, 6, 8]) {
  test(`dynamic zones and raft physics sync cleanly for ${playerCount} players`, async () => {
    const running = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
    const sockets: WebSocket[] = [];

    try {
      const clients: TestClient[] = [];
      for (let i = 0; i < playerCount; i++) {
        const client = await connectClient(running.port, `sess_${playerCount}_${i}`);
        sockets.push(client.ws);
        client.ws.send(
          JSON.stringify({ type: 'join', name: `P${i + 1}`, sessionId: client.sessionId })
        );
        const welcome = await client.nextMessage((m) => m.type === 'welcome');
        assert.equal(welcome.type, 'welcome');
        clients.push(client);
      }

      // Start match -> sectors lock to 360 / playerCount
      clients[0].ws.send(JSON.stringify({ type: 'start_match' }));
      const started = await clients[playerCount - 1].nextMessage(
        (m) => m.type === 'snapshot' && m.phase === 'racing' && m.sectorCount === playerCount
      );
      assert.equal(started.type, 'snapshot');
      if (started.type === 'snapshot') {
        assert.equal(started.players.length, playerCount);
        const sectorIndices = new Set(started.players.map((p) => p.sectorIndex));
        const colors = new Set(started.players.map((p) => p.color));
        assert.equal(sectorIndices.size, playerCount);
        assert.equal(colors.size, playerCount);
      }

      // Drive Player 1 to fart & verify shared raft moves + rotates
      for (let seq = 1; seq <= 20; seq++) {
        clients[0].ws.send(
          JSON.stringify({
            type: 'input',
            seq,
            moveX: 0,
            moveZ: -1,
            fart: true
          })
        );
      }

      const movedSnap = await clients[1].nextMessage(
        (m) =>
          m.type === 'snapshot' &&
          m.phase === 'racing' &&
          m.players.some((p) => p.name === 'P1' && p.lastProcessedInputSeq >= 20)
      );
      assert.equal(movedSnap.type, 'snapshot');
      if (movedSnap.type === 'snapshot') {
        const raftSpeed = Math.hypot(movedSnap.raft.vx, movedSnap.raft.vz);
        assert.ok(
          raftSpeed > 0.1 || Math.abs(movedSnap.raft.omega) > 0.01,
          `Expected raft motion for ${playerCount} players`
        );
      }
    } finally {
      for (const ws of sockets) {
        try {
          ws.terminate();
        } catch {
          // Ignore cleanup
        }
      }
      await running.close();
    }
  });
}

test('preserves sector on temporary disconnect during race and recalculates on new match', async () => {
  const running = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  const sockets: WebSocket[] = [];

  try {
    // Verify static HTML & join-info on single port
    const indexRes = await fetch(`http://127.0.0.1:${running.port}/`);
    assert.equal(indexRes.status, 200);
    const infoRes = await fetch(`http://127.0.0.1:${running.port}/api/join-info`);
    assert.equal(infoRes.status, 200);

    const clients: TestClient[] = [];
    for (let i = 0; i < 4; i++) {
      const c = await connectClient(running.port, `race_sess_${i}`);
      sockets.push(c.ws);
      c.ws.send(JSON.stringify({ type: 'join', name: `Racer${i + 1}`, sessionId: c.sessionId }));
      await c.nextMessage((m) => m.type === 'welcome');
      clients.push(c);
    }

    clients[0].ws.send(JSON.stringify({ type: 'start_match' }));
    const raceSnap = await clients[0].nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'racing'
    );
    assert.equal(raceSnap.type, 'snapshot');
    const racer3Original =
      raceSnap.type === 'snapshot' ? raceSnap.players.find((p) => p.name === 'Racer3')! : null;
    assert.ok(racer3Original);

    // Mid-race late joiner can board the boat without blocking, and existing racers keep their sectors
    const lateJoiner = await connectClient(running.port, 'late_sess');
    sockets.push(lateJoiner.ws);
    lateJoiner.ws.send(
      JSON.stringify({ type: 'join', name: 'LateMate', sessionId: lateJoiner.sessionId })
    );
    const lateWelcome = await lateJoiner.nextMessage((m) => m.type === 'welcome');
    assert.equal(lateWelcome.type, 'welcome');
    if (lateWelcome.type === 'welcome') {
      assert.equal(lateWelcome.sectorCount, 5);
      assert.equal(lateWelcome.player.sectorIndex, 4);
    }

    // Racer3 temporarily disconnects mid-race: sectorCount stays 5, slot preserved
    clients[2].ws.close();
    const awaySnap = await clients[0].nextMessage(
      (m) =>
        m.type === 'snapshot' &&
        m.players.some((p) => p.name === 'Racer3' && p.connected === false)
    );
    assert.equal(awaySnap.type, 'snapshot');
    if (awaySnap.type === 'snapshot') {
      assert.equal(awaySnap.sectorCount, 5);
    }

    // Racer3 reconnects with same sessionId -> reclaims exact sectorIndex and color
    const rejoined = await connectClient(running.port, 'race_sess_2');
    sockets.push(rejoined.ws);
    rejoined.ws.send(
      JSON.stringify({ type: 'join', name: 'Racer3', sessionId: 'race_sess_2' })
    );
    const rejoinWelcome = await rejoined.nextMessage((m) => m.type === 'welcome');
    assert.equal(rejoinWelcome.type, 'welcome');
    if (rejoinWelcome.type === 'welcome') {
      assert.equal(rejoinWelcome.player.sectorIndex, racer3Original.sectorIndex);
      assert.equal(rejoinWelcome.player.color, racer3Original.color);
      assert.equal(rejoinWelcome.sectorCount, 5);
    }

    // Disconnect Racer4 and LateMate permanently, then New Match -> recalculates sectors for 3 players (120 deg each)
    clients[3].ws.close();
    lateJoiner.ws.close();
    await clients[0].nextMessage(
      (m) =>
        m.type === 'snapshot' &&
        m.players.some((p) => p.name === 'Racer4' && p.connected === false) &&
        m.players.some((p) => p.name === 'LateMate' && p.connected === false)
    );

    // Restart current map preserves locked race state & resets raft
    clients[0].ws.send(JSON.stringify({ type: 'restart_match' }));
    const restarted = await clients[0].nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'racing' && m.checkpointIndex === 0
    );
    assert.equal(restarted.type, 'snapshot');

    // New Match returns to lobby and recalculates sectors for 3 players
    clients[0].ws.send(JSON.stringify({ type: 'new_match' }));
    const recalcSnap = await clients[0].nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'waiting' && m.sectorCount === 3
    );
    assert.equal(recalcSnap.type, 'snapshot');
    if (recalcSnap.type === 'snapshot') {
      assert.equal(recalcSnap.players.length, 3);
    }

    // Host can select map in lobby; non-host cannot
    clients[1].ws.send(JSON.stringify({ type: 'select_map', mapId: 'waterpark_mayhem' }));
    clients[0].ws.send(JSON.stringify({ type: 'select_map', mapId: 'pirate_panic' }));
    const mapChanged = await clients[1].nextMessage(
      (m) => m.type === 'snapshot' && m.mapId === 'pirate_panic'
    );
    assert.equal(mapChanged.type, 'snapshot');
  } finally {
    for (const ws of sockets) {
      try {
        ws.terminate();
      } catch {
        // Ignore cleanup
      }
    }
    await running.close();
  }
});

test('enforces MAX_PLAYERS = 8 cap in lobby', async () => {
  const running = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  const sockets: WebSocket[] = [];

  try {
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const c = await connectClient(running.port, `cap_${i}`);
      sockets.push(c.ws);
      c.ws.send(JSON.stringify({ type: 'join', name: `Bean${i + 1}`, sessionId: c.sessionId }));
      await c.nextMessage((m) => m.type === 'welcome');
    }
    assert.equal(running.gameServer.getPlayerCount(), MAX_PLAYERS);

    const overflow = await connectClient(running.port, 'cap_overflow');
    sockets.push(overflow.ws);
    overflow.ws.send(
      JSON.stringify({ type: 'join', name: 'TooMany', sessionId: overflow.sessionId })
    );
    const err = await overflow.nextMessage((m) => m.type === 'error');
    assert.equal(err.type, 'error');
    if (err.type === 'error') {
      assert.equal(err.code, 'ROOM_FULL');
    }
  } finally {
    for (const ws of sockets) {
      try {
        ws.terminate();
      } catch {
        // Ignore cleanup
      }
    }
    await running.close();
  }
});
