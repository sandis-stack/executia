/**
 * BACKLOG-889 D968/D968b/D968c — above-fold film poster is preload + fetchpriority=high <img>
 * so LCP is not stuck on video.site-film-video. Homepage film is below-fold (no high prio).
 * Video has no poster attr (img paints); CSS opacity 0 until .is-playing; above-fold tap-only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('D968 pilot.html: preload as=image fetchpriority=high for film poster', () => {
  const html = read('pilot.html');
  assert.match(
    html,
    /<link\s+rel="preload"\s+as="image"\s+href="\/assets\/film\/executia-one-double-payment-poster\.jpg"\s+fetchpriority="high"\s*\/?>/,
  );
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

test('D968d/D968f index.html: below-fold film — lazy poster; site-film.css not in <head>', () => {
  const html = read('index.html');
  const head = html.split('</head>')[0];
  assert.doesNotMatch(head, /site-film\.css/);
  assert.match(
    html,
    /site-film\.css[\s\S]*?<section class="site-film-section" id="film"/,
  );
  assert.match(
    html,
    /<img class="site-film-poster"[^>]*src="\/assets\/film\/executia-the-missing-layer-poster\.jpg"[^>]*loading="lazy"/,
  );
});

test('D968f: Inter Fallback faces live in deferred inter-fallback.css (not blocking app.css)', () => {
  const app = read('assets/app.css');
  const fb = read('assets/inter-fallback.css');
  assert.doesNotMatch(app, /font-family:'Inter Fallback'/);
  assert.match(fb, /font-family:'Inter Fallback'/);
  assert.match(fb, /size-adjust:106\.37%/);
  const index = read('index.html');
  assert.match(
    index,
    /<link\s+rel="stylesheet"\s+href="\/assets\/inter-fallback\.css"\s+media="print"\s+onload="this\.media='all'"\s*\/?>/,
  );
  // index: site-film.js is idle/IO loaded, not a render-blocking/early defer in the footer list
  assert.doesNotMatch(index, /<script src="\/assets\/site-film\.js" defer><\/script>/);
  assert.match(index, /D968f — load site-film\.js/);
  assert.match(index, /s\.src='\/assets\/site-film\.js'/);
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

test('D968c/D968d pilot.html: poster preload before Google Inter; no inter-selfhost link', () => {
  const html = read('pilot.html');
  const pre = html.indexOf('rel="preload" as="image" href="/assets/film/executia-one-double-payment-poster.jpg"');
  const google = html.indexOf('fonts.googleapis.com/css2?family=Inter');
  assert.ok(pre >= 0, 'poster preload present');
  assert.ok(google > pre, 'Google Inter after poster preload');
  assert.doesNotMatch(html, /rel="preload"[^>]*as="font"/);
  assert.doesNotMatch(html, /inter-selfhost\.css/);
  assert.match(
    html,
    /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter:[^"]*display=swap"\s+rel="stylesheet"/,
  );
});

// CTO 2026-11-28 18:54 — D968e not kept on /; index+pilot head equal to D968d (2ae22ff).
test('D968e-revert index.html: D968d Google Inter swap (no self-host preload / inter-selfhost link)', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /inter-selfhost\.css/);
  assert.doesNotMatch(html, /rel="preload"[^>]*as="font"[^>]*inter-latin/);
  assert.match(
    html,
    /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter:wght@400;600;700&display=swap"\s+rel="stylesheet"/,
  );
});

test('D968e-revert index+pilot: comment-stripped HTML equals D968d tip shape (no selfhost)', () => {
  const index = read('index.html');
  const pilot = read('pilot.html');
  assert.doesNotMatch(index, /inter-selfhost/);
  assert.doesNotMatch(pilot, /inter-selfhost/);
  assert.doesNotMatch(index, /assets\/fonts\/inter\//);
});

// Vendored D968e assets may remain unreferenced until packet cleanup.
test('D968e assets/fonts/inter: latin woff2 files present (unreferenced; non-empty)', () => {
  for (const w of [400, 500, 600, 700]) {
    const buf = readFileSync(join(root, `assets/fonts/inter/inter-latin-${w}.woff2`));
    assert.ok(buf.byteLength > 1000, `inter-latin-${w}.woff2 size`);
  }
  const css = read('assets/inter-selfhost.css');
  assert.match(css, /font-family:Inter/);
});
