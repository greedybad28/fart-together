# Fart Together — Cliffhanger Multiplayer Party

A mobile-first, Mini Militia-inspired 3D cartoon party game for 2–8 friends over LAN or a shared online server.

## Features

- **Main Menu & Online/LAN Lobbies**: Create or join lobbies via 4-character room codes, `?room=CODE` links, live Active Lobbies list, or QR/copyable invite links over Wi-Fi or the internet.
- **Crew Chat**: shared room chat in the lobby, during races and on the results screen; unread count, 180-character limit and last 50 messages on reconnect. Messages are room-local and disappear when the room ends.
- **Random Fart Sounds**: Thirteen locally bundled [CC0 recorded fart clips](docs/fart-audio-credits.md), randomized without immediate repeats for your own and other swimmers; play on press and while holding. Offline-friendly and muteable in Settings.
- **LAN / Online switch**: Choose your connection on the main menu. LAN opens the local host on your Wi-Fi; Online opens the deployed HTTPS game server. Create and join rooms on the selected server only.
- **PWA & Mobile-Ready**: Installable Progressive Web App (`manifest.webmanifest`, PNG icons, `/sw.js` app-shell cache), fullscreen & landscape support, scroll/pinch-zoom lock, safe-area HUD layout, plus ready-to-use `Dockerfile`, `render.yaml`, and `capacitor.config.json` (see [DEPLOYMENT.md](docs/DEPLOYMENT.md)).
- **Player Customization & 9 Buoy Skins**: Customize nickname, cartoon animal species, arc-matched color, and 3D accessories; hosts swap between 9 shared floating ring skins (`Classic Lifebuoy`, `Pink Flamingo`, `Sprinkle Donut`, `Crispy Vada`, `Toxic Tube`, `Captain Ring`, `Watermelon Splash`, `Cosmic UFO`, `Choco Waffle`).
- **Phone-First Camera, Screen Labels & Touch Controls**: Aspect-normalized chase camera keeps the buoy at ~29–31% of smartphone screen width (group ~39–41%), paired with crisp `18–22px` screen-space player names, `126px` virtual joystick, `108px` `FART` button, and live heart damage flash.
- **Dynamic Host Transfer & Migration**: Manual host transfer (`⋮` -> **Make Host**) with confirmation, plus automatic host migration after a 5-second disconnect grace window to the longest-connected player without interrupting the race.
- **Precision courses**: both maps now have narrow 10m-class passages, tighter 9.7m open lock gates (closed leaves block all routes), and rocks that force players to steer.
- **Skyfall Ridge**: a 20-section, 720m elevated cliff course with open drop-offs, sharp narrow ledges, 31 obstacles/currents, five timed gates, moving mines, falling boulders and stronger gusts. The host can select either map. The visible gold lip is the exact fall boundary; over the edge, the raft falls; the whole party loses one shared life and respawns at the previous checkpoint, without a gas refill.
- **Cliffhanger Challenge Pass**: Eight signposted zones with tighter S-bends, alternating rocks, three staggered lock gates, cross-current rapids, a new rotating sweeper and a falling-rock cave. No checkpoint refills or crew signal mechanics.
- **Obstacle Validation & Physics Traversal**: All **Cliffhanger** sections use `EFFECTIVE_BUOY_DIAMETER` (`6.75m`) minimum passage rules (`>= 1.35x`), bright hazard warnings on damaging traps, non-lethal riverbank/rock bounces, an in-game `Debug` collider overlay (`?debug=1`), and automated 2/3/8-player physics traversal tests.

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
