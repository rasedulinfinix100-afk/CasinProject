'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAccountState } from '../../lib/useAccountState';
import { fetchBetHistory, type BetHistoryGame, type BetHistoryRecord } from '../../lib/betHistory';
import './BetHistoryPage.css';
import {useLanguage} from '../LanguageProvider';

const filters: { key: BetHistoryGame; label: string }[] = [
  { key: 'all', label: 'All Bets' },
  { key: 'aviator', label: 'Aviator' },
  { key: 'aviator_studio', label: 'Aviator Studio' },
  { key: 'jackpot_a', label: 'Jackpot A' },
];
const money = (value: number) => '৳' + Number(value || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = (value: string) => new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const statusLabel = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function BetHistoryPage() {
 const {t}=useLanguage();
  const router = useRouter();
  const account = useAccountState();
  const [game, setGame] = useState<BetHistoryGame>('all');
  const [bets, setBets] = useState<BetHistoryRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);
  const cache = useRef(new Map<BetHistoryGame, { bets: BetHistoryRecord[]; cursor: string | null; hasMore: boolean; loaded: boolean }>());
  const cacheUser = useRef<string | null>(null);

  useEffect(() => {
    if (!account.loading && !account.userId) router.replace('/User/Account/login/');
  }, [account.loading, account.userId, router]);

  const load = useCallback(async (selectedGame: BetHistoryGame, nextCursor: string | null, reset: boolean) => {
    const version = ++requestVersion.current;
    if (reset) { setLoading(true); setLoadingMore(false); setBets([]); setCursor(null); setHasMore(false); setError(''); }
    else setLoadingMore(true);
    try {
      const result = await fetchBetHistory(selectedGame, nextCursor);
      if (version !== requestVersion.current) return;
      const nextBets = reset ? result.bets : [...(cache.current.get(selectedGame)?.bets || []), ...result.bets];
      setBets(nextBets);
      setCursor(result.next_cursor);
      setHasMore(result.has_more);
      cache.current.set(selectedGame, { bets: nextBets, cursor: result.next_cursor, hasMore: result.has_more, loaded: true });
    } catch (e) {
      if (version === requestVersion.current) setError(e instanceof Error ? e.message : 'Bet history could not be loaded.');
    } finally {
      if (version === requestVersion.current) { setLoading(false); setLoadingMore(false); }
    }
  }, []);

  useEffect(() => {
    if (account.loading || !account.userId) return;
    if (cacheUser.current !== account.userId) {
      cache.current.clear();
      cacheUser.current = account.userId;
    }
    const saved = cache.current.get(game);
    if (saved?.loaded) {
      requestVersion.current += 1;
      setBets(saved.bets);
      setCursor(saved.cursor);
      setHasMore(saved.hasMore);
      setError('');
      setLoading(false);
      setLoadingMore(false);
      return;
    }
    void load(game, null, true);
  }, [account.loading, account.userId, game, load]);

  const loadMore = () => {
    if (!loadingMore && !loading && hasMore && cursor) void load(game, cursor, false);
  };

  if (account.loading || !account.userId) {
    return <main className="bet-history-page"><div className="bet-history-loading">Loading…</div></main>;
  }

  return (
    <main className="bet-history-page">
      <header className="bet-history-header">
        <Link href="/User/Account/Profiles/" aria-label="Back to profile" className="bet-history-back">‹</Link>
        <h1>{t("Bet History")}</h1>
        <span className="bet-history-header-spacer" />
      </header>
      <section className="bet-history-content">
        <nav className="bet-history-filters" aria-label="Filter bet history">
          {filters.map(item => (
            <button key={item.key} type="button" className={game === item.key ? 'active' : ''} aria-pressed={game === item.key}
              onClick={() => setGame(item.key)}>{item.label}</button>
          ))}
        </nav>
        <div className="bet-history-summary">
          <strong>{filters.find(item => item.key === game)?.label}</strong>
          <span>{loading ? 'Loading records…' : bets.length + (hasMore ? '+' : '') + ' records'}</span>
        </div>
        {error && <div className="bet-history-error" role="alert">{error}<button type="button" onClick={() => void load(game, null, true)}>Retry</button></div>}
        {loading ? <div className="bet-history-empty">{t("Loading bet history…")}</div> :
          bets.length === 0 && !error ? <div className="bet-history-empty">{t("No bet history found for this game.")}</div> :
          <div className="bet-history-list">
            {bets.map(bet => (
              <article className="bet-history-card" key={bet.game_key + ':' + bet.id}>
                <div className="bet-history-card-top">
                  <div><strong>{bet.game_name}</strong><span>{date(bet.created_at)}</span></div>
                  <span className={'bet-history-status status-' + bet.status}>{statusLabel(bet.status)}</span>
                </div>
                <div className="bet-history-values">
                  <div><small>{t("Bet Amount")}</small><strong>{money(bet.bet_amount_bdt)}</strong></div>
                  <div><small>{bet.game_key === 'jackpot_a' ? 'Prize Result' : 'Multiplier'}</small><strong>{bet.result_label || (bet.multiplier != null ? bet.multiplier.toFixed(2) + 'x' : '—')}</strong></div>
                  <div><small>{t("Payout")}</small><strong className={bet.payout_bdt > 0 ? 'payout-positive' : ''}>{money(bet.payout_bdt)}</strong></div>
                </div>
                <div className="bet-history-meta">
                  {bet.round_no != null && <span>Round #{bet.round_no}</span>}
                  {bet.slot_no != null && <span>Bet Slot {bet.slot_no}</span>}
                </div>
              </article>
            ))}
          </div>}
        {!loading && hasMore && <button className="bet-history-load-more" type="button" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load More'}
        </button>}
        {!loading && !hasMore && bets.length > 0 && <p className="bet-history-end">{t("You have reached the end of your bet history.")}</p>}
      </section>
    </main>
  );
}
