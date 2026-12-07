# Game Design — Fart Together

## Vision

*Fart Together* is a mobile-first, Mini Militia-inspired 3D cartoon party game for 2–8 friends over local Wi-Fi, built around a hollow circular floating ring, restricted perimeter movement, shared three-life survival, and the 22-section **Cliffhanger** canyon adventure.

## Lobby & Party Flow

### Main Menu & Room Lobbies
- **Main Menu**: Nickname input, character/color/accessory customization, **Create Lobby**, **Join Lobby** (by 4-character room code, `?room=CODE` invite link, QR code, or live **Active LAN Lobbies** list), **How to Play**, and **Settings**.
- **Party Lobby**: Displays lobby name, room code, player count (`2–8`), player roster with large readable names, avatars, arc colors, ready status, host crown (`👑`), live ping, **Cliffhanger** preview, shared **Buoy Skin** selector (`Classic Lifebuoy`, `Pink Flamingo`, `Sprinkle Donut`, `Toxic Tube`, `Captain Ring`), **Invite Friends** QR modal, **Leave**, **Ready**, and host **Start Game**.
- **Ready & Countdown**: Requires `>= 2` connected players and all connected players ready. Launches a synchronized **3-second countdown**, locking player count and `360° / N` perimeter arcs. Late joiners during an active race watch as spectators until returning to the lobby.

### Dynamic Host Transfer & Migration
- **Manual Transfer**: Party host can open the `⋮` action menu beside any player, confirm **Make Host**, and transfer the crown immediately without reconnecting or reloading.
- **Automatic Migration**: If the party host disconnects unexpectedly, a **5-second reconnection grace period** applies before host privileges automatically transfer to the longest-connected player, preserving all lives, checkpoints, timers, and positions. Reconnecting past grace restores the previous host as a regular player.
- **Party Host vs Server Host**: Party host permissions live purely in software; the Node.js LAN server always remains the authoritative simulation & physics host.

### Shared Three-Life Survival & Post-Game
- Crews share **3 lives** (`♥♥♥`) by default; damaging obstacle/mine/falling-rock collisions cost 1 life (with `1.6s` post-hit invulnerability) and attribute the hit to the nearest swimmer.
- Post-game displays race outcome (`Won` / `Lost`), completion time, checkpoints reached, distance travelled, lives left, and per-player fart duration & collision stats, letting the host **Play Again**, swap buoy skins, transfer host, or **Return to Lobby** with the party intact.
