import './style.css';
import QRCode from 'qrcode';
import { CAMERA_DEFAULTS, FIXED_DT, MAX_PLAYERS, PLAYER_PHYSICS } from '../shared/constants.js';
import { DEFAULT_MAP_ID, GAME_MAPS, MapId, getMapById } from '../shared/maps.js';
import type { InputState, MatchPhase, RaftState } from '../shared/protocol.js';
import { createInitialRaftState, worldToRaftLocal } from '../shared/simulation.js';
import { RemoteInterpolator, RenderablePlayer } from './interpolation.js';
import { NetClient } from './netClient.js';
import { LocalPredictor } from './prediction.js';
import { BoatWorldRenderer } from './renderer.js';
import { MultiTouchController } from './touchControls.js';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudColorDot = document.getElementById('hud-color-dot') as HTMLElement;
const hudZone = document.getElementById('hud-zone') as HTMLElement;
const hudGasFill = document.getElementById('hud-gas-fill') as HTMLElement;
const hudFps = document.getElementById('hud-fps') as HTMLElement;
const hudPing = document.getElementById('hud-ping') as HTMLElement;
const hudPlayers = document.getElementById('hud-players') as HTMLElement;
const hudTickRate = document.getElementById('hud-tickrate') as HTMLElement;

const mapsBtn = document.getElementById('maps-btn') as HTMLButtonElement;
const matchActionBtn = document.getElementById('match-action-btn') as HTMLButtonElement;
const restartBtn = document.getElementById('restart-btn') as HTMLButtonElement;
const lobbyBtn = document.getElementById('lobby-btn') as HTMLButtonElement;
const cameraBtn = document.getElementById('camera-btn') as HTMLButtonElement;

const raceBar = document.getElementById('race-bar') as HTMLElement;
const raceMapName = document.getElementById('race-map-name') as HTMLElement;
const raceCp = document.getElementById('race-cp') as HTMLElement;
const raceProgressFill = document.getElementById('race-progress-fill') as HTMLElement;
const racePct = document.getElementById('race-pct') as HTMLElement;
const raceTimer = document.getElementById('race-timer') as HTMLElement;

const lobbyMapStrip = document.getElementById('lobby-map-strip') as HTMLElement;
const lobbySelectedTitle = document.getElementById('lobby-selected-title') as HTMLElement;
const lobbySelectedDiff = document.getElementById('lobby-selected-diff') as HTMLElement;
const lobbyHostNote = document.getElementById('lobby-host-note') as HTMLElement;
const lobbyMapCards = document.getElementById('lobby-map-cards') as HTMLElement;

const cameraOverlay = document.getElementById('camera-overlay') as HTMLElement;
const closeCameraBtn = document.getElementById('close-camera-btn') as HTMLButtonElement;
const resetCameraBtn = document.getElementById('reset-camera-btn') as HTMLButtonElement;
const camDistInput = document.getElementById('cam-dist-input') as HTMLInputElement;
const camHeightInput = document.getElementById('cam-height-input') as HTMLInputElement;
const camFovInput = document.getElementById('cam-fov-input') as HTMLInputElement;
const camDistVal = document.getElementById('cam-dist-val') as HTMLElement;
const camHeightVal = document.getElementById('cam-height-val') as HTMLElement;
const camFovVal = document.getElementById('cam-fov-val') as HTMLElement;

const controlsHint = document.getElementById('controls-hint') as HTMLElement;
const toggleTouchBtn = document.getElementById('toggle-touch-btn') as HTMLButtonElement;
const openQrBtn = document.getElementById('open-qr-btn') as HTMLButtonElement;
const joinQrBtn = document.getElementById('join-qr-btn') as HTMLButtonElement;
const closeQrBtn = document.getElementById('close-qr-btn') as HTMLButtonElement;
const qrOverlay = document.getElementById('qr-overlay') as HTMLElement;
const qrSvgContainer = document.getElementById('qr-svg-container') as HTMLElement;
const qrUrlList = document.getElementById('qr-url-list') as HTMLElement;

const rotateOverlay = document.getElementById('rotate-overlay') as HTMLElement;
const dismissRotateBtn = document.getElementById('dismiss-rotate-btn') as HTMLButtonElement;

const joinOverlay = document.getElementById('join-overlay') as HTMLElement;
const joinForm = document.getElementById('join-form') as HTMLFormElement;
const nicknameInput = document.getElementById('nickname-input') as HTMLInputElement;
const joinError = document.getElementById('join-error') as HTMLElement;
const joinButton = document.getElementById('join-button') as HTMLButtonElement;

