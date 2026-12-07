# Implementation Roadmap — Fart Together

## Milestone 1: 3D Dynamic-Zone LAN Prototype (Completed)

- Single-command (`npm start`) single-port HTTP + WebSocket LAN host with terminal & browser QR codes.
- Dynamic circular raft divided into `360° / N` colored sectors for 2–8 players with strict boundary enforcement.
- Server-authoritative 60 Hz rigid-body raft physics: directional fart thrust opposite emission, `r x F` torque, linear/angular acceleration, momentum, opposing force cancellation, simplified buoyancy, water drag, and angular damping.
- Client-side prediction, server reconciliation, raft/remote interpolation, and `sessionId`-based sector preservation across temporary disconnects.
- Mobile-first landscape UI with virtual joystick, large hold-to-fart button, individual gas meter, player color/zone badge, safe areas, and auto-reconnect.
- Fully 3D Three.js chase camera, procedural cartoon animal characters, green fart particles, water wakes/splashes, and buoy race course.

## Milestone 2: Cooperative Raft Obstacles & Audio

- Moving sea hazards (whirlpools, floating logs, wind currents, bumper buoys) simulated authoritatively on the server.
- Multi-checkpoint slalom courses and team scoreboards.
- Mobile-safe Web Audio API procedural fart & splash sound effects unlocked on first touch.

## Milestone 3: Party Modes & Custom Polish

- Game modes: Time Trial, Relay Checkpoints, King of the Whirlpool.
- Optional celebratory podium screen and quick rematch voting.
- Automated mobile browser telemetry & packet-loss stress suite.
