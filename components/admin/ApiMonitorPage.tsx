'use client';

import { useEffect, useMemo, useState } from 'react';
import AdminShell from './AdminShell';
import './ApiMonitorPage.css';

type Entry = { id:number; at:string; method:string; endpoint:string; status:number|string; durationMs:number };
declare global { interface Window { __casinoApiMonitor?: { entries:Entry[]; nextId:number; push:(entry:Omit<Entry,'id'>)=>void; clear:()=>void } } }

export default function ApiMonitorPage() {
  const [entries,setEntries] = useState<Entry[]>([]);
  const [filter,setFilter] = useState('all');
  const [copied,setCopied] = useState(false);

  useEffect(() => {
    const sync = () => setEntries([...(window.__casinoApiMonitor?.entries || [])].reverse());
    sync();
    window.addEventListener('casino-api-monitor-update',sync);
    return () => window.removeEventListener('casino-api-monitor-update',sync);
  }, []);

  const visible = useMemo(() => filter==='all' ? entries : entries.filter(x => String(x.status).startsWith('2') ? filter==='success' : filter==='errors'),[entries,filter]);
  const successCount = entries.filter(x => String(x.status).startsWith('2')).length;
  const errorCount = entries.length-successCount;
  const copyLogs = async () => {
    const safe = visible.map(({at,method,endpoint,status,durationMs})=>({at,method,endpoint,status,durationMs}));
    try { await navigator.clipboard.writeText(JSON.stringify(safe,null,2)); setCopied(true); window.setTimeout(()=>setCopied(false),1800); } catch { setCopied(false); }
  };

  return <AdminShell title="API Monitor" subtitle="Browser-side request log · current tab only" requireUserManagement>
    <div className="api-monitor">
      <div className="api-monitor-notice"><b>Privacy-first monitoring</b><span>শুধু API endpoint, method, status ও সময় রেকর্ড হয়। Password, token, headers, request body, response data বা URL query সংরক্ষণ করা হয় না। লগ শুধু এই Tab-এর memory-তে থাকে।</span></div>
      <div className="api-monitor-stats">
        <article><small>Total API calls</small><strong>{entries.length}</strong></article>
        <article><small>Successful (2xx)</small><strong>{successCount}</strong></article>
        <article><small>Other / errors</small><strong>{errorCount}</strong></article>
      </div>
      <div className="api-monitor-toolbar">
        <div className="api-monitor-filters">
          {(['all','success','errors'] as const).map(value=><button key={value} className={filter===value?'active':''} onClick={()=>setFilter(value)}>{value==='all'?'All':value==='success'?'2xx':'Other'}</button>)}
        </div>
        <div className="api-monitor-actions">
          <button onClick={()=>void copyLogs()} disabled={!visible.length}> {copied?'Copied':'Copy logs'} </button>
          <button className="danger" onClick={()=>window.__casinoApiMonitor?.clear()}>Clear</button>
        </div>
      </div>
      <div className="api-monitor-list">
        {!visible.length ? <div className="api-monitor-empty">{entries.length?'এই Filter-এ কোনো request নেই।':'এখনো কোনো API request ধরা পড়েনি। এই Tab-এ অন্য পেজে গিয়ে আবার এখানে ফিরুন।'}</div> :
          visible.map(item=><article className="api-monitor-row" key={item.id}>
            <div className="api-monitor-row-top"><b>{item.method}</b><span className={String(item.status).startsWith('2')?'ok':'bad'}>{item.status}</span><small>{item.durationMs} ms</small></div>
            <code>{item.endpoint}</code>
            <time>{new Date(item.at).toLocaleTimeString('en-GB')}</time>
          </article>)}
      </div>
      <p className="api-monitor-footnote">সর্বশেষ ২৫০টি API request রাখা হয়। পেজ Reload করলে এই temporary log মুছে যাবে। Static image/font request এই তালিকায় আসে না।</p>
    </div>
  </AdminShell>;
}
