'use client';

type Entry<T> = { value: T; expiresAt: number };
const memory = new Map<string, Entry<unknown>>();
const pending = new Map<string, Promise<unknown>>();
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const PREFIX = 'casino:home-public-cache:';

function announceInvalidation(key: string) {
  memory.delete(key);
  pending.delete(key);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREFIX + key, String(Date.now()));
    }
  } catch { /* Storage may be unavailable; in-memory invalidation still works. */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(PREFIX)) {
      memory.delete(event.key.slice(PREFIX.length));
    }
  });
}

export async function getHomePublicCache<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
): Promise<T> {
  const cached = memory.get(key) as Entry<T> | undefined;
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const inFlight = pending.get(key) as Promise<T> | undefined;
  if (inFlight) return inFlight;

  const request = loader().then((value) => {
    memory.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function invalidateHomePublicCache(key: string) {
  announceInvalidation(key);
}
