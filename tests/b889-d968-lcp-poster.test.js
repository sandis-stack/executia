/**
 * BACKLOG-889 D968/D968b/D968c — above-fold film poster is preload + fetchpriority=high <img>
 * so LCP is not stuck on video.site-film-video. Homepage film is below-fold (no high prio).
 * Video has no poster attr (img paints); CSS opacity 0 until .is-playing; above-fold tap-only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('D968 pilot.html: preload as=image fetchpriority=high for film poster', () => {
  const html = read('pilot.html');
  const preloads = [...html.matchAll(/<link\b[^>]*\brel="preload"[^>]*>/g)].map((m) => m[0]);
  const imagePreloads = preloads.filter((t) => /\bas="image"/.test(t));
  assert.equal(imagePreloads.length, 1, 'exactly one preload as=image');
  const tag = imagePreloads[0];
  assert.match(tag, /\bimagesrcset="/);
  assert.match(tag, /executia-one-double-payment-poster-721\.avif 721w/);
  assert.match(tag, /executia-one-double-payment-poster-854\.avif 854w/);
  assert.match(tag, /executia-one-double-payment-poster-1280\.avif 1280w/);
  assert.match(tag, /executia-one-double-payment-poster-1920\.avif 1920w/);
  assert.match(tag, /\btype="image\/avif"/);
  assert.match(tag, /\bfetchpriority="high"/);
});

test('D968c index.html: NO preload of below-fold film poster (hero LCP)', () => {
  const html = read('index.html');
  assert.doesNotMatch(
    html,
    /rel="preload"[^>]*href="\/assets\/film\/executia-the-missing-layer-poster\.jpg"/,
  );
  assert.doesNotMatch(
    html,
    /href="\/assets\/film\/executia-the-missing-layer-poster\.jpg"[^>]*rel="preload"/,
  );
});

test('D968 pilot.html: site-film-poster img fetchpriority=high before video; video preload=none, no poster attr', () => {
  const html = read('pilot.html');
  const frame = html.match(/<div class="site-film-frame"[\s\S]*?<video class="site-film-video"[\s\S]*?<\/video>/);
  assert.ok(frame, 'pilot: frame+video');
  const block = frame[0];
  const imgIdx = block.indexOf('class="site-film-poster"');
  const vidIdx = block.indexOf('class="site-film-video"');
  assert.ok(imgIdx >= 0 && vidIdx > imgIdx, 'pilot: poster img before video');
  assert.match(
    block,
    /<img class="site-film-poster"[^>]*src="\/assets\/film\/executia-one-double-payment-poster\.jpg"[^>]*fetchpriority="high"/,
  );
  assert.match(block, /<img class="site-film-poster"[^>]*width="1920"[^>]*height="1080"/);
  assert.doesNotMatch(block, /<img class="site-film-poster"[^>]*loading="lazy"/);
  assert.match(block, /decoding="sync"/);
  const v = block.match(/<video class="site-film-video"[^>]*>/);
  assert.ok(v);
  assert.ok(v[0].includes('preload="none"'), 'video preload=none');
  assert.ok(!/\sposter=/.test(v[0]), 'video has no poster attr (img paints)');
});

test('D968b index.html: site-film-poster img without fetchpriority=high; video no poster attr', () => {
  const html = read('index.html');
  const frame = html.match(/<div class="site-film-frame"[\s\S]*?<video class="site-film-video"[\s\S]*?<\/video>/);
  assert.ok(frame, 'index: frame+video');
  const block = frame[0];
  assert.match(block, /<img class="site-film-poster"[^>]*src="\/assets\/film\/executia-the-missing-layer-poster\.jpg"/);
  assert.doesNotMatch(block, /<img class="site-film-poster"[^>]*fetchpriority="high"/);
  const v = block.match(/<video class="site-film-video"[^>]*>/);
  assert.ok(v);
  assert.ok(v[0].includes('preload="none"'), 'video preload=none');
  assert.ok(!/\sposter=/.test(v[0]), 'video has no poster attr');
});

test('D968d index.html: below-fold film — lazy poster + deferred site-film.css', () => {
  const html = read('index.html');
  assert.match(
    html,
    /<link\s+rel="stylesheet"\s+href="\/assets\/site-film\.css"\s+media="print"\s+onload="this\.media='all'"\s*\/?>/,
  );
  assert.match(
    html,
    /<img class="site-film-poster"[^>]*src="\/assets\/film\/executia-the-missing-layer-poster\.jpg"[^>]*loading="lazy"/,
  );
});

test('D968/D968b site-film.css: poster absolute; video opacity 0 until .is-playing', () => {
  const css = read('assets/site-film.css');
  assert.match(css, /\.site-film-poster\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.site-film-poster\s*\{[^}]*object-fit:\s*contain/);
  assert.match(css, /\.site-film-video\s*\{[^}]*opacity:\s*0/);
  assert.match(css, /\.site-film\.is-playing\s+\.site-film-poster\s*\{[^}]*visibility:\s*hidden/);
  assert.match(css, /\.site-film\.is-playing\s+\.site-film-video\s*\{[^}]*opacity:\s*1/);
});

test('D968b site-film.js: requireTapForStart when intersecting at boot; strips video poster', () => {
  const js = read('assets/site-film.js');
  assert.match(js, /site-film-poster/);
  assert.match(js, /syncPoster/);
  assert.match(js, /requireTapForStart/);
  assert.match(js, /sawFirstIntersection/);
  assert.match(js, /removeAttribute\(\s*['"]poster['"]\s*\)/);
  assert.match(js, /classList\.toggle\(\s*['"]is-playing['"]/);
  assert.match(js, /restorePoster[\s\S]*syncPoster/);
});

test('D968p pilot.html: poster preload before inline Inter; no Google Inter css2; no font preload; faces 400–800 swap', () => {
  const html = read('pilot.html');
  const pre = html.search(/rel="preload"[^>]*as="image"/);
  const face = html.indexOf('@font-face{font-family:Inter');
  assert.ok(pre >= 0, 'poster preload present');
  assert.ok(face > pre, 'poster preload before first Inter @font-face');
  assert.doesNotMatch(html, /fonts\.googleapis\.com\/css2\?family=Inter/);
  assert.doesNotMatch(html, /rel="preload"[^>]*as="font"/);
  const faces = [...html.matchAll(/@font-face\{font-family:Inter;[^}]+\}/g)].map((m) => m[0]);
  const weights = faces.map((f) => {
    const w = f.match(/font-weight:(\d+)/);
    return w ? Number(w[1]) : null;
  }).sort((a, b) => a - b);
  assert.deepEqual(weights, [400, 500, 600, 700, 800]);
  for (const f of faces) {
    assert.match(f, /font-display:swap/);
    assert.match(f, /src:url\(\/assets\/fonts\/inter\/inter-latin\.woff2\)/);
  }
});

// D968p — index self-hosts Inter 400/600/700; Source Serif 4 deferred link stays.
test('D968p index.html: inline Inter 400/600/700 swap; no Google Inter; no font preload; Source Serif deferred', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /fonts\.googleapis\.com\/css2\?family=Inter/);
  assert.doesNotMatch(html, /inter-selfhost\.css/);
  assert.doesNotMatch(html, /rel="preload"[^>]*as="font"/);
  const faces = [...html.matchAll(/@font-face\{font-family:Inter;[^}]+\}/g)].map((m) => m[0]);
  const weights = faces.map((f) => {
    const w = f.match(/font-weight:(\d+)/);
    return w ? Number(w[1]) : null;
  }).sort((a, b) => a - b);
  assert.deepEqual(weights, [400, 600, 700]);
  for (const f of faces) {
    assert.match(f, /font-display:swap/);
    assert.match(f, /src:url\(\/assets\/fonts\/inter\/inter-latin\.woff2\)/);
  }
  assert.match(
    html,
    /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Source\+Serif\+4:[^"]*"\s+rel="stylesheet"\s+media="print"\s+onload="this\.media='all'"/,
  );
});

test('D968p 18 LH pages + apps/proofs: Inter self-host display rules', () => {
  const legal = new Set(['about.html', 'contact.html', 'privacy.html', 'cookies.html', 'gdpr.html', 'terms.html']);
  const pages = [
    'about.html', 'contact.html', 'cookies.html', 'definition.html', 'docs.html', 'engine.html',
    'gdpr.html', 'global.html', 'index.html', 'institutional.html', 'one.html', 'pilot.html',
    'privacy.html', 'proof.html', 'request.html', 'standard.html', 'support.html', 'terms.html',
  ];
  for (const page of pages) {
    const html = read(page);
    assert.doesNotMatch(html, /fonts\.googleapis\.com\/css2\?family=Inter/, page);
    const faces = [...html.matchAll(/@font-face\{font-family:Inter;[^}]+\}/g)].map((m) => m[0]);
    assert.ok(faces.length > 0, `${page}: inline Inter faces`);
    const expect = legal.has(page) ? 'optional' : 'swap';
    for (const f of faces) {
      assert.match(f, new RegExp(`font-display:${expect}`), `${page} face display`);
    }
  }
  for (const page of ['apps/life/index.html', 'proofs/invoice-proof/index.html', 'proofs/life-proof/index.html']) {
    const html = read(page);
    assert.match(html, /\/assets\/inter-selfhost\.css/, page);
  }
  const css = read('assets/inter-selfhost.css');
  const faces = [...css.matchAll(/@font-face\s*\{[^}]+\}/g)].map((m) => m[0]);
  assert.ok(faces.length > 0, 'inter-selfhost faces');
  for (const f of faces) {
    assert.match(f, /font-display:\s*swap/);
  }
});

// Vendored per-weight files stay; shared inter-latin.woff2 is the referenced file.
test('D968p assets/fonts/inter: per-weight files + inter-latin.woff2 sha; no page refs inter-latin-N', () => {
  for (const w of [400, 500, 600, 700]) {
    const buf = readFileSync(join(root, `assets/fonts/inter/inter-latin-${w}.woff2`));
    assert.ok(buf.byteLength > 1000, `inter-latin-${w}.woff2 size`);
  }
  const shared = readFileSync(join(root, 'assets/fonts/inter/inter-latin.woff2'));
  assert.equal(shared.byteLength, 48432);
  assert.equal(
    createHash('sha256').update(shared).digest('hex'),
    'c940764593d0fe5d596be327ca7558855e018039fb78509aa21921fd3644c3e4',
  );
  const css = read('assets/inter-selfhost.css');
  assert.match(css, /font-family:Inter/);
  const pages = [
    'about.html', 'contact.html', 'cookies.html', 'definition.html', 'docs.html', 'engine.html',
    'gdpr.html', 'global.html', 'index.html', 'institutional.html', 'one.html', 'pilot.html',
    'privacy.html', 'proof.html', 'request.html', 'standard.html', 'support.html', 'terms.html',
    'apps/life/index.html', 'proofs/invoice-proof/index.html', 'proofs/life-proof/index.html',
  ];
  for (const page of pages) {
    assert.doesNotMatch(read(page), /inter-latin-\d/, page);
  }
});
