import { supabase } from './supabase';
import { GAMING_URL, GAMING_ANON_KEY } from './aviatorAdmin';

export async function homeBannerRequest(body: Record<string, unknown>, admin = false) {
  let token = '';
  if (admin) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      return { data: null, error: { message: 'Please sign in again.' } };
    }
    token = data.session.access_token;
  }
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/home-banner-api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: GAMING_ANON_KEY,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || 'Banner request failed.' } };
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: 'Banner service is currently unreachable.' } };
  }
}
