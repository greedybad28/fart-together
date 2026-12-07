# Architecture — Fart Together (3D Boat & Obstacle System)

## Module Overview

```
src/
  shared/
    constants.ts       # Fixed 60 Hz tick, boat radius/mass/inertia, gas/thrust tuning, camera defaults
    obstacles.ts       # Deterministic obstacle evaluators, current/whirlpool forces, boat collision solver
    maps.ts            # 4 distinct maps (Tropical Trouble, Waterpark Chaos, Frozen Farts, Pirate Panic)
    protocol.ts        # Typed join/select_map/start_match/restart_match/new_match/input/snapshot messages
    simulation.ts      # Sector clamping, player stepping, rigid-body boat stepRaftPhysics()
  server/
    index.ts           # Single-port HTTP static + /api/join-info + ws (/ws) + terminal QR
    gameServer.ts      # Authoritative 60 Hz simulation, host map selection, checkpoints, session reconnect
    networkUtils.ts    # LAN IPv4 discovery
  client/
    main.ts            # Input mapping, lobby map selector, race progress bar, camera tuning UI, auto-reconnect
    netClient.ts       # WebSocket client with sessionId persistence & ping/pong RTT
    prediction.ts      # Client-side prediction & reconciliation inside assigned sector
    interpolation.ts   # Shared boat & remote player snapshot interpolation
    touchControls.ts   # Multi-touch virtual joystick + hold-to-fart button
    boatMesh.ts        # 3D circular wooden boat (LatheGeometry hull, gunwale, planks, lanterns, sectors)
    animalMesh.ts      # Procedural 3D cartoon animal rigs & billboard name/gas sprites
    mapScene.ts        # Map environment, InstancedMesh scenery, start/finish gates, animated obstacles
    renderer.ts        # Wider chase camera with velocity look-ahead, adaptive DPR, pooled InstancedMesh particles
```

## Deterministic Obstacle Sync

- Both server (`stepRaftPhysics`) and client (`mapScene.ts`) evaluate time-based obstacle motion (`rotating_bar`, `moving_box`, `swinging_pendulum`, `drifting_circle`, `timed_gate`) using pure functions of `raft.time` in `src/shared/obstacles.ts`.
- This keeps obstacle collisions 100% server-authoritative while requiring zero per-obstacle snapshot bandwidth over LAN Wi-Fi.
