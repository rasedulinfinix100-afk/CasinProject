'use client';

import { useMemo, useState } from 'react';
import './DesignManagement.css';
import FILE_REGISTRY from './file-registry.json';
import UniversalVisualEditor from './UniversalVisualEditor';
import DesignReplacementStudio from './DesignReplacementStudio';

type PlayerPage = { id: string; label: string; path: string };
type DesignDraft = { pageId: string; css: string; updatedAt: string; version: number };
const PLAYER_PAGES: PlayerPage[] = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'login', label: 'Login', path: '/User/Account/login/' },
  { id: 'signup', label: 'Signup', path: '/User/Account/signup/' },
  { id: 'profile', label: 'Profile', path: '/User/Account/Profiles/' },
  { id: 'profile-details', label: 'Submit Details', path: '/User/Account/Profiles/Submit-Details/' },
  { id: 'referral', label: 'Referral', path: '/User/Account/Referral/' },
  { id: 'security', label: 'Security Settings', path: '/User/Account/Securitysetting/' },
  { id: 'deposit', label: 'Deposit', path: '/User/Wallets/Deposit/' },
  { id: 'withdrawal', label: 'Withdrawal', path: '/User/Wallets/Withdrawal/' },
  { id: 'transactions', label: 'Transactions', path: '/User/Wallets/Transactions/' },
  { id: 'turnover', label: 'Turnover', path: '/User/Wallets/Turnover/' },
  { id: 'reward', label: 'Reward', path: '/User/Reward/' },
  { id: 'bonus', label: 'Bonus', path: '/User/Bonus/' },
  { id: 'promotion', label: 'Promotion', path: '/User/Promotion/' },
  { id: 'level-up', label: 'Level Up', path: '/User/My/LevelUp/' },
  { id: 'bet-history', label: 'Bet History', path: '/User/My/BetHistory/' },
  { id: 'profit-loss', label: 'Profit & Loss', path: '/User/My/Profit-And-Loss/' },
  { id: 'notification', label: 'Notification', path: '/Notification/' },
  { id: 'aviator', label: 'Aviator', path: '/PlayGames/Aviator/' },
  { id: 'aviator-studio', label: 'Aviator Studio', path: '/PlayGames/AviatorStudio/' },
  { id: 'skycrash-pro', label: 'SkyCrash Pro', path: '/PlayGames/SkyCrashPro/' },
  { id: 'limbo', label: 'Limbo', path: '/Original/PlayGames/Limo/' },
  { id: 'jackpot-a', label: 'Jackpot A', path: '/PlayGames/Lotteryjackpot/Jackpota/' },
];
const STORAGE_KEY = 'casino:udms:drafts:v1';
const MAX_CSS_BYTES = 150_000;
const REGISTRY = FILE_REGISTRY.entries as Array<{path:string;size:number;extension:string;kind:string;area:string;designAccess:string;sourceUrl?:string}>;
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
        const declaration = nested.style;
        if (declaration) {
          for (const property of Array.from({ length: declaration.length }, (_, index) => declaration.item(index))) {
            const value = declaration.getPropertyValue(property);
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
  const [cssSearch, setCssSearch] = useState('');
  const [cssSearchIndex, setCssSearchIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, DesignDraft>>({});
  const [message, setMessage] = useState('Import CSS or start a new player-page design draft.');
  const [errors, setErrors] = useState<string[]>([]);
  const [previewDocument, setPreviewDocument] = useState(PREVIEW_PLACEHOLDER);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [registryQuery, setRegistryQuery] = useState('');
  const [cssTarget, setCssTarget] = useState('custom');
  const [targetLoading, setTargetLoading] = useState(false);
  const [registryArea, setRegistryArea] = useState('All areas');
  const [showArchives, setShowArchives] = useState(false);
  const registryAreas = useMemo(() => ['All areas', ...Array.from(new Set(REGISTRY.filter(item => showArchives || item.designAccess !== 'archive-readonly').map(item => item.area))).sort()], [showArchives]);
  const visibleRegistry = useMemo(() => REGISTRY.filter(item => (showArchives || item.designAccess !== 'archive-readonly') && (registryArea === 'All areas' || item.area === registryArea) && (!registryQuery.trim() || item.path.toLowerCase().includes(registryQuery.toLowerCase()))).slice(0, 160), [registryArea, registryQuery, showArchives]);
  const page = PLAYER_PAGES.find(item => item.id === pageId) ?? PLAYER_PAGES[0];
  const validationErrors = useMemo(() => validateCss(css), [css]);
  const cssMatches = useMemo(() => {
    const query = cssSearch.trim().toLowerCase();
    if (!query) return [];
    const source = css.toLowerCase();
    const matches: number[] = [];
    let from = 0;
    while (from <= source.length - query.length) {
      const found = source.indexOf(query, from);
      if (found < 0) break;
      matches.push(found);
      from = found + Math.max(1, query.length);
    }
    return matches;
  }, [css, cssSearch]);

  const goToCssMatch = (direction: -1 | 1) => {
    if (!cssMatches.length) return;
    const nextIndex = (cssSearchIndex + direction + cssMatches.length) % cssMatches.length;
    setCssSearchIndex(nextIndex);
    const editor = document.getElementById('udms-css') as HTMLTextAreaElement | null;
    if (editor) {
      editor.focus();
      editor.setSelectionRange(cssMatches[nextIndex], cssMatches[nextIndex] + cssSearch.trim().length);
      const before = css.slice(0, cssMatches[nextIndex]);
      const line = before.split('\\n').length;
      editor.scrollTop = Math.max(0, (line - 5) * 17);
    }
  };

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
    const draftKey = cssTarget === 'custom' ? pageId : cssTarget;
    const next: Record<string, DesignDraft> = { ...current, [draftKey]: { pageId: draftKey, css, updatedAt: new Date().toISOString(), version: (current[draftKey]?.version ?? 0) + 1 } };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setDrafts(next);
    setMessage('Draft saved in this browser only. It is not published to the live website.');
  };

  const loadDraft = () => {
    const stored = readDrafts();
    setDrafts(stored);
    const draftKey = cssTarget === 'custom' ? pageId : cssTarget;
    if (stored[draftKey]) { setCss(stored[draftKey].css); setMessage('Local draft loaded for ' + draftKey + '.'); }
    else setMessage('No saved local draft for this page.');
  };

  const exportPackage = () => {
    const found = validateCss(css);
    setErrors(found);
    if (found.length) return;
    const payload = { format: 'casino-udms-design-package', schemaVersion: 3, page: { id: page.id, path: page.path }, cssTarget, version: (drafts[pageId]?.version ?? 0) + 1, exportedAt: new Date().toISOString(), css, publishStatus: 'review-required', previewMode: 'static-html-read-only', validation: 'browser-cssom-and-security-checks' };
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
    <section className="udms-panel udms-registry"><div className="udms-panel-title"><span>00</span><div><h3>Complete repository file registry</h3><p>{REGISTRY.length} tracked files indexed · CSS drafts only · source files are read-only in this workspace.</p></div></div><div className="udms-registry-controls"><input aria-label="Search repository files" value={registryQuery} onChange={event => setRegistryQuery(event.target.value)} placeholder="Search file path…"/><select aria-label="Filter file area" value={registryArea} onChange={event => setRegistryArea(event.target.value)}>{registryAreas.map(area => <option key={area}>{area}</option>)}</select><label className="udms-archive-toggle"><input type="checkbox" checked={showArchives} onChange={event => {setShowArchives(event.target.checked);setRegistryArea('All areas');}}/> Include backup archive</label></div><div className="udms-registry-summary"><span>{REGISTRY.filter(item => item.designAccess === 'css-draft-only').length} CSS draft targets</span><span>{REGISTRY.filter(item => item.designAccess === 'inspect-only').length} inspect-only files</span><span>{REGISTRY.filter(item => item.designAccess === 'protected-readonly').length} protected files</span><span>{REGISTRY.filter(item => item.designAccess === 'archive-readonly').length} archived files</span></div><div className="udms-registry-list">{visibleRegistry.map(item => <div className="udms-registry-row" key={item.path}><span className="udms-registry-kind">{item.kind}</span>{item.designAccess === 'css-draft-only' ? <button type="button" className="udms-file-select" disabled={targetLoading} onClick={async () => { setTargetLoading(true); setCssTarget(item.path); setErrors([]); try { if (!item.sourceUrl) throw new Error('No public CSS source URL is recorded for this file.'); const response = await fetch(item.sourceUrl, { credentials: 'omit', cache: 'no-store' }); if (!response.ok) throw new Error('GitHub raw file returned ' + response.status); const content = await response.text(); if (content.length > MAX_CSS_BYTES) throw new Error('CSS exceeds 150 KB.'); setCss(content); setMessage('Loaded CSS source into a local draft editor: ' + item.path + '. The repository file is unchanged.'); } catch (error) { setMessage('Could not load CSS source: ' + String(error instanceof Error ? error.message : error)); } finally { setTargetLoading(false); } }}>{item.path}</button> : <code>{item.path}</code>}<span className={item.designAccess === 'css-draft-only' ? 'udms-access css' : 'udms-access'}>{item.designAccess === 'css-draft-only' ? 'CSS draft' : item.designAccess === 'protected-readonly' ? 'Protected' : item.designAccess === 'archive-readonly' ? 'Archive' : 'Read only'}</span></div>)}</div><p className="udms-status">Showing {visibleRegistry.length} of {REGISTRY.filter(item => showArchives || item.designAccess !== 'archive-readonly').length} matching files. CSS changes remain local drafts and do not overwrite repository files.</p></section>
    <UniversalVisualEditor css={css} setCss={setCss} />
    <DesignReplacementStudio pageLabel={page.label} pagePath={page.path} />
    <div className="udms-grid">
      <section className="udms-panel"><div className="udms-panel-title"><span>01</span><div><h3>Page mapping</h3><p>Choose an allowlisted player route.</p></div></div>
        <label htmlFor="udms-page">Player page</label><select id="udms-page" value={pageId} onChange={event => { setPageId(event.target.value); setErrors([]); setPreviewDocument(PREVIEW_PLACEHOLDER); }} >{PLAYER_PAGES.map(item => <option key={item.id} value={item.id}>{item.label} — {item.path}</option>)}</select>
        <div className="udms-route">Mapped route <b>{page.path}</b></div>
        <div className="udms-panel-title udms-import-title"><span>02</span><div><h3>CSS file editor</h3><p>{cssTarget === 'custom' ? 'Choose a CSS file from the registry above or import one.' : cssTarget} · local draft only.</p></div></div>
        <label className="udms-file"><input type="file" accept=".css,text/css" onChange={event => void onImport(event.target.files?.[0])}/>Choose CSS file</label>
        <label htmlFor="udms-css-search">Find in CSS</label><div className="udms-css-search"><input id="udms-css-search" type="search" value={cssSearch} onChange={event => { setCssSearch(event.target.value); setCssSearchIndex(0); }} placeholder="Search CSS, e.g. behavior or expression("/><span className="udms-css-match-count">{cssSearch.trim() ? (cssMatches.length ? `${Math.min(cssSearchIndex + 1, cssMatches.length)} of ${cssMatches.length}` : '0 matches') : 'Enter a word'}</span><button type="button" className="udms-secondary" disabled={!cssMatches.length} onClick={() => goToCssMatch(-1)}>Previous</button><button type="button" className="udms-secondary" disabled={!cssMatches.length} onClick={() => goToCssMatch(1)}>Next</button></div>\n        <label htmlFor="udms-css">CSS editor</label><textarea id="udms-css" spellCheck={false} value={css} onChange={event => setCss(event.target.value)} placeholder={'/* Add scoped player-page styles */\n[data-udms-page="home"] .example {\n  color: #fff;\n}'}/>
        <div className="udms-actions"><button type="button" onClick={validate}>Run advanced validation</button><button type="button" onClick={saveDraft}>Save local draft</button><button type="button" className="udms-secondary" onClick={loadDraft}>Load draft</button></div>
        {errors.length > 0 && <div className="udms-errors" role="alert"><b>Validation issues</b>{errors.map(item => <p key={item}>{item}</p>)}</div>}
        <p className="udms-status" role="status">{message}</p>
      </section>
      <section className="udms-panel"><div className="udms-panel-title"><span>03</span><div><h3>Actual page preview & version package</h3><p>Static HTML snapshot · sandboxed · read-only.</p></div></div>
        <div className="udms-preview-actions"><button type="button" disabled={previewLoading} onClick={() => void openPreview()}>{previewLoading ? 'Loading page…' : 'Open actual page preview'}</button><button type="button" className="udms-secondary" onClick={exportPackage}>Export package</button></div>
        <div className="udms-preview-frame"><iframe title="Read-only actual player page preview" sandbox="" srcDoc={previewDocument}/></div>
        <div className="udms-version"><b>Local version</b><strong>{drafts[cssTarget === 'custom' ? pageId : cssTarget]?.version ?? 0}</strong><span>{drafts[cssTarget === 'custom' ? pageId : cssTarget]?.updatedAt ? new Date(drafts[cssTarget === 'custom' ? pageId : cssTarget].updatedAt).toLocaleString() : 'No saved version in this session'}</span></div>
        <div className="udms-note"><b>Production promotion</b><p>Static GitHub Pages cannot safely write repository files from this browser. Export the package for review; only an approved, reviewed commit to <code>main</code> can promote it. No access token or deployment secret is stored here.</p></div>
      </section>
    </div>
  </section>;
}
