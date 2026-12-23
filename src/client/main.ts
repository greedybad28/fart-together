import './style.css';
import QRCode from 'qrcode';
import {
  ACCESSORY_LIST,
  BUOY_SKINS,
  BuoySkinId,
  CAMERA_DEFAULTS,
  FIXED_DT,
  MAX_PLAYERS,
  PLAYER_COLOR_PALETTE,
  PLAYER_PHYSICS,
  PLAYER_THEMES
} from '../shared/constants.js';
import { DEFAULT_MAP_ID, GAME_MAPS, MapId, getMapById } from '../shared/maps.js';
import { buildModeSwitchUrl, connectionModeForOrigin, normalizeServerOrigin, type ConnectionMode } from '../shared/connectionMode.js';
import type {
  InputState,
  LobbySettings,
  LobbySummary,
  MatchPhase,
  PlayerCustomization,
  PlayerNetState,
  RaceResult,
  RaftState
} from '../shared/protocol.js';
import { createInitialRaftState, worldToRaftLocal } from '../shared/simulation.js';
import { getServerHttpOrigin, getShareOrigin, isNativeAppShell } from './config.js';
import { RemoteInterpolator, RenderablePlayer } from './interpolation.js';
import { NetClient } from './netClient.js';
import { LocalPredictor } from './prediction.js';
import { BoatWorldRenderer } from './renderer.js';
import { MultiTouchController } from './touchControls.js';
import { FartAudio } from './fartAudio.js';
import { RoomChat } from './roomChat.js';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

// Screens
const menuScreen = document.getElementById('menu-screen') as HTMLElement;
const lobbyScreen = document.getElementById('lobby-screen') as HTMLElement;
const postgameScreen = document.getElementById('postgame-screen') as HTMLElement;
const topChrome = document.getElementById('top-chrome') as HTMLElement;

const screenLabelsLayer = document.getElementById('screen-labels') as HTMLElement;
const damageFlash = document.getElementById('damage-flash') as HTMLElement;
const livesPill = document.querySelector('.lives-pill') as HTMLElement;

// HUD
const hudLives = document.getElementById('hud-lives') as HTMLElement;
const hudColorDot = document.getElementById('hud-color-dot') as HTMLElement;
const hudZone = document.getElementById('hud-zone') as HTMLElement;
const hudGasFill = document.getElementById('hud-gas-fill') as HTMLElement;
const hudFps = document.getElementById('hud-fps') as HTMLElement;
const hudPing = document.getElementById('hud-ping') as HTMLElement;
const hudPlayers = document.getElementById('hud-players') as HTMLElement;
const hudTickRate = document.getElementById('hud-tickrate') as HTMLElement;
const hudDebugNodes = Array.from(document.querySelectorAll('.hud-debug-only')) as HTMLElement[];

const restartBtn = document.getElementById('restart-btn') as HTMLButtonElement;
const lobbyBtn = document.getElementById('lobby-btn') as HTMLButtonElement;
const fullscreenRaceBtn = document.getElementById('fullscreen-race-btn') as HTMLButtonElement;
const debugToggleBtn = document.getElementById('debug-toggle-btn') as HTMLButtonElement;
const settingsRaceBtn = document.getElementById('settings-race-btn') as HTMLButtonElement;
const openQrRaceBtn = document.getElementById('open-qr-race-btn') as HTMLButtonElement;
const debugPanel = document.getElementById('debug-panel') as HTMLElement;
const raceBar = document.getElementById('race-bar') as HTMLElement;
const raceCp = document.getElementById('race-cp') as HTMLElement;
const raceProgressFill = document.getElementById('race-progress-fill') as HTMLElement;
const racePct = document.getElementById('race-pct') as HTMLElement;
const raceTimer = document.getElementById('race-timer') as HTMLElement;
const spectatorBanner = document.getElementById('spectator-banner') as HTMLElement;
const countdownOverlay = document.getElementById('countdown-overlay') as HTMLElement;
const countdownNumber = document.getElementById('countdown-number') as HTMLElement;
const toastBanner = document.getElementById('toast-banner') as HTMLElement;
const controlsHint = document.getElementById('controls-hint') as HTMLElement;

// Menu elements
const menuNicknameInput = document.getElementById('menu-nickname') as HTMLInputElement;
const menuAvatarBadge = document.getElementById('menu-avatar-badge') as HTMLElement;
const menuCustomizeBtn = document.getElementById('menu-customize-btn') as HTMLButtonElement;
const menuLobbyNameInput = document.getElementById('menu-lobby-name') as HTMLInputElement;
const createLobbyBtn = document.getElementById('create-lobby-btn') as HTMLButtonElement;
const menuRoomCodeInput = document.getElementById('menu-room-code') as HTMLInputElement;
const joinLobbyBtn = document.getElementById('join-lobby-btn') as HTMLButtonElement;
const menuError = document.getElementById('menu-error') as HTMLElement;
const refreshLobbiesBtn = document.getElementById('refresh-lobbies-btn') as HTMLButtonElement;
const activeLobbiesList = document.getElementById('active-lobbies-list') as HTMLElement;
const activeLobbiesHeading = document.getElementById('active-lobbies-heading') as HTMLElement;
const modeLanBtn = document.getElementById('mode-lan-btn') as HTMLButtonElement;
const modeOnlineBtn = document.getElementById('mode-online-btn') as HTMLButtonElement;
const connectionInput = document.getElementById('connection-server-input') as HTMLInputElement;
const connectionCurrent = document.getElementById('connection-current') as HTMLElement;
const connectionHelp = document.getElementById('connection-help') as HTMLElement;
const connectionError = document.getElementById('connection-error') as HTMLElement;
const connectionConnectBtn = document.getElementById('connection-connect-btn') as HTMLButtonElement;

const howtoBtn = document.getElementById('howto-btn') as HTMLButtonElement;
const menuSettingsBtn = document.getElementById('menu-settings-btn') as HTMLButtonElement;
const installAppBtn = document.getElementById('install-app-btn') as HTMLButtonElement;
const fullscreenMenuBtn = document.getElementById('fullscreen-menu-btn') as HTMLButtonElement;

// Lobby elements
const lobbyTitle = document.getElementById('lobby-title') as HTMLElement;
const lobbyCodeBadge = document.getElementById('lobby-code-badge') as HTMLElement;
const lobbyCountBadge = document.getElementById('lobby-count-badge') as HTMLElement;
const lobbyPingBadge = document.getElementById('lobby-ping-badge') as HTMLElement;
const lobbyInviteBtn = document.getElementById('lobby-invite-btn') as HTMLButtonElement;
const lobbyLeaveBtn = document.getElementById('lobby-leave-btn') as HTMLButtonElement;
const lobbyCustomizeBtn = document.getElementById('lobby-customize-btn') as HTMLButtonElement;
const lobbyRosterList = document.getElementById('lobby-roster-list') as HTMLElement;
const skinHostHint = document.getElementById('skin-host-hint') as HTMLElement;
const skinSelector = document.getElementById('skin-selector') as HTMLElement;
const mapSelector = document.getElementById('map-selector') as HTMLSelectElement;
const mapDifficulty = document.getElementById('map-difficulty') as HTMLElement;
const mapDescription = document.getElementById('map-description') as HTMLElement;
const mapStatus = document.getElementById('map-fall-status') as HTMLElement;
const hostSettingsBox = document.getElementById('host-settings-box') as HTMLElement;
const settingDamageChk = document.getElementById('setting-damage-chk') as HTMLInputElement;
const settingLivesSel = document.getElementById('setting-lives-sel') as HTMLSelectElement;
const lobbyStatusText = document.getElementById('lobby-status-text') as HTMLElement;
const lobbyError = document.getElementById('lobby-error') as HTMLElement;
const readyBtn = document.getElementById('ready-btn') as HTMLButtonElement;
const startGameBtn = document.getElementById('start-game-btn') as HTMLButtonElement;