const disconnectOverlay = document.getElementById('disconnect-overlay') as HTMLElement;
const disconnectTitle = document.getElementById('disconnect-title') as HTMLElement;
const disconnectReason = document.getElementById('disconnect-reason') as HTMLElement;
const reconnectButton = document.getElementById('reconnect-button') as HTMLButtonElement;

const renderer = new BoatWorldRenderer(canvas);
const interpolator = new RemoteInterpolator();
const touchControls = new MultiTouchController({
  root: document.getElementById('touch-controls') as HTMLElement,
  joystickZone: document.getElementById('joystick-zone') as HTMLElement,
  joystickBase: document.getElementById('joystick-base') as HTMLElement,
  joystickKnob: document.getElementById('joystick-knob') as HTMLElement,
  fartButton: document.getElementById('btn-fart') as HTMLElement,
  fartFill: document.getElementById('fart-btn-fill') as HTMLElement
});

function getOrCreateSessionId(): string {
  const existing = sessionStorage.getItem('ft_session_id');
  if (existing) return existing;
  const fresh =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  sessionStorage.setItem('ft_session_id', fresh);
  return fresh;
}

const sessionId = getOrCreateSessionId();
let predictor: LocalPredictor | null = null;
let localPlayerId: number | null = null;
let hostPlayerId = 0;
let latestRaft: RaftState = createInitialRaftState();
let matchPhase: MatchPhase = 'waiting';
let currentMapId: MapId = DEFAULT_MAP_ID;
let checkpointIndex = 0;
let raceProgress = 0;
let matchElapsedMs = 0;
let finishTimeMs: number | null = null;
let sectorCount = 1;
let maxPlayers = MAX_PLAYERS;
let connectedPlayerCount = 0;
let serverTickRate = 60;
let pingMs: number | null = null;
let hasJoinedSession = false;
let autoReconnectPending = false;
let rotateDismissed = false;
let lobbyStripExpanded = true;

let lastNickname =
  sessionStorage.getItem('ft_nickname') || `Crew-${Math.floor(10 + Math.random() * 89)}`;
nicknameInput.value = lastNickname;

const pressedKeys = new Set<string>();

function isTypingInField(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
}

function isBlockingOverlayVisible(): boolean {
  return (
    !joinOverlay.hidden ||
    !disconnectOverlay.hidden ||
    !qrOverlay.hidden ||
    !rotateOverlay.hidden ||
    !cameraOverlay.hidden
  );
}

