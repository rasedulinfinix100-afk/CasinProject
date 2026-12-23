'use client';

import React, { Component, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type DiagnosticEvent = { at: string; type: string; detail: string };
const MAX_EVENTS = 100;
const events: DiagnosticEvent[] = [];
let notify: (() => void) | null = null;

function clean(value: unknown): string {
  let text = value instanceof Error ? value.stack || value.message : (value && typeof value === 'object' ? JSON.stringify(value, (_key, item) => item instanceof Error ? { name: item.name, message: item.message, stack: item.stack } : item) : String(value)) ?? String(value);
  return text
    .replace(/([?&](?:token|access_token|refresh_token|apikey|key|password)=)[^&\s]*/gi, '$1[redacted]')
    .replace(/\b(?:Bearer\s+)[A-Za-z0-9._~-]+/gi, 'Bearer [redacted]')
    .slice(0, 3000);
}

function record(type: string, detail: unknown) {
  events.push({ at: new Date().toISOString(), type, detail: clean(detail) });
  if (events.length > MAX_EVENTS) events.shift();
  notify?.();
}

class SkyCrashErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    record('react-render-error', error);
    record('react-component-stack', info.componentStack || 'No component stack');
  }
  render() {
    if (this.state.failed) return <div style={{padding:20,color:'#fff',background:'#18090d',textAlign:'center'}}>SkyCrashPro encountered a rendering error. Open the Diagnostic panel below and copy the report.</div>;
    return this.props.children;
  }
}

function DiagnosticPanel() {
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [, setVersion] = useState(0);
  useEffect(() => { setPortalReady(true); }, []);
  useEffect(() => {
    notify = () => setVersion(v => v + 1);
    const onError = (event: ErrorEvent) => record('window-error', {
      message: event.message, filename: event.filename, line: event.lineno, column: event.colno, error: event.error
    });
    const onRejection = (event: PromiseRejectionEvent) => record('unhandled-rejection', event.reason);
    const onResourceError = (event: Event) => {
      const target = event.target;
      if (target instanceof Element) {
        const element = target;
        record('resource-load-error', { tag: element.tagName, url: (element as HTMLImageElement).src || (element as HTMLLinkElement).href || '' });
      }
    };
    const onOnline = () => record('network-online', navigator.onLine);
    const onOffline = () => record('network-offline', navigator.onLine);
    const onVisibility = () => record('visibility-change', document.visibilityState);
    const onPageHide = () => record('pagehide', 'Page is being hidden or unloaded');
    const onPageShow = (event: PageTransitionEvent) => record('pageshow', { persisted: event.persisted });
    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('error', onResourceError, true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    record('diagnostic-start', { url: location.pathname, userAgent: navigator.userAgent, online: navigator.onLine, time: new Date().toISOString() });
    let observer: PerformanceObserver | null = null;
    try {
      if ('PerformanceObserver' in window) {
        observer = new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === 'longtask') record('long-task', { durationMs: Math.round(entry.duration), startMs: Math.round(entry.startTime) });
          }
        });
        observer.observe({ entryTypes: ['longtask'] });
      }
    } catch (error) { record('performance-observer-unavailable', error); }
    return () => {
      notify = null;
      observer?.disconnect();
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('error', onResourceError, true);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);
  const report = useMemo(() => ({
    diagnostic: 'SkyCrashPro temporary frontend diagnostic',
    generatedAt: new Date().toISOString(),
    page: typeof location !== 'undefined' ? location.pathname : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    online: typeof navigator !== 'undefined' ? navigator.onLine : null,
    events
  }), [open, events.length]);
  const copyReport = async () => {
    const text = JSON.stringify(report, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      record('report-copied', 'Diagnostic report copied to clipboard');
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select();
      const copied = document.execCommand('copy');
      area.remove();
      record('report-copy-fallback', copied ? 'Copied' : 'Copy failed; open report and select text');
    }
  };
  if (!portalReady || typeof document === 'undefined') return null;
  return createPortal(<div style={{position:'fixed',right:8,bottom:'max(12px, env(safe-area-inset-bottom))',zIndex:2147483647,fontFamily:'Arial,sans-serif',color:'#fff',transform:'none',contain:'none',isolation:'isolate'}}>
    <button onClick={()=>setOpen(v=>!v)} style={{border:'1px solid #ff536b',borderRadius:20,background:'#260b12',color:'#fff',padding:'8px 12px',fontSize:11,fontWeight:700,boxShadow:'0 2px 12px #0008'}}>DIAGNOSTIC ON · {events.length}</button>
    {open&&<div style={{position:'fixed',right:8,bottom:'calc(max(8px, env(safe-area-inset-bottom)) + 48px)',width:'min(340px, calc(100vw - 16px))',height:'min(68dvh, 560px)',maxHeight:'calc(100dvh - 120px)',display:'flex',flexDirection:'column',background:'#10090c',border:'1px solid #a83a4b',borderRadius:10,padding:12,boxShadow:'0 8px 28px #000b',overflow:'hidden'}}>
      <div style={{flex:'0 0 auto',fontWeight:700,fontSize:13,marginBottom:8}}>SkyCrashPro Diagnostic</div>
      <div style={{flex:'0 0 auto',fontSize:11,lineHeight:1.5,color:'#f4cbd1',marginBottom:10}}>গেমটি ১ মিনিট কিছু স্পর্শ না করে চালু রাখুন। সমস্যা হলে রিপোর্ট কপি করুন। রিপোর্ট শুধু এই ডিভাইসের মেমোরিতে থাকে; স্বয়ংক্রিয়ভাবে কোথাও পাঠানো হয় না।</div>
      <button onClick={()=>void copyReport()} style={{flex:'0 0 auto',width:'100%',padding:12,marginBottom:8,border:0,borderRadius:7,background:'#d92d4b',color:'#fff',fontWeight:700,fontSize:13}}>COPY DIAGNOSTIC REPORT</button>
      <div style={{flex:'0 0 auto',fontSize:10,color:'#c9aeb4',marginBottom:6}}>Captured events: {events.length}</div>
      <div style={{flex:'1 1 auto',minHeight:0,overflowY:'auto',overscrollBehavior:'contain'}}>
        {events.slice(-8).reverse().map((item,i)=><div key={i} style={{fontSize:10,borderTop:'1px solid #39232a',padding:'6px 0',overflowWrap:'anywhere'}}><b>{item.type}</b><br/>{item.at}<br/>{item.detail.slice(0,260)}</div>)}
      </div>
    </div>}
  </div>, document.body);
}

export default function SkyCrashDiagnostic({ children }: { children: ReactNode }) {
  return <><SkyCrashErrorBoundary>{children}</SkyCrashErrorBoundary><DiagnosticPanel /></>;
}
