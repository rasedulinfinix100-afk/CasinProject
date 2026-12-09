import { createClient } from '@supabase/supabase-js';

type SupabaseMonitorEntry = { at:string; method:string; endpoint:string; status:number|string; durationMs:number };
declare global {
  interface Window {
    __casinoApiMonitor?: {
      entries: Array<SupabaseMonitorEntry & {id:number}>;
      nextId:number;
      push:(entry:SupabaseMonitorEntry)=>void;
      clear:()=>void;
    };
  }
}

function monitoredSupabaseFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const started = typeof performance !== 'undefined' ? performance.now() : 0;
  const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  let endpoint: string | null = null;
  try {
    const raw = input instanceof Request ? input.url : String(input);
    const url = new URL(raw);
    if (['/functions/v1/','/rest/v1/','/auth/v1/','/storage/v1/','/realtime/v1/'].some(segment => url.pathname.includes(segment))) endpoint = url.pathname;
  } catch {}

  const record = (status:number|string) => {
    if (typeof window === 'undefined' || !endpoint) return;
    if (!window.__casinoApiMonitor) {
      const monitorState = {
        entries: [] as Array<SupabaseMonitorEntry & {id:number}>,
        nextId: 1,
        push(entry:SupabaseMonitorEntry) {
          this.entries = [...this.entries, { ...entry, id:this.nextId++ }].slice(-250);
          window.dispatchEvent(new Event('casino-api-monitor-update'));
        },
        clear() {
          this.entries = [];
          window.dispatchEvent(new Event('casino-api-monitor-update'));
        },
      };
      window.__casinoApiMonitor = monitorState;
    }
    window.__casinoApiMonitor.push({ at:new Date().toISOString(), method, endpoint, status, durationMs:Math.round(performance.now()-started) });
  };

  return fetch(input, init).then(response => {
    record(response.status);
    return response;
  }).catch(error => {
    record('NETWORK ERROR');
    throw error;
  });
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://fvoufgrczbtjryguyekk.supabase.co';
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd';

export const supabaseConfigReady = Boolean(url && publishableKey);
export const supabase = createClient(url, publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: monitoredSupabaseFetch },
});
