import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!supabaseUrl || !serviceKey) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);

  // One read-only lookup: identify the newest existing Aviator round.
  // No rows are inserted, updated, logged, or retained by this endpoint.
  const { data: round, error } = await db.from("aviator_rounds")
    .select("id,round_no,phase")
    .in("phase", ["waiting", "flying", "crashed"])
    .order("round_no", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return reply({ error: "ACTIVITY_ROUND_LOOKUP_FAILED" }, 503);
  if (!round) return reply({ round_no: null, phase: "empty", virtual_bets: [], summary: null });

  // Reuse the existing server-side activity generator; do not duplicate its rules
  // or modify the Aviator Engine, Player API, Bridge, wallet, or settlement logic.
  const activityResponse = await fetch(supabaseUrl + "/functions/v1/aviator-virtual-activity", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
    },
    body: JSON.stringify({ round_id: round.id }),
    cache: "no-store",
  });
  const activity = await activityResponse.json().catch(() => null);
  if (!activityResponse.ok || !activity) {
    return reply({ error: "ACTIVITY_FEED_UNAVAILABLE" }, 503);
  }
  return reply(activity);
});
