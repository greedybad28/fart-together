# Architecture — Fart Together

## Module Breakdown

```
src/
  shared/
    constants.ts       # Ring dimensions, EFFECTIVE_BUOY_DIAMETER, 12s/6s gas, 3-life & camera defaults, 6 skins
    river.ts           # Winding canyon spline, elevation drops, combined-footprint bank containment
    obstacles.ts       # Server-authoritative obstacle physics, isDangerousObstacle(), recoverable knockback
    maps.ts            # Sole adventure map "Cliffhanger" (22 sections, buoy-sized numbered checkpoints)
    mapValidator.ts    # Static + time-sampled obstacle clearance, gate window, & checkpoint reachability validator
    protocol.ts        # Multi-lobby protocol: create/join/list lobbies, customize, ready, skin, host transfer, stats
    simulation.ts      # clampAngleToArc(), stepPlayerInSector(), stepRaftPhysicsDetailed()
  server/
    index.ts           # Single-port HTTP static + /api/join-info + /api/lobbies + ws (/ws) + terminal QR
    gameServer.ts      # Multi-room LobbyRoom manager, 60 Hz simulation, server-enforced host perms, 5s migration, 3-life & stats
    networkUtils.ts    # Non-internal IPv4 LAN interface discovery
  client/
    main.ts            # Main Menu, Lobby Roster, Customize/Host/QR/Settings modals, Countdown, Race HUD, Screen Labels, Post-Game
    netClient.ts       # WebSocket room & lobby RPC transport + measuredPingMs reporting
    prediction.ts      # Client-side perimeter arc prediction & reconciliation
    interpolation.ts   # Shared ring & remote swimmer snapshot interpolation
    touchControls.ts   # Enlarged multi-touch 126px joystick + 108px hold-to-fart button
    ringMesh.ts        # 6 buoy skins (incl. donut & vada) + outer grip-rim 360°/N colored arcs
    animalMesh.ts      # Larger expressive cartoon animals with 3D accessories, fart/shock animations & label anchors
    mapScene.ts        # Cliffhanger canyon ridges, numbered pulsing checkpoints, bright red/orange hazard warnings
    debugOverlay.ts    # Toggleable 3D collider, river boundary, moving path, hazard & clearance overlay
    renderer.ts        # Aspect-normalized phone-first chase camera, screen projection, invuln flash, pooled particles
```
