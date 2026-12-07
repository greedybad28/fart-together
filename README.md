# Fart Together — 3D Mobile LAN Boat Co-op

A mobile-first, browser-based 3D multiplayer party game for 2–8 players on the same Wi-Fi network.

## Features

- **Circular 3D Wooden Boat & Dynamic Zones**: Curved wooden hull with dynamic `360° / N` colored angular sectors (`2–8` players), locked per match, preserved across temporary disconnects, and recalculated on returning to lobby.
- **Sustained Fart Physics**: ~8.3s continuous fart propulsion with gradual regen, server-authoritative 60 Hz torque ($\vec{\tau} = \vec{r} \times \vec{F}$), opposing force cancellation, water drag, and buoyancy.
- **4 Distinct Playable Maps**:
  - **Tropical Trouble** (`Easy`) — Rotating logs, bamboo gates, water currents, narrow rock passages.
  - **Waterpark Chaos** (`Medium`) — Speed boost slides, spinning paddles, moving pool barriers.
  - **Frozen Farts** (`Hard`) — Reduced water resistance (icy drift), moving icebergs, drifting ice floes, icy corridors.
  - **Pirate Panic** (`Chaos`) — Shipwrecks, swinging barrels, drifting debris, swirling whirlpools.
- **Mobile-First Controls & Wider Camera**: Multi-touch virtual joystick + hold-to-fart button, safe-area insets, wider velocity-lookahead chase camera with live tuning (`Cam`), host map selector, checkpoints, and offline QR joining.

## Quick Start

```bash
npm install
npm start
```

Open `http://localhost:3000` on the host or scan the printed terminal QR code (or click **Invite QR**) from Android Chrome / iOS Safari on the same Wi-Fi.

## Testing

```bash
npm run typecheck && npm test
```
