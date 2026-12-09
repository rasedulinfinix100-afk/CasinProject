import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const allowedOrigins = new Set(["https://rasedulinfinix100-afk.github.io", "http://localhost:3000", "http://localhost:3001"]);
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
    const referralCode = typeof body.referral_code === "string" ? body.referral_code.trim().toUpperCase() : "";
    const deviceFingerprint = typeof body.referral_device_fingerprint === "string" ? body.referral_device_fingerprint.trim().toLowerCase() : "";
    if (!phone || password.length < 8 || password.length > 128) return json(400, { error: "Enter a valid mobile number and password (minimum 8 characters)." }, origin);
    if (referralCode && !/^[A-F0-9]{10}$/.test(referralCode)) return json(400, { error: "This referral link is invalid." }, origin);
    if (referralCode && !/^[a-f0-9]{64}$/.test(deviceFingerprint)) return json(400, { error: "Device verification is unavailable. Please update your browser and try again." }, origin);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json(503, { error: "Signup service is not configured." }, origin);
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    if (referralCode) {
      const { data: codeRow, error: codeError } = await admin.from("referral_codes")
        .select("code,is_active,blocked_reason").eq("code", referralCode).maybeSingle();
      if (codeError || !codeRow) return json(400, { error: "This referral link is invalid." }, origin);
      if (!codeRow.is_active) return json(403, { error: codeRow.blocked_reason || "This referral link is temporarily blocked." }, origin);
    }
    const email = internalEmail(phone);
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: {
        phone, auth_method: "mobile_password",
        ...(referralCode ? { referral_code: referralCode, referral_device_fingerprint: deviceFingerprint } : {}),
      },
    });
    const alreadyExists = !!createError && (createError.code === "email_exists" || createError.message.toLowerCase().includes("already been registered"));
    if (createError && !alreadyExists) return json(503, { error: "Unable to create the account right now. Please try again." }, origin);
    const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError || !signedIn.session) return json(alreadyExists ? 401 : 503, {
      error: alreadyExists ? "An account already exists for this mobile number. Check your password or use Log in." : "Account was created, but sign-in could not be completed. Please try Log in.",
    }, origin);
    const userId = signedIn.user.id || created.user?.id;
    if (!userId) return json(503, { error: "Account session is incomplete. Please try Log in." }, origin);
    const { data: profile, error: profileError } = await admin.from("profiles").select("game_id").eq("id", userId).maybeSingle();
    if (profileError || !profile?.game_id) return json(503, { error: "Account exists, but its profile is not ready. Please log in or contact support." }, origin);

    let referralNotice: string | null = null;
    if (referralCode) {
      const { data: attribution, error: attributionError } = await admin.from("referral_attributions")
        .select("referral_code_snapshot").eq("referred_user_id", userId).maybeSingle();
      if (attributionError || !attribution || attribution.referral_code_snapshot !== referralCode) {
        const { data: claim } = await admin.from("referral_signup_bonus_claims").select("status").eq("referred_user_id", userId).maybeSingle();
        referralNotice = alreadyExists
          ? "This account already existed. Referral codes can only be applied when an account is first created."
          : claim?.status === "ineligible_device"
            ? "Account created. This device has already used a referral bonus, so this account is not eligible for referral rewards."
            : "Account created, but Referral attribution could not be confirmed. Please contact support.";
      }
    }
    return json(200, { access_token: signedIn.session.access_token, refresh_token: signedIn.session.refresh_token, game_id: profile.game_id, referral_notice: referralNotice }, origin);
  } catch {
    return json(400, { error: "Invalid signup request." }, origin);
  }
});