function readInputState(raftAngle: number): InputState {
  if (isTypingInField() || isBlockingOverlayVisible()) {
    return { moveX: 0, moveZ: 0, fart: false };
  }

  let screenX =
    (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight') ? 1 : 0) -
    (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft') ? 1 : 0);
  let screenY =
    (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown') ? 1 : 0) -
    (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp') ? 1 : 0);

  const kbFart =
    pressedKeys.has('Space') || pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');

  const touch = touchControls.getInput();
  if (Math.hypot(touch.screenX, touch.screenY) > 0.01) {
    screenX = touch.screenX;
    screenY = touch.screenY;
  }

  const mag = Math.hypot(screenX, screenY);
  if (mag > 1) {
    screenX /= mag;
    screenY /= mag;
  }

  const camYaw = renderer.getCameraYaw();
  const cosCam = Math.cos(camYaw);
  const sinCam = Math.sin(camYaw);
  const worldX = screenX * cosCam + screenY * sinCam;
  const worldZ = -screenX * sinCam + screenY * cosCam;
  const local = worldToRaftLocal(worldX, worldZ, raftAngle);

  return {
    moveX: local.x,
    moveZ: local.z,
    fart: kbFart || touch.fart
  };
}

function clearAllInputs(): void {
  pressedKeys.clear();
  touchControls.reset();
}

window.addEventListener('keydown', (event) => {
  if (
    !isTypingInField() &&
    (event.code === 'Space' ||
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight')
  ) {
    event.preventDefault();
  }
  pressedKeys.add(event.code);
});

window.addEventListener('keyup', (event) => {
  pressedKeys.delete(event.code);
});

window.addEventListener('blur', clearAllInputs);
window.addEventListener('pagehide', clearAllInputs);

function checkOrientationPrompt(): void {
  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const isPortrait = window.innerHeight > window.innerWidth;
  rotateOverlay.hidden = rotateDismissed || !(isTouchDevice && isPortrait);
}

window.addEventListener('resize', checkOrientationPrompt);
window.addEventListener('orientationchange', checkOrientationPrompt);
dismissRotateBtn.addEventListener('click', () => {
  rotateDismissed = true;
  rotateOverlay.hidden = true;
});
checkOrientationPrompt();

function syncControlsHint(): void {
  controlsHint.hidden = touchControls.isVisible();
}

toggleTouchBtn.addEventListener('click', () => {
  touchControls.setVisible(!touchControls.isVisible());
  syncControlsHint();
});
syncControlsHint();

// Camera Tuning Controls
function syncCameraSliders(): void {
  const cfg = renderer.getCameraConfig();
  camDistInput.value = String(cfg.distance);
  camHeightInput.value = String(cfg.height);
  camFovInput.value = String(cfg.fov);
  camDistVal.textContent = cfg.distance.toFixed(1);
  camHeightVal.textContent = cfg.height.toFixed(1);
  camFovVal.textContent = String(cfg.fov);
}

cameraBtn.addEventListener('click', () => {
  syncCameraSliders();
  cameraOverlay.hidden = false;
});
closeCameraBtn.addEventListener('click', () => {
  cameraOverlay.hidden = true;
});
resetCameraBtn.addEventListener('click', () => {
  renderer.setCameraConfig({ ...CAMERA_DEFAULTS });
  syncCameraSliders();
});
camDistInput.addEventListener('input', () => {
  const distance = Number(camDistInput.value);
  renderer.setCameraConfig({ distance });
  camDistVal.textContent = distance.toFixed(1);
});
camHeightInput.addEventListener('input', () => {
  const height = Number(camHeightInput.value);
  renderer.setCameraConfig({ height });
  camHeightVal.textContent = height.toFixed(1);
});
camFovInput.addEventListener('input', () => {
  const fov = Number(camFovInput.value);
  renderer.setCameraConfig({ fov });
  camFovVal.textContent = String(fov);
});

let lastMapCardsKey = '';

// Lobby Map Cards Builder
function renderMapCards(): void {
  const isHost = localPlayerId !== null && localPlayerId === hostPlayerId;
  const key = `${currentMapId}|${isHost ? 1 : 0}`;
  if (key === lastMapCardsKey) return;
  lastMapCardsKey = key;

  lobbyMapCards.innerHTML = '';

  for (const map of GAME_MAPS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `map-card${map.id === currentMapId ? ' selected' : ''}`;
    btn.disabled = !isHost;
    btn.dataset.mapId = map.id;

    const top = document.createElement('div');
    top.className = 'map-card-top';

    const swatch = document.createElement('span');
    swatch.className = 'map-swatch';
    swatch.style.background = map.theme.bankColor;

    const name = document.createElement('span');
    name.className = 'map-card-name';
    name.textContent = map.name;

    top.append(swatch, name);

    const diff = document.createElement('span');
    diff.className = 'map-card-diff';
    diff.textContent = `${map.difficulty} • ${map.targetTime}`;

    const desc = document.createElement('span');
    desc.className = 'map-card-desc';
    desc.textContent = map.summary;

    btn.append(top, diff, desc);
    btn.addEventListener('click', () => {
      if (isHost && netClient.isOpen()) {
        netClient.sendSelectMap(map.id);
      }
    });

    lobbyMapCards.appendChild(btn);
  }
}

mapsBtn.addEventListener('click', () => {
  lobbyStripExpanded = !lobbyStripExpanded;
  updateHudMeta();
});

async function openQrModal(): Promise<void> {
  qrOverlay.hidden = false;
  qrSvgContainer.textContent = 'Generating...';
  qrUrlList.innerHTML = '';

  let joinUrl = window.location.origin;
  let urls: string[] = [joinUrl];

  try {
    const res = await fetch('/api/join-info', { cache: 'no-store' });
    if (res.ok) {
      const info = (await res.json()) as { lanUrls?: string[]; localUrl?: string };
      if (info.lanUrls && info.lanUrls.length > 0) {
        urls = info.lanUrls;
        joinUrl = info.lanUrls[0];
      } else if (info.localUrl) {
        urls = [info.localUrl];
      }
    }
  } catch {
    // Fallback
  }

  try {
    const svgString = await QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    qrSvgContainer.innerHTML = svgString;
  } catch {
    qrSvgContainer.textContent = joinUrl;
  }

  for (const url of urls) {
    const pill = document.createElement('div');
    pill.className = 'url-pill';
    pill.textContent = url;
    qrUrlList.appendChild(pill);
  }
}

openQrBtn.addEventListener('click', () => {
  void openQrModal();
});
joinQrBtn.addEventListener('click', () => {
  void openQrModal();
});
closeQrBtn.addEventListener('click', () => {
  qrOverlay.hidden = true;
});

function updateHudMeta(): void {
  hudPlayers.textContent = `${connectedPlayerCount} / ${maxPlayers}`;
  hudTickRate.textContent = `${serverTickRate.toFixed(1)} Hz`;
  hudPing.textContent = pingMs !== null ? `${pingMs} ms` : '-- ms';

  const activeMap = getMapById(currentMapId);
  const isHost = localPlayerId !== null && localPlayerId === hostPlayerId;

  if (predictor) {
    const count = predictor.getSectorCount();
    const deg = Math.round(360 / Math.max(1, count));
    hudColorDot.style.background = predictor.getColor();
    hudZone.textContent = `Zone ${predictor.getSectorIndex() + 1}/${count} (${deg}°)`;

    if (matchPhase === 'waiting') {
      mapsBtn.hidden = false;
      matchActionBtn.hidden = false;
      matchActionBtn.textContent = 'Start Race';
      restartBtn.hidden = true;
      lobbyBtn.hidden = true;
      raceBar.hidden = true;
      lobbyMapStrip.hidden = !lobbyStripExpanded;
      lobbySelectedTitle.textContent = activeMap.name;
      lobbySelectedDiff.textContent = activeMap.difficulty;
      lobbyHostNote.textContent = isHost ? 'You are Host — Pick a map' : 'Host selects map';
      renderMapCards();
    } else {
      mapsBtn.hidden = true;
      matchActionBtn.hidden = true;
      restartBtn.hidden = false;
      lobbyBtn.hidden = false;
      lobbyMapStrip.hidden = true;
      raceBar.hidden = false;

      const totalCp = activeMap.checkpoints.length;
      const pct = Math.round(raceProgress * 100);
      raceMapName.textContent = activeMap.name;
      raceCp.textContent = `CP ${checkpointIndex}/${totalCp}`;
      raceProgressFill.style.transform = `scaleX(${Math.max(0, Math.min(1, raceProgress)).toFixed(3)})`;
      racePct.textContent = `${pct}%`;

      if (matchPhase === 'finished') {
        const secs = finishTimeMs !== null ? (finishTimeMs / 1000).toFixed(2) : '--';
        raceTimer.textContent = `FINISH ${secs}s`;
      } else {
        raceTimer.textContent = `${(matchElapsedMs / 1000).toFixed(1)}s`;
      }
    }
  } else {
    hudZone.textContent = 'Zone --';
    hudColorDot.style.background = '#94a3b8';
    mapsBtn.hidden = true;
    matchActionBtn.hidden = true;
    restartBtn.hidden = true;
    lobbyBtn.hidden = true;
    raceBar.hidden = true;
    lobbyMapStrip.hidden = true;
  }
}

const netClient = new NetClient({
  onWelcome: (msg) => {
    localPlayerId = msg.playerId;
    hostPlayerId = msg.hostPlayerId;
    maxPlayers = msg.maxPlayers;
    serverTickRate = msg.tickRate;
    matchPhase = msg.phase;
    currentMapId = msg.mapId;
    checkpointIndex = msg.checkpointIndex;
    raceProgress = msg.raceProgress;
    sectorCount = msg.sectorCount;
    latestRaft = msg.raft;
    predictor = new LocalPredictor(msg.player);
    interpolator.clear();
    hasJoinedSession = true;
    autoReconnectPending = false;

    joinOverlay.hidden = true;
    disconnectOverlay.hidden = true;
    joinError.hidden = true;
    joinButton.disabled = false;
    joinButton.textContent = 'Join Boat';
    connectedPlayerCount = Math.max(1, connectedPlayerCount);
    updateHudMeta();
  },
  onSnapshot: (msg) => {
    connectedPlayerCount = msg.players.filter((p) => p.connected).length;
    hostPlayerId = msg.hostPlayerId;
    serverTickRate = msg.actualTickRate;
    matchPhase = msg.phase;
    currentMapId = msg.mapId;
    checkpointIndex = msg.checkpointIndex;
    raceProgress = msg.raceProgress;
    matchElapsedMs = msg.matchElapsedMs;
    finishTimeMs = msg.finishTimeMs;
    sectorCount = msg.sectorCount;
    latestRaft = msg.raft;

    if (localPlayerId !== null && predictor) {
      const ownState = msg.players.find((p) => p.id === localPlayerId);
      if (ownState) {
        predictor.reconcile(ownState);
      }
    }

    interpolator.pushSnapshot(msg.serverTime, msg.raft, msg.players, localPlayerId);
    updateHudMeta();
  },
  onPlayerLeft: () => {
    // Handled via snapshot
  },
  onPingUpdate: (rtt) => {
    pingMs = rtt;
    updateHudMeta();
  },
  onServerError: (_code, message) => {
    autoReconnectPending = false;
    joinError.textContent = message;
    joinError.hidden = false;
    joinButton.disabled = false;
    joinButton.textContent = 'Join Boat';
    joinOverlay.hidden = false;
    disconnectOverlay.hidden = true;
  },
  onDisconnect: (reason) => {
    predictor = null;
    localPlayerId = null;
    connectedPlayerCount = 0;
    pingMs = null;
    interpolator.clear();
    clearAllInputs();
    updateHudMeta();

    if (document.hidden) {
      autoReconnectPending = true;
      disconnectTitle.textContent = 'Paused in Background';
      disconnectReason.textContent = 'Will reconnect automatically when you return.';
    } else {
      disconnectTitle.textContent = 'Disconnected';
      disconnectReason.textContent = reason;
    }
    disconnectOverlay.hidden = false;
  }
});

matchActionBtn.addEventListener('click', () => {
  if (netClient.isOpen()) {
    netClient.sendStartMatch();
  }
});
restartBtn.addEventListener('click', () => {
  if (netClient.isOpen()) {
    netClient.sendRestartMatch();
  }
});
lobbyBtn.addEventListener('click', () => {
  if (netClient.isOpen()) {
    netClient.sendNewMatch();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearAllInputs();
    return;
  }
  if (hasJoinedSession && !netClient.isOpen() && (autoReconnectPending || !disconnectOverlay.hidden)) {
    autoReconnectPending = false;
    disconnectTitle.textContent = 'Reconnecting...';
    disconnectReason.textContent = 'Restoring your boat zone...';
    netClient.connectAndJoin(lastNickname, sessionId);
  }
});

window.addEventListener('online', () => {
  if (hasJoinedSession && !netClient.isOpen()) {
    netClient.connectAndJoin(lastNickname, sessionId);
  }
});

function startJoin(name: string): void {
  const trimmed = name.trim().slice(0, 16) || lastNickname;
  lastNickname = trimmed;
  sessionStorage.setItem('ft_nickname', trimmed);

  joinError.hidden = true;
  joinButton.disabled = true;
  joinButton.textContent = 'Connecting...';
  netClient.connectAndJoin(trimmed, sessionId);
}

joinForm.addEventListener('submit', (event) => {
  event.preventDefault();
  startJoin(nicknameInput.value);
});

reconnectButton.addEventListener('click', () => {
  disconnectOverlay.hidden = true;
  startJoin(lastNickname);
});

let lastFrameTime = performance.now();
let simAccumulator = 0;
let fpsFrames = 0;
let fpsWindowStart = lastFrameTime;

function frame(now: number): void {
  const frameDt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  fpsFrames += 1;
  const fpsElapsed = now - fpsWindowStart;
  if (fpsElapsed >= 500) {
    const fps = Math.round((fpsFrames * 1000) / fpsElapsed);
    hudFps.textContent = String(fps);
    renderer.reportFps(fps, fpsElapsed / 1000);
    fpsFrames = 0;
    fpsWindowStart = now;
  }

  if (predictor && netClient.isOpen()) {
    simAccumulator += frameDt;
    while (simAccumulator >= FIXED_DT) {
      const input = readInputState(latestRaft.angle);
      const sequenced = predictor.applyLocalInput(input);
      netClient.sendInput(sequenced);
      simAccumulator -= FIXED_DT;
    }
    predictor.decayCorrection(frameDt);
  } else {
    simAccumulator = 0;
  }

  const world = interpolator.sampleWorld();
  const players: RenderablePlayer[] = [...world.remotePlayers];
  let localSectorIndex = -1;

  if (predictor) {
    const localState = predictor.getRenderState();
    localSectorIndex = localState.sectorIndex;
    const gasRatio = Math.max(0, Math.min(1, localState.gas / PLAYER_PHYSICS.maxGas));
    hudGasFill.style.transform = `scaleX(${gasRatio.toFixed(3)})`;
    hudGasFill.style.background =
      gasRatio > 0.35 ? '#84cc16' : gasRatio > 0.15 ? '#fbbf24' : '#fb7185';
    touchControls.updateGasRatio(gasRatio, localState.color);
    players.push({
      ...localState,
      isLocal: true
    });
  } else {
    hudGasFill.style.transform = 'scaleX(1)';
    touchControls.updateGasRatio(1);
  }

  renderer.render(
    predictor ? world.raft : latestRaft,
    players,
    currentMapId,
    checkpointIndex,
    Math.max(1, sectorCount),
    localSectorIndex,
    frameDt
  );

  requestAnimationFrame(frame);
}

updateHudMeta();
requestAnimationFrame(frame);
