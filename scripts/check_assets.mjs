// Verifies that the offline cache list in sw.js matches the files the app actually loads.
// Run: node scripts/check_assets.mjs   (exits 1 on any mismatch)
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];

const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const assetsMatch = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
if (!assetsMatch) { console.error('sw.js: ASSETS array not found'); process.exit(1); }
const assets = [...assetsMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const assetSet = new Set(assets.map((a) => a.replace(/^\.\//, '')));
if (!/const CACHE = 'medmove-v\d+'/.test(sw)) problems.push('sw.js: CACHE name missing or not versioned (medmove-vN)');

// 1. Every listed asset exists on disk.
for (const a of assets) {
  if (a === './') continue;
  if (!existsSync(join(ROOT, a.replace(/^\.\//, '')))) problems.push(`asset listed in sw.js is missing: ${a}`);
}

// 2. Every module reachable from js/app.js by static or dynamic import is in ASSETS.
const seen = new Set();
const queue = ['js/app.js'];
while (queue.length) {
  const rel = queue.pop();
  if (seen.has(rel)) continue;
  seen.add(rel);
  if (!assetSet.has(rel)) problems.push(`module loaded by the app but not cached offline: ${rel}`);
  const src = readFileSync(join(ROOT, rel), 'utf8');
  for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const target = relative(ROOT, resolve(dirname(join(ROOT, rel)), spec)).split('\\').join('/');
    queue.push(target);
  }
  // Dynamic imports: import('./views/exams.js')
  for (const m of src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const target = relative(ROOT, resolve(dirname(join(ROOT, rel)), spec)).split('\\').join('/');
    queue.push(target);
  }
}

// 3. Manifest icons exist and are cached.
const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.webmanifest'), 'utf8'));
for (const ic of manifest.icons || []) {
  if (!existsSync(join(ROOT, ic.src))) problems.push(`manifest icon missing on disk: ${ic.src}`);
  if (!assetSet.has(ic.src)) problems.push(`manifest icon not cached offline: ${ic.src}`);
}

// 4. index.html references exist.
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
  const p = m[1].replace(/^\.\//, '').replace(/^\//, '');
  if (!existsSync(join(ROOT, p))) problems.push(`index.html references a missing file: ${m[1]}`);
}

if (problems.length) {
  console.error('check_assets FAILED:');
  for (const p of problems) console.error(' -', p);
  process.exit(1);
}
console.log(`check_assets OK: ${assets.length} cached entries, ${seen.size} app modules, ${(manifest.icons || []).length} manifest icons`);
