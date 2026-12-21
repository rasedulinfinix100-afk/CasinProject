'use client';

import { useMemo, useState } from 'react';
import './DesignManagement.css';

type PlayerPage = { id: string; label: string; path: string };
type DesignDraft = { pageId: string; css: string; updatedAt: string; version: number };
const PLAYER_PAGES: PlayerPage[] = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'profile', label: 'Profile', path: '/User/Account/Profiles/' },
  { id: 'deposit', label: 'Deposit', path: '/User/Wallets/Deposit/' },
  { id: 'withdrawal', label: 'Withdrawal', path: '/User/Wallets/Withdrawal/' },
  { id: 'transactions', label: 'Transactions', path: '/User/Wallets/Transactions/' },
  { id: 'reward', label: 'Reward', path: '/User/Reward/' },
];
const STORAGE_KEY = 'casino:udms:drafts:v1';
const MAX_CSS_BYTES = 150_000;
const PREVIEW_PLACEHOLDER = '<!doctype html><html><body style="margin:0;background:#10070b;color:#cbbec2;font:13px Arial;padding:22px">Select a player page, validate CSS, then open its read-only page preview.</body></html>';
const FORBIDDEN = [
  { pattern: /@import\b/i, message: '@import is not allowed.' },
  { pattern: /@font-face\b/i, message: '@font-face is not allowed.' },
  { pattern: /@namespace\b/i, message: '@namespace is not allowed.' },
  { pattern: /@document\b/i, message: '@document is not allowed.' },
  { pattern: /url\s*\(/i, message: 'url() resources are not allowed.' },
  { pattern: /image-set\s*\(/i, message: 'image-set() resources are not allowed.' },
  { pattern: /expression\s*\(/i, message: 'CSS expressions are not allowed.' },
  { pattern: /javascript\s*:/i, message: 'javascript: content is not allowed.' },
  { pattern: /behavior\s*:/i, message: 'Legacy executable behavior is not allowed.' },
  { pattern: /-moz-binding\s*:/i, message: 'Executable bindings are not allowed.' },
  { pattern: /<\s*\/?\s*(script|iframe|object|embed|html|body)\b/i, message: 'HTML and executable elements are not CSS.' },
  { pattern: /<\/style/i, message: 'Style-tag termination is not allowed.' },
];

function validateCss(css: string): string[] {
  const errors: string[] = [];
  if (!css.trim()) return ['Add CSS before validating.'];
  if (new TextEncoder().encode(css).byteLength > MAX_CSS_BYTES) errors.push('CSS exceeds the 150 KB import limit.');
  const sourceWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const rule of FORBIDDEN) if (rule.pattern.test(sourceWithoutComments)) errors.push(rule.message);
  if (errors.length) return [...new Set(errors)];
  if (typeof CSSStyleSheet === 'undefined' || typeof CSSStyleSheet.prototype.replaceSync !== 'function') {
    return ['This browser does not support the advanced CSS parser. Use an up-to-date browser.'];
  }
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    if (sheet.cssRules.length === 0) errors.push('The browser CSS parser did not find any valid CSS rules.');
    const inspectRules = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        const normalized = rule.cssText;
        for (const check of FORBIDDEN) if (check.pattern.test(normalized)) errors.push(check.message);
        const nested = rule as CSSRule & { cssRules?: CSSRuleList; style?: CSSStyleDeclaration };
        if (nested.style) {
          for (const property of Array.from({ length: nested.style.length }, (_, index) => nested.style.item(index))) {
            const value = nested.style.getPropertyValue(property);
            for (const check of FORBIDDEN) if (check.pattern.test(property + ':' + value)) errors.push(check.message);
          }
        }
        if (nested.cssRules) inspectRules(nested.cssRules);
      }
    };
    inspectRules(sheet.cssRules);
  } catch {
    errors.push('CSS syntax could not be parsed. Check braces, selectors, declarations and at-rules.');
  }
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
  const [previewDocument, setPreviewDocument] = useState(PREVIEW_PLACEHOLDER);
  const [previewLoading, setPreviewLoading] = useState(false);
  const page = PLAYER_PAGES.find(item => item.id === pageId) ?? PLAYER_PAGES[0];
  const validationErrors = useMemo(() => validateCss(css), [css]);

  const onImport = async (file?: File) => {
    if (!file) return;
    setErrors([]);
    if (!/\.css$/i.test(file.name) && file.type !== 'text/css') { setErrors(['Only CSS files can be imported in this version.']); return; }
    if (file.size > MAX_CSS_BYTES) { setErrors(['CSS exceeds the 150 KB import limit.']); return; }
    const content = await file.text();
    setCss(content);
    setMessage('CSS imported locally. Run advanced validation before previewing or saving.');
  };

  const validate = () => {
    setErrors(validationErrors);
    setMessage(validationErrors.length ? 'Advanced validation failed. Fix the listed issues.' : 'Advanced CSS validation passed. The read-only page preview is available.');
    return validationErrors.length === 0;
  };

  const openPreview = async () => {
    if (!validate()) return;
    setPreviewLoading(true);
    setMessage('Loading the selected page’s static HTML snapshot without running its scripts or business APIs…');
    try {
      const response = await fetch(page.path, { method: 'GET', credentials: 'omit', cache: 'no-store', headers: { Accept: 'text/html' } });
      if (!response.ok) throw new Error('The static page could not be loaded (' + response.status + ').');
      const responseUrl = new URL(response.url || page.path, window.location.origin);
      if (responseUrl.origin !== window.location.origin) throw new Error('The preview source was redirected outside this website.');
      const html = await response.text();
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      if (!parsed.body || !parsed.body.innerHTML.trim()) throw new Error('The selected page returned no previewable HTML.');
      parsed.querySelectorAll('script, iframe, object, embed, portal, base, meta[http-equiv]').forEach(node => node.remove());
      parsed.querySelectorAll('*').forEach(element => {
        Array.from(element.attributes).forEach(attribute => {
          if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
        });
        if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
          element.setAttribute('disabled', '');
          element.setAttribute('tabindex', '-1');
        }
        if (element instanceof HTMLAnchorElement) {
          element.removeAttribute('href');
          element.setAttribute('tabindex', '-1');
        }
      });
      const stylesheets = Array.from(parsed.head.querySelectorAll('link[rel~="stylesheet"][href]'))
        .map(link => {
          try {
            const url = new URL(link.getAttribute('href') || '', responseUrl);
            return url.origin === window.location.origin ? url.href : '';
          } catch { return ''; }
        }).filter(Boolean);
      const inlineStyles = Array.from(parsed.querySelectorAll('style')).map(style => style.textContent || '').join('\n').replace(/<\/style/gi, '');
      const stylesheetMarkup = stylesheets.map(url => '<link rel="stylesheet" href="' + url.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">').join('');
      const bodyMarkup = parsed.body.innerHTML;
      const safePageCss = css.replace(/<\/style/gi, '');
      const documentHtml = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="' + window.location.origin + '/">' + stylesheetMarkup + '<style>' + inlineStyles + '</style><style>' + safePageCss + '</style><style>html{min-height:100%;}body{min-height:100%;margin:0!important;}*{pointer-events:none!important;cursor:default!important;}button,input,select,textarea{opacity:.9!important;}a{color:inherit!important;text-decoration:none!important;}</style><title>' + page.label + ' — read-only preview</title></head><body>' + bodyMarkup + '</body></html>';
      setPreviewDocument(documentHtml);
      setMessage(page.label + ' read-only preview loaded. Scripts, forms, links and page APIs are disabled; no account or wallet data was requested.');
    } catch (error) {
      setPreviewDocument('<!doctype html><html><body style="margin:0;padding:20px;background:#10070b;color:#ffb3be;font:13px Arial">Preview unavailable: ' + String(error instanceof Error ? error.message : error).replace(/[<>&"]/g, '') + '</body></html>');
      setMessage('The static page preview could not be loaded. No live page or business function was changed.');
    } finally {
      setPreviewLoading(false);
    }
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
    const payload = { format: 'casino-udms-design-package', schemaVersion: 2, page: { id: page.id, path: page.path }, version: (drafts[pageId]?.version ?? 0) + 1, exportedAt: new Date().toISOString(), css, publishStatus: 'review-required', previewMode: 'static-html-read-only', validation: 'browser-cssom-and-security-checks' };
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
    <header className="udms-heading"><div><span className="udms-eyebrow">PLAYER WEBSITE · ISOLATED DESIGN WORKSPACE</span><h2>Universal Design Management</h2><p>Preview the actual exported player page as a read-only snapshot, then validate CSS without running page scripts or business APIs.</p></div><span className="udms-local-pill">LOCAL DRAFTS</span></header>
    <div className="udms-safety"><strong>Protected systems are out of scope</strong><span>Login · Session · Wallet · Deposit · Withdrawal · Turnover · Rewards · Bridge · Games · SQL · Edge Functions · Cron</span><small>Preview uses static HTML only. Scripts, forms, links and API calls are disabled. Nothing here publishes a live design or changes existing application functions.</small></div>
    <div className="udms-grid">
      <section className="udms-panel"><div className="udms-panel-title"><span>01</span><div><h3>Page mapping</h3><p>Choose an allowlisted player route.</p></div></div>
        <label htmlFor="udms-page">Player page</label><select id="udms-page" value={pageId} onChange={event => { setPageId(event.target.value); setErrors([]); setPreviewDocument(PREVIEW_PLACEHOLDER); }} >{PLAYER_PAGES.map(item => <option key={item.id} value={item.id}>{item.label} — {item.path}</option>)}</select>
        <div className="udms-route">Mapped route <b>{page.path}</b></div>
        <div className="udms-panel-title udms-import-title"><span>02</span><div><h3>Import CSS</h3><p>CSS only · max 150 KB · parser + security checks.</p></div></div>
        <label className="udms-file"><input type="file" accept=".css,text/css" onChange={event => void onImport(event.target.files?.[0])}/>Choose CSS file</label>
        <label htmlFor="udms-css">CSS editor</label><textarea id="udms-css" spellCheck={false} value={css} onChange={event => setCss(event.target.value)} placeholder={'/* Add scoped player-page styles */\n[data-udms-page="home"] .example {\n  color: #fff;\n}'}/>
        <div className="udms-actions"><button type="button" onClick={validate}>Run advanced validation</button><button type="button" onClick={saveDraft}>Save local draft</button><button type="button" className="udms-secondary" onClick={loadDraft}>Load draft</button></div>
        {errors.length > 0 && <div className="udms-errors" role="alert"><b>Validation issues</b>{errors.map(item => <p key={item}>{item}</p>)}</div>}
        <p className="udms-status" role="status">{message}</p>
      </section>
      <section className="udms-panel"><div className="udms-panel-title"><span>03</span><div><h3>Actual page preview & version package</h3><p>Static HTML snapshot · sandboxed · read-only.</p></div></div>
        <div className="udms-preview-actions"><button type="button" disabled={previewLoading} onClick={() => void openPreview()}>{previewLoading ? 'Loading page…' : 'Open actual page preview'}</button><button type="button" className="udms-secondary" onClick={exportPackage}>Export package</button></div>
        <div className="udms-preview-frame"><iframe title="Read-only actual player page preview" sandbox="" srcDoc={previewDocument}/></div>
        <div className="udms-version"><b>Local version</b><strong>{drafts[pageId]?.version ?? 0}</strong><span>{drafts[pageId]?.updatedAt ? new Date(drafts[pageId].updatedAt).toLocaleString() : 'No saved version in this session'}</span></div>
        <div className="udms-note"><b>Production promotion</b><p>Static GitHub Pages cannot safely write repository files from this browser. Export the package for review; only an approved, reviewed commit to <code>main</code> can promote it. No access token or deployment secret is stored here.</p></div>
      </section>
    </div>
  </section>;
}
