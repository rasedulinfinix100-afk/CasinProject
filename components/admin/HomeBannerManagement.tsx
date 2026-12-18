'use client';

import { useCallback, useEffect, useState } from 'react';
import AdminShell from './AdminShell';
import { homeBannerRequest } from '../../lib/homeBannerApi';
import './HomeBannerManagement.css';

type Banner = {
  id: string; title: string; display_location: 'home' | 'promotion'; image_source: 'url' | 'local'; image_path: string;
  alt_text: string; click_url: string | null; sort_order: number; is_active: boolean;
  starts_at: string | null; ends_at: string | null;
};
type Draft = {
  title: string; display_location: 'home' | 'promotion'; image_source: 'url' | 'local'; image_path: string; alt_text: string;
  click_url: string; sort_order: string; is_active: boolean; starts_at: string; ends_at: string;
};
const emptyDraft: Draft = {
  title: '', display_location: 'home', image_source: 'url', image_path: '', alt_text: '', click_url: '',
  sort_order: '0', is_active: true, starts_at: '', ends_at: '',
};
const toLocalDateTime = (value: string | null) => value ? new Date(value).toISOString().slice(0, 16) : '';
const toPayload = (draft: Draft) => ({
  ...draft, sort_order: Number(draft.sort_order),
  starts_at: draft.starts_at || null, ends_at: draft.ends_at || null,
  click_url: draft.click_url || null,
});

