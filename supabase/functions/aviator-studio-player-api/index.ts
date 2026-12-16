
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  db,
  reply,
  corsHeaders,
  authenticatedUser,
  supabaseUrl,
  serviceKey,
  ensureStudioBridgeSession,
  studioBridgeRequest,
  loadStudioPlayerBalance,
} from "../_shared/aviator-studio.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  const user = await authenticatedUser(req);
  if (!user) return reply({ error: "SIGN_IN_REQUIRED" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return reply({ error: "INVALID_JSON" }, 400);
  }

  const action = String(body.action ?? "");

  // PLAYER STREAM: one upstream Engine Stream connection per player connection.
  if (action === "stream") {
    if (!serviceKey) {
      return reply({ error: "STUDIO_ENGINE_UNAVAILABLE" }, 503);
    }

    const upstreamAbort = new AbortController();
    let cancelled = false;

    req.signal.addEventListener("abort", () => {
      cancelled = true;
      upstreamAbort.abort();
    }, { once: true });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encoder = new TextEncoder();

        const send = (value: unknown) => {
          if (!cancelled) {
            try {
              controller.enqueue(
                encoder.encode("data: " + JSON.stringify(value) + "\n\n"),
              );
            } catch {
              cancelled = true;
            }
          }
        };

        try {
          const upstream = await fetch(
            supabaseUrl + "/functions/v1/aviator-studio-engine",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "apikey": serviceKey,
                "Authorization": "Bearer " + serviceKey,
              },
              body: JSON.stringify({ action: "stream" }),
              signal: upstreamAbort.signal,
            },
          );

          if (!upstream.ok || !upstream.body) {
            send({
              error: "STUDIO_ENGINE_STREAM_UNAVAILABLE",
              status: upstream.status,
            });

            if (!cancelled) controller.close();
            return;
          }

          const reader = upstream.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (!cancelled) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            let boundary = buffer.indexOf("\n\n");

            while (boundary >= 0) {
              const frame = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);

              const dataLines = frame
                .split("\n")
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trim());

              if (dataLines.length) {
                try {
                  const engineState = JSON.parse(dataLines.join("\n"));

                  if (engineState?.error) {
                    send(engineState);
                  } else {
                    const roundId = engineState?.round?.id;

                    const { data: myBets, error: betsError } = roundId
                      ? await db
                          .from("aviator_studio_bets")
                          .select(
                            "id,round_id,round_no,slot_no,client_request_id,stake_bdt,status,auto_cashout_multiplier,cashout_multiplier,payout_bdt,created_at,settled_at",
                          )
                          .eq("player_user_id", user.id)
                          .eq("round_id", roundId)
                          .order("created_at", { ascending: false })
                          .limit(2)
                      : { data: [], error: null };

                    if (betsError) {
                      send({
                        error: "STUDIO_PLAYER_STREAM_BETS_UNAVAILABLE",
                      });
                    } else {
                      send({
                        ...engineState,
                        my_bets: myBets ?? [],
                      });
                    }
                  }
                } catch {
                  send({
                    error: "STUDIO_ENGINE_STREAM_INVALID_DATA",
                  });
                }
              }

              boundary = buffer.indexOf("\n\n");
            }
          }

          try {
            await reader.cancel();
          } catch {
            // Upstream already closed.
          }

          if (!cancelled) controller.close();
        } catch (error) {
          if (!cancelled) {
            send({
              error: error instanceof Error
                ? error.message
                : "STUDIO_PLAYER_STREAM_FAILED",
            });
            controller.close();
          }
        }
      },

      cancel() {
        cancelled = true;
        upstreamAbort.abort();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }

  // PLAYER STATE POLL: drive one lease-protected Engine tick before reading authoritative state.
  if (action === "state") {
    const tickResponse = await fetch(supabaseUrl + "/functions/v1/aviator-studio-engine", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": serviceKey,
        "Authorization": "Bearer " + serviceKey,
      },
      body: JSON.stringify({ action: "tick" }),
    });
    const tickResult = await tickResponse.json().catch(() => ({}));
    if (!tickResponse.ok || tickResult?.error) {
      return reply({ error: tickResult?.error || "STUDIO_ENGINE_TICK_UNAVAILABLE" }, 503);
    }

    const { data: round } = await db
      .from("aviator_studio_rounds")
      .select(
        "id,round_no,phase,betting_opens_at,betting_closes_at,started_at,crashed_at,settled_at,server_seed_hash,min_crash_multiplier,max_crash_multiplier,algorithm_version,proof_status",
      )
      .in("phase", [
        "BETTING_OPEN",
        "BETTING_LOCKED",
        "RUNNING",
        "CRASHED",
        "SETTLED",
      ])
      .order("round_no", { ascending: false })
      .limit(1)
      .maybeSingle();

    let publicRound: any = round;

    if (
      round &&
      (round.phase === "CRASHED" || round.phase === "SETTLED")
    ) {
      const { data: terminal } = await db
        .from("aviator_studio_rounds")
        .select("crash_multiplier")
        .eq("id", round.id)
        .single();

      publicRound = {
        ...round,
        crash_multiplier: terminal?.crash_multiplier ?? null,
      };
    }

    const { data: config } = await db
      .from("aviator_studio_config")
      .select(
        "game_enabled,maintenance_mode,emergency_stop,min_bet_bdt,max_bet_bdt,maximum_gross_payout_bdt,min_crash_multiplier,max_crash_multiplier,betting_duration_ms,intermission_duration_ms,max_autoplay_rounds,max_auto_cashout_multiplier",
      )
      .eq("id", 1)
      .single();

    const { data: myBets, error: myBetsError } = round
      ? await db
          .from("aviator_studio_bets")
          .select(
            "id,round_id,round_no,slot_no,client_request_id,stake_bdt,status,auto_cashout_multiplier,cashout_multiplier,payout_bdt,created_at,settled_at",
          )
          .eq("player_user_id", user.id)
          .eq("round_id", round.id)
          .order("created_at", { ascending: false })
          .limit(2)
      : { data: [], error: null };

    if (myBetsError) {
      return reply({ error: "STUDIO_PLAYER_STATE_UNAVAILABLE" }, 503);
    }

    return reply({
      round: publicRound,
      config,
      my_bets: myBets ?? [],
      availability:
        config?.game_enabled &&
        !config?.maintenance_mode &&
        !config?.emergency_stop
          ? "available"
          : "disabled",
    });
  }

  if (action === "balance") {
    try {
      return reply(await loadStudioPlayerBalance(user.token));
    } catch (error) {
      return reply({
        error: error instanceof Error
          ? error.message
          : "STUDIO_BALANCE_UNAVAILABLE",
      }, 503);
    }
  }

  if (action === "round_history") {
    const { data, error } = await db
      .from("aviator_studio_rounds")
      .select("round_no,phase,crash_multiplier,crashed_at,proof_status")
      .in("phase", ["CRASHED", "SETTLED"])
      .not("crash_multiplier", "is", null)
      .order("round_no", { ascending: false })
      .limit(12);

    if (error) {
      return reply({ error: "STUDIO_ROUND_HISTORY_UNAVAILABLE" }, 503);
    }

    return reply({
      rounds: (data ?? []).map((item: any) => ({
        round_no: Number(item.round_no),
        crash_multiplier: Number(item.crash_multiplier),
        crashed_at: item.crashed_at,
        proof_status: item.proof_status,
      })),
    });
  }

  if (action === "history") {
    const { data, error } = await db
      .from("aviator_studio_bets")
      .select(
        "id,round_no,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at,settled_at",
      )
      .eq("player_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return reply({ error: "STUDIO_HISTORY_UNAVAILABLE" }, 503);
    }

    return reply({ bets: data ?? [] });
  }

  // BET
  if (action === "bet") {
    const roundId = String(body.round_id ?? "");
    const slotNo = Number(body.slot_no);
    const requestId = String(body.client_request_id ?? "");
    const stake = Number(body.stake_bdt);
    const autoCashout =
      body.auto_cashout_multiplier == null
        ? null
        : Number(body.auto_cashout_multiplier);

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        roundId,
      ) ||
      ![1, 2].includes(slotNo) ||
      requestId.length < 8 ||
      requestId.length > 128 ||
      !Number.isFinite(stake) ||
      stake <= 0 ||
      Math.round(stake * 100) !== stake * 100 ||
      (autoCashout !== null &&
        (!Number.isFinite(autoCashout) ||
          autoCashout < 1.01 ||
          autoCashout > 1000))
    ) {
      return reply({ error: "INVALID_BET_REQUEST" }, 400);
    }

    if (autoCashout !== null) {
      const { data: autoConfig, error: autoConfigError } = await db
        .from("aviator_studio_config")
        .select("max_auto_cashout_multiplier")
        .eq("id", 1)
        .single();

      if (autoConfigError || !autoConfig) {
        return reply({ error: "STUDIO_CONFIG_UNAVAILABLE" }, 503);
      }

      if (
        autoCashout >
        Number(autoConfig.max_auto_cashout_multiplier ?? 1000)
      ) {
        return reply({ error: "AUTO_CASHOUT_LIMIT_EXCEEDED" }, 400);
      }
    }

    let session: { sessionId: string; sessionToken: string };

    try {
      session = await ensureStudioBridgeSession(user.id, user.token);
    } catch (e) {
      return reply({
        error: e instanceof Error
          ? e.message
          : "STUDIO_SESSION_UNAVAILABLE",
      }, 503);
    }

    const { data: reservation, error: reserveError } = await db.rpc(
      "aviator_studio_reserve_bet",
      {
        p_player_user_id: user.id,
        p_round_id: roundId,
        p_slot_no: slotNo,
        p_client_request_id: requestId,
        p_stake_bdt: stake,
        p_auto_cashout_multiplier: autoCashout,
        p_bridge_session_id: session.sessionId,
      },
    );

    if (reserveError || !reservation?.ok) {
      return reply(
        { error: reservation?.error ?? "BET_RESERVATION_FAILED" },
        reservation?.error === "GAME_NOT_AVAILABLE" ? 423 : 409,
      );
    }

    const bet = reservation.bet;

    if (bet.bridge_session_id !== session.sessionId) {
      return reply({ error: "BET_BRIDGE_SESSION_MISMATCH" }, 409);
    }

    if (bet.status === "accepted") {
      return reply({ bet, replayed: true });
    }

    const idem = "studio-bet-" + bet.id;

    let operation = await studioBridgeRequest(
      session.sessionToken,
      "operation_status",
      { idempotency_key: idem },
    );

    if (!operation.ok && operation.status === 404) {
      operation = await studioBridgeRequest(
        session.sessionToken,
        "bet_debit",
        {
          idempotency_key: idem,
          external_event_id: "aviator-studio-bet:" + bet.id,
          amount: Number(bet.stake_bdt).toFixed(2),
        },
      );
    } else if (
      operation.ok &&
      operation.data?.operation?.status !== "succeeded"
    ) {
      operation = await studioBridgeRequest(
        session.sessionToken,
        "bet_debit",
        {
          idempotency_key: idem,
          external_event_id: "aviator-studio-bet:" + bet.id,
          amount: Number(bet.stake_bdt).toFixed(2),
        },
      );
    }

    if (operation.ok && operation.data?.operation) {
      operation = {
        ...operation,
        data: {
          ...operation.data.operation,
          operation_id: operation.data.operation.id,
        },
      };
    }

    const operationId = operation.data?.operation_id;

    if (operationId) {
      await db
        .from("aviator_studio_bets")
        .update({
          debit_bridge_operation_id: operationId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", bet.id)
        .eq("status", "pending_debit");
    }

    if (!operation.ok || operation.data?.status !== "succeeded") {
      return reply({
        error: "BET_DEBIT_PENDING",
        status: operation.data?.status ?? "unknown",
        bet_id: bet.id,
      }, 202);
    }

    const { data: accepted, error: acceptError } = await db
      .from("aviator_studio_bets")
      .update({
        status: "accepted",
        debit_bridge_operation_id: operationId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", bet.id)
      .eq("status", "pending_debit")
      .select(
        "id,round_id,round_no,slot_no,stake_bdt,status,auto_cashout_multiplier",
      )
      .maybeSingle();

    if (acceptError || !accepted) {
      return reply({ error: "BET_FINALIZE_PENDING", bet_id: bet.id }, 202);
    }

    return reply({ bet: accepted });
  }

  // CANCEL / REFUND
  if (action === "cancel") {
    const betId = String(body.bet_id ?? "");

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        betId,
      )
    ) {
      return reply({ error: "INVALID_BET_ID" }, 400);
    }

    let session: { sessionId: string; sessionToken: string };

    try {
      session = await ensureStudioBridgeSession(user.id, user.token);
    } catch (e) {
      return reply({
        error: e instanceof Error
          ? e.message
          : "STUDIO_SESSION_UNAVAILABLE",
      }, 503);
    }

    const { data: claim, error: claimError } = await db.rpc(
      "aviator_studio_claim_cancel",
      {
        p_player_user_id: user.id,
        p_bet_id: betId,
      },
    );

    if (claimError || !claim?.ok) {
      return reply({
        error: claim?.error ?? "CANCEL_CLAIM_FAILED",
      }, 409);
    }

    const bet = claim.bet;

    if (bet.bridge_session_id !== session.sessionId) {
      return reply({ error: "BET_BRIDGE_SESSION_MISMATCH" }, 409);
    }

    if (bet.status === "refunded") {
      return reply({ bet, replayed: true });
    }

    if (
      bet.status !== "cancel_pending" ||
      !bet.debit_bridge_operation_id
    ) {
      return reply({ error: "CANCEL_STATE_INVALID" }, 409);
    }

    const idem = "studio-refund-" + bet.id;

    let operation = await studioBridgeRequest(
      session.sessionToken,
      "operation_status",
      { idempotency_key: idem },
    );

    if (!operation.ok && operation.status === 404) {
      operation = await studioBridgeRequest(
        session.sessionToken,
        "refund",
        {
          idempotency_key: idem,
          external_event_id: "aviator-studio-refund:" + bet.id,
          amount: Number(bet.stake_bdt).toFixed(2),
          related_operation_id: bet.debit_bridge_operation_id,
        },
      );
    } else if (
      operation.ok &&
      operation.data?.operation?.status !== "succeeded"
    ) {
      operation = await studioBridgeRequest(
        session.sessionToken,
        "refund",
        {
          idempotency_key: idem,
          external_event_id: "aviator-studio-refund:" + bet.id,
          amount: Number(bet.stake_bdt).toFixed(2),
          related_operation_id: bet.debit_bridge_operation_id,
        },
      );
    }

    const op = operation.data?.operation ?? operation.data;
    const operationId = op?.operation_id ?? op?.id;

    if (operationId) {
      await db
        .from("aviator_studio_bets")
        .update({
          refund_bridge_operation_id: operationId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", bet.id)
        .eq("status", "cancel_pending");
    }

    if (!operation.ok || op?.status !== "succeeded") {
      return reply({
        error: "REFUND_PENDING",
        status: op?.status ?? "unknown",
        bet_id: bet.id,
      }, 202);
    }

    const { data: refunded, error: finalizeError } = await db
      .from("aviator_studio_bets")
      .update({
        status: "refunded",
        refund_bridge_operation_id: operationId,
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", bet.id)
      .eq("status", "cancel_pending")
      .select(
        "id,round_id,round_no,slot_no,stake_bdt,status,settled_at",
      )
      .maybeSingle();

    if (finalizeError || !refunded) {
      return reply({ error: "REFUND_FINALIZE_PENDING", bet_id: bet.id }, 202);
    }

    return reply({ bet: refunded });
  }

  // CASHOUT / WIN CREDIT
  if (action === "cashout") {
    const betId = String(body.bet_id ?? "");

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        betId,
      )
    ) {
      return reply({ error: "INVALID_BET_ID" }, 400);
    }

    const { data: ownedBet, error: betLookupError } = await db
      .from("aviator_studio_bets")
      .select(
        "id,player_user_id,bridge_session_id,status,debit_bridge_operation_id,stake_bdt",
      )
      .eq("id", betId)
      .eq("player_user_id", user.id)
      .maybeSingle();

    if (betLookupError || !ownedBet) {
      return reply({ error: "BET_NOT_FOUND" }, 404);
    }

    if (ownedBet.status === "cashed_out") {
      return reply({ bet: ownedBet, replayed: true });
    }

    let session: { sessionId: string; sessionToken: string };

    try {
      session = await ensureStudioBridgeSession(user.id, user.token);
    } catch (e) {
      return reply({
        error: e instanceof Error
          ? e.message
          : "STUDIO_SESSION_UNAVAILABLE",
      }, 503);
    }

    if (session.sessionId !== ownedBet.bridge_session_id) {
      return reply({ error: "BET_BRIDGE_SESSION_MISMATCH" }, 409);
    }

    const { data: claim, error: claimError } = await db.rpc(
      "aviator_studio_claim_cashout",
      {
        p_player_user_id: user.id,
        p_bet_id: betId,
        p_target_multiplier: null,
      },
    );

    if (claimError || !claim?.ok) {
      const code = claim?.error ?? "CASHOUT_CLAIM_FAILED";
      return reply({
        error: code,
        current_multiplier: claim?.current_multiplier,
      }, 409);
    }

    const bet = claim.bet;

    if (bet.status === "cashed_out") {
      return reply({ bet, replayed: true });
    }

    if (
      bet.status !== "settlement_pending" ||
      !bet.debit_bridge_operation_id ||
      !bet.payout_bdt ||
      Number(bet.payout_bdt) <= 0
    ) {
      return reply({ error: "CASHOUT_STATE_INVALID" }, 409);
    }

    const idem = "studio-win-" + bet.id;

    const payload = {
      idempotency_key: idem,
      external_event_id: "aviator-studio-win:" + bet.id,
      amount: Number(bet.payout_bdt).toFixed(2),
      related_operation_id: bet.debit_bridge_operation_id,
    };

    let operation = await studioBridgeRequest(
      session.sessionToken,
      "operation_status",
      { idempotency_key: idem },
    );

    if (!operation.ok && operation.status === 404) {
      operation = await studioBridgeRequest(
        session.sessionToken,
        "settlement_credit",
        payload,
      );
    } else if (
      operation.ok &&
      operation.data?.operation?.status !== "succeeded"
    ) {
      operation = await studioBridgeRequest(
        session.sessionToken,
        "settlement_credit",
        payload,
      );
    }

    const op = operation.data?.operation ?? operation.data;
    const operationId = op?.operation_id ?? op?.id;

    if (operationId) {
      await db
        .from("aviator_studio_bets")
        .update({
          settlement_bridge_operation_id: operationId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", bet.id)
        .eq("status", "settlement_pending");
    }

    if (!operation.ok || op?.status !== "succeeded") {
      return reply({
        error: "WIN_CREDIT_PENDING",
        status: op?.status ?? "unknown",
        bet_id: bet.id,
      }, 202);
    }

    const { data: paid, error: finalizeError } = await db
      .from("aviator_studio_bets")
      .update({
        status: "cashed_out",
        settlement_bridge_operation_id: operationId,
        settled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", bet.id)
      .eq("status", "settlement_pending")
      .select(
        "id,round_id,round_no,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,settled_at",
      )
      .maybeSingle();

    if (finalizeError || !paid) {
      return reply({
        error: "WIN_CREDIT_FINALIZE_PENDING",
        bet_id: bet.id,
      }, 202);
    }

    return reply({
      bet: paid,
      replayed: Boolean(claim.replayed),
    });
  }

  return reply({ error: "UNKNOWN_ACTION" }, 400);
});
