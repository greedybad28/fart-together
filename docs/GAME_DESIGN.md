# Game Design — Fart Together

## Vision

*Fart Together* is a humorous, mobile-first 3D LAN party game where 2–8 friends share a circular wooden boat and steer it down obstacle-packed rivers using coordinated (or chaotic) fart propulsion.

## Core Mechanics

### Dynamic Player Zones
- Circular wooden boat (`R = 5.4 m`) divided dynamically into `N` equal angular sectors (`360° / N`) for `2–8` players.
- Each player receives a distinct color, cartoon animal avatar (Piggy, Duck, Frog, Fox, Bunny, Bear, Cat, Panda), and exclusive deck sector bounded by raised wooden dividers.
- Sectors are determined when the match starts, preserved throughout the race (including temporary smartphone disconnects via `sessionId`), and recalculated before starting a new match.

### Sustained Fart Propulsion & Gas Balancing
- Continuous fart duration is tuned to **~8.3 seconds** (`maxGas = 100`, `fartCostPerSecond = 12`), allowing sustained steering and obstacle navigation.
- Gas regenerates smoothly upon release (`gasRegenIdle = 22/s`) with a low restart threshold (`fartMinGasToStart = 4`) and zero punishing cooldowns.
- Applying thrust opposite emission at the player's actual offset from the boat center of mass naturally produces linear acceleration, rotational torque ($\tau = r_z F_x - r_x F_z$), steering, momentum, and opposing force cancellation.

### Camera & Controls
- **Wider Third-Person Chase Camera**: Defaults to `distance = 21.5 m`, `height = 15.2 m`, `fov = 58°` with velocity-based look-ahead, dynamic crowd/landscape framing, and live playtest tuning (`Cam` button).
- **Smartphone Multi-Touch**: Left virtual joystick (camera-relative movement and orientation) + right large **HOLD TO FART** button with live gas fill + HUD color/zone badge and gas meter.
- **Desktop Testing**: `WASD` / `Arrow keys` to move & aim, `Space` / `Shift` to hold-to-fart.

## Playable Maps

1. **Tropical Trouble** (`Easy`) — Jungle river with rotating logs, cross currents, narrow rock passages, and periodically opening bamboo gates.
2. **Waterpark Chaos** (`Medium`) — Colorful waterpark flume with turbo boost zones, rotating waterwheel paddles, sliding pool barriers, and splash gates.
3. **Frozen Farts** (`Hard`) — Arctic canyon with reduced water drag (`0.42x`) for icy drift, moving icebergs, drifting ice floes, and tight glacial corridors.
4. **Pirate Panic** (`Chaos`) — Pirate cove with sunken shipwrecks, swinging barrels, drifting barrel debris, and swirling whirlpools.