export default function HomeBannerManagement() {
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await homeBannerRequest({ action: 'admin_list' }, true);
    if (error) {
      setAuthorized(false);
      setMessage(error.message);
      return;
    }
    setAuthorized(true);
    setBanners(Array.isArray(data?.banners) ? data.banners : []);
  }, []);

  useEffect(() => {
    let alive = true;
    homeBannerRequest({ action: 'admin_list' }, true).then(({ data, error }) => {
      if (!alive) return;
      if (error) setMessage(error.message);
      else { setAuthorized(true); setBanners(Array.isArray(data?.banners) ? data.banners : []); }
      setChecking(false);
    });
    return () => { alive = false; };
  }, []);

  const updateDraft = (key: keyof Draft, value: string | boolean) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const editBanner = (banner: Banner) => {
    setEditing(banner.id);
    setDraft({
      title: banner.title, display_location: banner.display_location, image_source: banner.image_source, image_path: banner.image_path,
      alt_text: banner.alt_text, click_url: banner.click_url || '',
      sort_order: String(banner.sort_order), is_active: banner.is_active,
      starts_at: toLocalDateTime(banner.starts_at), ends_at: toLocalDateTime(banner.ends_at),
    });
    setMessage('');
  };

  const reset = () => { setEditing(null); setDraft(emptyDraft); };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    const action = editing ? 'admin_update' : 'admin_create';
    const { error } = await homeBannerRequest({ action, ...(editing ? { id: editing } : {}), ...toPayload(draft) }, true);
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setMessage(editing ? 'Banner updated.' : 'Banner added.');
    reset(); await load();
  };

  const toggle = async (banner: Banner) => {
    setBusy(true); setMessage('');
    const { error } = await homeBannerRequest({ action: 'admin_status', id: banner.id, is_active: !banner.is_active }, true);
    setBusy(false);
    if (error) setMessage(error.message); else await load();
  };

  const remove = async (banner: Banner) => {
    if (!window.confirm('Delete this banner?')) return;
    setBusy(true); setMessage('');
    const { error } = await homeBannerRequest({ action: 'admin_delete', id: banner.id }, true);
    setBusy(false);
    if (error) setMessage(error.message); else { setMessage('Banner deleted.'); await load(); }
  };

  const move = async (group: Banner[], index: number, direction: -1 | 1) => {
    const next = [...group];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const items = next.map((banner, order) => ({ id: banner.id, sort_order: order + 1 }));
    setBusy(true); setMessage('');
    const { error } = await homeBannerRequest({ action: 'admin_reorder', items }, true);
    setBusy(false);
    if (error) setMessage(error.message); else await load();
  };

  const homeBanners = banners.filter((banner) => banner.display_location === 'home');
  const promotionBanners = banners.filter((banner) => banner.display_location === 'promotion');

  const renderBannerGroup = (group: Banner[], title: string) => <section className="hb-admin-panel" key={title}>
    <div className="hb-admin-heading"><div><h2>{title}</h2><p>{group.length} banner(s) · maximum 100 overall</p></div></div>
    {!group.length ? <div className="hb-admin-empty">No banners assigned to this location yet.</div> : <div className="hb-admin-list">
      {group.map((banner, index) => <article className="hb-admin-item" key={banner.id}>
        <img src={banner.image_path} alt={banner.alt_text || banner.title || 'Banner'} />
        <div className="hb-admin-item-info"><strong>{banner.title || 'Untitled banner'}</strong><small>{banner.image_source === 'url' ? 'HTTPS URL' : 'Local image'} · Order {banner.sort_order}</small><small>{banner.image_path}</small><span className={banner.is_active ? 'enabled' : 'disabled'}>{banner.is_active ? 'Enabled' : 'Disabled'}</span></div>
        <div className="hb-admin-item-actions"><button disabled={busy || index === 0} onClick={() => move(group, index, -1)} aria-label="Move up">↑</button><button disabled={busy || index === group.length - 1} onClick={() => move(group, index, 1)} aria-label="Move down">↓</button><button disabled={busy} onClick={() => editBanner(banner)}>Edit</button><button disabled={busy} onClick={() => toggle(banner)}>{banner.is_active ? 'Disable' : 'Enable'}</button><button disabled={busy} className="danger" onClick={() => remove(banner)}>Delete</button></div>
      </article>)}
    </div>}
  </section>;

  return <AdminShell title="Banner Management" subtitle="Manage homepage and promotion page banners">
    <div className="home-banner-admin">
      {checking ? <div className="hb-admin-state">Verifying Banner Admin access…</div> :
        !authorized ? <div className="hb-admin-state error">{message || 'Access denied.'}</div> : <>
          <section className="hb-admin-panel">
            <div className="hb-admin-heading"><div><h2>{editing ? 'Edit Banner' : 'Add New Banner'}</h2><p>Use an HTTPS image URL or a file inside public/images/.</p></div></div>
            <form onSubmit={save} className="hb-admin-form">
              <label>Banner title<input value={draft.title} onChange={e => updateDraft('title', e.target.value)} maxLength={160} placeholder="Campaign title (optional)" /></label>
              <div className="hb-admin-grid">
                <label>Display location<select value={draft.display_location} onChange={e => updateDraft('display_location', e.target.value as 'home' | 'promotion')}><option value="home">Home Page</option><option value="promotion">Promotion Page</option></select></label>
                <label>Image source<select value={draft.image_source} onChange={e => updateDraft('image_source', e.target.value as 'url' | 'local')}><option value="url">External HTTPS URL</option><option value="local">public/images path</option></select></label>
                <label>Display order<input type="number" min="0" max="1000000" value={draft.sort_order} onChange={e => updateDraft('sort_order', e.target.value)} required /></label>
              </div>
              <label>Image {draft.image_source === 'url' ? 'HTTPS URL' : 'Local image path'}<input value={draft.image_path} onChange={e => updateDraft('image_path', e.target.value)} placeholder={draft.image_source === 'url' ? 'https://example.com/banner.webp' : '/images/my-banner.png'} required /></label>
              <label>Alternative text<input value={draft.alt_text} onChange={e => updateDraft('alt_text', e.target.value)} maxLength={240} placeholder="Describe the banner image" /></label>
              <label>Click destination<input value={draft.click_url} onChange={e => updateDraft('click_url', e.target.value)} placeholder="/PlayGames/Aviator/ or https://example.com" /></label>
              <div className="hb-admin-grid">
                <label>Start time (optional)<input type="datetime-local" value={draft.starts_at} onChange={e => updateDraft('starts_at', e.target.value)} /></label>
                <label>End time (optional)<input type="datetime-local" value={draft.ends_at} onChange={e => updateDraft('ends_at', e.target.value)} /></label>
              </div>
              <label className="hb-admin-check"><input type="checkbox" checked={draft.is_active} onChange={e => updateDraft('is_active', e.target.checked)} /> Enabled</label>
              {draft.image_path && <div className="hb-admin-preview"><span>Image preview</span><img src={draft.image_path} alt="Banner preview" /></div>}
              {message && <p className="hb-admin-message">{message}</p>}
              <div className="hb-admin-actions"><button disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save Changes' : 'Add Banner'}</button>{editing && <button type="button" className="secondary" onClick={reset}>Cancel edit</button>}</div>
            </form>
          </section>
          {renderBannerGroup(homeBanners, 'Home Page Banners')}
          {renderBannerGroup(promotionBanners, 'Promotion Page Banners')}
        </>}
    </div>
  </AdminShell>;
}
