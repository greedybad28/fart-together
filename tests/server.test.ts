import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { COLLISION_INVULN_MS, MAX_PLAYERS, MIN_OBSTACLE_KNOCKBACK_SPEED, RAFT, SHARED_LIVES_DEFAULT, WS_PATH } from '../src/shared/constants.js';
import { getMapById } from '../src/shared/maps.js';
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
      timeoutMs = 5000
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

function makeCust(name: string, idx: number) {
  return {
    name,
    species: 'pig' as const,
    color: idx % 2 === 0 ? '#FF5E7E' : '#38BDF8',
    accessory: 'none' as const
  };
}

test('create/join lobby for 2-8 players, invalid code, full cap, customization, skins, and ready sync', async () => {
  const running = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  const sockets: WebSocket[] = [];

  try {
    // 1. Invalid room code returns ROOM_NOT_FOUND
    const badClient = await connectClient(running.port, 'bad_sess');
    sockets.push(badClient.ws);
    badClient.ws.send(
      JSON.stringify({
        type: 'join_lobby',
        roomCode: 'NOPE',
        sessionId: 'bad_sess',
        customization: makeCust('Bad', 0)
      })
    );
    const notFound = await badClient.nextMessage((m) => m.type === 'error');
    assert.equal(notFound.type, 'error');
    if (notFound.type === 'error') assert.equal(notFound.code, 'ROOM_NOT_FOUND');

    // 2. Host creates lobby
    const clients: TestClient[] = [];
    const host = await connectClient(running.port, 'lobby_sess_0');
    sockets.push(host.ws);
    host.ws.send(
      JSON.stringify({
        type: 'create_lobby',
        lobbyName: 'Sofa Crew',
        sessionId: host.sessionId,
        customization: makeCust('Host1', 0)
      })
    );
    const hostWelcome = await host.nextMessage((m) => m.type === 'welcome');
    assert.equal(hostWelcome.type, 'welcome');
    if (hostWelcome.type !== 'welcome') return;
    const roomCode = hostWelcome.roomCode;
    assert.equal(hostWelcome.playerId, hostWelcome.hostPlayerId);
    clients.push(host);

    // 3. Cannot start with < 2 players
    host.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    host.ws.send(JSON.stringify({ type: 'start_match' }));
    const needMore = await host.nextMessage((m) => m.type === 'error');
    assert.equal(needMore.type, 'error');
    if (needMore.type === 'error') assert.equal(needMore.code, 'NEED_MORE_PLAYERS');

    // 4. Join up to MAX_PLAYERS (8)
    for (let i = 1; i < MAX_PLAYERS; i++) {
      const c = await connectClient(running.port, `lobby_sess_${i}`);
      sockets.push(c.ws);
      c.ws.send(
        JSON.stringify({
          type: 'join_lobby',
          roomCode,
          sessionId: c.sessionId,
          customization: makeCust(`Mate${i + 1}`, i)
        })
      );
      const w = await c.nextMessage((m) => m.type === 'welcome');
      assert.equal(w.type, 'welcome');
      clients.push(c);
    }

    // 5. 9th player rejected with ROOM_FULL
    const overflow = await connectClient(running.port, 'overflow_sess');
    sockets.push(overflow.ws);
    overflow.ws.send(
      JSON.stringify({
        type: 'join_lobby',
        roomCode,
        sessionId: 'overflow_sess',
        customization: makeCust('Extra9', 8)
      })
    );
    const fullErr = await overflow.nextMessage((m) => m.type === 'error');
    assert.equal(fullErr.type, 'error');
    if (fullErr.type === 'error') assert.equal(fullErr.code, 'ROOM_FULL');

    // 6. Unauthorized non-host commands rejected
    clients[1].ws.send(JSON.stringify({ type: 'select_skin', buoySkin: 'donut' }));
    const notHostErr = await clients[1].nextMessage((m) => m.type === 'error');
    assert.equal(notHostErr.type, 'error');
    if (notHostErr.type === 'error') assert.equal(notHostErr.code, 'NOT_HOST');

    // 7. Host selects buoy skin & Player 2 customizes appearance -> synced to all
    host.ws.send(JSON.stringify({ type: 'select_skin', buoySkin: 'flamingo' }));
    clients[1].ws.send(
      JSON.stringify({
        type: 'customize',
        customization: { species: 'frog', color: '#84CC16', accessory: 'snorkel' }
      })
    );
    const synced = await clients[7].nextMessage(
      (m) =>
        m.type === 'snapshot' &&
        m.buoySkin === 'flamingo' &&
        m.players.some(
          (p) => p.name === 'Mate2' && p.species === 'frog' && p.accessory === 'snorkel'
        )
    );
    assert.equal(synced.type, 'snapshot');

    // 8. Cannot start until all connected players are ready
    host.ws.send(JSON.stringify({ type: 'start_match' }));
    const notReadyErr = await host.nextMessage((m) => m.type === 'error');
    assert.equal(notReadyErr.type, 'error');
    if (notReadyErr.type === 'error') assert.equal(notReadyErr.code, 'NOT_READY');

    // 9. Ready everyone, verify settings change resets ready states
    for (const c of clients) {
      c.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    }
    await host.nextMessage(
      (m) => m.type === 'snapshot' && m.players.every((p) => p.ready === true)
    );

    host.ws.send(JSON.stringify({ type: 'update_settings', settings: { livesMax: 4 } }));
    const resetSnap = await clients[1].nextMessage(
      (m) =>
        m.type === 'snapshot' &&
        m.settings.livesMax === 4 &&
        m.players.every((p) => p.ready === false)
    );
    assert.equal(resetSnap.type, 'snapshot');

    // 10. Manual host transfer preserves lobby state, revokes previous host permissions
    host.ws.send(JSON.stringify({ type: 'transfer_host', targetPlayerId: 2 }));
    const hostNotice = await clients[1].nextMessage(
      (m) => m.type === 'notification' && m.kind === 'host_changed'
    );
    assert.equal(hostNotice.type, 'notification');

    host.ws.send(JSON.stringify({ type: 'select_skin', buoySkin: 'hazard' }));
    const oldHostErr = await host.nextMessage((m) => m.type === 'error');
    assert.equal(oldHostErr.type, 'error');
    if (oldHostErr.type === 'error') assert.equal(oldHostErr.code, 'NOT_HOST');

    // New host kicks Player 8
    clients[1].ws.send(JSON.stringify({ type: 'kick_player', targetPlayerId: 8 }));
    const kickedMsg = await clients[7].nextMessage((m) => m.type === 'left_lobby');
    assert.equal(kickedMsg.type, 'left_lobby');
    if (kickedMsg.type === 'left_lobby') assert.equal(kickedMsg.reason, 'kicked');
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

test('automatic host migration after grace period, previous host reconnect, simultaneous disconnects, spectator, restart & return to lobby', async () => {
  const running = await createAppServer({
    port: 0,
    host: '127.0.0.1',
    quiet: true,
    gameOptions: { hostMigrationGraceMs: 180, minMatchPlayers: 2 }
  });
  const sockets: WebSocket[] = [];

  try {
    const p1 = await connectClient(running.port, 'mig_1');
    const p2 = await connectClient(running.port, 'mig_2');
    const p3 = await connectClient(running.port, 'mig_3');
    const p4 = await connectClient(running.port, 'mig_4');
    sockets.push(p1.ws, p2.ws, p3.ws, p4.ws);

    p1.ws.send(
      JSON.stringify({
        type: 'create_lobby',
        lobbyName: 'Migration Test',
        sessionId: p1.sessionId,
        customization: makeCust('Alpha', 0)
      })
    );
    const w1 = await p1.nextMessage((m) => m.type === 'welcome');
    assert.equal(w1.type, 'welcome');
    if (w1.type !== 'welcome') return;
    const roomCode = w1.roomCode;

    for (const [idx, c] of [p2, p3, p4].entries()) {
      c.ws.send(
        JSON.stringify({
          type: 'join_lobby',
          roomCode,
          sessionId: c.sessionId,
          customization: makeCust(`Player${idx + 2}`, idx + 1)
        })
      );
      await c.nextMessage((m) => m.type === 'welcome');
    }

    for (const c of [p1, p2, p3, p4]) {
      c.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    }
    await p1.nextMessage(
      (m) => m.type === 'snapshot' && m.players.every((p) => p.ready === true)
    );

    // Start match -> enters 3s countdown, then racing
    p1.ws.send(JSON.stringify({ type: 'start_match' }));
    const countdownSnap = await p2.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'countdown'
    );
    assert.equal(countdownSnap.type, 'snapshot');

    const racingSnap = await p2.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'racing',
      5000
    );
    assert.equal(racingSnap.type, 'snapshot');

    // Mid-race late joiner becomes spectator (does not alter 4 locked arcs!)
    const spec = await connectClient(running.port, 'spec_sess');
    sockets.push(spec.ws);
    spec.ws.send(
      JSON.stringify({
        type: 'join_lobby',
        roomCode,
        sessionId: spec.sessionId,
        customization: makeCust('Watcher', 4)
      })
    );
    const specWelcome = await spec.nextMessage((m) => m.type === 'welcome');
    assert.equal(specWelcome.type, 'welcome');
    if (specWelcome.type === 'welcome') {
      assert.equal(specWelcome.player.spectating, true);
      assert.equal(specWelcome.sectorCount, 4);
    }

    // Multiple simultaneous disconnections: Host (p1) + p4 disconnect during race!
    p1.ws.close();
    p4.ws.close();

    // Wait past 180ms grace period -> automatic migration to longest-connected available player (p2!)
    const migratedNotice = await p2.nextMessage(
      (m) => m.type === 'notification' && m.kind === 'host_changed'
    );
    assert.equal(migratedNotice.type, 'notification');

    const postMigSnap = await p2.nextMessage(
      (m) => m.type === 'snapshot' && m.hostPlayerId === 2 && m.phase === 'racing'
    );
    assert.equal(postMigSnap.type, 'snapshot');
    if (postMigSnap.type === 'snapshot') {
      // Lives, sectorCount (4), and active race preserved without interruption
      assert.equal(postMigSnap.lives, 3);
      assert.equal(postMigSnap.sectorCount, 4);
    }

    // Previous host (p1) reconnects after migration -> returns as regular player (NOT host!)
    const p1Rejoined = await connectClient(running.port, 'mig_1');
    sockets.push(p1Rejoined.ws);
    p1Rejoined.ws.send(
      JSON.stringify({
        type: 'join_lobby',
        roomCode,
        sessionId: 'mig_1',
        customization: makeCust('Alpha', 0)
      })
    );
    const p1Welcome = await p1Rejoined.nextMessage((m) => m.type === 'welcome');
    assert.equal(p1Welcome.type, 'welcome');
    if (p1Welcome.type === 'welcome') {
      assert.equal(p1Welcome.hostPlayerId, 2);
      assert.equal(p1Welcome.player.id, 1);
      assert.equal(p1Welcome.player.sectorIndex, 0);
      assert.equal(p1Welcome.player.spectating, false);
    }

    // New host (p2) leaves voluntarily during gameplay -> immediate migration to p1 or p3 (longest connected available = p3!)
    p2.ws.send(JSON.stringify({ type: 'leave_lobby' }));
    const volNotice = await p3.nextMessage(
      (m) => m.type === 'notification' && m.kind === 'host_changed'
    );
    assert.equal(volNotice.type, 'notification');
    const afterLeaveSnap = await p3.nextMessage(
      (m) => m.type === 'snapshot' && m.hostPlayerId === 3
    );
    assert.equal(afterLeaveSnap.type, 'snapshot');

    // New host (p3) restarts without reconnecting, then returns everyone to lobby
    p3.ws.send(JSON.stringify({ type: 'restart_match' }));
    const restarted = await p1Rejoined.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'countdown'
    );
    assert.equal(restarted.type, 'snapshot');

    p3.ws.send(JSON.stringify({ type: 'return_to_lobby' }));
    const backInLobby = await p1Rejoined.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'lobby'
    );
    assert.equal(backInLobby.type, 'snapshot');
    if (backInLobby.type === 'snapshot') {
      // Spectator promoted into lobby party (p3, p1Rejoined, spec = 3 connected players!)
      assert.equal(backInLobby.sectorCount, 3);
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

test('authoritative server obstacle damage: 3 shared lives, forceful knockback, 1s cooldown, wall immunity, and Game Over across clients', async () => {
  assert.equal(SHARED_LIVES_DEFAULT, 3);
  assert.equal(COLLISION_INVULN_MS, 1000);

  const running = await createAppServer({
    port: 0,
    host: '127.0.0.1',
    quiet: true,
    gameOptions: { minMatchPlayers: 2 }
  });
  const sockets: WebSocket[] = [];

  try {
    const p1 = await connectClient(running.port, 'dmg_1');
    const p2 = await connectClient(running.port, 'dmg_2');
    sockets.push(p1.ws, p2.ws);

    p1.ws.send(
      JSON.stringify({
        type: 'create_lobby',
        lobbyName: 'Damage Sync Test',
        sessionId: p1.sessionId,
        customization: makeCust('Crasher1', 0)
      })
    );
    const w1 = await p1.nextMessage((m) => m.type === 'welcome');
    assert.equal(w1.type, 'welcome');
    if (w1.type !== 'welcome') return;
    const roomCode = w1.roomCode;

    p2.ws.send(
      JSON.stringify({
        type: 'join_lobby',
        roomCode,
        sessionId: p2.sessionId,
        customization: makeCust('Crasher2', 1)
      })
    );
    await p2.nextMessage((m) => m.type === 'welcome');

    p1.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    p2.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    await p1.nextMessage((m) => m.type === 'snapshot' && m.players.every((p) => p.ready));

    p1.ws.send(JSON.stringify({ type: 'start_match' }));
    const racingStart = await p2.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'racing',
      5000
    );
    assert.equal(racingStart.type, 'snapshot');
    if (racingStart.type === 'snapshot') {
      assert.equal(racingStart.lives, 3);
    }

    const room = running.gameServer.getRoom(roomCode);
    assert.ok(room);
    const map = getMapById(room.mapId);
    // Stable fixtures: early obstacle insertion must not change the synthetic collision setup.
    const rock = map.obstacles.find((o) => o.id === 'ch-s2-rock')!;
    const rotLog = map.obstacles.find((o) => o.id === 'ch-s5-log1')!;
    const movBox = map.obstacles.find((o) => o.id === 'ch-s3-bar1')!;
    assert.ok(rock && rock.type === 'static_circle');
    assert.ok(rotLog && rotLog.type === 'rotating_bar');
    assert.ok(movBox && movBox.type === 'moving_box');

    // Hit 1: Static boulder -> immediately deducts 1 life (3 -> 2) & forcefully knocks buoy away
    room.raft = {
      ...room.raft,
      x: rock.x,
      y: rock.y ?? 18,
      z: rock.z + RAFT.radius + rock.radius - 0.35,
      vx: 0,
      vz: -1
    };

    const hit1P1 = await p1.nextMessage((m) => m.type === 'snapshot' && m.lives === 2, 2000);
    const hit1P2 = await p2.nextMessage((m) => m.type === 'snapshot' && m.lives === 2, 2000);
    assert.equal(hit1P1.type, 'snapshot');
    assert.equal(hit1P2.type, 'snapshot');
    if (hit1P1.type === 'snapshot') {
      assert.ok(hit1P1.invulnerableMs > 700 && hit1P1.invulnerableMs <= 1000);
      assert.ok(Math.hypot(hit1P1.raft.vx, hit1P1.raft.vz) >= MIN_OBSTACLE_KNOCKBACK_SPEED - 1.5);
    }

    // Immediate re-collision DURING 1-second cooldown must NOT deduct another life
    room.raft = {
      ...room.raft,
      x: rock.x,
      y: rock.y ?? 18,
      z: rock.z + RAFT.radius + rock.radius - 0.35
    };
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(room.lives, 2);

    // Wait for 1-second cooldown to finish, then test ordinary riverbank wall -> NO life lost!
    await new Promise((r) => setTimeout(r, 980));
    room.raft = {
      ...room.raft,
      x: 12.0,
      y: 18,
      z: -10,
      vx: 8,
      vz: 0
    };
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(room.lives, 2);

    // Hit 2 (after cooldown ended): Moving barrier -> deducts 1 life (2 -> 1) synced to both clients
    room.raft = {
      ...room.raft,
      x: movBox.x + Math.sin(room.raft.time * movBox.speed + (movBox.phase ?? 0)) * movBox.ampX,
      y: movBox.y ?? 18,
      z: movBox.z + RAFT.radius + movBox.depth * 0.5 - 0.35,
      vx: 0,
      vz: 0
    };
    const hit2P2 = await p2.nextMessage((m) => m.type === 'snapshot' && m.lives === 1, 2000);
    assert.equal(hit2P2.type, 'snapshot');

    // Wait >1.0s cooldown, then Hit 3: Rotating log -> 0 lives -> Game Over for ENTIRE team!
    await new Promise((r) => setTimeout(r, 1120));
    room.raft = {
      ...room.raft,
      x: rotLog.x,
      y: rotLog.y ?? 18,
      z: rotLog.z,
      vx: 0,
      vz: 0
    };
    const gameOverP1 = await p1.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'gameover',
      2000
    );
    const gameOverP2 = await p2.nextMessage(
      (m) => m.type === 'snapshot' && m.phase === 'gameover',
      2000
    );
    assert.equal(gameOverP1.type, 'snapshot');
    assert.equal(gameOverP2.type, 'snapshot');
    if (gameOverP1.type === 'snapshot' && gameOverP2.type === 'snapshot') {
      assert.equal(gameOverP1.lives, 0);
      assert.equal(gameOverP1.raceResult, 'lost');
      assert.equal(gameOverP2.lives, 0);
      assert.equal(gameOverP2.raceResult, 'lost');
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

test('serves PWA manifest, icons, uncached service worker, and cloud proxy/CORS join info', async () => {
  const running = await createAppServer({
    port: 0,
    host: '127.0.0.1',
    quiet: true,
    corsOrigin: '*'
  });

  try {
    const manifestRes = await fetch(`http://127.0.0.1:${running.port}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    assert.match(manifestRes.headers.get('content-type') ?? '', /manifest\+json/);
    const manifest = (await manifestRes.json()) as {
      display: string;
      orientation: string;
      icons: Array<{ sizes: string; src: string }>;
    };
    assert.equal(manifest.display, 'fullscreen');
    assert.equal(manifest.orientation, 'landscape');
    assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
    assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));

    const swRes = await fetch(`http://127.0.0.1:${running.port}/sw.js`);
    assert.equal(swRes.status, 200);
    assert.match(swRes.headers.get('cache-control') ?? '', /no-store/);

    const iconRes = await fetch(`http://127.0.0.1:${running.port}/icons/icon-192.png`);
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers.get('content-type'), 'image/png');

    const joinRes = await fetch(`http://127.0.0.1:${running.port}/api/join-info`, {
      headers: {
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'fart-together.example.com'
      }
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.headers.get('access-control-allow-origin'), '*');
    const info = (await joinRes.json()) as { publicUrl?: string; lanUrls: string[] };
    assert.equal(info.publicUrl, 'https://fart-together.example.com');
    assert.deepEqual(info.lanUrls, ['https://fart-together.example.com']);
  } finally {
    await running.close();
  }
});

test('separate LAN and public servers keep independent room codes and lobby lists', async () => {
  const lan = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  const online = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true, publicUrl: 'https://game.example.com' });
  const clients: TestClient[] = [];
  try {
    const host = await connectClient(lan.port, 'mode_host');
    const friend = await connectClient(online.port, 'mode_friend');
    clients.push(host, friend);
    host.ws.send(JSON.stringify({ type: 'create_lobby', sessionId: host.sessionId, customization: makeCust('LAN Host', 0) }));
    const welcome = await host.nextMessage((m) => m.type === 'welcome');
    assert.equal(welcome.type, 'welcome');
    if (welcome.type !== 'welcome') throw new Error('Missing LAN welcome');
    friend.ws.send(JSON.stringify({ type: 'join_lobby', sessionId: friend.sessionId, roomCode: welcome.roomCode, customization: makeCust('Online Friend', 1) }));
    const denied = await friend.nextMessage((m) => m.type === 'error');
    assert.ok(denied.type === 'error' && denied.code === 'ROOM_NOT_FOUND');
    friend.ws.send(JSON.stringify({ type: 'list_lobbies' }));
    const onlineList = await friend.nextMessage((m) => m.type === 'lobbies_list');
    assert.ok(onlineList.type === 'lobbies_list' && onlineList.lobbies.length === 0);
    host.ws.send(JSON.stringify({ type: 'list_lobbies' }));
    const lanList = await host.nextMessage((m) => m.type === 'lobbies_list');
    assert.ok(lanList.type === 'lobbies_list' && lanList.lobbies.some((r) => r.code === welcome.roomCode));
  } finally {
    for (const c of clients) c.ws.terminate();
    await Promise.all([lan.close(), online.close()]);
  }
});

test('host selects Skyfall Ridge; cliff falls cost one shared life and recover at last checkpoint', async () => {
  const running = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  const sockets: WebSocket[] = [];
  try {
    const host = await connectClient(running.port, 'skyfall_host');
    const mate = await connectClient(running.port, 'skyfall_mate');
    sockets.push(host.ws, mate.ws);
    host.ws.send(JSON.stringify({ type: 'create_lobby', sessionId: host.sessionId, customization: makeCust('Host', 0) }));
    const w = await host.nextMessage(m => m.type === 'welcome');
    assert.equal(w.type, 'welcome'); if (w.type !== 'welcome') throw new Error('Missing welcome');
    mate.ws.send(JSON.stringify({ type: 'join_lobby', sessionId: mate.sessionId, roomCode: w.roomCode, customization: makeCust('Mate', 1) }));
    await mate.nextMessage(m => m.type === 'welcome');
    mate.ws.send(JSON.stringify({ type: 'select_map', mapId: 'skyfall_ridge' }));
    const denied = await mate.nextMessage(m => m.type === 'error');
    assert.ok(denied.type === 'error' && denied.code === 'NOT_HOST');
    host.ws.send(JSON.stringify({ type: 'select_map', mapId: 'skyfall_ridge' }));
    const chosen = await mate.nextMessage(m => m.type === 'snapshot' && m.mapId === 'skyfall_ridge');
    assert.ok(chosen.type === 'snapshot' && chosen.raft.y === 38 && chosen.players.every(p => !p.ready));
    host.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    mate.ws.send(JSON.stringify({ type: 'set_ready', ready: true }));
    await host.nextMessage(m => m.type === 'snapshot' && m.players.length === 2 && m.players.every(p => p.ready));
    host.ws.send(JSON.stringify({ type: 'start_match' }));
    await mate.nextMessage(m => m.type === 'snapshot' && m.phase === 'racing');
    const room = running.gameServer.getRoom(w.roomCode);
    assert.ok(room);
    const cp = getMapById('skyfall_ridge').checkpoints[0];
    room.raft = { ...room.raft, x: cp.x, y: cp.y, z: cp.z, vx: 0, vz: 0 };
    await mate.nextMessage(m => m.type === 'snapshot' && m.checkpointIndex === 1);
    for (const player of room.players.values()) player.state.gas = 15;

    for (let expected = 2; expected >= 0; expected--) {
      room.raft = { ...room.raft, x: 100, y: cp.y, z: cp.z, vx: 1, vz: 0 };
      await mate.nextMessage(m => m.type === 'snapshot' && m.raft.falling === true && m.lives === expected + 1);
      const result = await mate.nextMessage(m => m.type === 'snapshot' && m.lives === expected, 4000);
      assert.equal(result.type, 'snapshot');
      if (result.type !== 'snapshot') throw new Error('Missing fall result');
      if (expected > 0) {
        assert.equal(result.checkpointIndex, 1);
        assert.equal(result.raft.falling, undefined);
        assert.ok(Math.hypot(result.raft.x - cp.x, result.raft.z - cp.z) < 0.1);
        assert.ok(result.players.every(p => p.gas < 100), 'Fall must not refill fuel');
        assert.equal(result.phase, 'racing');
      } else {
        assert.equal(result.phase, 'gameover');
        assert.equal(result.raceResult, 'lost');
      }
    }
  } finally {
    for (const ws of sockets) ws.terminate();
    await running.close();
  }
});

test('crew chat stays in its room, uses server identity, limits spam and survives reconnect/matches', async () => {
  const running = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  const sockets: WebSocket[] = [];
  const connect = async (sessionId: string) => {
    const client = await connectClient(running.port, sessionId);
    sockets.push(client.ws);
    return client;
  };
  const send = (client: TestClient, payload: object) => client.ws.send(JSON.stringify(payload));
  const create = async (client: TestClient, name: string) => {
    send(client, { type: 'create_lobby', sessionId: client.sessionId, customization: makeCust(name, 0) });
    const welcome = await client.nextMessage(m => m.type === 'welcome');
    assert.equal(welcome.type, 'welcome');
    return welcome;
  };
  const join = async (client: TestClient, roomCode: string, name: string) => {
    send(client, { type: 'join_lobby', roomCode, sessionId: client.sessionId, customization: makeCust(name, 1) });
    const welcome = await client.nextMessage(m => m.type === 'welcome');
    assert.equal(welcome.type, 'welcome');
    return welcome;
  };
  try {
    const host = await connect('chat_host'), mate = await connect('chat_mate');
    const other = await connect('chat_other'), guest = await connect('chat_guest');
    const hw = await create(host, 'Host'), ow = await create(other, 'Other');
    const mw = await join(mate, hw.roomCode, 'Mate');
    assert.deepEqual(hw.chatHistory, []);
    assert.deepEqual(ow.chatHistory, []);
    assert.deepEqual(mw.chatHistory, []);

    // An unjoined socket cannot inject messages. Identity and room come from server state.
    send(guest, { type: 'send_chat', text: 'outside attempt', roomCode: hw.roomCode });
    const guestError = await guest.nextMessage(m => m.type === 'error');
    assert.equal(guestError.type, 'error');
    const text = '<img src=x onerror=alert(1)> മലയാളം 💨';
    send(mate, { type: 'send_chat', text, roomCode: ow.roomCode, senderName: 'Forged', senderId: hw.playerId });
    const delivered = await host.nextMessage(m => m.type === 'room_chat');
    const echoed = await mate.nextMessage(m => m.type === 'room_chat');
    assert.equal(delivered.type, 'room_chat');
    assert.equal(echoed.type, 'room_chat');
    assert.equal(delivered.roomCode, hw.roomCode);
    assert.equal(delivered.message.senderId, mw.playerId);
    assert.equal(delivered.message.senderName, 'Mate');
    assert.equal(delivered.message.text, text);
    assert.deepEqual(echoed, delivered);
    await assert.rejects(other.nextMessage(m => m.type === 'room_chat', 130), /Timed out/);
    await assert.rejects(guest.nextMessage(m => m.type === 'room_chat', 130), /Timed out/);

    // Joining another room on the same socket requires an intentional leave.
    send(mate, { type: 'join_lobby', roomCode: ow.roomCode, sessionId: mate.sessionId, customization: makeCust('Mate', 1) });
    const switchError = await mate.nextMessage(m => m.type === 'error');
    assert.equal(switchError.type, 'error');
    assert.equal(switchError.code, 'ALREADY_JOINED');

    send(host, { type: 'send_chat', text: 'first' });
    await host.nextMessage(m => m.type === 'room_chat' && m.message.text === 'first');
    send(host, { type: 'send_chat', text: 'spam' });
    const rate = await host.nextMessage(m => m.type === 'error');
    assert.equal(rate.type, 'error');
    assert.equal(rate.code, 'CHAT_RATE_LIMIT');
    send(host, { type: 'send_chat', text: '    ' });
    const blank = await host.nextMessage(m => m.type === 'error');
    assert.equal(blank.type, 'error');
    assert.equal(blank.code, 'BAD_MESSAGE');

    const gw = await join(guest, hw.roomCode, 'Guest');
    assert.deepEqual(gw.chatHistory.map(m => m.text), [text, 'first']);
    // Match chat is delivered independently of 60Hz snapshots.
    for (const client of [host, mate, guest]) send(client, { type: 'set_ready', ready: true });
    await host.nextMessage(m => m.type === 'snapshot' && m.players.length === 3 && m.players.every(p => p.ready));
    send(host, { type: 'start_match' });
    await host.nextMessage(m => m.type === 'snapshot' && m.phase === 'racing');
    send(guest, { type: 'send_chat', text: 'Race time!' });
    const racing = await mate.nextMessage(m => m.type === 'room_chat' && m.message.text === 'Race time!');
    assert.equal(racing.type, 'room_chat');
    assert.equal(racing.message.senderName, 'Guest');

    // Reconnect restores the latest messages without relying on chat in snapshots.
    mate.ws.close();
    const rejoined = await connect('chat_mate');
    const rw = await join(rejoined, hw.roomCode, 'Mate');
    assert.equal(rw.playerId, mw.playerId);
    assert.deepEqual(rw.chatHistory.map(m => m.text), [text, 'first', 'Race time!']);
    send(guest, { type: 'leave_lobby' });
    await guest.nextMessage(m => m.type === 'left_lobby');
    send(rejoined, { type: 'send_chat', text: 'กลับมาแล้ว' });
    await host.nextMessage(m => m.type === 'room_chat' && m.message.text === 'กลับมาแล้ว');
    await assert.rejects(guest.nextMessage(m => m.type === 'room_chat' && m.message.text === 'กลับมาแล้ว', 150), /Timed out/);
    await assert.rejects(other.nextMessage(m => m.type === 'room_chat', 150), /Timed out/);

    // Exercise bounded history without spending real time waiting for the rate limit.
    const room = running.gameServer.getRoom(hw.roomCode)!;
    for (let i = 0; i < 55; i++) {
      room.players.get(hw.playerId)!.chatTimes = [];
      send(host, { type: 'send_chat', text: `Message ${i}` });
      await host.nextMessage(m => m.type === 'room_chat' && m.message.text === `Message ${i}`);
    }
    assert.equal(room.chatHistory.length, 50);
    assert.equal(room.chatHistory[0].text, 'Message 5');
    assert.equal(room.chatHistory[49].text, 'Message 54');
  } finally {
    for (const ws of sockets) ws.terminate();
    await running.close();
  }
});
