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
function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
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
    const phone = normalizePhone(body.phone);
    const password = typeof body.password === "string" ? body.password : "";
    if (!phone || password.length < 8 || password.length > 128) return json(400, { error: "Enter a valid mobile number and password (minimum 8 characters)." }, origin);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json(503, { error: "Signup service is not configured." }, origin);

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const email = internalEmail(phone);
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { phone, auth_method: "mobile_password" },
    });
    if (createError || !created.user) return json(409, { error: "An account may already exist for this mobile number. Please log in or contact support." }, origin);

    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError || !signedIn.session) return json(503, { error: "Account created, but automatic sign-in failed. Please log in." }, origin);

    const { data: profile, error: profileError } = await admin.from("profiles").select("game_id").eq("id", created.user.id).single();
    if (profileError || !profile?.game_id) return json(503, { error: "Account created, but profile setup is incomplete. Contact support." }, origin);
    return json(200, { access_token: signedIn.session.access_token, refresh_token: signedIn.session.refresh_token, game_id: profile.game_id }, origin);
  } catch {
    return json(400, { error: "Invalid signup request." }, origin);
  }
});