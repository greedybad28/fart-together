export type ConnectionMode = 'lan' | 'online';

export function normalizeServerOrigin(raw: string, mode: ConnectionMode): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `${mode === 'lan' ? 'http' : 'https'}://${value}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) return null;
    if (mode === 'lan' ? !isLanOrigin(url.origin) : url.protocol !== 'https:' || isLanOrigin(url.origin)) return null;
    return url.origin;
  } catch { return null; }
}

export function isLanOrigin(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '::1' || host === '0.0.0.0' ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
      /^(fc|fd|fe80:)/.test(host) && host.includes(':') ||
      host.endsWith('.local') || (!host.includes('.') && !host.includes(':'));
  } catch { return false; }
}

export function connectionModeForOrigin(origin: string): ConnectionMode {
  return isLanOrigin(origin) ? 'lan' : 'online';
}

// The fragment is never sent to the server. It lets the next origin remember
// both addresses, while party invite links contain only the room code.
export function buildModeSwitchUrl(origin: string, addresses: Partial<Record<ConnectionMode, string>>): string {
  const params = new URLSearchParams();
  for (const mode of ['lan', 'online'] as const) {
    const normalized = normalizeServerOrigin(addresses[mode] ?? '', mode);
    if (normalized) params.set(`ft-${mode}`, normalized);
  }
  return `${origin}/${params.size ? '#' + params.toString() : ''}`;
}
