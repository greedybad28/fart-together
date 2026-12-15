# Cloud & Mobile PWA Deployment Guide

## Recommended Hosting Architecture

**Single-Origin Stateful Web Service** (e.g., **Render**, **Railway**, or **Fly.io**):

- Because **Fart Together** runs a persistent `60 Hz` authoritative Node.js + WebSocket (`/ws`) simulation with in-memory `LobbyRoom` instances, **serverless functions** (like Vercel Serverless Functions or Netlify Functions) **cannot** host the `/ws` backend.
- Deploying a **single container / Node Web Service** (serving `dist/client` static PWA assets + `/api/*` + `/health` + `/ws` WebSockets on one HTTPS domain) gives you:
  - Automatic TLS (`https://` and `wss://`) required by mobile PWA installation, Web Share/Clipboard, and Service Workers.
  - Zero CORS complexity in browser/PWA mode.
  - Shareable internet URLs and QR codes (`https://your-app.onrender.com/?room=ABCD`) that let friends play anywhere without keeping your laptop turned on.
- **Note on Scaling**: Because active rooms live in process memory (`Map<roomCode, LobbyRoom>`), run **1 instance** unless you add sticky sessions or external room routing later.

*(Optional split deployment)*: You can deploy `dist/client` to Cloudflare Pages / Vercel and run only `node dist/src/server/index.js` on Render/Railway/Fly.io by building the frontend with `VITE_SERVER_URL=https://your-backend...`, `VITE_WS_URL=wss://your-backend.../ws`, and setting `CORS_ORIGIN=*` on the backend.

---

## Step 1: Environment Variables

Copy `.env.example` or configure these variables in your cloud dashboard:

| Variable | Side | Example / Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | Server | `3000` (auto-set by host) | Listening port |
| `HOST` | Server | `0.0.0.0` | Network interface bind address |
| `NODE_ENV` | Server | `production` | Enables production logging defaults |
| `PUBLIC_URL` | Server | `https://fart-together.onrender.com` | Canonical HTTPS base URL for `/api/join-info` QR invites |
| `CORS_ORIGIN` | Server | `*` or frontend URL | Cross-origin headers for `/api/*` and `/health` |
| `DISABLE_TERMINAL_QR` | Server | `1` | Suppresses terminal ASCII QR output in cloud logs |
| `VITE_SERVER_URL` | Client Build | *(empty for same-origin)* | Backend HTTP origin for Capacitor / split frontend |
| `VITE_WS_URL` | Client Build | *(empty for same-origin)* | Backend `wss://.../ws` endpoint override |
| `VITE_PUBLIC_URL` | Client Build | *(empty for same-origin)* | Canonical share URL override |

---

## Step 2: Deploy to the Cloud (Render / Railway / Fly.io)

### Option A — Render.com (Included `render.yaml`)
1. Push this repository to GitHub/GitLab.
2. In Render, click **New -> Blueprint** (or **Web Service**) and connect your repository.
3. Render reads `render.yaml` (`npm ci && npm run build`, `node dist/src/server/index.js`, health check `/health`).
4. Once deployed, optionally set `PUBLIC_URL` to your `https://<app>.onrender.com` URL and share the link or in-app QR code with friends.

### Option B — Railway or Fly.io (Using `Dockerfile`)
1. Build and run anywhere Docker is supported using the included `Dockerfile`:
   - **Railway**: Connect GitHub repo -> Railway detects `Dockerfile` -> generates `https://...up.railway.app` with automatic WebSocket + HTTPS support.
   - **Fly.io**: Run `fly launch` (using `Dockerfile`), ensure `internal_port = 3000` and min machines `= 1`, then `fly deploy`.

---

## Step 3: Install on Phones as a Landscape PWA

1. Open your deployed `https://...` URL on your phone:
   - **Android (Chrome)**: Tap **Install App** on the main menu (or Chrome menu **-> Add to Home screen / Install app**). Installed launch opens in fullscreen landscape (`manifest.webmanifest`).
   - **iOS (Safari)**: Tap **Share -> Add to Home Screen** (`apple-touch-icon.png` + `apple-mobile-web-app-capable`). Launch from Home Screen for standalone edge-to-edge gameplay.

---

## Step 4: Future Capacitor Packaging (Android APK / iOS IPA)

The frontend builds cleanly to `dist/client` and ships with `capacitor.config.json`:

1. Build the static frontend pointing to your deployed cloud server:
   ```bash
   VITE_SERVER_URL=https://your-app.onrender.com VITE_PUBLIC_URL=https://your-app.onrender.com npm run build
   ```
2. Add Capacitor platforms when ready:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
   npx cap add android
   npx cap add ios
   npx cap sync
   ```
3. Open `npx cap open android` (Android Studio) or `npx cap open ios` (Xcode) to lock landscape orientation in `AndroidManifest.xml` / `Info.plist` and build store binaries.
