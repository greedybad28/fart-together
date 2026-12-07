# Game Design — Fart Together

## Vision

*Fart Together* is a humorous, lightweight Mini Militia-inspired 3D multiplayer party game built for 2–8 friends on local Wi-Fi, where everyone hangs onto the outside of a single hollow floating ring and propels it down a massive canyon river adventure using fart-powered swimming.

## Core Mechanics

### Hollow Floating Ring & Restricted Perimeter Movement
- **Open-Center Buoy (`BUOY_RING_RADIUS = 2.05 m`, `COMBINED_BUOY_RADIUS = 3.35 m`)**: Players never sit inside the ring; they grip its outer edge with their hands while their bodies and feet extend outward into the surrounding water.
- **Equal Angular Arcs (`360° / N`)**: The ring's outer circumference is divided into equal colored arcs for `2, 3, 4, 5, 6, 8` players (`180°, 120°, 90°, 72°, 60°, 45°`).
- **Strict Perimeter Restriction**: Players can only slide and angle their swimming kick along their assigned outer arc—never entering the open center or crossing into another player's arc.
- **Cooperative Ring Physics**: Farting blasts bubbles outward behind each swimmer's feet, pushing the ring inward/forward at their perimeter offset ($\vec{\tau} = \vec{r} \times \vec{F}$), naturally producing linear thrust, torque, steering, momentum, and opposing force cancellation.

### 12s Sustained Fart & 6s Regeneration
- Continuous fart propulsion lasts **~12.0 seconds** (`maxGas = 100`, `fartCostPerSecond = 100 / 12`) with **~6.0 seconds** full regeneration (`gasRegenIdle = 100 / 6`) and no punishing cooldowns.

## Map 01 — Cliffhanger (Sole Adventure Map)

- **Difficulty**: Hard | **Target Completion**: `10–15 min` | **Length**: ~`1,160 m` | **Sections**: `22` | **Checkpoints**: `8`
- **Canyon & Elevation**: Tall flat-shaded rocky cliffs, narrow canyon corridors (`1.3–1.8x` combined buoy diameter), normal recovery pools (`2–3x`), waterfalls (`18 m -> 13 m -> 8 m -> 4 m -> 0 m`), downhill water slide, and a dark cave passage.
- **Obstacles**: Moving wooden barriers, sharp-bend rocks & knockback mines, rotating wooden logs, waterfall currents, rocky slalom, swinging wooden hammers, alternating moving gates, drifting barrels, cliffside hairpin turns, whirlpool chamber, moving platforms, dark cave falling rocks with surface warnings, rotating paddles, ramp jump, sideways wave currents, combined gauntlet, and canyon finish gate.
