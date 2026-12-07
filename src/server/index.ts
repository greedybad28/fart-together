import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { DEFAULT_PORT, MAX_PLAYERS, TICK_RATE, WS_PATH } from '../shared/constants.js';
import { GameServer, GameServerOptions } from './gameServer.js';
import { getLanIPv4Addresses } from './networkUtils.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export interface RunningServer {
  httpServer: http.Server;
  wss: WebSocketServer;
  gameServer: GameServer;
  port: number;
  close: () => Promise<void>;
}

function resolveDefaultClientDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, '../../client');
}

export async function createAppServer(options?: {
  port?: number;
  host?: string;
  clientDir?: string;
  quiet?: boolean;
  gameOptions?: GameServerOptions;
}): Promise<RunningServer> {
  const port = options?.port ?? Number(process.env.PORT ?? DEFAULT_PORT);
  const host = options?.host ?? '0.0.0.0';
  const clientDir = path.resolve(options?.clientDir ?? resolveDefaultClientDir());

  let actualPort = port;

  const httpServer = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (reqUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          players: gameServer.getTotalPlayerCount(),
          rooms: gameServer.getRoomCount(),
          maxPlayers: MAX_PLAYERS,
          tickRate: gameServer.getTickRate()
        })
      );
      return;
    }

    if (reqUrl.pathname === '/api/lobbies') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(JSON.stringify({ lobbies: gameServer.getLobbiesSummary() }));
      return;
    }

    if (reqUrl.pathname === '/api/join-info') {
      const lanIps = getLanIPv4Addresses();
      const lanUrls = lanIps.map((ip) => `http://${ip}:${actualPort}`);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(
        JSON.stringify({
          port: actualPort,
          maxPlayers: MAX_PLAYERS,
          lanUrls,
          localUrl: `http://localhost:${actualPort}`
        })
      );
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const decodedPath = decodeURIComponent(reqUrl.pathname);
    const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const resolvedPath = path.resolve(clientDir, relativePath);

    if (resolvedPath !== clientDir && !resolvedPath.startsWith(clientDir + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let filePath = resolvedPath;
    try {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
    } catch {
      if (!path.extname(relativePath)) {
        filePath = path.join(clientDir, 'index.html');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
    }

    try {
      const content = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      const cacheControl =
        ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=31536000, immutable';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': cacheControl
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Frontend build not found. Run "npm run build" first.');
    }
  });

  const wss = new WebSocketServer({
    server: httpServer,
    path: WS_PATH
  });

  const gameServer = new GameServer(wss, options?.gameOptions);
  gameServer.start();

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      httpServer.off('error', reject);
      resolve();
    });
  });

  const address = httpServer.address();
  actualPort = typeof address === 'object' && address ? address.port : port;

  if (!options?.quiet) {
    const lanIps = getLanIPv4Addresses();
    console.log('');
    console.log(`Fart Together LAN Server running on ${host}:${actualPort}`);
    console.log(`  Local:   http://localhost:${actualPort}`);
    if (lanIps.length > 0) {
      for (const ip of lanIps) {
        console.log(`  LAN:     http://${ip}:${actualPort}`);
      }
    } else {
      console.log('  LAN:     No external IPv4 interface detected');
    }
    console.log(`  WS Path: ${WS_PATH} | Max Players: ${MAX_PLAYERS} | Tick Rate: ${TICK_RATE} Hz`);

    const primaryJoinUrl =
      lanIps.length > 0 ? `http://${lanIps[0]}:${actualPort}` : `http://localhost:${actualPort}`;
    try {
      const qrTerminal = await QRCode.toString(primaryJoinUrl, {
        type: 'terminal',
        small: true
      });
      console.log('');
      console.log(`Scan on mobile (${primaryJoinUrl}):`);
      console.log(qrTerminal);
    } catch {
      // Non-fatal if terminal QR generation fails
    }
  }

  const close = async (): Promise<void> => {
    gameServer.stop();
    await new Promise<void>((resolve) => {
      wss.close(() => {
        httpServer.close(() => resolve());
      });
    });
  };

  return { httpServer, wss, gameServer, port: actualPort, close };
}

const isEntryPoint =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryPoint) {
  const server = await createAppServer();
  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