// Post-game elements
const postgameTitle = document.getElementById('postgame-title') as HTMLElement;
const postgameSubtitle = document.getElementById('postgame-subtitle') as HTMLElement;
const postgameHostBadge = document.getElementById('postgame-host-badge') as HTMLElement;
const statTime = document.getElementById('stat-time') as HTMLElement;
const statCp = document.getElementById('stat-cp') as HTMLElement;
const statDist = document.getElementById('stat-dist') as HTMLElement;
const statLives = document.getElementById('stat-lives') as HTMLElement;
const postgamePlayersList = document.getElementById('postgame-players-list') as HTMLElement;
const postgameSkinRow = document.getElementById('postgame-skin-row') as HTMLElement;
const postgameSkinPills = document.getElementById('postgame-skin-pills') as HTMLElement;
const postgamePlayAgainBtn = document.getElementById('postgame-play-again-btn') as HTMLButtonElement;
const postgameLobbyBtn = document.getElementById('postgame-lobby-btn') as HTMLButtonElement;
const postgameLeaveBtn = document.getElementById('postgame-leave-btn') as HTMLButtonElement;
const postgameWaitNote = document.getElementById('postgame-wait-note') as HTMLElement;

// Modals
const customizeModal = document.getElementById('customize-modal') as HTMLElement;
const closeCustomizeBtn = document.getElementById('close-customize-btn') as HTMLButtonElement;
const custNameInput = document.getElementById('cust-name-input') as HTMLInputElement;
const custSpeciesGrid = document.getElementById('cust-species-grid') as HTMLElement;
const custColorGrid = document.getElementById('cust-color-grid') as HTMLElement;
const custAccGrid = document.getElementById('cust-acc-grid') as HTMLElement;

const confirmHostModal = document.getElementById('confirm-host-modal') as HTMLElement;
const confirmHostText = document.getElementById('confirm-host-text') as HTMLElement;
const cancelHostBtn = document.getElementById('cancel-host-btn') as HTMLButtonElement;
const confirmHostBtn = document.getElementById('confirm-host-btn') as HTMLButtonElement;

const howtoModal = document.getElementById('howto-modal') as HTMLElement;
const closeHowtoBtn = document.getElementById('close-howto-btn') as HTMLButtonElement;

const settingsModal = document.getElementById('settings-modal') as HTMLElement;
const closeSettingsBtn = document.getElementById('close-settings-btn') as HTMLButtonElement;
const settingTouchChk = document.getElementById('setting-touch-chk') as HTMLInputElement;
const settingSoundChk = document.getElementById('setting-sound-chk') as HTMLInputElement;
const settingDebugChk = document.getElementById('setting-debug-chk') as HTMLInputElement;
const resetCameraBtn = document.getElementById('reset-camera-btn') as HTMLButtonElement;
const camDistInput = document.getElementById('cam-dist-input') as HTMLInputElement;
const camHeightInput = document.getElementById('cam-height-input') as HTMLInputElement;
const camFovInput = document.getElementById('cam-fov-input') as HTMLInputElement;
const camDistVal = document.getElementById('cam-dist-val') as HTMLElement;
const camHeightVal = document.getElementById('cam-height-val') as HTMLElement;
const camFovVal = document.getElementById('cam-fov-val') as HTMLElement;

const qrOverlay = document.getElementById('qr-overlay') as HTMLElement;
const closeQrBtn = document.getElementById('close-qr-btn') as HTMLButtonElement;
const qrRoomCodeEl = document.getElementById('qr-room-code') as HTMLElement;
const qrSvgContainer = document.getElementById('qr-svg-container') as HTMLElement;
const copyInviteBtn = document.getElementById('copy-invite-btn') as HTMLButtonElement;
const qrUrlList = document.getElementById('qr-url-list') as HTMLElement;

const rotateOverlay = document.getElementById('rotate-overlay') as HTMLElement;
const dismissRotateBtn = document.getElementById('dismiss-rotate-btn') as HTMLButtonElement;

const disconnectOverlay = document.getElementById('disconnect-overlay') as HTMLElement;
const disconnectTitle = document.getElementById('disconnect-title') as HTMLElement;
const disconnectReason = document.getElementById('disconnect-reason') as HTMLElement;
const disconnectMenuBtn = document.getElementById('disconnect-menu-btn') as HTMLButtonElement;
const reconnectButton = document.getElementById('reconnect-button') as HTMLButtonElement;

const renderer = new BoatWorldRenderer(canvas);
const fartAudio = new FartAudio();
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
const savedCust = (() => {
  try {
    const raw = sessionStorage.getItem('ft_customization');
    return raw ? (JSON.parse(raw) as Partial<PlayerCustomization>) : {};
  } catch {
    return {};
  }
})();

const myCustomization: PlayerCustomization = {
  name:
    savedCust.name ||
    sessionStorage.getItem('ft_nickname') ||
    `Crew-${Math.floor(10 + Math.random() * 89)}`,
  species: savedCust.species || PLAYER_THEMES[0].species,
  color: savedCust.color || PLAYER_COLOR_PALETTE[0],
  accessory: savedCust.accessory || 'none'
};

menuNicknameInput.value = myCustomization.name;
const urlParams = new URLSearchParams(window.location.search);
const debugQueryParam = urlParams.get('debug') === '1' || urlParams.get('debug') === 'true';
const inviteRoomParam = (urlParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
if (inviteRoomParam) {
  menuRoomCodeInput.value = inviteRoomParam;
}

let inRoom = false;
let currentRoomCode = '';
let currentLobbyName = '';
let localPlayerId: number | null = null;
let hostPlayerId = 0;
let predictor: LocalPredictor | null = null;
let latestRaft: RaftState = createInitialRaftState();
let matchPhase: MatchPhase = 'lobby';
let raceResult: RaceResult = null;
let currentMapId: MapId = DEFAULT_MAP_ID;
let currentSkin: BuoySkinId = 'classic';
let lobbySettings: LobbySettings = { livesMax: 3, damageEnabled: true };
let sharedLives = 3;
let maxLives = 3;
let invulnerableMs = 0;
let countdownMs = 0;
let checkpointIndex = 0;
let raceProgress = 0;
let distanceTravelled = 0;
let matchElapsedMs = 0;
let finishTimeMs: number | null = null;
let sectorCount = 1;
let maxPlayers = MAX_PLAYERS;
let serverTickRate = 60;
let pingMs: number | null = null;
let latestPlayers: PlayerNetState[] = [];
let pendingTransferTarget: { id: number; name: string } | null = null;
let openActionMenuForId: number | null = null;
let rotateDismissed = false;
let toastTimer: number | null = null;
let reconnectTimer: number | null = null;
const roomChat = new RoomChat(text => netClient.sendChat(text), clearAllInputs);

function saveCustomization(): void {
  sessionStorage.setItem('ft_nickname', myCustomization.name);
  sessionStorage.setItem('ft_customization', JSON.stringify(myCustomization));
  updateMenuAvatarPreview();
}

function updateMenuAvatarPreview(): void {
  const theme = PLAYER_THEMES.find((t) => t.species === myCustomization.species) ?? PLAYER_THEMES[0];
  menuAvatarBadge.textContent = `${theme.label}${myCustomization.accessory !== 'none' ? ` • ${myCustomization.accessory}` : ''}`;
  menuAvatarBadge.style.borderColor = myCustomization.color;
  menuAvatarBadge.style.color = myCustomization.color;
}
updateMenuAvatarPreview();

function showToast(message: string): void {
  toastBanner.textContent = message;
  toastBanner.hidden = false;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastBanner.hidden = true;
  }, 3200);
}

