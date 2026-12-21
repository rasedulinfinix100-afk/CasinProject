import { rewardEngineRequest, wagerBonusRequest } from './aviatorAdmin';

type ApiResult = { data: any; error: { message: string } | null };
type CacheEntry = { userId: string; data: any };
const PREFIX = 'casino:reward-page-summary:v1:';
const memory = new Map<string, ApiResult>();
const pending = new Map<string, Promise<ApiResult>>();

function key(kind: 'level' | 'wager', userId: string) { return PREFIX + kind + ':' + userId; }

function read(kind: 'level' | 'wager', userId: string): ApiResult | null {
  const id = key(kind, userId);
  const local = memory.get(id);
  if (local) return local;
  try {
    const raw = sessionStorage.getItem(id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (parsed.userId !== userId || !parsed.data) return null;
    const result: ApiResult = { data: parsed.data, error: null };
    memory.set(id, result);
    return result;
  } catch { return null; }
}

async function load(kind: 'level' | 'wager', userId: string): Promise<ApiResult> {
  const cached = read(kind, userId);
  if (cached) return cached;
  const id = key(kind, userId);
  const existing = pending.get(id);
  if (existing) return existing;
  const request = (kind === 'level'
    ? rewardEngineRequest({ action: 'player_summary' })
    : wagerBonusRequest({ action: 'player_summary' })
  ).then((result) => {
    if (!result.error && result.data) {
      memory.set(id, result);
      try { sessionStorage.setItem(id, JSON.stringify({ userId, data: result.data })); } catch {}
    }
    return result;
  }).finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}

export const loadRewardLevelSummary = (userId: string) => load('level', userId);
export const loadRewardWagerSummary = (userId: string) => load('wager', userId);

export function invalidateRewardSummaries(userId: string) {
  for (const kind of ['level', 'wager'] as const) {
    const id = key(kind, userId);
    memory.delete(id);
    try { sessionStorage.removeItem(id); } catch {}
  }
}

export function clearRewardPageSummaryCache() {
  memory.clear();
  pending.clear();
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const storageKey = sessionStorage.key(i);
      if (storageKey?.startsWith(PREFIX)) sessionStorage.removeItem(storageKey);
    }
  } catch {}
}
