# Game Design — Fart Together

## Vision

*Fart Together* is a lightweight, Mini Militia-inspired cartoon 3D multiplayer party game built for 2–8 friends playing over local Wi-Fi, where everyone shares a compact circular wooden boat and steers down long obstacle-packed river adventures using fart propulsion.

## Core Mechanics

### Compact Circular Wooden Boat & Dynamic Player Zones
- Boat radius is `BOAT_RADIUS = 3.2 m` (`6.4 m` diameter, configurable in `src/shared/constants.ts`), making the boat feel small and nimble relative to wide river basins, cliffs, and obstacles.
- Characters are proportionally scaled (`0.62x`) and confined inside `360° / N` colored angular sectors (`2–8` players) separated by wooden dividers.
- Sector assignments are locked at match start, preserved across temporary disconnects via `sessionId`, and recalculated on returning to the lobby.

### 12s Sustained Fart & 6s Regeneration
- Continuous fart propulsion lasts **~12.0 seconds** (`maxGas = 100`, `fartCostPerSecond = 100 / 12`) with **~6.0 seconds** full regeneration (`gasRegenIdle = 100 / 6`) and no punishing cooldowns.
- Applying thrust opposite emission at each character's actual position relative to the boat center of mass naturally generates linear acceleration, torque ($\tau = r_z F_x - r_x F_z$), steering, momentum, and opposing force cancellation.

### Camera & Controls
- **Wider Lower-Middle Chase Camera**: Defaults to `distance = 25.0 m`, `height = 18.8 m`, `fov = 60°`, `forwardTargetOffset = 11.5 m`, and velocity look-ahead (`0.68`) so the compact boat sits cleanly in the lower-middle screen with wide visibility of upcoming curves and hazards.
- **Smartphone Multi-Touch**: Left virtual joystick (camera-relative movement and orientation) + right large **HOLD TO FART** button + live gas meter and color/zone indicator.

## Three Full-Length Adventure Maps (15–25 Sections Each)

1. **Jungle Expedition** (`Easy–Medium`, `5–7 min`, `18 sections`, ~`680 m`) — Wide jungle lagoon, winding curves, bamboo gates, rotating logs, rock fields, waterfall drops, narrow cliff passages, jump ramps, sliding barriers, floating barrels, vine swings, whirlpool, bamboo slalom, stone archways, boost currents, and 6 checkpoints.
2. **Waterpark Mayhem** (`Medium`, `7–10 min`, `19 sections`, ~`780 m`) — Colourful winding channels, moving logs, rotating paddles, boost ramps, elevated downhill water slides, alternating gates, floating platforms, artificial wave zones, giant swinging inflatables, whirlpool bowl, bouncing bumpers, high-speed narrow flume, and 6 checkpoints.
3. **Pirate Panic** (`Hard`, `8–12 min`, `20 sections`, ~`880 m`) — Current channels, spinning logs, chain-suspended swinging barrels, shipwrecks, drifting debris, whirlpools, reef jump ramp, moving gates, rotating paddles, skull cave entrance, falling rocks with surface warning rings, floating knockback cartoon mines, a hidden west smuggling shortcut, treasure cove, and 7 checkpoints.
