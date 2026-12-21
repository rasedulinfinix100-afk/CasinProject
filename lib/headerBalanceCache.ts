'use client';

const KEY_PREFIX = 'casino:header-balance:v1:';

export function readHeaderBalance(userId: string): number | null {
  try {
    const raw = sessionStorage.getItem(KEY_PREFIX + userId);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

export function writeHeaderBalance(userId: string, balance: number): void {
  if (!Number.isFinite(balance) || balance < 0) return;
  try { sessionStorage.setItem(KEY_PREFIX + userId, String(balance)); } catch {}
}

export function clearHeaderBalance(userId: string): void {
  try { sessionStorage.removeItem(KEY_PREFIX + userId); } catch {}
}
