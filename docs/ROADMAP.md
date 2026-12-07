# Implementation Roadmap — Fart Together

## Completed Milestones

1. **LAN Core**: Single-port HTTP + `ws` server (`0.0.0.0:3000`), offline terminal/SVG QR joining, 60 Hz fixed-timestep simulation, client-side prediction, reconciliation, and interpolation.
2. **Compact 3D Boat & Character Scaling**: Reduced circular wooden boat to `BOAT_RADIUS = 3.2 m` (~40% diameter reduction), proportionally scaled animal characters (`0.62x`), preserved 2–8 player dynamic zones, and rebalanced mass, inertia, drag, and thrust.
3. **12s / 6s Gas & Wider Camera**: Balanced continuous fart duration to ~12s with ~6s regeneration, and upgraded the chase camera (`25.0 m` distance, `18.8 m` height, `60°` FOV, `11.5 m` forward target offset) to frame the boat in the lower-middle third.
4. **Winding River Physics & Reusable Obstacles**: Added curved multi-elevation river spines, hidden shortcut corridor support, jump ramps, falling rocks with warning rings, knockback cartoon mines, bouncing bumpers, swinging obstacles, rotating logs/paddles, periodic gates, currents, and whirlpools.
5. **Three Full-Length Adventure Maps**: Implemented **Jungle Expedition** (18 sections), **Waterpark Mayhem** (19 sections), and **Pirate Panic** (20 sections) with 6–7 checkpoints each and verified passage traversability.

## Next Milestones

1. **Mobile Web Audio**: Procedural fart, mine boom, splash, ramp boost, and checkpoint SFX unlocked on first touch.
2. **Session Leaderboard**: Track best completion times per map across local Wi-Fi rounds.
3. **Visual Polish**: Optional animated cartoon water shader ripples and finish podium celebration.