const pressedKeys = new Set<string>();

function isTypingInField(): boolean {
  const active = document.activeElement;
  return (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement
  );
}

function isBlockingOverlayVisible(): boolean {
  return (
    !menuScreen.hidden ||
    !lobbyScreen.hidden ||
    !postgameScreen.hidden ||
    !customizeModal.hidden ||
    !confirmHostModal.hidden ||
    !howtoModal.hidden ||
    !settingsModal.hidden ||
    !qrOverlay.hidden ||
    !rotateOverlay.hidden ||
    !disconnectOverlay.hidden ||
    roomChat.isOpen()
  );
}

function readInputState(raftAngle: number): InputState {
  if (isTypingInField() || isBlockingOverlayVisible() || matchPhase !== 'racing' || latestRaft.falling) {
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
  const worldZ = -screenX * sinCam + worldYFromScreen(screenY, cosCam);
  const local = worldToRaftLocal(worldX, worldZ, raftAngle);

  return {
    moveX: local.x,
    moveZ: local.z,
    fart: kbFart || touch.fart
  };
}

function worldYFromScreen(screenY: number, cosCam: number): number {
  return screenY * cosCam;
}

function clearAllInputs(): void {
  pressedKeys.clear();
  touchControls.reset();
}

window.addEventListener('keydown', (event) => {
  if (isTypingInField() || roomChat.isOpen()) return;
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

// Lock down mobile pinch-zoom, double-tap zoom, and context menus outside text fields
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());
document.addEventListener('gestureend', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => {
  if (!isTypingInField()) e.preventDefault();
});

// PWA Service Worker registration (skip inside native Capacitor WebView shell)
if (!isNativeAppShell() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

// PWA Install prompt + Fullscreen & Landscape orientation lock helpers
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e as BeforeInstallPromptEvent;
  installAppBtn.hidden = false;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  installAppBtn.hidden = true;
  showToast('Fart Together installed!');
});

installAppBtn.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  await deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installAppBtn.hidden = true;
});

function isStandaloneMode(): boolean {
  return (
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as { standalone?: boolean }).standalone) ||
    isNativeAppShell()
  );
}

function updateFullscreenButtons(): void {
  const canFullscreen =
    Boolean(document.fullscreenEnabled) &&
    typeof document.documentElement.requestFullscreen === 'function' &&
    !isNativeAppShell();
  const isFs = Boolean(document.fullscreenElement);
  fullscreenMenuBtn.hidden = !canFullscreen || isStandaloneMode();
  fullscreenRaceBtn.hidden = !canFullscreen || isStandaloneMode();
  fullscreenMenuBtn.textContent = isFs ? 'Exit Full' : 'Fullscreen';
  fullscreenRaceBtn.textContent = isFs ? 'Exit' : 'Full';
}

async function toggleFullscreenLandscape(): Promise<void> {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      const orient = screen.orientation as { lock?: (o: string) => Promise<void> } | undefined;
      if (orient?.lock) {
        await orient.lock('landscape').catch(() => undefined);
      }
    } else {
      await document.exitFullscreen();
    }
  } catch {
    // Graceful no-op when gesture/browser blocks fullscreen
  } finally {
    updateFullscreenButtons();
  }
}

fullscreenMenuBtn.addEventListener('click', () => void toggleFullscreenLandscape());
fullscreenRaceBtn.addEventListener('click', () => void toggleFullscreenLandscape());
document.addEventListener('fullscreenchange', updateFullscreenButtons);
updateFullscreenButtons();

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

// Customize Modal Logic
function openCustomizeModal(): void {
  custNameInput.value = myCustomization.name;
  renderCustomizeChips();
  customizeModal.hidden = false;
}

function renderCustomizeChips(): void {
  custSpeciesGrid.innerHTML = '';
  for (const theme of PLAYER_THEMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pick-chip${myCustomization.species === theme.species ? ' selected' : ''}`;
    btn.textContent = theme.label;
    btn.addEventListener('click', () => {
      myCustomization.species = theme.species;
      saveCustomization();
      renderCustomizeChips();
      if (inRoom) netClient.sendCustomize({ species: theme.species });
    });
    custSpeciesGrid.appendChild(btn);
  }

  custColorGrid.innerHTML = '';
  for (const hex of PLAYER_COLOR_PALETTE) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `color-swatch-btn${myCustomization.color === hex ? ' selected' : ''}`;
    btn.style.background = hex;
    btn.title = hex;
    btn.addEventListener('click', () => {
      myCustomization.color = hex;
      saveCustomization();
      renderCustomizeChips();
      if (inRoom) netClient.sendCustomize({ color: hex });
    });
    custColorGrid.appendChild(btn);
  }

  custAccGrid.innerHTML = '';
  for (const acc of ACCESSORY_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pick-chip${myCustomization.accessory === acc.id ? ' selected' : ''}`;
    btn.textContent = acc.label;
    btn.addEventListener('click', () => {
      myCustomization.accessory = acc.id;
      saveCustomization();
      renderCustomizeChips();
      if (inRoom) netClient.sendCustomize({ accessory: acc.id });
    });
    custAccGrid.appendChild(btn);
  }
}

custNameInput.addEventListener('input', () => {
  const cleaned = custNameInput.value.trim().slice(0, 16);
  if (cleaned) {
    myCustomization.name = cleaned;
    menuNicknameInput.value = cleaned;
    saveCustomization();
    if (inRoom) netClient.sendCustomize({ name: cleaned });
  }
});

menuNicknameInput.addEventListener('input', () => {
  const cleaned = menuNicknameInput.value.trim().slice(0, 16);
  if (cleaned) {
    myCustomization.name = cleaned;
    saveCustomization();
  }
});

menuCustomizeBtn.addEventListener('click', openCustomizeModal);
lobbyCustomizeBtn.addEventListener('click', openCustomizeModal);
closeCustomizeBtn.addEventListener('click', () => {
  customizeModal.hidden = true;
});

// How To Play & Settings Modals
howtoBtn.addEventListener('click', () => {
  howtoModal.hidden = false;
});
closeHowtoBtn.addEventListener('click', () => {
  howtoModal.hidden = true;
});

function syncSettingsModal(): void {
  const cfg = renderer.getCameraConfig();
  settingTouchChk.checked = touchControls.isVisible();
  settingSoundChk.checked = fartAudio.isEnabled();
  settingDebugChk.checked = renderer.isDebugMode();
  camDistInput.value = String(cfg.distance);
  camHeightInput.value = String(cfg.height);
  camFovInput.value = String(cfg.fov);
  camDistVal.textContent = cfg.distance.toFixed(1);
  camHeightVal.textContent = cfg.height.toFixed(1);
  camFovVal.textContent = String(cfg.fov);
}

function setDebugEnabled(enabled: boolean): void {
  renderer.setDebugMode(enabled);
  debugToggleBtn.classList.toggle('active', enabled);
  debugPanel.hidden = !enabled;
  settingDebugChk.checked = enabled;
  for (const node of hudDebugNodes) {
    node.hidden = !enabled;
  }
}

