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

test('D968c/D968e4 pilot.html: poster preload before Google Inter; no self-host font preload', () => {
  const html = read('pilot.html');
  const pre = html.indexOf('rel="preload" as="image" href="/assets/film/executia-one-double-payment-poster.jpg"');
  const google = html.indexOf('fonts.googleapis.com/css2?family=Inter');
  assert.ok(pre >= 0, 'poster preload present');
  assert.ok(google > pre, 'Google Inter after poster preload');
  assert.doesNotMatch(html, /rel="preload"[^>]*as="font"/);
  assert.match(
    html,
    /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter:[^"]*display=swap"\s+rel="stylesheet"/,
  );
});

test('D968e index.html: self-host Inter 500 preload; Google Inter deferred display=optional', () => {
  const html = read('index.html');
  assert.match(
    html,
    /<link\s+rel="preload"\s+as="font"\s+type="font\/woff2"\s+href="\/assets\/fonts\/inter\/inter-latin-500\.woff2"\s+crossorigin\s*\/?>/,
  );
  assert.doesNotMatch(
    html,
    /rel="preload"[^>]*href="\/assets\/fonts\/inter\/inter-latin-400\.woff2"/,
  );
  assert.match(
    html,
    /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter:[^"]*display=optional"\s+rel="stylesheet"\s+media="print"\s+onload="this\.media='all'"/,
  );
  // no render-blocking Google Inter (must carry media="print")
  const googleInterLinks = [...html.matchAll(/<link\b[^>]*fonts\.googleapis\.com\/css2\?family=Inter[^>]*>/g)].map(
    (m) => m[0],
  );
  assert.ok(googleInterLinks.length >= 1, 'Google Inter fallback present');
  for (const tag of googleInterLinks) {
    assert.match(tag, /media="print"/, `Google Inter must be deferred: ${tag}`);
  }
});

test('D968e inter-selfhost.css: Inter @font-face 400/500/600/700 font-display:optional', () => {
  const css = read('assets/inter-selfhost.css');
  for (const w of [400, 500, 600, 700]) {
    const re = new RegExp(
      `@font-face\\{font-family:Inter;font-style:normal;font-weight:${w};font-display:optional;src:url\\(/assets/fonts/inter/inter-latin-${w}\\.woff2\\) format\\('woff2'\\)`,
    );
    assert.match(css, re, `weight ${w}`);
  }
});

test('D968e3 index links inter-selfhost.css; pilot defers it (poster LCP)', () => {
  const index = read('index.html');
  const pilot = read('pilot.html');
  assert.match(index, /<link\s+rel="stylesheet"\s+href="\/assets\/inter-selfhost\.css"\s*\/?>/);
  assert.match(
    pilot,
    /<link\s+rel="stylesheet"\s+href="\/assets\/inter-selfhost\.css"\s+media="print"\s+onload="this\.media='all'"\s*\/?>/,
  );
});

test('D968e assets/fonts/inter: latin woff2 files present (non-empty)', () => {
  for (const w of [400, 500, 600, 700]) {
    const buf = readFileSync(join(root, `assets/fonts/inter/inter-latin-${w}.woff2`));
    assert.ok(buf.byteLength > 1000, `inter-latin-${w}.woff2 size`);
  }
});
