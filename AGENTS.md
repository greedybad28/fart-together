# AGENTS.md — Fart Together

## Project Overview

Fart Together is a mobile-first, 3D browser multiplayer party game for friends on the same Wi-Fi LAN. Players create or join room-code lobbies, customize hanging animal swimmers, select shared floating ring skins, and tackle the 22-section **Cliffhanger** canyon adventure with 3 shared lives and dynamic host migration.

## Commands

- `npm install` — Install dependencies (`three`, `ws`, `qrcode`, `vite`, `typescript`)
- `npm start` — Build Vite client + TypeScript server and launch single-port HTTP + WS server on `0.0.0.0:3000`
- `npm run build` — Build client (`dist/client`) and server (`dist/src/server`)
- `npm run typecheck` — Strict TypeScript check for both client and server
- `npm test` — Build and run `node --test dist/tests/*.test.js`

## Architectural Rules

1. **Deterministic Shared Simulation (`src/shared/`)**:
   - Perimeter arc clamping (`clampAngleToArc`), hanging thrust physics, ring rigid-body dynamics, vertical ramp/waterfall airtime, river containment (`river.ts`), obstacle damage/collisions (`obstacles.ts`), and **Cliffhanger** (`maps.ts`) MUST stay deterministic across server (`60 Hz`) and client prediction.
   - Use `.js` extensions on all relative TypeScript imports so both Vite (`Bundler`) and Node (`NodeNext`) resolve modules cleanly.
2. **Authoritative Multi-Room Server (`src/server/`)**:
   - Single HTTP + WebSocket (`/ws`) server bound to `0.0.0.0`, with zero cloud services or internet runtime assets.
   - Enforce all host-only commands (`start_match`, `restart_match`, `return_to_lobby`, `select_skin`, `update_settings`, `kick_player`, `transfer_host`) strictly on the server.
   - Preserve `sessionId`-keyed player slots, customization, arc assignments, and gas across temporary disconnects, and run automatic host migration (`5s` grace -> longest-connected player) without disrupting active gameplay.
3. **Mobile-First & Low-Poly Cartoon Aesthetic (`src/client/`)**:
   - Landscape-first, `viewport-fit=cover`, `env(safe-area-inset-*)`, `touch-action: none`, multi-touch Pointer Events (`touchControls.ts`), and auto-reconnection.
   - Maintain matte flat-shaded low-poly visuals (`MeshLambertMaterial` + `flatShading: true`), `InstancedMesh` for scenery/particles, and adaptive DPR scaling.
4. **Verification**:
   - Always run `npm run typecheck && npm test` after changes and verify multi-session browser gameplay when touching UI, rendering, or netcode.
