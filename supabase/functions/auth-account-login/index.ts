import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const allowedOrigins = new Set(["https://rasedulinfinix100-afk.github.io","http://localhost:3000","http://localhost:3001"]);
function responseHeaders(origin: string | null) {
  return {
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}
function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders(origin) });
}
function normalizePhone(input: string): string | null {
  let value = input.replace(/[\s()-]/g, "");
  if (value.startsWith("+")) value = value.slice(1);
  if (value.startsWith("880")) value = value.slice(3);
  if (value.startsWith("0")) value = value.slice(1);
  if (!/^1[3-9]\d{8}$/.test(value)) return null;
  return `+880${value}`;
}
function internalEmail(phone: string) {
  return `${phone.replace(/\D/g, "")}@auth.casinproject.invalid`;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: responseHeaders(origin) });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." }, origin);
  try {
    const body = await req.json();
    const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!identifier || password.length < 8 || password.length > 128) return json(400, { error: "Invalid login details." }, origin);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json(503, { error: "Login service is not configured." }, origin);

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    let phone: string | null = null;
    if (/^GiD\d{9}$/i.test(identifier)) {
      const { data, error } = await admin.from("profiles").select("phone").eq("game_id", identifier).maybeSingle();
      if (!error && data?.phone) phone = data.phone;
    } else {
      phone = normalizePhone(identifier);
    }
    if (!phone) return json(401, { error: "Invalid mobile number/Game ID or password." }, origin);

    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: internalEmail(phone), password });
    if (error || !data.session) return json(401, { error: "Invalid mobile number/Game ID or password." }, origin);
    return json(200, {
      access_token: data.session.access_token, refresh_token: data.session.refresh_token,
      token_type: data.session.token_type, expires_in: data.session.expires_in,
      expires_at: data.session.expires_at, user: { id: data.user.id },
    }, origin);
  } catch {
    return json(400, { error: "Invalid login request." }, origin);
  }
});