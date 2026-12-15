# Implementation Roadmap — Fart Together

## Completed Milestones

1. **LAN Multiplayer Core & Cliffhanger**: Single-port Node + `ws` host (`0.0.0.0:3000`), 60 Hz fixed-timestep simulation, hollow floating ring (`2.05 m`), restricted `360° / N` hanging perimeter arcs, 12s/6s gas physics, and the 22-section **Cliffhanger** canyon adventure.
2. **Multiplayer Party Lobby & Dynamic Host System**:
   - Mini Militia-inspired Main Menu, Create/Join Lobbies with 4-character room codes, active LAN lobby browser, `?room=CODE` invite URLs, and offline SVG QR codes.
   - Live player customization (nickname, animal species, arc color, 3D accessory) & 6 shared buoy skins (`Classic Lifebuoy`, `Pink Flamingo`, `Sprinkle Donut`, `Crispy Vada`, `Toxic Tube`, `Captain Ring`).
   - Server-enforced host permissions, manual **Make Host** transfer with confirmation, **5-second grace** automatic host migration to longest-connected player, and persistent `sessionId` reconnection.
   - All-ready check, synchronized 3-second countdown, shared 3-life collision system with player attribution, and Post-Game stats & party retention.
3. **Mobile-First Camera, Fair Obstacles & Validation**:
   - `EFFECTIVE_BUOY_DIAMETER` (`6.75m`) map validation (`mapValidator.ts`) + full **Cliffhanger** obstacle clearance rebalance (`>= 1.35x` minimum clear gaps) + non-lethal wall/rock bounces + dangerous hazard markings & recoverable knockback.
   - Automated 2, 3, and 8-player physics-based traversal tests covering all 22 sections and 8 checkpoints.
   - Aspect-normalized phone-first chase camera (`~30%` buoy / `~40%` crew width across `667×375`–`932×430`), `18–22px` screen-space labels, enlarged `126px`/`108px` touch controls, damage screen flash, buoy-sized numbered checkpoints, and toggleable 3D `Debug` collider overlay.

## Next Milestones

1. **Mobile Web Audio**: Procedural fart, collision, countdown, and victory SFX unlocked on first mobile touch.
2. **Additional Skins & Accessories**: Unlockable party skins and seasonal accessories.
