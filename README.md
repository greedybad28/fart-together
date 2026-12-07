# Fart Together — 3D Mobile LAN Raft Prototype

A mobile-first, browser-based 3D multiplayer party game where 2–8 friends share a circular floating raft on local Wi-Fi and propel it together using fart-powered physics.

## Key Features

- **Dynamic Player Zones**: Circular raft divided into `360° / N` colored sectors for 2–8 players, locked at match start, preserved across temporary disconnects, and recalculated on New Match.
- **Server-Authoritative Raft Physics (60 Hz)**: Fart thrust opposite emission applied at each character's actual offset from the raft center of mass produces real linear acceleration, torque, steering, rotation, momentum, and opposing force cancellation with water resistance, angular damping, and buoyancy.
- **3D Visuals**: Three.js third-person chase camera, colored raft wedges with zone boundaries, 8 cartoon animal characters, directional green fart particles, water wakes/splashes, and a buoyed water course.
- **Mobile-First Controls**: Landscape-first layout with safe-area insets, virtual joystick, large hold-to-fart button, individual gas meter, player color/zone indicator, and desktop keyboard support.
- **Instant Wi-Fi Joining**: Single-port Node + `ws` host (`0.0.0.0:3000`) with scannable terminal & in-browser QR codes and zero cloud/internet dependencies.

## Quick Start

```bash
npm install
npm start
```

Scan the printed terminal QR code (or open the printed `http://<LAN-IP>:3000` URL) on Android Chrome or iOS Safari over the same Wi-Fi.

## Verification

```bash
npm run typecheck && npm test
```
