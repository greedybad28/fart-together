# Architecture — Fart Together (3D Mobile LAN Raft)

## Core Principles

1. **Mobile-First Browser UX**: Landscape-first layout for Android Chrome and iOS Safari with `viewport-fit=cover`, safe-area insets, zero scroll/zoom, and multi-touch Pointer Events.
2. **Zero-Cloud Single-Port LAN Host**: One Node.js process serves the Vite static bundle (`/`), `/api/join-info`, and WebSocket (`/ws`) over a single port bound to `0.0.0.0`, printing LAN URLs and an ASCII QR code.
3. **Server-Authoritative 60 Hz Physics**: Both raft rigid-body dynamics and sector-clamped character motion live in `src/shared/simulation.ts` and run at fixed `60 Hz` on the server.

## Module Structure

```
src/
  shared/
    constants.ts       # 60 Hz tick, raft mass/inertia/drag, 8 animal themes, course coordinates
    protocol.ts        # Typed join/input/start_match/new_match/snapshot/welcome/pong messages
    simulation.ts      # getSectorBounds(), clampPositionToSector(), stepPlayerInSector(), stepRaftPhysics()
  server/
    index.ts           # Single-port HTTP static server + /api/join-info + ws server + terminal QR
    gameServer.ts      # 60 Hz accumulator, sessionId sector preservation, match lifecycle, snapshots
    networkUtils.ts    # Non-internal IPv4 LAN interface discovery
  client/
    main.ts            # Camera-relative input transform, 60 Hz prediction loop, HUD, QR modal, reconnect
    netClient.ts       # WebSocket client with sessionId persistence & 1s ping/pong RTT
    prediction.ts      # Client-side sector movement prediction & server reconciliation
    interpolation.ts   # Shared raft & remote animal snapshot interpolation (55 ms buffer)
    touchControls.ts   # Multi-touch virtual joystick + hold-to-fart button
    animalMesh.ts      # Lightweight procedural 3D cartoon animal rigs & cached billboard labels
    renderer.ts        # Three.js 3D third-person chase camera, dynamic sector wedges, pooled InstancedMesh particles
```

## Networking & Sector Persistence

- **Lobby (`waiting`)**: Sectors dynamically recalculate (`360° / connectedPlayers`) as friends scan the QR code and join.
- **Race (`racing`)**: Pressing **Start Match** locks `sectorCount` and each player's `sectorIndex` + `sessionId`. If a phone briefly drops Wi-Fi or is backgrounded, its slot stays reserved (`connected: false`, zero thrust) and seamlessly restores upon reconnect.
- **New Match (`new_match`)**: Clears disconnected slots and recalculates equal sectors for all currently connected players.

## Mobile 60 FPS Optimization

- Native Three.js without React/R3F/shadow maps: zero shadow pass overhead, DPR capped at `1.5` on coarse-pointer phones, shared animal geometries, and pre-allocated `InstancedMesh` pools for directional fart puffs and water splashes.
