'use client';

import { useMemo, useState } from 'react';

type Props = { pageLabel: string; pagePath: string };
type Mode = 'full-page' | 'section';
const MAX_HTML = 1_000_000;
const MAX_CSS = 150_000;
const SKYCRASH_REQUIRED_SLOTS = ['header','recent-rounds','game-stage','bet-deck','footer','drawer','modal'];
const BLOCKED_CSS = /@import\b|url\s*\(|expression\s*\(|javascript\s*:|behavior\s*:|-moz-binding|<\s*\/?\s*(script|iframe|object|embed)\b|<\/style/i;

function safeDocument(source: string, css: string, title: string) {
  if (typeof DOMParser === 'undefined') throw new Error('HTML preview is available in a browser only.');
  if (source.length > MAX_HTML) throw new Error('HTML exceeds the 1 MB limit.');
  if (css.length > MAX_CSS || BLOCKED_CSS.test(css)) throw new Error('CSS is too large or contains a blocked resource/executable pattern.');
  const parsed = new DOMParser().parseFromString(source, 'text/html');
  parsed.querySelectorAll('script,iframe,object,embed,portal,base,meta[http-equiv],link').forEach(node => node.remove());
  parsed.querySelectorAll('*').forEach(element => {
    Array.from(element.attributes).forEach(attribute => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || ((name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') && /^\s*(javascript:|data:text\/html)/i.test(value))) element.removeAttribute(attribute.name);
      if (name === 'style' && BLOCKED_CSS.test(value)) element.removeAttribute(attribute.name);
    });
    if (element instanceof HTMLFormElement) { element.removeAttribute('action'); element.setAttribute('autocomplete','off'); }
    if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
      element.setAttribute('disabled',''); element.setAttribute('tabindex','-1');
    }
    if (element instanceof HTMLAnchorElement) { element.removeAttribute('href'); element.setAttribute('tabindex','-1'); }
  });
  const embeddedStyles = Array.from(parsed.querySelectorAll('style')).map(style => style.textContent || '').join('\n');
  if (embeddedStyles.length > MAX_CSS || BLOCKED_CSS.test(embeddedStyles)) {
    throw new Error('Embedded HTML styles exceed 150 KB or contain a blocked resource/executable pattern.');
  }
  parsed.querySelectorAll('style').forEach(style => style.remove());
  const cssText = (embeddedStyles + '\n' + css).replace(/<\/style/gi, '');
  const titleText = title.replace(/[<>&"]/g, '');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + titleText + ' — isolated preview</title><style>html,body{min-height:100%;margin:0}*{box-sizing:border-box}body{overflow-x:hidden}button,input,select,textarea{opacity:.85}</style><style>' + cssText + '</style></head><body>' + (parsed.body?.innerHTML || '') + '</body></html>';
}

export default function DesignReplacementStudio({ pageLabel, pagePath }: Props) {
  const [mode, setMode] = useState<Mode>('full-page');
  const [html, setHtml] = useState('');
  const [css, setCss] = useState('');
  const [selector, setSelector] = useState('');
  const [originalHtml, setOriginalHtml] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Upload an HTML file or paste HTML/CSS to start. Nothing is published.');
  const [issues, setIssues] = useState<string[]>([]);
  const [hasBackup, setHasBackup] = useState(false);

  const ready = useMemo(() => html.trim().length > 0 && (mode === 'full-page' || selector.trim().length > 0), [html, mode, selector]);

  const readFile = async (file?: File, type: 'html' | 'css' = 'html') => {
    if (!file) return;
    const limit = type === 'html' ? MAX_HTML : MAX_CSS;
    if (file.size > limit) { setIssues([type === 'html' ? 'HTML file exceeds 1 MB.' : 'CSS file exceeds 150 KB.']); return; }
    if (type === 'html' && !/\.html?$/i.test(file.name) && file.type !== 'text/html') { setIssues(['Choose an .html file.']); return; }
    if (type === 'css' && !/\.css$/i.test(file.name) && file.type !== 'text/css') { setIssues(['Choose a .css file.']); return; }
    const value = await file.text();
    if (type === 'html') setHtml(value); else setCss(value);
    setIssues([]);
    setStatus((type === 'html' ? 'HTML' : 'CSS') + ' loaded into a local draft. The live site is unchanged.');
  };

  const loadCurrentPage = async () => {
    setBusy(true); setIssues([]);
    try {
      const response = await fetch(pagePath, { method: 'GET', credentials: 'omit', cache: 'no-store', headers: { Accept: 'text/html' } });
      if (!response.ok) throw new Error('Current page returned HTTP ' + response.status + '.');
      const url = new URL(response.url || pagePath, window.location.origin);
      if (url.origin !== window.location.origin) throw new Error('Page redirected outside this website.');
      const source = await response.text();
      if (!source.trim() || source.length > MAX_HTML) throw new Error('Current page HTML is empty or exceeds 1 MB.');
      setOriginalHtml(source); setHasBackup(true);
      setStatus('Original ' + pageLabel + ' snapshot loaded as a local backup. It is not a restorable source-code backup.');
    } catch (error) {
      setIssues([error instanceof Error ? error.message : String(error)]);
    } finally { setBusy(false); }
  };

  const makePreview = () => {
    setIssues([]);
    try {
      if (!html.trim()) throw new Error('Upload or paste the new HTML first.');
      if (html.length > MAX_HTML) throw new Error('HTML exceeds the 1 MB limit.');
      if (css.length > MAX_CSS || BLOCKED_CSS.test(css)) throw new Error('CSS exceeds 150 KB or contains blocked external resources/executable patterns.');
      let source = html;
      if (mode === 'full-page' && pagePath === '/PlayGames/SkyCrashPro/') {
        const incoming = new DOMParser().parseFromString(html, 'text/html');
        const found = SKYCRASH_REQUIRED_SLOTS.map(slot => ({ slot, count: incoming.querySelectorAll('[data-udms-slot="' + slot + '"]').length }));
        const missing = found.filter(item => item.count === 0).map(item => item.slot);
        const duplicates = found.filter(item => item.count > 1).map(item => item.slot);
        if (missing.length || duplicates.length) {
          const details = [...(missing.length ? ['Missing required slots: ' + missing.join(', ')] : []), ...(duplicates.length ? ['Duplicate slots: ' + duplicates.join(', ')] : [])];
          throw new Error('SkyCrash compatibility check failed. ' + details.join('. ') + '. Required slot names: ' + SKYCRASH_REQUIRED_SLOTS.join(', ') + '.');
        }
      }
      if (mode === 'section') {
        if (!originalHtml) throw new Error('Load the current page snapshot first.');
        if (!selector.trim()) throw new Error('Enter the CSS selector of the section to replace.');
        const base = new DOMParser().parseFromString(originalHtml, 'text/html');
        const target = base.querySelector(selector);
        if (!target) throw new Error('The selector was not found in the current page snapshot. Check the selector; no replacement was made.');
        const incoming = new DOMParser().parseFromString(html, 'text/html');
        const replacement = incoming.body?.innerHTML.trim() || html;
        const fragment = base.createElement('template');
        fragment.innerHTML = replacement;
        target.replaceWith(fragment.content.cloneNode(true));
        source = '<!doctype html><html><head>' + (base.head?.innerHTML || '') + '</head><body>' + base.body.innerHTML + '</body></html>';
      }
      const result = safeDocument(source, css, pageLabel + ' replacement preview');
      setPreview(result);
      setStatus((mode === 'full-page' ? 'Full-page' : 'Section') + ' isolated visual preview ready. SkyCrash required slot names are checked when applicable. This is not a live React/component integration test; original files remain unchanged.');
    } catch (error) {
      setPreview('');
      setIssues([error instanceof Error ? error.message : String(error)]);
      setStatus('Preview could not be generated. No live page was changed.');
    }
  };

  const exportPackage = () => {
    if (!preview) { setIssues(['Generate a successful preview before exporting.']); return; }
    const payload = {
      format: 'casino-udms-replacement-package',
      schemaVersion: 1,
      page: { label: pageLabel, path: pagePath },
      mode,
      sectionSelector: mode === 'section' ? selector.trim() : null,
      html,
      css,
      originalSnapshotCaptured: hasBackup,
      exportedAt: new Date().toISOString(),
      publishStatus: 'manual-review-and-owner-approval-required',
      safety: 'No scripts executed. No source files or backend functions modified.',
      requiredSlots: pagePath === '/PlayGames/SkyCrashPro/' && mode === 'full-page' ? SKYCRASH_REQUIRED_SLOTS : [],
      compatibilityStatus: pagePath === '/PlayGames/SkyCrashPro/' && mode === 'full-page' ? 'required-slot-presence-checked-only-runtime-react-handler-mapping-not-yet-verified' : 'isolated-static-preview-only'
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'udms-' + pagePath.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'') + '-replacement.json';
    anchor.click(); URL.revokeObjectURL(url);
    setStatus('Replacement package exported for code review. It is not deployed to the live website.');
  };

  return <section className="udms-panel udms-replacement">
    <div className="udms-panel-title"><span>R</span><div><h3>Universal Design Replacement Studio</h3><p>HTML/CSS import · full page or section · isolated preview · export for review</p></div></div>
    <div className="udms-replacement-mode">
      <button type="button" className={mode === 'full-page' ? 'active' : ''} onClick={() => {setMode('full-page');setPreview('');}}>Full Page Replacement</button>
      <button type="button" className={mode === 'section' ? 'active' : ''} onClick={() => {setMode('section');setPreview('');}}>Section Replacement</button>
    </div>
    <div className="udms-replacement-note"><b>Selected page:</b> {pageLabel} <code>{pagePath}</code><br/>Only a preview/package is created here. Live files are not overwritten.</div>
    {mode === 'section' && <><label htmlFor="udms-replace-selector">Which existing section should be replaced?</label><input id="udms-replace-selector" className="udms-replace-input" value={selector} onChange={event => setSelector(event.target.value)} placeholder="Example: .site-header or #promo-card"/><button type="button" className="udms-replace-secondary" disabled={busy} onClick={() => void loadCurrentPage()}>{busy ? 'Loading…' : 'Load current page & save preview backup'}</button></>}
    <label>New HTML file</label><input className="udms-replace-file" type="file" accept=".html,.htm,text/html" onChange={event => void readFile(event.target.files?.[0], 'html')}/>
    <label htmlFor="udms-replace-html">Or paste new HTML code</label><textarea id="udms-replace-html" value={html} onChange={event => setHtml(event.target.value)} placeholder="<section class=&quot;new-design&quot;>...</section>" spellCheck={false}/>
    <label>Optional CSS file</label><input className="udms-replace-file" type="file" accept=".css,text/css" onChange={event => void readFile(event.target.files?.[0], 'css')}/>
    <label htmlFor="udms-replace-css">Or paste CSS code</label><textarea id="udms-replace-css" value={css} onChange={event => setCss(event.target.value)} placeholder=".new-design { background: #080507; color: #fff; }" spellCheck={false}/>
    <div className="udms-actions"><button type="button" disabled={!ready || (mode === 'section' && !originalHtml)} onClick={makePreview}>Generate replacement preview</button><button type="button" className="udms-secondary" disabled={!preview} onClick={exportPackage}>Export review package</button></div>
    {issues.length > 0 && <div className="udms-errors" role="alert"><b>Needs attention</b>{issues.map(issue => <p key={issue}>{issue}</p>)}</div>}
    <p className="udms-status" role="status">{status}</p>
    {preview && <><div className="udms-replacement-preview-title"><b>Isolated replacement preview</b><span>Scripts disabled · forms and links disabled</span></div><iframe className="udms-replacement-frame" title="Isolated design replacement preview" sandbox="" srcDoc={preview}/></>}
    <div className="udms-note"><b>Compatibility and publishing</b><p>Imported HTML is visual markup only. This preview deliberately does not run JavaScript, forms, links, login, wallet or game APIs. For SkyCrash full-page templates, each required data-udms-slot must appear exactly once: header, recent-rounds, game-stage, bet-deck, footer, drawer, modal. Passing this check confirms slot names only; it does not prove that React components or event handlers are mounted. Runtime component mapping and interaction tests are still required before production integration. The captured page snapshot is a preview backup, not a complete source-code rollback.</p></div>
  </section>;
}
