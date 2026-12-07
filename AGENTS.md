# AGENTS.md — Fart Together

## Project Overview

Fart Together is a mobile-first, 3D browser multiplayer party game for friends on the same Wi-Fi LAN. Players hang onto the outside of a hollow circular floating ring (`BUOY_RING_RADIUS = 2.05 m`, `COMBINED_BUOY_RADIUS = 3.35 m`), move strictly along their assigned `360° / N` outer arc, and propel the ring down the 22-section **Cliffhanger** canyon river adventure.

## Commands

- `npm install` — Install dependencies (`three`, `ws`, `qrcode`, `vite`, `typescript`)
- `npm start` — Build Vite client + TypeScript server and launch single-port HTTP + WS server on `0.0.0.0:3000`
- `npm run build` — Build client (`dist/client`) and server (`dist/src/server`)
- `npm run typecheck` — Strict TypeScript check for both client and server
- `npm test` — Build and run `node --test dist/tests/*.test.js`

## Architectural Rules

1. **Deterministic Shared Simulation (`src/shared/`)**:
   - All perimeter arc clamping (`clampAngleToArc`), hanging thrust physics, ring rigid-body dynamics, vertical ramp/waterfall airtime, river containment (`river.ts`), obstacle motion (`obstacles.ts`), and **Cliffhanger** (`maps.ts`) MUST stay deterministic across server (`60 Hz`) and client prediction.
   - Use `.js` extensions on all relative TypeScript imports so both Vite (`Bundler`) and Node (`NodeNext`) resolve modules cleanly.
2. **Authoritative Server (`src/server/`)**:
   - Single HTTP + WebSocket (`/ws`) server on one port bound to `0.0.0.0`, with zero cloud services or internet runtime assets.
   - Preserve `sessionId`-keyed player slots and arc assignments across temporary disconnects during `'racing'` / `'finished'`, and recalculate arcs on `'new_match'`.
3. **Mobile-First & Low-Poly Cartoon Aesthetic (`src/client/`)**:
   - Landscape-first, `viewport-fit=cover`, `env(safe-area-inset-*)`, `touch-action: none`, simultaneous multi-touch Pointer Events (`touchControls.ts`), and background-return auto-reconnect.
   - Maintain matte flat-shaded low-poly visuals (`MeshLambertMaterial` + `flatShading: true`), `InstancedMesh` for scenery/particles, no shadow maps or glossy reflections, and adaptive DPR scaling (`reportFps`).
4. **Verification**:
   - Always run `npm run typecheck && npm test` after changes and verify live multi-session browser gameplay when touching UI, rendering, or netcode.
