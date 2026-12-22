import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const classify = file => {
  const ext = path.extname(file).slice(1).toLowerCase() || path.basename(file).toLowerCase();
  const base = path.basename(file).toLowerCase();
  const archive = /(^|\/)(backup|backups|archive|archives)(\/|$)/i.test(file) || /\.bak\./i.test(file);
  const protectedFile = /(^|\/)(supabase|migrations|functions)(\/|$)/i.test(file) || /(^|\/)(\.env|.*secret.*|.*credential.*)/i.test(file) || /bridge|wallet|withdraw|deposit|turnover|reward|settlement|cron|auth|session|financial|game.*engine/i.test(file);
  let kind = ext.toUpperCase();
  let area = 'Site';
  let designAccess = 'inspect-only';
  if (archive) { area = 'Archive'; designAccess = 'archive-readonly'; }
  else if (protectedFile || ext === 'sql') { area = 'Backend / Protected'; designAccess = 'protected-readonly'; }
  else if (['css','scss','sass','less'].includes(ext)) { area = 'Player Design'; designAccess = 'css-draft-only'; }
  else if (file.startsWith('app/Admin/')) area = 'Admin UI';
  else if (file.startsWith('components/')) area = 'Components';
  else if (file.startsWith('public/')) area = 'Assets';
  else if (file.startsWith('app/')) area = 'Player Pages';
  if (base === 'package-lock.json' || base === 'tsconfig.json' || base === 'next.config.js' || base === 'next.config.ts') designAccess = 'inspect-only';
  const full = path.join(root, file);
  let size = 0;
  try { size = fs.statSync(full).size; } catch {}
  const entry = { path: file, size, extension: ext, kind, area, designAccess, canEditInBrowser: false };
  if (designAccess === 'css-draft-only') entry.sourceUrl = 'https://raw.githubusercontent.com/' + process.env.GITHUB_REPOSITORY + '/main/' + file.split('/').map(encodeURIComponent).join('/');
  return entry;
};
const entries = tracked.filter(file => !file.startsWith('node_modules/')).sort().map(classify);
const payload = { schemaVersion: 2, generatedFrom: 'GitHub main recursive tracked file tree at build time', baseCommit: execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(), generatedAt: new Date().toISOString(), totalFiles: entries.length, entries };
fs.writeFileSync(path.join(root,'components/design-management/file-registry.json'), JSON.stringify(payload,null,2)+'\n');
console.log('Generated UDMS registry for ' + entries.length + ' tracked files.');
