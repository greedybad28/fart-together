# Architecture — Fart Together

## Module Overview

```
src/
  shared/
    constants.ts       # BUOY_RING_RADIUS, COMBINED_BUOY_RADIUS, 12s/6s gas balance, CAMERA_DEFAULTS, 60 Hz tick
    river.ts           # Winding canyon spline, waterfall/slide elevation slopes, combined-footprint bank containment
    obstacles.ts       # Reusable obstacle physics (logs, hammers, gates, barrels, platforms, mines, falling rocks, ramps, whirlpools, currents)
    maps.ts            # Sole adventure map "Cliffhanger" (22 sections, 8 checkpoints, 18m elevation drop)
    protocol.ts        # Typed Net messages syncing arcAngle, aimOffset, RaftState.vy, checkpoints, progress
    simulation.ts      # clampAngleToArc(), stepPlayerInSector() perimeter movement, stepRaftPhysics()
  server/
    index.ts           # Single-port HTTP + /api/join-info + ws (/ws) + terminal QR
    gameServer.ts      # Authoritative 60 Hz loop, sessionId arc preservation, checkpoints, late-join support
    networkUtils.ts    # Non-internal IPv4 LAN interface discovery
  client/
    main.ts            # Camera-relative perimeter input, 60 Hz prediction, HUD, Cam tuning, auto-reconnect
    netClient.ts       # WebSocket client with sessionId persistence & ping/pong RTT
    prediction.ts      # Client-side perimeter arc prediction & reconciliation
    interpolation.ts   # Shared ring & remote hanging swimmer snapshot interpolation
    touchControls.ts   # Multi-touch virtual joystick + hold-to-fart button
    ringMesh.ts        # Hollow open-center circular buoy ring with 360°/N colored perimeter arcs
    animalMesh.ts      # Hanging/swimming cartoon animal rigs (gripping hands, outward feet, flutter kick)
    mapScene.ts        # Tall matte canyon cliffs, dark cave ceiling, waterfalls, InstancedMesh scenery, obstacles
    renderer.ts        # Wider lower-middle chase camera, adaptive DPR, pooled InstancedMesh fart/splash particles
```
