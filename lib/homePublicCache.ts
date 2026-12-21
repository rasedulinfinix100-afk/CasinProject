'use client';

type Entry<T> = { value: T; expiresAt: number };
const memory = new Map<string, Entry<unknown>>();
const pending = new Map<string, Promise<unknown>>();
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const PREFIX = 'casino:home-public-cache:';

function readPersistent<T>(key: string): T | undefined {
  try {
    if (typeof window === 'undefined') return undefined;
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { value?: T };
    return parsed && Object.prototype.hasOwnProperty.call(parsed, 'value') ? parsed.value : undefined;
  } catch {
    return undefined;
  }
}

function writePersistent<T>(key: string, value: T) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value }));
    }
  } catch { /* Keep the in-memory cache working if device storage is full or blocked. */ }
}

function announceInvalidation(key: string) {
  memory.delete(key);
  pending.delete(key);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(PREFIX + key);
      window.localStorage.setItem(PREFIX + key + ':invalidated', String(Date.now()));
    }
  } catch { /* Storage may be unavailable; in-memory invalidation still works. */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(PREFIX) && event.key.endsWith(':invalidated')) {
      memory.delete(event.key.slice(PREFIX.length, -':invalidated'.length));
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

  const persistent = readPersistent<T>(key);
  if (typeof navigator !== 'undefined' && !navigator.onLine && persistent !== undefined) {
    memory.set(key, { value: persistent, expiresAt: Date.now() + ttlMs });
    return persistent;
  }

  const inFlight = pending.get(key) as Promise<T> | undefined;
  if (inFlight) return inFlight;

  const request = (async () => {
    try {
      const value = await loader();
      const result = value as unknown as { error?: unknown; data?: unknown } | null;
      if (value !== null && value !== undefined && !result?.error && result?.data !== null && result?.data !== undefined) {
        memory.set(key, { value, expiresAt: Date.now() + ttlMs });
        writePersistent(key, value);
        return value;
      }
      if (persistent !== undefined) {
        memory.set(key, { value: persistent, expiresAt: Date.now() + ttlMs });
        return persistent;
      }
      return value;
    } catch (error) {
      if (persistent !== undefined) {
        memory.set(key, { value: persistent, expiresAt: Date.now() + ttlMs });
        return persistent;
      }
      throw error;
    } finally {
      pending.delete(key);
    }
  })();
  pending.set(key, request);
  return request;
}

export function invalidateHomePublicCache(key: string) {
  announceInvalidation(key);
}
