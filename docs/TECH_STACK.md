# Technology Stack — Fart Together (3D Mobile LAN Raft)

| Layer | Technology | Rationale |
| --- | --- | --- |
| Language | TypeScript (strict) | Single deterministic simulation codebase shared by client & Node server |
| Client Build | Vite | Fast bundling (~200 ms) producing offline static assets served by Node |
| 3D Renderer | Three.js (direct) | Full 3D chase camera, dynamic sector wedges, cartoon animals, and GPU `InstancedMesh` particles without React/R3F overhead |
| Touch Input | Pointer Events API | Simultaneous multi-touch tracking (`pointerId`) for joystick + hold-to-fart |
| Server | Node.js + `ws` | Single-port HTTP + WebSocket server bound to `0.0.0.0` with `hrtime.bigint()` 60 Hz loop |
| LAN Onboarding | `qrcode` + `os.networkInterfaces()` | Offline terminal QR + in-browser SVG Invite QR modal |

## Why Direct Three.js + Shared Pure-TS Rigid-Body Physics?

- **Mobile Load & Frame Budget**: Direct Three.js + pure TypeScript 2D-plane rigid-body raft physics (`mass`, `inertia = 0.5*M*R^2`, `r x F` torque, water drag, buoyancy) avoids heavy WASM physics initialization and maintains predictable 60 FPS on mid-range Android & iOS phones.
- **Zero Drift Desync**: Deterministic floating-point math shared between `GameServer` and `LocalPredictor` keeps client prediction and server reconciliation tight.
