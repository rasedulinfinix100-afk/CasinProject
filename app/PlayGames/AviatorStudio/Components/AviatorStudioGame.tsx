"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAccountState } from "../../../../lib/useAccountState";
import { aviatorStudioRequest, aviatorStudioStream } from "../../../../lib/aviatorStudio";
import "./aviator-studio.css";

type Round = {
  id: string; round_no: number; phase: string; betting_opens_at: string; betting_closes_at: string;
  started_at: string | null; crashed_at: string | null; settled_at?: string | null;
  server_seed_hash: string; min_crash_multiplier: number; max_crash_multiplier: number;
  crash_multiplier: number | null; algorithm_version?: string; proof_status?: string;
};
type Bet = {
  id: string; round_id: string; round_no: number; slot_no: number; client_request_id?: string;
  stake_bdt: number; status: string; auto_cashout_multiplier?: number | null;
  cashout_multiplier?: number | null; payout_bdt?: number | null; created_at: string; settled_at?: string | null;
};
type RoundHistoryItem = {
  round_no: number; crash_multiplier: number; crashed_at: string | null; proof_status?: string;
};
type Slot = { amount: number; autoplay: boolean; autoCashout: boolean; target: number; autoRoundsPlayed: number };
type Modal = "rules" | "limits" | "bets" | "free" | "fairness" | null;
const quickAmounts = [200, 500, 1000, 2000];
const initialSlots: Slot[] = [
  { amount: 150, autoplay: false, autoCashout: false, target: 5, autoRoundsPlayed: 0 },
  { amount: 150, autoplay: false, autoCashout: false, target: 5, autoRoundsPlayed: 0 },
];
const activeStatuses = new Set(["pending_debit", "accepted", "cancel_pending", "settlement_pending"]);
const money = (value: number | null | undefined) =>
  Number(value ?? 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatMultiplier = (value: number | null | undefined) =>
  value == null ? "WAITING" : value.toFixed(2) + "x";
const requestId = () => crypto.randomUUID();

export default function AviatorStudioGame() {
  const account = useAccountState();
  const [slots, setSlots] = useState<Slot[]>(initialSlots);
  const [round, setRound] = useState<Round | null>(null);
  const [config, setConfig] = useState<any>(null);
  const [myBets, setMyBets] = useState<Bet[]>([]);
  const [history, setHistory] = useState<Bet[]>([]);
  const [roundHistory, setRoundHistory] = useState<RoundHistoryItem[]>([]);
  const [betFeedTab, setBetFeedTab] = useState<"all" | "mine" | "top">("all");
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [darkMode, setDarkMode] = useState(true);
  const [animation, setAnimation] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const [autoCashoutSlot, setAutoCashoutSlot] = useState<number | null>(null);
  const [autoCashoutDraft, setAutoCashoutDraft] = useState("5.00");
  const [autoCashoutDraftTouched, setAutoCashoutDraftTouched] = useState(false);
  const [fairness, setFairness] = useState<any>(null);
  const [fairnessLoading, setFairnessLoading] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const autoAttempts = useRef(new Set<string>());
  const requestIds = useRef(new Map<string, string>());

  const refresh = useCallback(async () => {
    const recoveryController = new AbortController();
    const timeout = window.setTimeout(() => recoveryController.abort(), 5000);
    try {
      const result = await aviatorStudioRequest(
        "aviator-studio-player-api",
        { action: "state" },
        recoveryController.signal,
      );
      if (result.error) {
        setError(result.error.message);
        setLoading(false);
        return;
      }
      setError("");
      setRound(result.data?.round ?? null);
      setConfig(result.data?.config ?? null);
      setMyBets(Array.isArray(result.data?.my_bets) ? result.data.my_bets : []);
      setLoading(false);
    } finally {
      window.clearTimeout(timeout);
    }
  }, []);

  const refreshBalance = useCallback(async () => {
    const result = await aviatorStudioRequest("aviator-studio-player-api", { action: "balance" });
    if (!result.error && Number.isFinite(Number(result.data?.balance))) {
      setBalance(Number(result.data.balance));
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    const result = await aviatorStudioRequest("aviator-studio-player-api", { action: "history" });
    if (result.error) setNotice(result.error.message);
    else setHistory(Array.isArray(result.data?.bets) ? result.data.bets : []);
    setHistoryLoading(false);
  }, []);

  const refreshRoundHistory = useCallback(async () => {
    const result = await aviatorStudioRequest("aviator-studio-player-api", { action: "round_history" });
    if (!result.error && Array.isArray(result.data?.rounds)) {
      setRoundHistory(result.data.rounds.filter((item: RoundHistoryItem) =>
        Number.isFinite(Number(item.round_no)) && Number.isFinite(Number(item.crash_multiplier))
      ));
    }
  }, []);

  useEffect(() => {
    if (account.loading) return;
    if (!account.userId) {
      setLoading(false);
      setError("Please sign in to view Aviator Studio.");
      return;
    }

    let active = true;
    let reconnectTimer: number | null = null;
    let watchdogTimer: number | null = null;
    let controller: AbortController | null = null;
    let receivedValidState = false;
    let recoveryInProgress = false;

    const clearWatchdog = () => {
      if (watchdogTimer) window.clearTimeout(watchdogTimer);
      watchdogTimer = null;
    };

    const scheduleReconnect = (delay: number) => {
      if (!active || reconnectTimer) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay);
    };

    const armWatchdog = () => {
      clearWatchdog();
      watchdogTimer = window.setTimeout(() => {
        if (!active || recoveryInProgress) return;
        recoveryInProgress = true;
        setError("Live updates paused. Reconnecting…");
        controller?.abort();
        void refresh().finally(() => {
          recoveryInProgress = false;
          scheduleReconnect(1200);
        });
      }, 3000);
    };

    const applyState = (event: any) => {
      if (!event || typeof event !== "object" || !("round" in event) ||
          !event.config || typeof event.config !== "object") return false;
      setError("");
      setRound(event.round ?? null);
      setConfig(event.config);
      setMyBets(Array.isArray(event.my_bets) ? event.my_bets : []);
      setLoading(false);
      receivedValidState = true;
      armWatchdog();
      return true;
    };

    const connect = async () => {
      if (!active) return;
      const streamController = new AbortController();
      controller = streamController;
      receivedValidState = false;
      recoveryInProgress = false;
      armWatchdog();

      try {
        const response = await aviatorStudioStream(streamController.signal);
        if (!response.body) throw new Error("Aviator Studio live stream is unavailable.");
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (active && !streamController.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let separator = buffer.match(/\r?\n\r?\n/);
          while (separator && separator.index !== undefined) {
            const boundary = separator.index;
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + separator[0].length);
            const dataLines = block.split(/\r?\n/).filter(line => line.startsWith("data:"));
            if (dataLines.length) {
              try {
                const event = JSON.parse(dataLines.map(line => line.slice(5).trimStart()).join("\n"));
                if (event?.error) {
                  setError(String(event.error));
                } else {
                  applyState(event);
                }
              } catch {
                // Ignore malformed SSE frames; the valid-event watchdog handles stalled streams.
              }
            }
            separator = buffer.match(/\r?\n\r?\n/);
          }
        }
      } catch (streamError) {
        if (active && !streamController.signal.aborted) {
          setError(streamError instanceof Error ? streamError.message : "Aviator Studio live connection failed.");
        }
      } finally {
        clearWatchdog();
        if (active && !recoveryInProgress) {
          if (!receivedValidState) {
            void refresh().finally(() => scheduleReconnect(1200));
          } else {
            scheduleReconnect(1200);
          }
        }
      }
    };

    void connect();
    void refreshBalance();
    void refreshRoundHistory();
    const balanceTimer = window.setInterval(() => void refreshBalance(), 15000);
    return () => {
      active = false;
      clearWatchdog();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      controller?.abort();
      window.clearInterval(balanceTimer);
    };
  }, [account.loading, account.userId, refresh, refreshBalance, refreshRoundHistory]);

  useEffect(() => {
    if (round?.phase === "CRASHED" || round?.phase === "SETTLED") {
      void refreshRoundHistory();
    }
  }, [round?.round_no, round?.phase, refreshRoundHistory]);

  useEffect(() => {
    if (modal === "bets") void refreshHistory();
  }, [modal, refreshHistory]);

  useEffect(() => {
    if (round?.phase !== "RUNNING") return;
    const timer = window.setInterval(() => setClockNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [round?.phase, round?.id]);

  // Live state arrives over the authenticated SSE stream; keep the multiplier display locally interpolated.
  const multiplier = useMemo(() => {
    if (!round?.started_at || round.phase !== "RUNNING") return null;
    const elapsed = Math.max(0, clockNow - Date.parse(round.started_at));
    return Math.floor(Math.exp(0.00006 * elapsed) * 100) / 100;
  }, [round, myBets, clockNow]);

  // Reveal the flight trail from the exact server round-start timestamp.
  // The 100ms clock updates are visually interpolated by the CSS transition.
  const flightProgress = useMemo(() => {
    if (!round?.started_at || round.phase !== "RUNNING") return 0;
    const elapsed = Math.max(0, clockNow - Date.parse(round.started_at));
    return Math.min(1, elapsed / 12000);
  }, [round?.id, round?.phase, round?.started_at, clockNow]);

  const available = Boolean(
    account.userId && config?.game_enabled && !config?.maintenance_mode && !config?.emergency_stop
  );
  const updateSlot = (index: number, patch: Partial<Slot>) =>
    setSlots(current => current.map((slot, i) => i === index ? { ...slot, ...patch } : slot));

  const openAutoCashout = (index: number) => {
    setAutoCashoutDraft(slots[index].target.toFixed(2));
    setAutoCashoutDraftTouched(false);
    setAutoCashoutSlot(index);
  };
  const appendAutoCashoutDigit = (digit: string) => {
    if (!autoCashoutDraftTouched) {
      setAutoCashoutDraftTouched(true);
      setAutoCashoutDraft(digit === "." ? "0." : digit);
      return;
    }
    setAutoCashoutDraft(current => {
      if (digit === "." && current.includes(".")) return current;
      const next = current === "0" && digit !== "." ? digit : current + digit;
      const [whole, fraction = ""] = next.split(".");
      return whole.slice(0, 3) + (next.includes(".") ? "." + fraction.slice(0, 2) : "");
    });
  };
  const confirmAutoCashout = () => {
    if (autoCashoutSlot === null) return;
    const target = Number(autoCashoutDraft);
    const maximum = Math.min(999, Number(config?.max_auto_cashout_multiplier ?? 999));
    if (!Number.isFinite(target) || target < 1.01 || target > maximum) {
      setNotice("AUTO CASH OUT MUST BE BETWEEN 1.01x AND " + maximum.toFixed(2) + "x");
      return;
    }
    updateSlot(autoCashoutSlot, { autoCashout: true, target: Math.round(target * 100) / 100 });
    setAutoCashoutSlot(null);
  };
  const changeAmount = (index: number, delta: number) =>
    updateSlot(index, { amount: Math.max(1, Math.min(10000, Math.round((slots[index].amount + delta) * 100) / 100)) });
  const selectAmount = (index: number, amount: number) => updateSlot(index, { amount });
  const betForSlot = (index: number) =>
    round ? myBets.find(bet => bet.round_id === round.id && bet.slot_no === index + 1) ?? null : null;

  const submitBet = useCallback(async (index: number, automatic = false) => {
    if (!round || round.phase !== "BETTING_OPEN" || !available || pendingSlot !== null) return;
    const slotNo = index + 1;
    const existing = myBets.find(bet => bet.round_id === round.id && bet.slot_no === slotNo);
    if (existing && !["pending_debit"].includes(existing.status)) return;
    const key = round.id + ":" + slotNo;
    const id = existing?.client_request_id || requestIds.current.get(key) || requestId();
    requestIds.current.set(key, id);
    setPendingSlot(index);
    setNotice(automatic ? "AUTO BET REQUESTED" : "PLACING BET...");
    const slot = slots[index];
    const result = await aviatorStudioRequest("aviator-studio-player-api", {
      action: "bet",
      round_id: round.id,
      slot_no: slotNo,
      client_request_id: id,
      stake_bdt: existing ? Number(existing.stake_bdt) : slot.amount,
      auto_cashout_multiplier: existing ? existing.auto_cashout_multiplier ?? null : slot.autoCashout ? slot.target : null,
    });
    if (result.error) {
      setNotice(result.error.message);
      if (automatic && /BALANCE|WALLET|DEBIT_REJECTED|INSUFFICIENT/i.test(result.error.message)) {
        updateSlot(index, { autoplay: false });
      }
    } else if (result.data?.bet?.status !== "accepted") {
      // Never show an accepted state unless the API confirms final acceptance.
      setNotice("BET ACCEPTANCE NOT CONFIRMED · CHECK BET STATUS");
    } else {
      requestIds.current.delete(key);
      const acceptedBet = result.data.bet;
      setMyBets(current => [
        {
          ...acceptedBet,
          round_id: acceptedBet.round_id ?? round.id,
          round_no: acceptedBet.round_no ?? round.round_no,
          slot_no: acceptedBet.slot_no ?? slotNo,
          stake_bdt: Number(acceptedBet.stake_bdt ?? slot.amount),
          created_at: acceptedBet.created_at ?? new Date().toISOString(),
        } as Bet,
        ...current.filter(item => !(item.round_id === round.id && item.slot_no === slotNo)),
      ].slice(0, 2));
      setNotice("BET ACCEPTED · " + money(Number(acceptedBet.stake_bdt ?? slot.amount)) + " BDT");
      if (automatic) {
        const played = slot.autoRoundsPlayed + 1;
        const maximum = Math.max(1, Number(config?.max_autoplay_rounds ?? 20));
        setSlots(current => current.map((currentSlot, slotIndex) => slotIndex === index
          ? { ...currentSlot, autoRoundsPlayed: played, autoplay: currentSlot.autoplay && played < maximum }
          : currentSlot));
        if (played >= maximum) setNotice("AUTO BET STOPPED · MAXIMUM " + maximum + " ROUNDS REACHED");
      }
    }
    // The API response is authoritative: it only returns success after the debit
    // is confirmed and the bet row is finalized. Do not keep the button blocked
    // while secondary state/balance refresh requests finish.
    setPendingSlot(null);
    void Promise.all([refresh(), refreshBalance()]);
  }, [round, available, pendingSlot, myBets, slots, config, refresh, refreshBalance]);

  const cancelBet = useCallback(async (bet: Bet, index: number) => {
    if (pendingSlot !== null) return;
    setPendingSlot(index);
    setNotice("CANCELLATION REQUESTED...");
    const result = await aviatorStudioRequest("aviator-studio-player-api", { action: "cancel", bet_id: bet.id });
    setNotice(result.error ? result.error.message : "BET REFUNDED · " + money(bet.stake_bdt) + " BDT");
    await Promise.all([refresh(), refreshBalance()]);
    setPendingSlot(null);
  }, [pendingSlot, refresh, refreshBalance]);

  const cashoutBet = useCallback(async (bet: Bet, index: number) => {
    if (pendingSlot !== null) return;
    setPendingSlot(index);
    setNotice("CASH OUT REQUESTED...");
    const result = await aviatorStudioRequest("aviator-studio-player-api", { action: "cashout", bet_id: bet.id });
    if (result.error) setNotice(result.error.message);
    else setNotice("CASHED OUT · " + money(Number(result.data?.bet?.payout_bdt ?? bet.payout_bdt)) + " BDT");
    await Promise.all([refresh(), refreshBalance()]);
    setPendingSlot(null);
  }, [pendingSlot, refresh, refreshBalance]);

  useEffect(() => {
    if (!round || round.phase !== "BETTING_OPEN" || !available || pendingSlot !== null) return;
    const nextIndex = slots.findIndex((slot, index) => {
      const key = round.id + ":" + (index + 1);
      const existing = myBets.find(bet => bet.round_id === round.id && bet.slot_no === index + 1);
      return slot.autoplay && !existing && !autoAttempts.current.has(key);
    });
    if (nextIndex < 0) return;
    autoAttempts.current.add(round.id + ":" + (nextIndex + 1));
    void submitBet(nextIndex, true);
  }, [round?.id, round?.phase, available, slots, myBets, pendingSlot, submitBet]);

  const openModal = (value: Modal) => {
    setModal(value);
    setMenu(false);
  };

  const verifyFairness = async (roundNo: number) => {
    setFairnessLoading(true);
    setFairness(null);
    setModal("fairness");
    const result = await aviatorStudioRequest("aviator-studio-fairness", { round_no: roundNo });
    if (result.error) setFairness({ error: result.error.message });
    else setFairness(result.data);
    setFairnessLoading(false);
  };

  const actionForSlot = (index: number) => {
    const bet = betForSlot(index);
    if (!bet) return "BET";
    if (bet.status === "pending_debit") return "RETRY BET";
    if (bet.status === "cancel_pending") return "RETRY REFUND";
    if (bet.status === "settlement_pending") return "RETRY CREDIT";
    if (bet.status === "accepted" && round?.phase === "BETTING_OPEN") return "CANCEL";
    if (bet.status === "accepted" && round?.phase === "RUNNING") return "CASH OUT";
    if (["cashed_out", "lost", "refunded"].includes(bet.status)) return "ROUND COMPLETE";
    return "WAIT";
  };

  const handleSlotAction = async (index: number) => {
    const bet = betForSlot(index);
    if (!bet) return submitBet(index);
    if (bet.status === "pending_debit") return submitBet(index);
    if (bet.status === "cancel_pending") return cancelBet(bet, index);
    if (bet.status === "settlement_pending") return cashoutBet(bet, index);
    if (bet.status === "accepted" && round?.phase === "BETTING_OPEN") return cancelBet(bet, index);
    if (bet.status === "accepted" && round?.phase === "RUNNING") return cashoutBet(bet, index);
  };

  const buttonDisabled = (index: number) => {
    if (pendingSlot !== null || !available || !round || pendingSlot === index) return true;
    const bet = betForSlot(index);
    if (!bet) return round.phase !== "BETTING_OPEN";
    if (bet.status === "pending_debit" || bet.status === "cancel_pending" || bet.status === "settlement_pending") return false;
    if (bet.status === "accepted") return !["BETTING_OPEN", "RUNNING"].includes(round.phase);
    return true;
  };

  const roundCountdown = round?.phase === "BETTING_OPEN"
    ? Math.max(0, Math.ceil((Date.parse(round.betting_closes_at) - Date.now()) / 1000))
    : round?.phase === "BETTING_LOCKED" && round.started_at
      ? Math.max(0, Math.ceil((Date.parse(round.started_at) - Date.now()) / 1000))
      : null;
  const currentBounds = round
    ? `${Number(round.min_crash_multiplier).toFixed(2)}x – ${Number(round.max_crash_multiplier).toFixed(2)}x`
    : `${Number(config?.min_crash_multiplier ?? 1).toFixed(2)}x – ${Number(config?.max_crash_multiplier ?? 1000).toFixed(2)}x`;

  return <main className={`aviator-studio-page ${darkMode ? "" : "studio-light"}`}>
    <header className="studio-header">
      <div className="studio-logo">Aviator <span>Studio</span></div>
      <div className="studio-balance"><strong>{balance == null ? "—" : money(balance)}</strong> BDT</div>
      <button className="studio-menu-button" onClick={() => setMenu(v => !v)} aria-label="Open game menu">☰</button>
    </header>
    <div className="studio-multiplier-history" aria-label="Recent round results">
      {roundHistory.map(item => (
        <span className="studio-round-history-item" key={item.round_no} title={"Round #" + item.round_no}>
          {item.crash_multiplier.toFixed(2)}x
        </span>
      ))}
    </div>
    <section className={`studio-stage ${round?.phase === "CRASHED" || round?.phase === "SETTLED" ? "studio-stage-result" : ""}`}>
      <div className="studio-stars" />
      {round?.phase === "CRASHED" || round?.phase === "SETTLED" ? (
        <div className="studio-result" role="status" aria-live="polite">
          <span>FLEW AWAY!</span>
          <strong>{formatMultiplier(round.crash_multiplier)}</strong>
        </div>
      ) : multiplier == null ? (
        <div className="studio-waiting-state">
          {animation && <div className="studio-waiting-plane studio-plane-art" aria-hidden="true">
            <img className="studio-plane-body" src="/CasinProject/images/aviator-plane-hq-body.png" alt="" draggable="false" />
            <div className="studio-plane-propeller"><img src="/CasinProject/images/aviator-plane-hq-propeller.png" alt="" draggable="false" /></div>
            <div className="studio-plane-hub"><img src="/CasinProject/images/aviator-plane-hq-propeller.png" alt="" draggable="false" /></div>
          </div>}
          <div className="studio-waiting-caption">WAITING FOR THE NEXT ROUND</div>
          <div className="studio-waiting-track"><i /></div>
          <div className="studio-waiting-brand">
            <img src="/CasinProject/images/aviator/aviator-partner-logo.png" alt="Aviator" draggable="false" />
            <div><span>Original Gambling Brand</span><strong>SINCE 2017</strong></div>
          </div>
        </div>
      ) : <>
        <div className="studio-multiplier">{formatMultiplier(multiplier)}</div>
        <div className="studio-flight-curve" key={round?.id ?? "round"}>
          <svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <clipPath id="studio-flight-fill-clip">
                <rect x="0" y="0" width={600 * flightProgress} height="300" />
              </clipPath>
            </defs>
            <path
              d="M0 298 C145 285 230 230 320 150 S470 35 600 4 L600 300 L0 300Z"
              clipPath="url(#studio-flight-fill-clip)"
            />
            <path
              d="M0 298 C145 285 230 230 320 150 S470 35 600 4"
              pathLength={1}
              style={{ strokeDasharray: "1", strokeDashoffset: String(1 - flightProgress) }}
            />
          </svg>
        </div>
        {animation && <div className="studio-plane studio-plane-art" aria-hidden="true">
          <img className="studio-plane-body" src="/CasinProject/images/aviator-plane-hq-body.png" alt="" draggable="false" />
          <div className="studio-plane-propeller"><img src="/CasinProject/images/aviator-plane-hq-propeller.png" alt="" draggable="false" /></div>
          <div className="studio-plane-hub"><img src="/CasinProject/images/aviator-plane-hq-propeller.png" alt="" draggable="false" /></div>
        </div>}
      </>}
      {(!available || loading) && <div className="studio-disabled-note">
        {loading ? "CONNECTING TO GAME SERVER" : "GAME TEMPORARILY UNAVAILABLE"}
      </div>}
    </section>
    <section className="studio-bet-panels">
      {slots.map((slot, index) => {
        const bet = betForSlot(index);
        const action = actionForSlot(index);
        const isCancel = action.includes("CANCEL") || action.includes("REFUND");
        const isCashout = action.includes("CASH OUT") || action.includes("CREDIT");
        const locked = Boolean(bet && ["accepted", "pending_debit", "cancel_pending", "settlement_pending"].includes(bet.status));
        return <article className="studio-bet-panel" key={index}>
          <div className="studio-bet-top">
            <div className="studio-amount-control">
              <button disabled={locked} onClick={() => changeAmount(index, -1)} aria-label="Decrease bet">−</button>
              <input className="studio-amount-input" type="number" min="1" max="10000" step="0.01" value={slot.amount} disabled={locked} aria-label="Bet amount BDT" onChange={event => updateSlot(index, { amount: Math.max(1, Math.min(10000, Math.round((Number(event.target.value) || 1) * 100) / 100)) })} />
              <button disabled={locked} onClick={() => changeAmount(index, 1)} aria-label="Increase bet">＋</button>
            </div>
            <button
              className={`studio-bet-button ${isCancel ? "cancel" : isCashout ? "cashout" : action === "ROUND COMPLETE" ? "complete" : ""}`}
              disabled={buttonDisabled(index)}
              onClick={() => void handleSlotAction(index)}
            >
              <span>{pendingSlot === index ? "PLEASE WAIT" : action}</span>
              <strong>{bet && isCashout && multiplier !== null ? money(Math.min(Number(bet.stake_bdt) * multiplier, Number(config?.maximum_gross_payout_bdt ?? 1000000))) + " BDT" : bet ? money(bet.stake_bdt) + " BDT" : money(slot.amount) + " BDT"}</strong>
            </button>
          </div>
          <div className="studio-quick-amounts">{quickAmounts.map(amount =>
            <button key={amount} disabled={locked} className={slot.amount === amount ? "selected" : ""}
              onClick={() => selectAmount(index, amount)}>{amount >= 1000 ? amount / 1000 + "K" : amount}</button>
          )}</div>
          <div className="studio-auto-row">
            <button
              disabled={!slot.autoplay && (locked || !available || pendingSlot !== null)}
              className={slot.autoplay ? "active studio-autoplay-stop" : ""}
              onClick={() => updateSlot(index, { autoplay: !slot.autoplay, autoRoundsPlayed: slot.autoplay ? slot.autoRoundsPlayed : 0 })}
            >{slot.autoplay ? "■ Stop" : "◉ Autoplay OFF"}</button>
            <button
              disabled={locked || !available}
              className={slot.autoCashout ? "active" : ""}
              onClick={() => slot.autoCashout ? updateSlot(index, { autoCashout: false }) : openAutoCashout(index)}
            >Auto Cash Out {slot.autoCashout ? slot.target.toFixed(2) + "x" : "OFF"}</button>
          </div>
          {slot.autoplay && <div className="studio-auto-progress">AUTO BET {slot.autoRoundsPlayed} / {Number(config?.max_autoplay_rounds ?? 20)} ROUNDS</div>}
          {bet && <div className="studio-bet-state">
            {bet.status.toUpperCase().replace(/_/g, " ")}
            {bet.status === "cashed_out" && ` · ${formatMultiplier(bet.cashout_multiplier)} · WIN ${money(bet.payout_bdt)} BDT`}
            {bet.status === "lost" && " · LOST"}
            {bet.status === "refunded" && ` · REFUNDED ${money(bet.stake_bdt)} BDT`}
          </div>}
        </article>;
      })}
    </section>
    <nav className="studio-bet-feed-tabs" aria-label="Bet activity">
      <button type="button" className={betFeedTab === "all" ? "active" : ""} aria-pressed={betFeedTab === "all"} onClick={() => setBetFeedTab("all")}>All Bets</button>
      <button type="button" className={betFeedTab === "mine" ? "active" : ""} aria-pressed={betFeedTab === "mine"} onClick={() => setBetFeedTab("mine")}>My Bets</button>
      <button type="button" className={betFeedTab === "top" ? "active" : ""} aria-pressed={betFeedTab === "top"} onClick={() => setBetFeedTab("top")}>Top Wins</button>
    </nav>
    <section className="studio-stats">
      <div><span>MY ACTIVE BETS</span><strong>{myBets.filter(bet => activeStatuses.has(bet.status)).length}</strong></div>
      <div><span>MY ROUND WIN BDT</span><strong>{money(myBets.filter(bet => bet.status === "cashed_out").reduce((sum, bet) => sum + Number(bet.payout_bdt ?? 0), 0))}</strong></div>
    </section>
    {error && <p className="studio-error">{error}</p>}
    {notice && <p className="studio-notice" role="status">{notice}</p>}

    {menu && <div className="studio-menu-backdrop" onClick={() => setMenu(false)}>
      <button type="button" className="studio-menu-dismiss" onClick={() => setMenu(false)} aria-label="Close menu">×</button>
      <div className="studio-menu" role="dialog" aria-label="Game menu" aria-modal="true" onClick={event => event.stopPropagation()}>
        <div className="studio-menu-scroll">
          <div className="studio-menu-profile">
            <div className="studio-menu-avatar" aria-hidden="true">♟</div>
            <strong>{account.gameId ? account.gameId.slice(0, 1) + "****" + account.gameId.slice(-1) : "Player"}</strong>
            <span className="studio-menu-edit" aria-hidden="true">↗</span>
          </div>
          <div className="studio-menu-settings">
            <button type="button" className="studio-menu-row" onClick={() => setSoundEnabled(value => !value)}>
              <span className="studio-menu-icon">♫</span><strong>Sound</strong><i className={soundEnabled ? "is-on" : ""}><b /></i>
            </button>
            <button type="button" className="studio-menu-row" onClick={() => setMusicEnabled(value => !value)}>
              <span className="studio-menu-icon">◖))</span><strong>Music</strong><i className={musicEnabled ? "is-on" : ""}><b /></i>
            </button>
            <button type="button" className="studio-menu-row" onClick={() => setAnimation(value => !value)}>
              <span className="studio-menu-icon">✈</span><strong>Animation</strong><i className={animation ? "is-on" : ""}><b /></i>
            </button>
            <button type="button" className="studio-menu-row" onClick={() => setDarkMode(value => !value)}>
              <span className="studio-menu-icon">☾</span><strong>Dark Mode</strong><i className={darkMode ? "is-on" : ""}><b /></i>
            </button>
          </div>
          <div className="studio-menu-group">
            <button type="button" onClick={() => openModal("free")}><span className="studio-menu-icon">F</span><strong>Free Bets</strong></button>
            <button type="button" onClick={() => openModal("bets")}><span className="studio-menu-icon">◷</span><strong>My Bets</strong></button>
            <button type="button" onClick={() => openModal("rules")}><span className="studio-menu-icon">▤</span><strong>Rules</strong></button>
            <button type="button" onClick={() => openModal("limits")}><span className="studio-menu-icon">ⓘ</span><strong>Limits</strong></button>
          </div>
        </div>
      </div>
    </div>}

    {autoCashoutSlot !== null && <div className="studio-autocashout-backdrop" onClick={() => setAutoCashoutSlot(null)}>
      <section className="studio-autocashout-modal" role="dialog" aria-modal="true" aria-label="Auto Cash Out" onClick={event => event.stopPropagation()}>
        <div className="studio-autocashout-header"><h2>Auto Cash Out</h2><span>Min: 1.01 x - Max: 999 x</span><button type="button" className="studio-autocashout-close" onClick={() => setAutoCashoutSlot(null)} aria-label="Close">×</button></div>
        <div className="studio-autocashout-value">{autoCashoutDraft || "0"}<span>x</span></div>
        <div className="studio-autocashout-keypad">
          {["1","2","3","4","5","6","7","8","9",".","0","⌫"].map(key =>
            <button type="button" key={key} onClick={() => key === "⌫" ? (setAutoCashoutDraftTouched(true), setAutoCashoutDraft(value => value.slice(0,-1) || "0")) : appendAutoCashoutDigit(key)}>{key}</button>
          )}
        </div>
        <div className="studio-autocashout-actions">
          <button type="button" className="reset" onClick={() => { setAutoCashoutDraft("5.00"); setAutoCashoutDraftTouched(true); }}>Reset</button>
          <button type="button" className="confirm" onClick={confirmAutoCashout}>{autoCashoutDraft || "0"} x</button>
        </div>
        
      </section>
    </div>}

    {modal && <div className="studio-modal-backdrop" onClick={() => setModal(null)}>
      <section className={`studio-modal ${modal === "bets" ? "studio-history-modal" : ""}`} onClick={event => event.stopPropagation()}>
        <button className="studio-modal-close" onClick={() => setModal(null)}>×</button>
        <h2>{modal === "rules" ? "Game Rules & Fairness" : modal === "limits" ? "Game Limits" :
          modal === "bets" ? "My Bets History" : modal === "fairness" ? "Provably Fair Verification" : "Free Bets"}</h2>
        {modal === "rules" && <div className="studio-modal-copy">
          <p>All round results and crash multipliers are generated by the server.</p>
          <p>Effective crash range: <strong>{currentBounds}</strong></p>
          <p>Server Seed SHA-256 commitment is published before betting opens. The seed is revealed only after settlement.</p>
          <p>Algorithm: <strong>{round?.algorithm_version ?? "aviator-studio-bounded-v1"}</strong></p>
          <p>Distribution: uniform bounded HMAC-SHA256 with unbiased rejection sampling.</p>
          <p>No house-edge adjustment or RTP target is configured or promised.</p>
          {round && <button className="studio-proof-button" onClick={() => void verifyFairness(round.round_no)}>Verify round #{round.round_no}</button>}
        </div>}
        {modal === "limits" && <div className="studio-modal-copy">
          <p>Minimum bet: <strong>BDT {money(config?.min_bet_bdt ?? 1)}</strong></p>
          <p>Maximum bet: <strong>BDT {money(config?.max_bet_bdt ?? 10000)}</strong></p>
          <p>Maximum gross payout: <strong>BDT {money(config?.maximum_gross_payout_bdt ?? 1000000)}</strong></p>
          <p>Crash range: <strong>{currentBounds}</strong></p>
          <p>Betting duration: <strong>{Number(config?.betting_duration_ms ?? 8000) / 1000}s</strong></p>
        </div>}
        {modal === "bets" && <div className="studio-history-list">
          {historyLoading && <p>Loading your bet history...</p>}
          {!historyLoading && history.length === 0 && <p>No Aviator Studio bets yet.</p>}
          {history.map(bet => <article className="studio-history-row" key={bet.id}>
            <div><strong>ROUND #{bet.round_no} · SLOT {bet.slot_no}</strong><span>{new Date(bet.created_at).toLocaleString()}</span></div>
            <div><span>BET BDT {money(bet.stake_bdt)}</span><b className={bet.status === "cashed_out" ? "won" : bet.status === "lost" ? "lost" : ""}>{bet.status.toUpperCase().replace(/_/g, " ")}</b></div>
            <div><span>{bet.cashout_multiplier ? formatMultiplier(bet.cashout_multiplier) : "—"}</span><strong>{bet.status === "cashed_out" ? "WIN " + money(bet.payout_bdt) : bet.status === "refunded" ? "REFUND " + money(bet.stake_bdt) : "—"} BDT</strong></div>
            {["cashed_out", "lost"].includes(bet.status) && <button className="studio-proof-button" onClick={() => void verifyFairness(bet.round_no)}>VERIFY FAIRNESS</button>}
          </article>)}
        </div>}
        {modal === "fairness" && <div className="studio-modal-copy studio-proof-result">
          {fairnessLoading && <p>Verifying server seed and round result...</p>}
          {!fairnessLoading && fairness?.error && <p className="studio-error">{fairness.error}</p>}
          {!fairnessLoading && fairness?.proof_status === "pending" && <p>Proof will be available after this round is fully settled.</p>}
          {!fairnessLoading && fairness?.proof_status === "verified" && <>
            <p><strong>VERIFICATION PASSED</strong></p>
            <p>Round: {fairness.round_no}</p>
            <p>Crash multiplier: {formatMultiplier(fairness.crash_multiplier)}</p>
            <p>Server seed hash: <code>{fairness.server_seed_hash}</code></p>
            <p>Server seed: <code>{fairness.server_seed}</code></p>
            <p>Client seed: <code>{fairness.client_seed}</code></p>
            <p>Nonce: {fairness.nonce}</p>
            <p>Algorithm: {fairness.algorithm_version}</p>
          </>}
          {!fairnessLoading && fairness?.proof_status === "failed" && <p className="studio-error">PROOF VERIFICATION FAILED</p>}
        </div>}
        {modal === "free" && <div className="studio-modal-copy"><p>Free Bets are not enabled for Aviator Studio.</p></div>}
      </section>
    </div>}
  </main>;
}