if (debugQueryParam) {
  setDebugEnabled(true);
}

debugToggleBtn.addEventListener('click', () => {
  setDebugEnabled(!renderer.isDebugMode());
});
settingDebugChk.addEventListener('change', () => {
  setDebugEnabled(settingDebugChk.checked);
});

menuSettingsBtn.addEventListener('click', () => {
  syncSettingsModal();
  settingsModal.hidden = false;
});
settingsRaceBtn.addEventListener('click', () => {
  syncSettingsModal();
  settingsModal.hidden = false;
});
closeSettingsBtn.addEventListener('click', () => {
  settingsModal.hidden = true;
});
settingSoundChk.addEventListener('change', () => { fartAudio.setEnabled(settingSoundChk.checked); });
settingTouchChk.addEventListener('change', () => {
  touchControls.setVisible(settingTouchChk.checked);
  syncControlsHint();
});
resetCameraBtn.addEventListener('click', () => {
  renderer.setCameraConfig({ ...CAMERA_DEFAULTS });
  syncSettingsModal();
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

function syncControlsHint(): void {
  const inActivePlay = inRoom && (matchPhase === 'racing' || matchPhase === 'countdown');
  controlsHint.hidden = !inActivePlay || touchControls.isVisible();
  if (!inActivePlay) {
    touchControls.setVisible(false);
  }
}

// Host Transfer Confirmation Modal
cancelHostBtn.addEventListener('click', () => {
  pendingTransferTarget = null;
  confirmHostModal.hidden = true;
});
confirmHostBtn.addEventListener('click', () => {
  if (pendingTransferTarget && netClient.isOpen()) {
    netClient.sendTransferHost(pendingTransferTarget.id);
  }
  pendingTransferTarget = null;
  confirmHostModal.hidden = true;
});

// Invite QR Modal
let primaryInviteUrl = window.location.origin;

async function openQrModal(): Promise<void> {
  qrOverlay.hidden = false;
  qrRoomCodeEl.textContent = currentRoomCode || '----';
  qrSvgContainer.textContent = 'Generating...';
  qrUrlList.innerHTML = '';

  const roomSuffix = currentRoomCode ? `/?room=${currentRoomCode}` : '/';
  const shareOrigin = getShareOrigin();
  let joinUrl = `${shareOrigin}${roomSuffix}`;
  let urls: string[] = [joinUrl];

  try {
    const res = await fetch(`${getServerHttpOrigin()}/api/join-info`, { cache: 'no-store' });
    if (res.ok) {
      const info = (await res.json()) as {
        publicUrl?: string;
        lanUrls?: string[];
        localUrl?: string;
      };
      const mode = connectionModeForOrigin(getServerHttpOrigin());
      if (mode === 'lan') {
        const lanOrigins = (info.lanUrls ?? [])
          .map((address) => normalizeServerOrigin(address, 'lan'))
          .filter((address): address is string => address !== null);
        if (lanOrigins.length) {
          urls = lanOrigins.map((u) => `${u}${roomSuffix}`);
          joinUrl = urls[0];
        }
        // Never send a LAN room code to the online server: rooms are independent.
      } else {
        const publicOrigin = normalizeServerOrigin(info.publicUrl ?? '', 'online');
        if (publicOrigin) {
          joinUrl = `${publicOrigin}${roomSuffix}`;
          urls = [joinUrl];
        }
      }
    }
  } catch {
    // Fallback to client shareOrigin
  }

  primaryInviteUrl = joinUrl;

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

copyInviteBtn.addEventListener('click', async () => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(primaryInviteUrl);
      showToast('Invite link copied!');
      return;
    }
  } catch {
    // Fall through to manual copy message
  }
  showToast(primaryInviteUrl);
});

lobbyInviteBtn.addEventListener('click', () => void openQrModal());
openQrRaceBtn.addEventListener('click', () => void openQrModal());
closeQrBtn.addEventListener('click', () => {
  qrOverlay.hidden = true;
});

// Active Lobbies List Rendering
function renderActiveLobbies(lobbies: LobbySummary[]): void {
  activeLobbiesList.innerHTML = '';
  if (lobbies.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'lobby-row-meta';
    empty.textContent = 'No active lobbies yet. Create one to start!';
    activeLobbiesList.appendChild(empty);
    return;
  }

  for (const lobby of lobbies) {
    const card = document.createElement('div');
    card.className = 'lobby-row-card';

    const info = document.createElement('div');
    info.className = 'lobby-row-info';
    const title = document.createElement('span');
    title.className = 'lobby-row-title';
    title.textContent = `${lobby.name} (${lobby.code})`;
    const meta = document.createElement('span');
    meta.className = 'lobby-row-meta';
    meta.textContent = `Host: ${lobby.hostName} • ${lobby.playerCount}/${lobby.maxPlayers} • ${lobby.phase.toUpperCase()} • ${getMapById(lobby.mapId).name}`;
    info.append(title, meta);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cartoon-btn btn-blue';
    btn.textContent = lobby.phase === 'racing' ? 'Watch' : 'Join';
    btn.addEventListener('click', () => {
      syncCustNameFromMenu();
      menuError.hidden = true;
      netClient.joinLobby(lobby.code, sessionId, myCustomization);
    });

    card.append(info, btn);
    activeLobbiesList.appendChild(card);
  }
}

function syncCustNameFromMenu(): void {
  const val = menuNicknameInput.value.trim().slice(0, 16);
  if (val) {
    myCustomization.name = val;
    saveCustomization();
  }
}

// Lobby Roster & Skin UI
let lastLobbyRenderKey = '';

