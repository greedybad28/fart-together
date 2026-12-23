import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createAppServer } from '../src/server/index.js';
import { FART_AUDIO_PATH, FART_PROFILES } from '../src/shared/fartSound.js';

test('all fart recordings are served by the local multiplayer HTTP server', async () => {
  const server = await createAppServer({ port: 0, host: '127.0.0.1', quiet: true });
  try {
    for (const profile of FART_PROFILES) {
      const path = FART_AUDIO_PATH + profile.file;
      const response = await fetch(`http://127.0.0.1:${server.port}${path}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'audio/mpeg');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile('public' + path));
    }
  } finally {
    await server.close();
  }
});
