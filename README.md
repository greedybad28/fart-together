# Fart Together — 3D Mobile LAN Boat Co-op

A lightweight, cartoon 3D multiplayer party game for 2–8 friends on the same Wi-Fi network.

## Features

- **Compact Circular Wooden Boat (`6.4 m` diameter) & Dynamic Zones**: Curved wooden hull with proportional animal characters inside `360° / N` colored sectors, locked per race, preserved across temporary disconnects, and recalculated on returning to lobby.
- **12s Sustained Fart Propulsion**: ~12 seconds continuous fart thrust (`~6s` full regeneration), server-authoritative 60 Hz torque ($\vec{\tau} = \vec{r} \times \vec{F}$), opposing force cancellation, ramp jumps, waterfall drops, and water drag.
- **Three Full-Length Adventure Maps (15–25 Sections Each)**:
  - **Jungle Expedition** (`Easy–Medium`, `5–7 min`) — Winding jungle river, waterfalls, bamboo gates, rotating logs, stone archways, jump ramps, whirlpool, and bamboo slalom.
  - **Waterpark Mayhem** (`Medium`, `7–10 min`) — Colourful waterpark channels, elevated downhill slides, boost ramps, rotating paddles, artificial wave zones, bouncing bumpers, and swinging inflatables.
  - **Pirate Panic** (`Hard`, `8–12 min`) — Shipwrecks, chain-suspended swinging barrels, skull cave entrance, falling rocks with warning rings, knockback cartoon mines, whirlpools, and a hidden shortcut route.
- **Wider Lower-Middle Chase Camera & Mobile Controls**: Frames the compact boat in the lower-middle third for clear look-ahead, with live `Cam` tuning, multi-touch virtual joystick + hold-to-fart button, and offline QR joining.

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
