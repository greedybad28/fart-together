import { WS_PATH } from '../shared/constants.js';
import { isLanOrigin } from '../shared/connectionMode.js';

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function isNativeAppShell(): boolean {
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const proto = window.location.protocol;
  return proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:';
}

export function getServerHttpOrigin(): string {
  if (isNativeAppShell()) {
    const explicit = localStorage.getItem('ft_server_override');
    if (explicit && /^https?:\/\//i.test(explicit)) return stripTrailingSlash(explicit);
  }
  const envServer = import.meta.env.VITE_SERVER_URL;
  if (typeof envServer === 'string' && envServer.trim().length > 0) {
    return stripTrailingSlash(envServer.trim());
  }

  const params = new URLSearchParams(window.location.search);
  const queryServer = params.get('server');
  if (queryServer && /^https?:\/\//i.test(queryServer.trim())) {
    return stripTrailingSlash(queryServer.trim());
  }

  if (isNativeAppShell()) {
    const saved = localStorage.getItem('ft_server_url');
    if (saved && /^https?:\/\//i.test(saved.trim())) {
      return stripTrailingSlash(saved.trim());
    }
    return 'http://localhost:3000';
  }

  return window.location.origin;
}

export function getWebSocketUrl(): string {
  const envWs = import.meta.env.VITE_WS_URL;
  if (typeof envWs === 'string' && envWs.trim().length > 0 && !(isNativeAppShell() && localStorage.getItem('ft_server_override'))) {
    return stripTrailingSlash(envWs.trim());
  }

  const origin = getServerHttpOrigin();
  try {
    const parsed = new URL(origin);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}${WS_PATH}`;
  } catch {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}${WS_PATH}`;
  }
}

export function getShareOrigin(): string {
  const activeOrigin = getServerHttpOrigin();
  if (isLanOrigin(activeOrigin) || (isNativeAppShell() && localStorage.getItem('ft_server_override'))) return activeOrigin;
  const envPublic = import.meta.env.VITE_PUBLIC_URL;
  if (typeof envPublic === 'string' && envPublic.trim().length > 0) {
    return stripTrailingSlash(envPublic.trim());
  }
  return getServerHttpOrigin();
}
