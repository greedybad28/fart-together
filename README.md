# Fart Together — Cliffhanger Multiplayer Party

A mobile-first, Mini Militia-inspired 3D cartoon LAN party game for 2–8 friends on the same Wi-Fi network.

## Features

- **Main Menu & LAN Lobbies**: Create or join lobbies via 4-character room codes, `?room=CODE` links, live Active LAN Lobbies list, or offline QR codes.
- **Player Customization & 5 Buoy Skins**: Customize nickname, cartoon animal species, arc-matched color, and 3D accessories; hosts swap between 5 shared floating ring skins (`Classic Lifebuoy`, `Pink Flamingo`, `Sprinkle Donut`, `Toxic Tube`, `Captain Ring`).
- **Dynamic Host Transfer & Migration**: Manual host transfer (`⋮` -> **Make Host**) with confirmation, plus automatic host migration after a 5-second disconnect grace window to the longest-connected player without interrupting the race.
- **Ready Countdown, 3 Shared Lives & Post-Game Stats**: Requires `>= 2` ready players, launches with a 3-second countdown, tracks 3 shared lives with per-player collision attribution and fart-time stats, and keeps the party together across rematches.

## Quick Start

```bash
npm install
npm start
```

Open `http://localhost:3000` on the host or scan the printed terminal QR code / in-lobby Invite QR from Android Chrome or iOS Safari on the same Wi-Fi.

## Testing

```bash
npm run typecheck && npm test
```
