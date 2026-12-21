'use client';

import { useMemo, useState } from 'react';
import './DesignManagement.css';

type PlayerPage = { id: string; label: string; path: string };
type DesignDraft = { pageId: string; css: string; updatedAt: string; version: number };
const PLAYER_PAGES: PlayerPage[] = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'promotion', label: 'Promotion', path: '/Promotion/' },
  { id: 'profile', label: 'Profile', path: '/User/Account/Profiles/' },
  { id: 'deposit', label: 'Deposit', path: '/User/Wallets/Deposit/' },
  { id: 'withdrawal', label: 'Withdrawal', path: '/User/Wallets/Withdrawal/' },
  { id: 'transactions', label: 'Transactions', path: '/User/Wallets/Transactions/' },
  { id: 'reward', label: 'Reward', path: '/User/Reward/' },
];
const STORAGE_KEY = 'casino:udms:drafts:v1';
const MAX_CSS_BYTES = 150_000;
const FORBIDDEN = [
  { pattern: /@import\b/i, message: '@import is not allowed.' },
  { pattern: /url\s*\(/i, message: 'External and embedded url() resources are not allowed.' },
  { pattern: /expression\s*\(/i, message: 'CSS expressions are not allowed.' },
  { pattern: /javascript\s*:/i, message: 'javascript: content is not allowed.' },
  { pattern: /behavior\s*:/i, message: 'Legacy executable behavior is not allowed.' },
  { pattern: /-moz-binding\s*:/i, message: 'Executable bindings are not allowed.' },
  { pattern: /@font-face\b/i, message: 'Remote or embedded font declarations are not allowed.' },
  { pattern: /<\s*\/?\s*(script|iframe|object|embed|html|body)\b/i, message: 'HTML and executable elements are not CSS imports.' },
  { pattern: /<\/style/i, message: 'Style-tag termination is not allowed.' },
];
function validateCss(css: string): string[] {
  const errors: string[] = [];
  if (!css.trim()) errors.push('Add CSS before validating.');
  if (new Blob([css]).size > MAX_CSS_BYTES) errors.push('CSS exceeds the 150 KB import limit.');
  for (const rule of FORBIDDEN) if (rule.pattern.test(css)) errors.push(rule.message);
  let depth = 0;
  for (const char of css) {
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (depth < 0) { errors.push('CSS has an unexpected closing brace.'); break; }
  }
  if (depth !== 0) errors.push('CSS braces are not balanced.');
  if (/\bon(click|load|error)\s*=/i.test(css)) errors.push('Inline event handlers are not allowed.');
  return [...new Set(errors)];
}
function readDrafts(): Record<string, DesignDraft> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Record<string, DesignDraft> : {};
  } catch { return {}; }
}
export default function DesignManagement() {
  const [pageId, setPageId] = useState(PLAYER_PAGES[0].id);
  const [css, setCss] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DesignDraft>>({});
  const [message, setMessage] = useState('Import CSS or start a new player-page design draft.');
  const [errors, setErrors] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const page = PLAYER_PAGES.find(item => item.id === pageId) ?? PLAYER_PAGES[0];
  const validationErrors = useMemo(() => validateCss(css), [css]);
  const previewDocument = useMemo(() => {
    const safeCss = css.replace(/<\/style/gi, '');
    return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;min-height:100%;font-family:Arial,sans-serif;background:#080507;color:#fff}.udms-preview{padding:20px}.udms-preview-card{max-width:420px;margin:24px auto;padding:22px;border-radius:16px;background:#180b10;border:1px solid #51202d}.udms-preview-button{display:inline-block;margin-top:12px;padding:10px 18px;border:0;border-radius:9px;background:linear-gradient(110deg,#ff536d,#b90032);color:white;font-weight:700}</style><style>' + safeCss + '</style></head><body><main class="udms-preview" data-udms-page="' + page.id + '"><section class="udms-preview-card"><small>PLAYER UI PREVIEW · ' + page.label.toUpperCase() + '</small><h2>Design Preview</h2><p>This isolated preview does not load live account, wallet or game data.</p><button class="udms-preview-button" type="button">Sample action (disabled)</button></section></main></body></html>';
  }, [css, page.id, page.label]);
  const onImport = async (file?: File) => {
    if (!file) return;
    setErrors([]);
    if (!/\.css$/i.test(file.name) && file.type !== 'text/css') { setErrors(['Only CSS files can be imported in this version.']); return; }
    if (file.size > MAX_CSS_BYTES) { setErrors(['CSS exceeds the 150 KB import limit.']); return; }
    const content = await file.text();
    setCss(content);
    setMessage('CSS imported locally. Validate it before previewing or saving.');
  };
  const validate = () => {
    setErrors(validationErrors);
    setMessage(validationErrors.length ? 'Validation failed. Fix the listed issues.' : 'CSS validation passed. Preview is available.');
    return validationErrors.length === 0;
  };
  const saveDraft = () => {
    const found = validateCss(css);
    setErrors(found);
    if (found.length) return;
    const current = readDrafts();
    const next: Record<string, DesignDraft> = { ...current, [pageId]: { pageId, css, updatedAt: new Date().toISOString(), version: (current[pageId]?.version ?? 0) + 1 } };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setDrafts(next);
    setMessage('Draft saved in this browser only. It is not published to the live website.');
  };
  const loadDraft = () => {
    const stored = readDrafts();
    setDrafts(stored);
    if (stored[pageId]) { setCss(stored[pageId].css); setMessage('Local draft loaded.'); }
    else setMessage('No saved local draft for this page.');
  };
  const exportPackage = () => {
    const found = validateCss(css);
    setErrors(found);
    if (found.length) return;
    const payload = { format: 'casino-udms-design-package', schemaVersion: 1, page: { id: page.id, path: page.path }, version: (drafts[pageId]?.version ?? 0) + 1, exportedAt: new Date().toISOString(), css, publishStatus: 'review-required' };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'udms-' + page.id + '-design-package.json';
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage('Design package exported. It still requires code review and a separate approved main-branch deployment.');
  };
  return <section className="udms">
    <header className="udms-heading"><div><span className="udms-eyebrow">PLAYER WEBSITE · ISOLATED DESIGN WORKSPACE</span><h2>Universal Design Management</h2><p>Prepare, validate and preview player-facing CSS without calling business APIs.</p></div><span className="udms-local-pill">LOCAL DRAFTS</span></header>
    <div className="udms-safety"><strong>Protected systems are out of scope</strong><span>Login · Session · Wallet · Deposit · Withdrawal · Turnover · Rewards · Bridge · Games · SQL · Edge Functions · Cron</span><small>Nothing here publishes a live design or changes existing application functions.</small></div>
    <div className="udms-grid">
      <section className="udms-panel"><div className="udms-panel-title"><span>01</span><div><h3>Page mapping</h3><p>Choose an allowlisted player route.</p></div></div>
        <label htmlFor="udms-page">Player page</label><select id="udms-page" value={pageId} onChange={event => { setPageId(event.target.value); setErrors([]); }} >{PLAYER_PAGES.map(item => <option key={item.id} value={item.id}>{item.label} — {item.path}</option>)}</select>
        <div className="udms-route">Mapped route <b>{page.path}</b></div>
        <div className="udms-panel-title udms-import-title"><span>02</span><div><h3>Import CSS</h3><p>CSS only · max 150 KB · no scripts or remote resources.</p></div></div>
        <label className="udms-file"><input type="file" accept=".css,text/css" onChange={event => void onImport(event.target.files?.[0])}/>Choose CSS file</label>
        <label htmlFor="udms-css">CSS editor</label><textarea id="udms-css" spellCheck={false} value={css} onChange={event => setCss(event.target.value)} placeholder={'/* Add scoped player-page styles */\n[data-udms-page="home"] .example {\n  color: #fff;\n}'}/>
        <div className="udms-actions"><button type="button" onClick={validate}>Validate CSS</button><button type="button" onClick={saveDraft}>Save local draft</button><button type="button" className="udms-secondary" onClick={loadDraft}>Load draft</button></div>
        {errors.length > 0 && <div className="udms-errors" role="alert"><b>Validation issues</b>{errors.map(item => <p key={item}>{item}</p>)}</div>}
        <p className="udms-status" role="status">{message}</p>
      </section>
      <section className="udms-panel"><div className="udms-panel-title"><span>03</span><div><h3>Preview & version package</h3><p>Sandboxed visual preview and export.</p></div></div>
        <div className="udms-preview-actions"><button type="button" onClick={() => { if (validate()) setPreviewOpen(true); }}>Open preview</button><button type="button" className="udms-secondary" onClick={exportPackage}>Export package</button></div>
        <div className="udms-preview-frame"><iframe title="Isolated design preview" sandbox="" srcDoc={previewOpen ? previewDocument : '<!doctype html><html><body style="margin:0;background:#10070b;color:#cbbec2;font:13px Arial;padding:22px">Validate CSS, then open the isolated preview.</body></html>'}/></div>
        <div className="udms-version"><b>Local version</b><strong>{drafts[pageId]?.version ?? 0}</strong><span>{drafts[pageId]?.updatedAt ? new Date(drafts[pageId].updatedAt).toLocaleString() : 'No saved version in this session'}</span></div>
        <div className="udms-note"><b>Production promotion</b><p>Static GitHub Pages cannot safely write repository files from this browser. Export the package for review; only an approved, reviewed commit to <code>main</code> can promote it. No access token or deployment secret is stored here.</p></div>
      </section>
    </div>
  </section>;
}
