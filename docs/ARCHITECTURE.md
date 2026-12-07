# Architecture — Fart Together

## Module Overview

```
src/
  shared/
    constants.ts       # Configurable BOAT_RADIUS (3.2m), 12s/6s gas tuning, CAMERA_DEFAULTS, 60 Hz tick
    river.ts           # Multi-waypoint winding river spine, elevation slopes, shortcut corridors, bank containment
    obstacles.ts       # 14 reusable obstacle behaviors (rotation, swing, drift, gates, bumpers, falling rocks, mines, ramps, currents, whirlpools)
    maps.ts            # Full-length Jungle Expedition, Waterpark Mayhem, and Pirate Panic definitions
    protocol.ts        # Typed Net messages including RaftState.vy and map/checkpoint/progress sync
    simulation.ts      # Sector clamping, player stepping, 3D vertical/horizontal boat rigid-body physics
  server/
    index.ts           # Single-port HTTP + /api/join-info + ws (/ws) + terminal QR
    gameServer.ts      # Authoritative 60 Hz loop, host map selection, sequential checkpoints, session reconnect
    networkUtils.ts    # Non-internal IPv4 LAN interface discovery
  client/
    main.ts            # Camera-relative input, 60 Hz prediction, lobby map selector, race HUD, Cam tuning
    netClient.ts       # WebSocket transport with sessionId persistence & ping/pong RTT
    prediction.ts      # Client-side sector prediction & reconciliation
    interpolation.ts   # Shared boat (including vy/elevation) & remote animal interpolation
    touchControls.ts   # Multi-touch virtual joystick + hold-to-fart button
    boatMesh.ts        # Compact 3D circular wooden boat (LatheGeometry hull, gunwale, planks, lanterns, zones)
    animalMesh.ts      # Proportionally scaled cartoon animal rigs & billboard labels
    mapScene.ts        # Curved river ribbons, raised terrain banks, InstancedMesh scenery, animated obstacles
    renderer.ts        # Wider lower-middle chase camera, matte flat-shaded aesthetic, adaptive DPR, pooled particles
```

## River & Elevation Physics

- Each map defines a winding polyline (`waypoints` + optional `shortcutWaypoints`) with per-waypoint `y` elevation and `halfWidth`.
- `sampleRiverCorridors()` calculates local water surface height `waterY`, downhill slope force on waterfalls/slides, lateral bank pushback, and normalized spline `progress`.
- `stepRaftPhysics()` integrates vertical velocity (`vy`) under `RAFT.gravityY` for jump-ramp launches and waterfall airtime while keeping all obstacle collisions server-authoritative.
