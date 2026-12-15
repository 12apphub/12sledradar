// Copies the web app (repo root) into www/ for the iPhone build.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const www = join(here, 'www');
rmSync(www, { recursive: true, force: true });
mkdirSync(www);
for (const f of ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png', 'LICENSE', 'privacy.html', 'support.html', 'tracks', 'trails', 'lib']) {
  const src = join(root, f);
  if (existsSync(src)) cpSync(src, join(www, f), { recursive: true });
}
cpSync(join(here, 'runners'), join(www, 'runners'), { recursive: true });
console.log('www ready');
