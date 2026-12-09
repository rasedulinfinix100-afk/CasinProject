'use client';

// Captures browser API request metadata only. Request bodies, headers, tokens,
// query strings and response payloads are intentionally never recorded.
type ApiEntry = { id:number; at:string; method:string; endpoint:string; status:number|string; durationMs:number };
declare global { interface Window { __casinoApiMonitor?: { entries:Array<{id:number;at:string;method:string;endpoint:string;status:number|string;durationMs:number}>; nextId:number; push:(entry:{at:string;method:string;endpoint:string;status:number|string;durationMs:number})=>void; clear:()=>void } } }

if (typeof window !== 'undefined' && !window.__casinoApiMonitor) {
  const state = {
    entries: [] as ApiEntry[],
    nextId: 1,
    push(entry:Omit<ApiEntry,'id'>) {
      this.entries = [...this.entries, { ...entry, id:this.nextId++ }].slice(-250);
      window.dispatchEvent(new Event('casino-api-monitor-update'));
    },
    clear() { this.entries = []; window.dispatchEvent(new Event('casino-api-monitor-update')); }
  };
  window.__casinoApiMonitor = state;

  const endpointOf = (value:RequestInfo | URL) => {
    try {
      const raw = value instanceof Request ? value.url : String(value);
      const url = new URL(raw, window.location.origin);
      const path = url.pathname;
      const isApi = path.startsWith('/api/');
      return isApi ? path : null;
    } catch { return null; }
  };

  const originalFetch = window.fetch.bind(window);
  window.fetch = (async (input:RequestInfo | URL, init?:RequestInit) => {
    const endpoint = endpointOf(input);
    if (!endpoint) return originalFetch(input, init);
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const started = performance.now();
    try {
      const response = await originalFetch(input, init);
      state.push({ at:new Date().toISOString(), method, endpoint, status:response.status, durationMs:Math.round(performance.now()-started) });
      return response;
    } catch (error) {
      state.push({ at:new Date().toISOString(), method, endpoint, status:'NETWORK ERROR', durationMs:Math.round(performance.now()-started) });
      throw error;
    }
  }) as typeof window.fetch;

  const xhr = XMLHttpRequest.prototype;
  const originalOpen = xhr.open;
  const originalSend = xhr.send;
  xhr.open = function(this: XMLHttpRequest, method:string, url:string | URL, ...rest:unknown[]) {
    const request = this as XMLHttpRequest & {__casinoMethod?:string;__casinoEndpoint?:string | null;__casinoStarted?:number};
    request.__casinoMethod = method.toUpperCase();
    request.__casinoEndpoint = endpointOf(url);
    return (originalOpen as (...args:any[])=>void).call(this, method, url, ...rest);
  } as typeof xhr.open;
  xhr.send = function(this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const request = this as XMLHttpRequest & {__casinoMethod?:string;__casinoEndpoint?:string;__casinoStarted?:number;__casinoLogged?:boolean};
    if (request.__casinoEndpoint) {
      request.__casinoStarted = performance.now();
      request.__casinoLogged = false;
      request.addEventListener('loadend', () => {
        if (request.__casinoLogged) return;
        request.__casinoLogged = true;
        state.push({ at:new Date().toISOString(), method:request.__casinoMethod || 'GET', endpoint:request.__casinoEndpoint!, status:request.status || 'NETWORK ERROR', durationMs:Math.round(performance.now()-(request.__casinoStarted || performance.now())) });
      }, { once:true });
    }
    return originalSend.call(this, body);
  } as typeof xhr.send;
}

export default function ApiMonitorBootstrap() { return null; }
