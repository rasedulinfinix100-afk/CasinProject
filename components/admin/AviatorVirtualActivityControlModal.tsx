'use client';

import { useCallback, useEffect, useState } from 'react';
import { aviatorVirtualActivityAdminRequest } from '../../lib/aviatorAdmin';
import './AviatorVirtualActivityControlModal.css';

export default function AviatorVirtualActivityControlModal() {
  const [open,setOpen]=useState(false);
  const [enabled,setEnabled]=useState(false);
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const load=useCallback(async()=>{
    setLoading(true);setError('');setNotice('');
    const {data,error}=await aviatorVirtualActivityAdminRequest({action:'get'});
    if(error||typeof data?.enabled!=='boolean'){
      setError(data?.error||error?.message||'Unable to load Virtual Activity status.');
      setLoading(false);return;
    }
    setEnabled(data.enabled);setLoading(false);
  },[]);

  useEffect(()=>{if(open)void load();},[open,load]);

  const save=async(next:boolean)=>{
    setSaving(true);setError('');setNotice('');
    const {data,error}=await aviatorVirtualActivityAdminRequest({action:'set',enabled:next});
    if(error||data?.updated!==true||typeof data?.enabled!=='boolean'){
      setError(data?.error||error?.message||'Virtual Activity setting was not saved.');
      setSaving(false);return;
    }
    setEnabled(data.enabled);
    setNotice(data.enabled?'Virtual Activity is now ON.':'Virtual Activity is now OFF.');
    setSaving(false);
  };

  return <>
    <section className="aviator-admin-card aviator-virtual-control-launch">
      <header>
        <div><h2>Virtual Activity</h2><p>Independent ON/OFF control · Does not change real bets or wallet operations.</p></div>
        <div className="aviator-virtual-launch-actions">
          <span className={enabled?'is-on':'is-off'}>{loading?'…':enabled?'ON':'OFF'}</span>
          <button type="button" onClick={()=>{setOpen(true);}}>Manage</button>
        </div>
      </header>
    </section>
    {open&&<div className="aviator-virtual-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setOpen(false);}}>
      <section className="aviator-virtual-modal" role="dialog" aria-modal="true" aria-labelledby="aviator-virtual-modal-title">
        <header>
          <div><span className="aviator-virtual-eyebrow">AVIATOR · PROJECT 2</span><h2 id="aviator-virtual-modal-title">Virtual Activity Control</h2></div>
          <button type="button" className="aviator-virtual-close" aria-label="Close" onClick={()=>setOpen(false)} disabled={saving}>×</button>
        </header>
        <div className="aviator-virtual-status-card">
          <div><small>VIRTUAL ACTIVITY STATUS</small><strong className={enabled?'is-on':'is-off'}>{loading?'CHECKING…':enabled?'ENABLED':'DISABLED'}</strong></div>
          <span className={enabled?'aviator-virtual-dot is-on':'aviator-virtual-dot'} />
        </div>
        <p className="aviator-virtual-description">When ON, clearly identified VIRTUAL GiD entries are generated for the current Aviator round. When OFF, the Virtual Activity endpoint returns no virtual entries. Real player bets, wallet balance, cashout and settlement are not changed by this switch.</p>
        {error&&<div className="aviator-virtual-error" role="alert">{error}</div>}
        {notice&&<div className="aviator-virtual-success" role="status">{notice}</div>}
        <div className="aviator-virtual-actions">
          <button type="button" className="is-secondary" onClick={()=>void load()} disabled={loading||saving}>Refresh</button>
          <button type="button" className={enabled?'is-danger':'is-primary'} onClick={()=>void save(!enabled)} disabled={loading||saving}>
            {saving?'Saving…':enabled?'Turn OFF':'Turn ON'}
          </button>
        </div>
        <small className="aviator-virtual-footnote">Admin permission is verified by the Project 2 Game Admin Access service before every read or change.</small>
      </section>
    </div>}
  </>;
}
