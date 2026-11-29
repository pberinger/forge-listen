import { isIP } from "node:net";

const WINDOW_MS = 60_000;
const MAX_CLIENTS = 4_096;

function clientKey(headers: Headers) {
  // The public reverse proxy must overwrite X-Real-IP.
  const address = headers.get("x-real-ip")?.trim();
  return address && isIP(address) ? address.toLowerCase() : "unknown";
}

export function createRateLimiter(perClientLimit: number, totalLimit: number) {
  const clients = new Map<string, { count: number; expires: number }>();
  let total = 0;
  let totalExpires = 0;

  return (headers: Headers) => {
    const now = Date.now();
    if (now >= totalExpires) {
      total = 0;
      totalExpires = now + WINDOW_MS;
    }
    if (total >= totalLimit) return false;

    // Entries are inserted in expiry order.
    for (const [key, entry] of clients) {
      if (entry.expires > now) break;
      clients.delete(key);
    }

    const key = clientKey(headers);
    const entry = clients.get(key);
    if (entry) {
      if (entry.count >= perClientLimit) return false;
      entry.count += 1;
    } else {
      if (clients.size >= MAX_CLIENTS) return false;
      clients.set(key, { count: 1, expires: now + WINDOW_MS });
    }
    total += 1;
    return true;
  };
}
