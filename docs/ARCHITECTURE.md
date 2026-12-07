# Architecture — Fart Together

## Module Breakdown

```
src/
  shared/
    constants.ts       # Ring dimensions, 12s/6s gas, 3-life & grace constants, skins, accessories, themes
    river.ts           # Winding canyon spline, elevation drops, combined-footprint bank containment
    obstacles.ts       # Server-authoritative obstacle physics + CollisionOutcome damage & impactPoint
    maps.ts            # Sole adventure map "Cliffhanger" (22 sections, 8 checkpoints)
    protocol.ts        # Multi-lobby protocol: create/join/list lobbies, customize, ready, skin, host transfer, stats
    simulation.ts      # clampAngleToArc(), stepPlayerInSector(), stepRaftPhysicsDetailed()
  server/
    index.ts           # Single-port HTTP static + /api/join-info + /api/lobbies + ws (/ws) + terminal QR
    gameServer.ts      # Multi-room LobbyRoom manager, 60 Hz simulation, server-enforced host perms, 5s migration, 3-life & stats
    networkUtils.ts    # Non-internal IPv4 LAN interface discovery
  client/
    main.ts            # Main Menu, Lobby Roster, Customize/Host/QR/Settings modals, Countdown, Race HUD, Post-Game
    netClient.ts       # WebSocket room & lobby RPC transport + measuredPingMs reporting
    prediction.ts      # Client-side perimeter arc prediction & reconciliation
    interpolation.ts   # Shared ring & remote swimmer snapshot interpolation
    touchControls.ts   # Multi-touch virtual joystick + hold-to-fart button
    ringMesh.ts        # 5 buoy skins + dynamic 360°/N perimeter arcs matching player colors
    animalMesh.ts      # Hanging/swimming cartoon animals with 3D accessories & flutter-kick animation
    mapScene.ts        # Cliffhanger 3D cliffs, cave overhangs, waterfalls, InstancedMesh scenery, obstacles
    renderer.ts        # Wider chase camera, invulnerability flash, adaptive DPR, pooled particles
```
