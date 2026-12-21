import { rewardEngineRequest } from './aviatorAdmin';

export type PlayerTier = { name: string; image: string };
type CachedTier = { userId: string; attempted: true; tier: PlayerTier | null };

const CACHE_KEY = 'casino:player-tier-summary:v1';
let cacheGeneration = 0;
const inFlight = new Map<string, Promise<PlayerTier | null>>();

const TIER_ASSETS: Record<string, PlayerTier> = {
  bronze: { name: 'Bronze', image: '/images/level-badges/bronze.png' },
  silver: { name: 'Silver', image: '/images/level-badges/silver.png' },
  gold: { name: 'Gold', image: '/images/level-badges/gold.png' },
  platinum: { name: 'Platinum', image: '/images/level-badges/platinum.png' },
  diamond: { name: 'Diamond', image: '/images/level-badges/diamond.png' },
  obsidian: { name: 'Obsidian', image: '/images/level-badges/obsidian.png' },
  obal: { name: 'Obal', image: '/images/level-badges/obal.png' },
  opal: { name: 'Obal', image: '/images/level-badges/obal.png' },
  plutonium: { name: 'Plutonium', image: '/images/level-badges/plutonium.png' },
};

function readCachedTier(userId: string): CachedTier | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<CachedTier>;
    if (cached.userId !== userId || cached.attempted !== true) return null;
    return {
      userId,
      attempted: true,
      tier: cached.tier && typeof cached.tier.name === 'string' && typeof cached.tier.image === 'string'
        ? cached.tier as PlayerTier
        : null,
    };
  } catch {
    return null;
  }
}

function writeCachedTier(entry: CachedTier) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry)); } catch {
    // In-memory request de-duplication still protects the current page session.
  }
}

export function loadPlayerTierForUser(userId: string): Promise<PlayerTier | null> {
  const cached = readCachedTier(userId);
  if (cached) return Promise.resolve(cached.tier);

  const pending = inFlight.get(userId);
  if (pending) return pending;

  const generation = cacheGeneration;
  // Mark the attempt synchronously so refreshes/remounts never start duplicate requests.
  writeCachedTier({ userId, attempted: true, tier: null });

  const request = (async (): Promise<PlayerTier | null> => {
    let tier: PlayerTier | null = null;
    const result = await rewardEngineRequest({ action: 'player_summary' });
    if (!result.error && result.data) {
      const summary = result.data as {
        current_level?: number | string;
        levels?: Array<{ level_number: number; level_name: string }>;
      };
      const row = (summary.levels ?? []).find(
        (level) => Number(level.level_number) === Number(summary.current_level)
      );
      const name = String(row?.level_name ?? '').trim().toLowerCase();
      tier = TIER_ASSETS[name] ?? null;
    }

    // Ignore a response that belongs to a session which has already logged out/switched users.
    if (generation === cacheGeneration) {
      writeCachedTier({ userId, attempted: true, tier });
    }
    return tier;
  })();

  inFlight.set(userId, request);
  void request.then(
    () => { if (inFlight.get(userId) === request) inFlight.delete(userId); },
    () => { if (inFlight.get(userId) === request) inFlight.delete(userId); }
  );
  return request;
}

export function clearPlayerRewardSummaryCache() {
  cacheGeneration += 1;
  inFlight.clear();
  try { sessionStorage.removeItem(CACHE_KEY); } catch {}
}
