# Game Design — Fart Together

## Vision

*Fart Together* is a humorous, physics-driven mobile LAN party game where 2–8 friends share a single circular floating raft and propel it across the water using coordinated (or chaotic) fart propulsion.

## Core Mechanic: Dynamic Player Zones

- **Circular Shared Raft**: A floating circular raft (`R = 5.4 m`) divided dynamically into `N` equal angular sectors (`360° / N`) based on the number of connected players (`2–8`).
  - 2 players: `180°` each
  - 3 players: `120°` each
  - 4 players: `90°` each
  - 6 players: `60°` each
  - 8 players: `45°` each
- **Exclusive Zones & Colors**: Each player receives a distinct color, a unique cartoon animal avatar (Piggy, Duck, Frog, Fox, Bunny, Bear, Cat, Panda), and clear radial divider boundaries. Players can move and rotate freely inside their sector, but cannot enter teammates' sectors.
- **Match Locking & Recalculation**: Sectors are determined when the match starts, preserved across the entire race (including temporary smartphone disconnections via session IDs), and recalculated when starting a new match.

## Emergent Physics & Controls

- **Zero Artificial Steering**: No player is designated as the driver.
- **Real Torque & Thrust**: Every fart applies thrust opposite the character's emission direction at the character's actual offset from the raft center of mass ($\vec{\tau} = \vec{r} \times \vec{F}$).
  - Aiming outward/through center produces linear acceleration.
  - Aiming tangentially near the rim produces strong rotational torque.
  - Opposing inward farts cancel out; tangential couples spin the raft in place.
- **Smartphone Controls**:
  - Left: Virtual thumbstick for camera-relative movement and character facing orientation.
  - Right: Large hold-to-fart button with live gas fill.
  - Top HUD: Player color & zone indicator (`Zone k/N`), individual gas meter, FPS, ping, player count, and server tick rate.
- **Desktop Controls**: `WASD` / `Arrow keys` to move & aim, `Space` / `Shift` to hold-to-fart.

## Visual Direction

- Fully 3D third-person chase camera looking across the rotating circular raft and ocean course.
- Distinct colored wedges with radial zone rails and a buoy-lined water race track leading to a green finish gate.
- Cartoon animal characters with squash/waddle/lean animation, directional green fart particle plumes, and water wake/splash droplets.