function renderLobbyUI(): void {
  const isHost = localPlayerId !== null && localPlayerId === hostPlayerId;
  const me = latestPlayers.find((p) => p.id === localPlayerId);
  const connectedParticipants = latestPlayers.filter((p) => p.connected && !p.spectating);
  const allReady =
    connectedParticipants.length >= 2 && connectedParticipants.every((p) => p.ready);

  const activeMap = getMapById(currentMapId);
  mapSelector.value = currentMapId;
  mapSelector.disabled = !isHost;
  mapDifficulty.textContent = `${activeMap.difficulty} • ${activeMap.targetTime}`;
  mapDescription.textContent = activeMap.summary;
  lobbyTitle.textContent = currentLobbyName;
  lobbyCodeBadge.textContent = currentRoomCode;
  lobbyCountBadge.textContent = `${connectedParticipants.length} / ${maxPlayers} Players`;
  lobbyPingBadge.textContent = `Connected • ${pingMs ?? '--'} ms`;

  skinHostHint.textContent = isHost ? '(Host)' : '(Host selects)';
  hostSettingsBox.style.opacity = isHost ? '1' : '0.7';
  settingDamageChk.disabled = true;
  settingLivesSel.disabled = !isHost;
  settingDamageChk.checked = true;
  settingLivesSel.value = String(lobbySettings.livesMax);

  if (me) {
    readyBtn.hidden = me.spectating;
    readyBtn.textContent = me.ready ? 'Unready' : 'Ready Up!';
    readyBtn.className = `cartoon-btn ${me.ready ? 'btn-slate' : 'btn-amber'} btn-lg`;
  }

  startGameBtn.hidden = !isHost;
  startGameBtn.disabled = !allReady;

  if (connectedParticipants.length < 2) {
    lobbyStatusText.textContent = `Need at least 2 connected players to start ${activeMap.name}.`;
  } else if (!allReady) {
    const waiting = connectedParticipants.filter((p) => !p.ready).length;
    lobbyStatusText.textContent = `Waiting for ${waiting} ${waiting === 1 ? 'player' : 'players'} to ready up...`;
  } else {
    lobbyStatusText.textContent = isHost
      ? 'Everyone is ready! Tap Start Game to launch!'
      : 'Everyone is ready! Waiting for host to start...';
  }

  const renderKey = JSON.stringify({
    hostPlayerId,
    localPlayerId,
    currentSkin,
    openActionMenuForId,
    players: latestPlayers.map((p) => [
      p.id,
      p.name,
      p.species,
      p.color,
      p.accessory,
      p.ready,
      p.connected,
      p.spectating,
      p.pingMs
    ])
  });
  if (renderKey === lastLobbyRenderKey) return;
  lastLobbyRenderKey = renderKey;

  // Skin selector with vibrant swatch dots
  skinSelector.innerHTML = '';
  for (const skin of BUOY_SKINS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-chip${currentSkin === skin.id ? ' selected' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'skin-dot';
    dot.style.background = `linear-gradient(135deg, ${skin.baseColor} 55%, ${skin.accentColor} 55%)`;
    const txt = document.createElement('span');
    txt.textContent = skin.name;
    btn.append(dot, txt);
    btn.disabled = !isHost;
    btn.addEventListener('click', () => {
      if (isHost) netClient.sendSelectSkin(skin.id);
    });
    skinSelector.appendChild(btn);
  }

  // Player roster
  lobbyRosterList.innerHTML = '';
  for (const p of latestPlayers) {
    const row = document.createElement('div');
    row.className = 'roster-item';

    const left = document.createElement('div');
    left.className = 'roster-left';

    const swatch = document.createElement('span');
    swatch.className = 'player-swatch';
    swatch.style.background = p.color;

    const nameCol = document.createElement('div');
    nameCol.className = 'roster-name-col';

    const nameEl = document.createElement('span');
    nameEl.className = 'roster-name';
    const crown = p.id === hostPlayerId ? '👑 ' : '';
    const you = p.id === localPlayerId ? ' (You)' : '';
    nameEl.textContent = `${crown}${p.name}${you}`;

    const theme = PLAYER_THEMES.find((t) => t.species === p.species);
    const sub = document.createElement('span');
    sub.className = 'roster-sub';
    const accLabel = p.accessory !== 'none' ? ` • ${p.accessory}` : '';
    const statusLabel = !p.connected ? 'Reconnecting...' : p.spectating ? 'Spectating' : `${p.pingMs} ms`;
    sub.textContent = `${theme?.label ?? p.species}${accLabel} • ${statusLabel}`;

    nameCol.append(nameEl, sub);
    left.append(swatch, nameCol);

    const right = document.createElement('div');
    right.className = 'roster-right';

    const readyBadge = document.createElement('span');
    readyBadge.className = `ready-badge ${p.ready ? 'ready-yes' : 'ready-no'}`;
    readyBadge.textContent = p.spectating ? 'Spec' : p.ready ? 'Ready' : 'Not Ready';
    right.appendChild(readyBadge);

    if (isHost && p.id !== localPlayerId) {
      const wrap = document.createElement('div');
      wrap.className = 'action-menu-wrap';

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'mini-btn';
      menuBtn.textContent = '⋮';
      menuBtn.title = `Actions for ${p.name}`;
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openActionMenuForId = openActionMenuForId === p.id ? null : p.id;
        lastLobbyRenderKey = '';
        renderLobbyUI();
      });

      const dropdown = document.createElement('div');
      dropdown.className = 'action-dropdown';
      dropdown.hidden = openActionMenuForId !== p.id;

      if (p.connected) {
        const makeHostBtn = document.createElement('button');
        makeHostBtn.type = 'button';
        makeHostBtn.className = 'dropdown-item';
        makeHostBtn.textContent = 'Make Host';
        makeHostBtn.addEventListener('click', () => {
          openActionMenuForId = null;
          pendingTransferTarget = { id: p.id, name: p.name };
          confirmHostText.textContent = `Transfer party host privileges to ${p.name}?`;
          confirmHostModal.hidden = false;
        });
        dropdown.appendChild(makeHostBtn);
      }

      const kickBtn = document.createElement('button');
      kickBtn.type = 'button';
      kickBtn.className = 'dropdown-item danger';
      kickBtn.textContent = 'Remove';
      kickBtn.addEventListener('click', () => {
        openActionMenuForId = null;
        netClient.sendKickPlayer(p.id);
      });
      dropdown.appendChild(kickBtn);

      wrap.append(menuBtn, dropdown);
      right.appendChild(wrap);
    }

    row.append(left, right);
    lobbyRosterList.appendChild(row);
  }
}

document.addEventListener('click', () => {
  if (openActionMenuForId !== null) {
    openActionMenuForId = null;
    lastLobbyRenderKey = '';
    if (!lobbyScreen.hidden) renderLobbyUI();
  }
});

// Post-game UI
let lastPostgameKey = '';

