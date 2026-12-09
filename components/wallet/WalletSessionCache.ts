'use client';

type StoredPage<T> = { userId: string; data: T };

export function readWalletPageCacheEntry<T>(key: string): StoredPage<T> | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const cached = JSON.parse(raw) as StoredPage<T>;
    if (typeof cached.userId !== 'string' || !cached.userId) return null;
    return cached;
  } catch {
    return null;
  }
}

export function readWalletPageCache<T>(key: string, userId: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const cached = JSON.parse(raw) as StoredPage<T>;
    return cached.userId === userId ? cached.data : null;
  } catch {
    return null;
  }
}

export function writeWalletPageCache<T>(key: string, userId: string, data: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ userId, data } satisfies StoredPage<T>));
  } catch {
    // Keep the live page usable when sessionStorage is unavailable.
  }
}

export function walletIntroWasShown(page: 'deposit' | 'withdrawal' | 'transactions', userId: string): boolean {
  try {
    return sessionStorage.getItem(`casino:${page}-intro:v1:${userId}`) === '1';
  } catch {
    return false;
  }
}

export function markWalletIntroShown(page: 'deposit' | 'withdrawal' | 'transactions', userId: string): void {
  try {
    sessionStorage.setItem(`casino:${page}-intro:v1:${userId}`, '1');
  } catch {
    // The intro is cosmetic; storage failure must not block the page.
  }
}

const TRANSACTIONS_STALE_PREFIX='casino:transactions-cache-stale:v1:';

export function markTransactionsCacheStale(userId: string): void {
  try { sessionStorage.setItem(TRANSACTIONS_STALE_PREFIX + userId, '1'); } catch {}
}

export function transactionsCacheIsStale(userId: string): boolean {
  try { return sessionStorage.getItem(TRANSACTIONS_STALE_PREFIX + userId) === '1'; } catch { return false; }
}

export function clearTransactionsCacheStale(userId: string): void {
  try { sessionStorage.removeItem(TRANSACTIONS_STALE_PREFIX + userId); } catch {}
}

export function clearWalletSessionCache(): void {
  try {
    for (const key of ['casino:deposit-page-cache:v1', 'casino:withdrawal-page-cache:v1', 'casino:deposit-page-cache:v2', 'casino:withdrawal-page-cache:v2', 'casino:transactions-page-cache:v1']) {
      sessionStorage.removeItem(key);
    }
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('casino:deposit-intro:v1:') || key.startsWith('casino:withdrawal-intro:v1:') || key.startsWith('casino:transactions-intro:v1:') || key.startsWith(TRANSACTIONS_STALE_PREFIX)) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore unavailable browser storage.
  }
}
