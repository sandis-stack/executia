/** BACKLOG-576 — N1–N2 nits after #575. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function walkServed(dir, acc = []) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.name === 'node_modules' || name.name === 'drafts' || name.name.startsWith('.')) continue;
    if (name.name === 'index.legacy.html') continue;
    const p = join(dir, name.name);
    if (name.isDirectory()) walkServed(p, acc);
    else if (/\.(html|js)$/.test(name.name) || dir.endsWith('/api') || dir.includes('/api/')) acc.push(p);
  }
  return acc;
}

test('N1 proof journey CTA is Request a pilot (no Institutional / Request Pilot)', () => {
  const ej = read('assets/executive-journey.js');
  assert.match(ej, /proof:\s*\{\s*label:\s*'Request a pilot'/);
  assert.doesNotMatch(ej, /Request Institutional Pilot/);
  const served = walkServed(root).filter((p) => /\/(assets|api)\//.test(p) || p.endsWith('.html'));
  for (const file of served) {
    const text = readFileSync(file, 'utf8');
    // drafts/ and index.legacy.html excluded by walk
    assert.doesNotMatch(text, /Request Institutional Pilot/, file);
    assert.doesNotMatch(text, /Request Pilot(?! a)/, file);
  }
});

test('N2/#655 → #888 film slot: one-finance film above the form, poster, no placeholder', () => {
  const html = read('pilot.html');
  assert.match(html, /<section class="section soft pf-film" aria-label="Pilot film">/);
  assert.doesNotMatch(html, /<!--\s*<section class="section soft pf-film"/);
  assert.match(html, /preload="none"/);
  assert.match(html, /\bmuted\b/);
  // D968b: poster is the explicit <img.site-film-poster>, not video[poster].
  assert.match(html, /class="site-film-poster"[^>]*src="\/assets\/film\/executia-one-double-payment-poster\.jpg"/);
  assert.match(html, /src="\/assets\/film\/executia-one-double-payment-web\.mp4"/);
  assert.doesNotMatch(html, /pilot-film-slot\.js|executia-pilot-film-v3\.2/);
  assert.doesNotMatch(html, /pf-film-placeholder/);
  // film section sits above the request form
  assert.ok(html.indexOf('class="section soft pf-film"') < html.indexOf('id="request-form"'));
});
