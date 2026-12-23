import os from 'node:os';

export function getLanIPv4Addresses(): string[] {
  // Hosted sandboxes can deny network-interface enumeration; public URLs and
  // local browser access should still work rather than crashing the join API.
  let interfaces: ReturnType<typeof os.networkInterfaces>;
  try {
    interfaces = os.networkInterfaces();
  } catch {
    return [];
  }
  const addresses: string[] = [];

  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        addresses.push(info.address);
      }
    }
  }

  return Array.from(new Set(addresses));
}
