import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const body = await req.json();
    const gameId = typeof body.gameId === "string" ? body.gameId.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!/^GiD\d{9}$/.test(gameId) || password.length < 8 || password.length > 128) {
      return json(400, { error: "Invalid Game ID or password." });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json(503, { error: "Login service is not configured." });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: profile, error: lookupError } = await admin
      .from("profiles")
      .select("phone")
      .eq("game_id", gameId)
      .maybeSingle();

    if (lookupError || !profile?.phone) {
      return json(401, { error: "Invalid Game ID or password." });
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await authClient.auth.signInWithPassword({
      phone: profile.phone,
      password,
    });

    if (error || !data.session) {
      return json(401, { error: "Invalid Game ID or password." });
    }

    return json(200, {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      token_type: data.session.token_type,
      expires_in: data.session.expires_in,
      expires_at: data.session.expires_at,
      user: { id: data.user.id, phone: data.user.phone },
    });
  } catch {
    return json(400, { error: "Invalid request." });
  }
});
