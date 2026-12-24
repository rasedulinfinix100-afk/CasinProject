import { supabase } from "./supabase";
import { GAMING_URL, GAMING_ANON_KEY } from "./aviatorAdmin";

export async function aviatorExposureRequest(body: Record<string, unknown>, requireAdmin = false) {
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: GAMING_ANON_KEY };
  if (requireAdmin) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      return { data: null, error: { message: "Please sign in again to verify Main Admin access." }, status: 401 };
    }
    headers.Authorization = "Bearer " + data.session.access_token;
  }
  try {
    const response = await fetch(GAMING_URL + "/functions/v1/aviator-multiplier-exposure", {
      method: "POST", headers, cache: "no-store", body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || "Secure multiplier service request failed." }, status: response.status };
    return { data: result, error: null, status: response.status };
  } catch {
    return { data: null, error: { message: "Project 2 secure multiplier service is unreachable." }, status: 0 };
  }
}

export async function aviatorExposureHistoryRequest(accessToken: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: GAMING_ANON_KEY,
    Authorization: "Bearer " + GAMING_ANON_KEY,
  };
  try {
    const response = await fetch(GAMING_URL + "/functions/v1/aviator-exposure-history-read", {
      method: "POST",
      headers,
      cache: "no-store",
      body: JSON.stringify({ action: "read_history", access_token: accessToken }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        data: null,
        error: { message: result?.error || "Aviator history request failed." },
        status: response.status,
      };
    }
    return { data: result, error: null, status: response.status };
  } catch {
    return {
      data: null,
      error: { message: "Project 2 Aviator history service is unreachable." },
      status: 0,
    };
  }
}
