# Implementation Roadmap — Fart Together

## Completed Milestones

1. **LAN Multiplayer Core & Cliffhanger**: Single-port Node + `ws` host (`0.0.0.0:3000`), 60 Hz fixed-timestep simulation, hollow floating ring (`2.05 m`), restricted `360° / N` hanging perimeter arcs, 12s/6s gas physics, and the 22-section **Cliffhanger** canyon adventure.
2. **Multiplayer Party Lobby & Dynamic Host System**:
   - Mini Militia-inspired Main Menu, Create/Join Lobbies with 4-character room codes, active LAN lobby browser, `?room=CODE` invite URLs, and offline SVG QR codes.
   - Live player customization (nickname, animal species, arc color, 3D accessory) & 5 shared buoy skins.
   - Server-enforced host permissions, manual **Make Host** transfer with confirmation, **5-second grace** automatic host migration to longest-connected player, and persistent `sessionId` reconnection.
   - All-ready check, synchronized 3-second countdown, shared 3-life collision system with player attribution, and Post-Game stats & party retention.

## Next Milestones

1. **Mobile Web Audio**: Procedural fart, collision, countdown, and victory SFX unlocked on first mobile touch.
2. **Additional Skins & Accessories**: Unlockable party skins and seasonal accessories.
