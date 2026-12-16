// Fails the build if any inline <script> in index.html has a syntax error (a broken script = blank app).
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'sr-'));
let n = 0, bad = 0;
for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (/type=["'](?!text\/javascript|module)/.test(m[1])) continue;
  const f = join(dir, `s${n++}.js`); writeFileSync(f, m[2]);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad++; console.error(String(e.stderr)); }
}
if (bad) { console.error(`::error::${bad} broken script(s) in index.html – not building`); process.exit(1); }
console.log(`index.html scripts OK (${n})`);
