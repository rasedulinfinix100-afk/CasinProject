import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://fvoufgrczbtjryguyekk.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd';

const publishableKey = SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigReady = Boolean(url && publishableKey);
export const supabase = createClient(url, publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
