// Project 2 Aviator Studio isolated sandbox model.
// Pure in-memory tests only: no Supabase client, Auth, Bridge, Wallet, network, or database writes.

type BetStatus = "accepted" | "cancel_pending" | "refunded" | "settlement_pending" | "cashed_out" | "lost";
type Bet = { id: string; round: number; slot: 1 | 2; stake: number; status: BetStatus; autoCashout: number | null; payout: number; debitConfirmed: boolean; refundAttempts: number; creditAttempts: number };
type Round = { number: number; phase: "BETTING_OPEN" | "RUNNING" | "CRASHED" | "SETTLED"; crashAt: number };

class StudioSandbox {
  rounds = new Map<number, Round>();
  bets = new Map<string, Bet>();
  autoBetSlots = new Set<1 | 2>();
  autoRoundsRemaining = 0;
  bridgeCalls = 0;
  dbWrites = 0;

  openRound(number: number, crashAt = 2.5) {
    this.rounds.set(number, { number, phase: "BETTING_OPEN", crashAt });
  }
  configureAutoBet(slots: (1 | 2)[], rounds: number) {
    this.autoBetSlots = new Set(slots);
    this.autoRoundsRemaining = rounds;
  }
  placeBet(round: number, slot: 1 | 2, stake: number, autoCashout: number | null = null, id = `${round}-${slot}`) {
    const r = this.rounds.get(round);
    if (!r || r.phase !== "BETTING_OPEN") throw new Error("BETTING_CLOSED");
    if ([...this.bets.values()].some(b => b.round === round && b.slot === slot)) throw new Error("DUPLICATE_SLOT_BET");
    if (!Number.isFinite(stake) || stake <= 0) throw new Error("INVALID_STAKE");
    const bet: Bet = { id, round, slot, stake, status: "accepted", autoCashout, payout: 0, debitConfirmed: true, refundAttempts: 0, creditAttempts: 0 };
    this.bets.set(id, bet);
    return bet;
  }
  startRound(round: number) {
    const r = this.rounds.get(round);
    if (!r || r.phase !== "BETTING_OPEN") throw new Error("INVALID_ROUND_PHASE");
    r.phase = "RUNNING";
  }
  runAutoBetForNextRound(round: number, stake: number) {
    if (this.autoRoundsRemaining <= 0) return [];
    const placed = [...this.autoBetSlots].map(slot => this.placeBet(round, slot, stake));
    this.autoRoundsRemaining -= 1;
    return placed;
  }
  autoCashOut(round: number, multiplier: number) {
    const r = this.rounds.get(round);
    if (!r || r.phase !== "RUNNING") return [];
    const claimed: Bet[] = [];
    for (const b of this.bets.values()) {
      if (b.round === round && b.status === "accepted" && b.autoCashout !== null && multiplier >= b.autoCashout && multiplier < r.crashAt) {
        b.status = "settlement_pending";
        b.payout = Math.floor(b.stake * b.autoCashout * 100) / 100;
        claimed.push(b);
      }
    }
    return claimed;
  }
  cancel(round: number, slot: 1 | 2) {
    const r = this.rounds.get(round);
    const b = [...this.bets.values()].find(x => x.round === round && x.slot === slot);
    if (!r || r.phase !== "BETTING_OPEN" || !b || b.status !== "accepted") throw new Error("CANCEL_NOT_ALLOWED");
    b.status = "cancel_pending";
    return b;
  }
  recoverRefund(betId: string, outcome: "pending" | "succeeded") {
    const b = this.bets.get(betId);
    if (!b || b.status !== "cancel_pending") return;
    b.refundAttempts += 1;
    if (outcome === "succeeded") b.status = "refunded";
  }
  crash(round: number) {
    const r = this.rounds.get(round);
    if (!r || r.phase !== "RUNNING") throw new Error("INVALID_ROUND_PHASE");
    r.phase = "CRASHED";
    for (const b of this.bets.values()) {
      if (b.round === round && b.status === "accepted") b.status = "lost";
    }
  }
  recoverWinCredit(betId: string, outcome: "pending" | "succeeded") {
    const b = this.bets.get(betId);
    if (!b || b.status !== "settlement_pending") return;
    b.creditAttempts += 1;
    if (outcome === "succeeded") b.status = "cashed_out";
  }
  settle(round: number) {
    const r = this.rounds.get(round);
    if (!r || r.phase !== "CRASHED") throw new Error("ROUND_NOT_CRASHED");
    const unresolved = [...this.bets.values()].some(b => b.round === round && ["cancel_pending", "settlement_pending"].includes(b.status));
    if (!unresolved) r.phase = "SETTLED";
    return !unresolved;
  }
  assertIsolated() {
    if (this.bridgeCalls !== 0 || this.dbWrites !== 0) throw new Error("SANDBOX_EXTERNAL_SIDE_EFFECT_DETECTED");
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function equal(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
}
function rejects(fn: () => unknown, message: string) {
  let rejected = false;
  try { fn(); } catch { rejected = true; }
  assert(rejected, message);
}

Deno.test("SANDBOX Auto Bet creates one bet per enabled slot and respects round cap", () => {
  const s = new StudioSandbox();
  s.configureAutoBet([1, 2], 2);
  s.openRound(1);
  const first = s.runAutoBetForNextRound(1, 5);
  equal(first.length, 2, "two enabled slots");
  s.openRound(2);
  const second = s.runAutoBetForNextRound(2, 5);
  equal(second.length, 2, "second autoplay round");
  s.openRound(3);
  equal(s.runAutoBetForNextRound(3, 5).length, 0, "round cap stops autoplay");
  rejects(() => s.placeBet(1, 1, 5), "duplicate slot bet rejected");
  s.assertIsolated();
});

Deno.test("SANDBOX Auto Cash Out claims at target before crash and pays capped target value", () => {
  const s = new StudioSandbox();
  s.openRound(1, 2.5);
  s.placeBet(1, 1, 10, 2.0);
  s.placeBet(1, 2, 10, 3.0);
  s.startRound(1);
  equal(s.autoCashOut(1, 1.99).length, 0, "below target");
  const claimed = s.autoCashOut(1, 2.1);
  equal(claimed.length, 1, "only target reached before crash");
  equal(claimed[0].payout, 20, "target multiplier payout");
  s.crash(1);
  equal(s.bets.get("1-1")?.status, "settlement_pending", "win remains pending until credit recovery");
  equal(s.bets.get("1-2")?.status, "lost", "unclaimed bet loses at crash");
  s.assertIsolated();
});

Deno.test("SANDBOX Cancel and refund recovery is idempotent and not falsely finalized", () => {
  const s = new StudioSandbox();
  s.openRound(1);
  const bet = s.placeBet(1, 1, 25);
  s.cancel(1, 1);
  s.recoverRefund(bet.id, "pending");
  equal(bet.status, "cancel_pending", "pending refund remains pending");
  s.recoverRefund(bet.id, "succeeded");
  equal(bet.status, "refunded", "successful refund finalizes");
  s.recoverRefund(bet.id, "succeeded");
  equal(bet.refundAttempts, 2, "no retry after terminal success");
  rejects(() => s.cancel(1, 1), "duplicate cancel rejected");
  s.assertIsolated();
});

Deno.test("SANDBOX crash settles only accepted bets and waits for pending win credit", () => {
  const s = new StudioSandbox();
  s.openRound(1, 1.8);
  s.placeBet(1, 1, 10, 1.5);
  s.placeBet(1, 2, 10, null);
  s.startRound(1);
  s.autoCashOut(1, 1.6);
  s.crash(1);
  equal(s.bets.get("1-1")?.status, "settlement_pending", "cashout claim preserved");
  equal(s.bets.get("1-2")?.status, "lost", "accepted uncashed bet loses");
  equal(s.settle(1), false, "round waits for pending credit");
  s.recoverWinCredit("1-1", "pending");
  equal(s.settle(1), false, "pending credit remains unresolved");
  s.recoverWinCredit("1-1", "succeeded");
  equal(s.bets.get("1-1")?.status, "cashed_out", "successful credit finalizes win");
  equal(s.settle(1), true, "round settles after all operations terminal");
  equal(s.rounds.get(1)?.phase, "SETTLED", "terminal round phase");
  s.assertIsolated();
});

Deno.test("SANDBOX prevents cancel after round starts and cashout after crash", () => {
  const s = new StudioSandbox();
  s.openRound(1);
  s.placeBet(1, 1, 10);
  s.startRound(1);
  rejects(() => s.cancel(1, 1), "cancel after betting closes rejected");
  s.crash(1);
  equal(s.autoCashOut(1, 1.5).length, 0, "cashout after crash rejected");
  s.assertIsolated();
});
