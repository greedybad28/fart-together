# Implementation Roadmap — Fart Together

## Completed Milestones

- **Baseline LAN Prototype**: Single-port Node + `ws` host (`0.0.0.0:3000`), terminal & SVG QR joining, fixed 60 Hz simulation, CSP/reconciliation/interpolation, and multi-touch controls.
- **Boat Redesign**: Circular 3D wooden boat (`boatMesh.ts`) with curved lathe hull, raised gunwale rim, plank floor, perimeter posts/lanterns, dynamic `360° / N` colored sectors, and matching collider bounds.
- **Sustained Fart & Camera Upgrade**: 3x continuous fart duration (~8.3s), gradual gas regen without cooldown lockouts, richer `InstancedMesh` green fart plumes, wider elevated chase camera (`21.5 m` distance, `15.2 m` height, `58°` FOV) with velocity look-ahead and live playtest tuning.
- **Reusable Moving Obstacles & 4 Playable Maps**: Authoritative obstacle physics (`rotating_bar`, `moving_box`, `swinging_pendulum`, `drifting_circle`, `timed_gate`, `current_zone`, `whirlpool`, `static_box/circle`) across **Tropical Trouble**, **Waterpark Chaos**, **Frozen Farts**, and **Pirate Panic**.
- **Lobby Map Selection & Race Progression**: Host map selection with live previews/difficulty tags, sequential checkpoints, race progress bar & timer, map restart, and lobby return.

## Next Milestones

1. **Mobile Web Audio**: Procedural fart, splash, gate, and finish SFX unlocked on first touch gesture.
2. **Party Standings & Best Times**: Local session best race times per map and quick rematch voting.
3. **Additional Maps & Hazards**: Wind gusts, whirlpool chains, and cooperative switch-gates.
