# Game Design — Fart Together

## Vision

*Fart Together* is a mobile-first, Mini Militia-inspired 3D cartoon party game for 2–8 friends over local Wi-Fi, framed specifically for 6-inch landscape smartphones (`667×375` through `932×430`) around a hollow circular floating ring, restricted `360° / N` perimeter movement, shared three-life survival, and the 22-section **Cliffhanger** canyon adventure.

## Lobby & Party Flow

### Main Menu & Room Lobbies
- **Main Menu**: Nickname input, character/color/accessory customization, **Create Lobby**, **Join Lobby** (by 4-character room code, `?room=CODE` invite link, QR code, or live **Active LAN Lobbies** list), **How to Play**, and **Settings**.
- **Party Lobby**: Displays lobby name, room code, player count (`2–8`), mobile-friendly player roster with large readable names (`17px`), avatars, arc colors, ready status, host crown (`👑`), live ping, **Cliffhanger** preview, shared **Buoy Skin** selector (`Classic Lifebuoy`, `Pink Flamingo`, `Sprinkle Donut`, `Crispy Vada`, `Toxic Tube`, `Captain Ring`), **Invite Friends** QR modal, **Leave**, **Ready**, and host **Start Game**.
- **Ready & Countdown**: Requires `>= 2` connected players and all connected players ready. Launches a synchronized **3-second countdown**, locking player count and `360° / N` perimeter arcs. Late joiners during an active race watch as spectators until returning to the lobby.

### Dynamic Host Transfer & Migration
- **Manual Transfer**: Party host can open the `⋮` action menu beside any player, confirm **Make Host**, and transfer the crown immediately without reconnecting or reloading.
- **Automatic Migration**: If the party host disconnects unexpectedly, a **5-second reconnection grace period** applies before host privileges automatically transfer to the longest-connected player, preserving all lives, checkpoints, timers, and positions. Reconnecting past grace restores the previous host as a regular player.
- **Party Host vs Server Host**: Party host permissions live purely in software; the Node.js LAN server always remains the authoritative simulation & physics host.

### Phone-First Camera, Controls & Hazard Design
- **Camera Framing**: Aspect-normalized chase camera targets the buoy at ~28–32% of screen width (crew ~38–42%) in the lower-middle screen without blocking river sightlines or clipping canyon cliffs.
- **Screen-Space Labels & Mobile HUD**: `18–22px` crisp outlined HTML labels with overlap separation, large `♥♥♥` damage shake + screen flash, buoy-sized glowing numbered checkpoints (`1..8`), `126px` perimeter joystick, and `108px` `FART` hold button.
- **Fair Obstacle Geometry & Shared Lives**: Every **Cliffhanger** passage guarantees `>= 1.35 × EFFECTIVE_BUOY_DIAMETER` (`~9.1m`) clear opening (`1.8–3.5×` river widths). Bright red/orange dangerous hazards (`mine`, `falling_rock`, `hammer`, `rotating_bar`, `bouncing_bumper`, spiked moving barriers) cost 1 of 3 shared lives with recoverable inward knockback, while ordinary riverbanks, boulders, and cliffs bounce safely without life loss.
- Post-game displays race outcome (`Won` / `Lost`), completion time, checkpoints reached, distance travelled, lives left, and per-player fart duration & collision stats, letting the host **Play Again**, swap buoy skins, transfer host, or **Return to Lobby** with the party intact.
