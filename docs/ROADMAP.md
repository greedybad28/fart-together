# Implementation Roadmap — Fart Together

## Completed Milestones

1. **LAN Multiplayer Core**: Single-port HTTP + `ws` host (`0.0.0.0:3000`), offline terminal/SVG QR joining, fixed 60 Hz simulation, client-side prediction, reconciliation, interpolation, and mobile multi-touch controls.
2. **Hollow Floating Ring & Hanging Perimeter Swimmers**: Replaced the wooden boat with an open-center floating buoy (`ringMesh.ts`), added gripping/swimming cartoon animal animations (`animalMesh.ts`), and restricted movement strictly to each player's `360° / N` outer arc (`2, 3, 4, 5, 6, 8` players).
3. **12s / 6s Gas & Wider Chase Camera**: Tuned ~12s continuous farting with ~6s full regen and a lower-middle elevated chase camera (`25.5 m` distance, `19.2 m` height, `60°` FOV).
4. **Cliffhanger Canyon Adventure (22 Sections)**: Consolidated reusable obstacle systems into a single 1,160 m winding cliff/waterfall/cave river adventure sized to the combined buoy + hanging players collision footprint (`6.7 m`).

## Next Milestones

1. **Mobile Web Audio**: Procedural fart bubbles, waterfall roar, hammer thud, and splash SFX unlocked on first tap.
2. **Party Telemetry & Best Times**: Track crew completion times and checkpoint splits on Cliffhanger.
3. **Future Maps**: Expand once Cliffhanger pacing and difficulty curves are playtested.