function renderPostgameUI(): void {
  const isHost = localPlayerId !== null && localPlayerId === hostPlayerId;
  const activeMap = getMapById(currentMapId);

  postgameTitle.textContent =
    raceResult === 'won' ? `${activeMap.name.toUpperCase()} CONQUERED!` : 'WIPEOUT — OUT OF LIVES!';
  postgameSubtitle.textContent =
    raceResult === 'won'
      ? `Your crew made it to the ${activeMap.name} finish gate!`
      : 'The floating ring ran out of shared lives!';
  postgameHostBadge.textContent = isHost ? 'You are Host' : 'Party Results';

  const secs = finishTimeMs !== null ? (finishTimeMs / 1000).toFixed(2) : '--';
  statTime.textContent = `${secs}s`;
  statCp.textContent = `${checkpointIndex} / ${activeMap.checkpoints.length}`;
  statDist.textContent = `${distanceTravelled} m`;
  statLives.textContent = `${sharedLives} / ${maxLives}`;

  postgamePlayAgainBtn.hidden = !isHost;
  postgameLobbyBtn.hidden = !isHost;
  postgameSkinRow.hidden = !isHost;
  postgameWaitNote.hidden = isHost;

  const key = JSON.stringify({
    isHost,
    currentSkin,
    raceResult,
    finishTimeMs,
    players: latestPlayers.map((p) => [p.id, p.totalFartMs, p.collisionCount])
  });
  if (key === lastPostgameKey) return;
  lastPostgameKey = key;

  postgameSkinPills.innerHTML = '';
  for (const skin of BUOY_SKINS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-chip${currentSkin === skin.id ? ' selected' : ''}`;
    btn.textContent = skin.name;
    btn.addEventListener('click', () => {
      if (isHost) netClient.sendSelectSkin(skin.id);
    });
    postgameSkinPills.appendChild(btn);
  }

  postgamePlayersList.innerHTML = '';
  const maxFart = Math.max(1, ...latestPlayers.map((p) => p.totalFartMs));
  const maxCols = Math.max(1, ...latestPlayers.map((p) => p.collisionCount));

  for (const p of latestPlayers.filter((x) => !x.spectating)) {
    const card = document.createElement('div');
    card.className = 'pg-player-card';

    const top = document.createElement('div');
    top.className = 'pg-player-top';
    const title = document.createElement('strong');
    title.style.color = p.color;
    title.textContent = `${p.id === hostPlayerId ? '👑 ' : ''}${p.name}`;

    const badge = document.createElement('span');
    badge.className = 'meta-chip';
    if (p.totalFartMs === maxFart && p.totalFartMs > 0) {
      badge.textContent = 'Turbo Tooter';
    } else if (p.collisionCount === maxCols && p.collisionCount > 0) {
      badge.textContent = 'Wall Magnet';
    } else {
      badge.textContent = 'Steady Grip';
    }
    top.append(title, badge);

    const stats = document.createElement('div');
    stats.className = 'pg-player-stats';
    stats.textContent = `Fart Time: ${(p.totalFartMs / 1000).toFixed(1)}s • Collisions: ${p.collisionCount}`;

    card.append(top, stats);
    postgamePlayersList.appendChild(card);
  }
}

function updateActiveScreenVisibility(): void {
  if (!inRoom) {
    roomChat.leave();
    menuScreen.hidden = false;
    lobbyScreen.hidden = true;
    postgameScreen.hidden = true;
    topChrome.hidden = true;
    countdownOverlay.hidden = true;
    syncControlsHint();
    return;
  }

  menuScreen.hidden = true;

  if (matchPhase === 'lobby') {
    lobbyScreen.hidden = false;
    postgameScreen.hidden = true;
    topChrome.hidden = true;
    countdownOverlay.hidden = true;
    renderLobbyUI();
  } else if (matchPhase === 'countdown' || matchPhase === 'racing') {
    lobbyScreen.hidden = true;
    postgameScreen.hidden = true;
    topChrome.hidden = false;
    countdownOverlay.hidden = matchPhase !== 'countdown';
    if (matchPhase === 'countdown') {
      countdownNumber.textContent = String(Math.max(1, Math.ceil(countdownMs / 1000)));
    }
    // Auto-show touch UI on touch devices when entering race
    if (
      (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) &&
      !touchControls.isVisible()
    ) {
      touchControls.setVisible(true);
    }
    updateRaceHud();
  } else {
    lobbyScreen.hidden = true;
    postgameScreen.hidden = false;
    topChrome.hidden = true;
    countdownOverlay.hidden = true;
    renderPostgameUI();
  }

  syncControlsHint();
}

function updateRaceHud(): void {
  const activeMap = getMapById(currentMapId);
  const isHost = localPlayerId !== null && localPlayerId === hostPlayerId;
  const connectedCount = latestPlayers.filter((p) => p.connected && !p.spectating).length;

  const hearts = '♥'.repeat(Math.max(0, sharedLives)) + '♡'.repeat(Math.max(0, maxLives - sharedLives));
  hudLives.textContent = hearts;
  hudPlayers.textContent = `${connectedCount}/${maxPlayers}`;
  hudTickRate.textContent = `${serverTickRate.toFixed(1)} Hz`;
  hudPing.textContent = pingMs !== null ? `${pingMs} ms` : '-- ms';

  if (predictor && !predictor.isSpectating()) {
    const count = predictor.getSectorCount();
    const deg = Math.round(360 / Math.max(1, count));
    hudColorDot.style.background = predictor.getColor();
    hudZone.textContent = `Arc ${predictor.getSectorIndex() + 1}/${count} (${deg}°)`;
  } else {
    hudColorDot.style.background = '#94a3b8';
    hudZone.textContent = 'Spectator';
  }

  spectatorBanner.hidden = !(predictor && predictor.isSpectating());
  restartBtn.hidden = !isHost;
  lobbyBtn.hidden = !isHost;
  raceBar.hidden = false;
  raceCp.textContent = `CP ${checkpointIndex}/${activeMap.checkpoints.length}`;
  raceProgressFill.style.transform = `scaleX(${Math.max(0, Math.min(1, raceProgress)).toFixed(3)})`;
  racePct.textContent = `${Math.round(raceProgress * 100)}%`;
  raceTimer.textContent = `${(matchElapsedMs / 1000).toFixed(1)}s`;
  mapStatus.hidden = !latestRaft.falling;
}

let damageFlashTimer: number | null = null;
function triggerDamageFeedback(): void {
  damageFlash.classList.add('active');
  livesPill.classList.remove('damage-shake');
  void livesPill.offsetWidth;
  livesPill.classList.add('damage-shake');
  if (damageFlashTimer !== null) window.clearTimeout(damageFlashTimer);
  damageFlashTimer = window.setTimeout(() => {
    damageFlash.classList.remove('active');
  }, 360);
}

const netClient = new NetClient({
  onLobbiesList: (lobbies) => {
    renderActiveLobbies(lobbies);
  },
  onWelcome: (msg) => {
    inRoom = true;
    currentRoomCode = msg.roomCode;
    currentLobbyName = msg.lobbyName;
    sessionStorage.setItem('ft_room_code', currentRoomCode);

    localPlayerId = msg.playerId;
    hostPlayerId = msg.hostPlayerId;
    maxPlayers = msg.maxPlayers;
    serverTickRate = msg.tickRate;
    matchPhase = msg.phase;
    roomChat.join(msg.roomCode, msg.playerId, msg.chatHistory, msg.phase);
    if (currentMapId !== msg.mapId) interpolator.clear();
    currentMapId = msg.mapId;
    currentSkin = msg.buoySkin;
    lobbySettings = msg.settings;
    sharedLives = msg.lives;
    maxLives = msg.maxLives;
    countdownMs = msg.countdownMs;
    checkpointIndex = msg.checkpointIndex;
    raceProgress = msg.raceProgress;
    distanceTravelled = msg.distanceTravelled;
    sectorCount = msg.sectorCount;
    latestRaft = msg.raft;
    latestPlayers = [msg.player];
    predictor = new LocalPredictor(msg.player);
    interpolator.clear();

    menuError.hidden = true;
    lobbyError.hidden = true;
    disconnectOverlay.hidden = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    updateActiveScreenVisibility();
  },
  onSnapshot: (msg) => {
    currentRoomCode = msg.roomCode;
    currentLobbyName = msg.lobbyName;
    hostPlayerId = msg.hostPlayerId;
    serverTickRate = msg.actualTickRate;
    matchPhase = msg.phase;
    roomChat.setPhase(msg.phase);
    raceResult = msg.raceResult;
    if (currentMapId !== msg.mapId) interpolator.clear();
    currentMapId = msg.mapId;
    currentSkin = msg.buoySkin;
    lobbySettings = msg.settings;
    const prevLives = sharedLives;
    sharedLives = msg.lives;
    maxLives = msg.maxLives;
    invulnerableMs = msg.invulnerableMs;
    if (msg.lives < prevLives && (msg.phase === 'racing' || msg.phase === 'gameover')) {
      hudLives.textContent =
        '♥'.repeat(Math.max(0, sharedLives)) + '♡'.repeat(Math.max(0, maxLives - sharedLives));
      triggerDamageFeedback();
    }
    countdownMs = msg.countdownMs;
    checkpointIndex = msg.checkpointIndex;
    raceProgress = msg.raceProgress;
    distanceTravelled = msg.distanceTravelled;
    matchElapsedMs = msg.matchElapsedMs;
    finishTimeMs = msg.finishTimeMs;
    sectorCount = msg.sectorCount;
    latestRaft = msg.raft;
    latestPlayers = msg.players;

    if (localPlayerId !== null && predictor) {
      const ownState = msg.players.find((p) => p.id === localPlayerId);
      if (ownState) {
        predictor.reconcile(ownState);
      }
    }

    interpolator.pushSnapshot(msg.serverTime, msg.raft, msg.players, localPlayerId);
    updateActiveScreenVisibility();
  },
  onRoomChat: msg => roomChat.receive(msg.roomCode, msg.message),
  onNotification: (msg) => {
    showToast(msg.message);
  },
  onLeftLobby: (msg) => {
    inRoom = false;
    currentRoomCode = '';
    sessionStorage.removeItem('ft_room_code');
    localPlayerId = null;
    predictor = null;
    latestPlayers = [];
    interpolator.clear();
    clearAllInputs();
    updateActiveScreenVisibility();
    netClient.requestLobbies();
    if (msg.reason === 'kicked') {
      menuError.textContent = msg.message;
      menuError.hidden = false;
    }
  },
  onPingUpdate: (rtt) => {
    pingMs = rtt;
    if (!lobbyScreen.hidden) {
      lobbyPingBadge.textContent = `Connected • ${rtt} ms`;
    } else if (!topChrome.hidden) {
      hudPing.textContent = `${rtt} ms`;
    }
  },
  onServerError: (code, message) => {
    if (code === 'CHAT_RATE_LIMIT' || (code === 'BAD_MESSAGE' && roomChat.isOpen())) { roomChat.error(message); return; }
    if (!inRoom) {
      menuError.textContent = message;
      menuError.hidden = false;
    } else if (!lobbyScreen.hidden) {
      lobbyError.textContent = message;
      lobbyError.hidden = false;
    } else {
      showToast(message);
    }
    if (code === 'ROOM_NOT_FOUND') {
      sessionStorage.removeItem('ft_room_code');
    }
  },
  onDisconnect: (reason) => {
    roomChat.disconnect();
    clearAllInputs();
    if (!inRoom) {
      menuError.textContent = reason;
      menuError.hidden = false;
      return;
    }

    disconnectTitle.textContent = document.hidden ? 'Paused in Background' : 'Connection Lost';
    disconnectReason.textContent =
      'Lost connection to the game server. Attempting automatic reconnection...';
    disconnectOverlay.hidden = false;
    scheduleAutoReconnect();
  }
});

function scheduleAutoReconnect(): void {
  if (!inRoom || !currentRoomCode || netClient.isOpen()) return;
  if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    if (inRoom && currentRoomCode && !netClient.isOpen()) {
      netClient.joinLobby(currentRoomCode, sessionId, myCustomization);
    }
  }, 1500);
}

// Button handlers
for (const map of GAME_MAPS) {
  const option = document.createElement('option');
  option.value = map.id; option.textContent = `${map.name} — ${map.difficulty}`;
  mapSelector.appendChild(option);
}
mapSelector.addEventListener('change', () => { netClient.sendSelectMap(mapSelector.value as MapId); });
createLobbyBtn.addEventListener('click', () => {
  syncCustNameFromMenu();
  menuError.hidden = true;
  const lobbyName = menuLobbyNameInput.value.trim().slice(0, 24) || undefined;
  netClient.createLobby(lobbyName, sessionId, myCustomization);
});

joinLobbyBtn.addEventListener('click', () => {
  syncCustNameFromMenu();
  menuError.hidden = true;
  const code = menuRoomCodeInput.value.trim().toUpperCase();
  if (!code) {
    menuError.textContent = 'Enter a room code to join.';
    menuError.hidden = false;
    return;
  }
  netClient.joinLobby(code, sessionId, myCustomization);
});

refreshLobbiesBtn.addEventListener('click', () => {
  netClient.requestLobbies();
});

lobbyLeaveBtn.addEventListener('click', () => {
  netClient.leaveLobby();
});

readyBtn.addEventListener('click', () => {
  const me = latestPlayers.find((p) => p.id === localPlayerId);
  if (me) {
    lobbyError.hidden = true;
    netClient.sendReady(!me.ready);
  }
});

startGameBtn.addEventListener('click', () => {
  lobbyError.hidden = true;
  netClient.sendStartMatch();
});

settingDamageChk.addEventListener('change', () => {
  netClient.sendUpdateSettings({ damageEnabled: settingDamageChk.checked });
});

settingLivesSel.addEventListener('change', () => {
  netClient.sendUpdateSettings({ livesMax: Number(settingLivesSel.value) });
});

restartBtn.addEventListener('click', () => {
  netClient.sendRestartMatch();
});

lobbyBtn.addEventListener('click', () => {
  netClient.sendReturnToLobby();
});

postgamePlayAgainBtn.addEventListener('click', () => {
  netClient.sendRestartMatch();
});

postgameLobbyBtn.addEventListener('click', () => {
  netClient.sendReturnToLobby();
});

postgameLeaveBtn.addEventListener('click', () => {
  netClient.leaveLobby();
});

disconnectMenuBtn.addEventListener('click', () => {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  inRoom = false;
  currentRoomCode = '';
  sessionStorage.removeItem('ft_room_code');
  disconnectOverlay.hidden = true;
  updateActiveScreenVisibility();
});

reconnectButton.addEventListener('click', () => {
  if (currentRoomCode) {
    netClient.joinLobby(currentRoomCode, sessionId, myCustomization);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearAllInputs();
    return;
  }
  if (inRoom && currentRoomCode && !netClient.isOpen()) {
    netClient.joinLobby(currentRoomCode, sessionId, myCustomization);
  }
});

window.addEventListener('online', () => {
  if (inRoom && currentRoomCode && !netClient.isOpen()) {
    netClient.joinLobby(currentRoomCode, sessionId, myCustomization);
  }
});

// Choose an independent local or public server before entering a lobby.
const currentServer = getServerHttpOrigin();
const activeConnectionMode = connectionModeForOrigin(currentServer);
let selectedConnectionMode = activeConnectionMode;
const endpoints: Partial<Record<ConnectionMode, string>> = {};
const incomingModes = new URLSearchParams(window.location.hash.slice(1));
for (const mode of ['lan', 'online'] as const) {
  const value = normalizeServerOrigin(incomingModes.get(`ft-${mode}`) ?? '', mode)
    ?? normalizeServerOrigin(localStorage.getItem(`ft_mode_${mode}`) ?? '', mode);
  if (value) endpoints[mode] = value;
}
endpoints[activeConnectionMode] = currentServer;
const publicDefault = normalizeServerOrigin(import.meta.env.VITE_PUBLIC_URL ?? '', 'online');
if (!endpoints.online && publicDefault) endpoints.online = publicDefault;
for (const mode of ['lan', 'online'] as const) {
  if (endpoints[mode]) localStorage.setItem(`ft_mode_${mode}`, endpoints[mode]!);
}
if (incomingModes.has('ft-lan') || incomingModes.has('ft-online')) {
  // A room from the other server cannot be reused: prevent stale auto-rejoin.
  sessionStorage.removeItem('ft_room_code');
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}
function renderConnectionChoice(): void {
  const isLan = selectedConnectionMode === 'lan';
  modeLanBtn.setAttribute('aria-pressed', String(isLan));
  modeOnlineBtn.setAttribute('aria-pressed', String(!isLan));
  connectionCurrent.textContent = `Current: ${activeConnectionMode.toUpperCase()}`;
  connectionInput.value = endpoints[selectedConnectionMode] ?? '';
  connectionInput.placeholder = isLan ? 'http://192.168.1.20:3000' : 'https://your-game.onrender.com';
  connectionHelp.textContent = isLan
    ? 'Same Wi-Fi: start the game server on a host device and enter its LAN address.'
    : 'Different Wi-Fi: everyone uses the same public HTTPS game server and room code.';
  connectionError.hidden = true;
  connectionConnectBtn.textContent = isLan ? 'Open LAN' : 'Open Online';
  syncConnectionChoice();
}
function syncConnectionChoice(): void {
  const target = normalizeServerOrigin(connectionInput.value, selectedConnectionMode);
  const pending = selectedConnectionMode !== activeConnectionMode || target !== currentServer;
  createLobbyBtn.disabled = pending;
  joinLobbyBtn.disabled = pending;
  refreshLobbiesBtn.disabled = pending;
  activeLobbiesList.hidden = pending;
  activeLobbiesHeading.textContent = pending
    ? 'Open selected server to see lobbies'
    : `Active ${activeConnectionMode.toUpperCase()} Lobbies`;
}
connectionInput.addEventListener('input', syncConnectionChoice);
modeLanBtn.addEventListener('click', () => { selectedConnectionMode = 'lan'; renderConnectionChoice(); });
modeOnlineBtn.addEventListener('click', () => { selectedConnectionMode = 'online'; renderConnectionChoice(); });
connectionConnectBtn.addEventListener('click', () => {
  if (inRoom) return;
  const target = normalizeServerOrigin(connectionInput.value, selectedConnectionMode);
  if (!target) {
    connectionError.textContent = selectedConnectionMode === 'lan'
      ? 'Enter a local address such as http://192.168.1.20:3000.'
      : 'Enter your public HTTPS game URL (not a room invite link).';
    connectionError.hidden = false;
    return;
  }
  endpoints[selectedConnectionMode] = target;
  localStorage.setItem(`ft_mode_${selectedConnectionMode}`, target);
  if (target === currentServer) {
    showToast(`Already using ${selectedConnectionMode.toUpperCase()} server`);
    return;
  }
  // Navigation rather than cross-origin WebSocket avoids HTTPS-to-LAN mixed-content blocking.
  // Native shells keep their local app UI and reload with the selected server override.
  sessionStorage.removeItem('ft_room_code');
  netClient.disconnect();
  if (isNativeAppShell()) {
    localStorage.setItem('ft_server_override', target);
    window.location.reload();
  } else {
    window.location.assign(buildModeSwitchUrl(target, endpoints));
  }
});
renderConnectionChoice();

// Initial lobby list fetch & reconnect if session already had a room code
const previousRoom = sessionStorage.getItem('ft_room_code');
if (previousRoom && !inviteRoomParam) {
  currentRoomCode = previousRoom;
  inRoom = true;
  netClient.joinLobby(previousRoom, sessionId, myCustomization);
} else {
  netClient.requestLobbies();
}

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

  if (
    inRoom &&
    predictor &&
    !predictor.isSpectating() &&
    netClient.isOpen() &&
    matchPhase === 'racing'
  ) {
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

  if (predictor && !predictor.isSpectating()) {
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

  // Use immediate local prediction and interpolated remote fart state; no new network traffic.
  fartAudio.update(players, now, inRoom && matchPhase === 'racing' && netClient.isOpen() && !latestRaft.falling);
  const activeRaft = inRoom ? world.raft : latestRaft;
  renderer.render(
    activeRaft,
    players,
    currentMapId,
    currentSkin,
    invulnerableMs,
    checkpointIndex,
    Math.max(1, sectorCount),
    localSectorIndex,
    frameDt
  );

  renderScreenSpaceLabels();
  updateDebugReadout(activeRaft);

  requestAnimationFrame(frame);
}

const labelElements = new Map<
  number,
  { root: HTMLElement; text: HTMLElement; fill: HTMLElement }
>();

function renderScreenSpaceLabels(): void {
  const showLabels = inRoom && (matchPhase === 'countdown' || matchPhase === 'racing');
  screenLabelsLayer.hidden = !showLabels;
  if (!showLabels) {
    return;
  }

  const labels = renderer.getProjectedLabels();
  const viewW = Math.max(1, window.innerWidth);
  const viewH = Math.max(1, window.innerHeight);

  // Clamp & gently separate vertically overlapping labels so nearby teammates stay readable
  const positioned = labels
    .map((l) => ({
      ...l,
      x: Math.max(64, Math.min(viewW - 64, l.screenX)),
      y: Math.max(76, Math.min(viewH - 28, l.screenY))
    }))
    .sort((a, b) => a.y - b.y);

  for (let i = 1; i < positioned.length; i++) {
    for (let j = i - 1; j >= 0; j--) {
      const dx = Math.abs(positioned[i].x - positioned[j].x);
      const dy = positioned[i].y - positioned[j].y;
      if (dx < 96 && dy < 30) {
        positioned[i].y = Math.min(viewH - 24, positioned[j].y + 30);
      }
    }
  }

  const activeIds = new Set<number>();
  for (const item of positioned) {
    activeIds.add(item.id);
    let nodes = labelElements.get(item.id);
    if (!nodes) {
      const root = document.createElement('div');
      root.className = 'player-screen-label';
      const text = document.createElement('span');
      text.className = 'player-label-text';
      const bar = document.createElement('div');
      bar.className = 'player-label-gas';
      const fill = document.createElement('div');
      fill.className = 'player-label-gas-fill';
      bar.appendChild(fill);
      root.append(text, bar);
      screenLabelsLayer.appendChild(root);
      nodes = { root, text, fill };
      labelElements.set(item.id, nodes);
    }

    nodes.root.classList.toggle('player-label-local', item.isLocal);
    nodes.root.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    nodes.text.textContent = item.connected
      ? item.isLocal
        ? `★ ${item.name}`
        : item.name
      : `${item.name} (Away)`;
    nodes.text.style.color = item.connected ? item.color : '#94a3b8';

    const ratio = Math.max(0, Math.min(1, item.gas / PLAYER_PHYSICS.maxGas));
    nodes.fill.style.transform = `scaleX(${ratio.toFixed(3)})`;
    nodes.fill.style.background =
      ratio > 0.35 ? '#84cc16' : ratio > 0.15 ? '#fbbf24' : '#fb7185';
  }

  for (const [id, nodes] of labelElements.entries()) {
    if (!activeIds.has(id)) {
      nodes.root.remove();
      labelElements.delete(id);
    }
  }
}

function updateDebugReadout(raft: RaftState): void {
  const showDebugPanel =
    renderer.isDebugMode() && inRoom && (matchPhase === 'countdown' || matchPhase === 'racing');
  debugPanel.hidden = !showDebugPanel;
  if (!showDebugPanel) return;
  const metrics = renderer.measureBuoyScreenMetrics(raft);
  const report = renderer.getDebugReport();
  const status = report
    ? report.valid
      ? `VALID`
      : `ERRORS:${report.issues.length}`
    : '...';
  const fpsStr = hudFps.textContent || '--';
  debugPanel.textContent = `${status} | Buoy ${metrics.buoyWidthPct}% • Crew ${metrics.groupWidthPct}% (Y:${metrics.buoyCenterYPct}%) | ${fpsStr}fps | (${raft.x.toFixed(1)}, ${raft.y.toFixed(1)}, ${raft.z.toFixed(1)})`;
}

// Diagnostic API for automated viewport/framing verification
(window as unknown as { __FT_DEBUG__?: unknown }).__FT_DEBUG__ = {
  setDebug: (v: boolean) => setDebugEnabled(v),
  getMetrics: () => renderer.measureBuoyScreenMetrics(latestRaft),
  getReport: () => renderer.getDebugReport(),
  getLabels: () => renderer.getProjectedLabels()
};

updateActiveScreenVisibility();
requestAnimationFrame(frame);
