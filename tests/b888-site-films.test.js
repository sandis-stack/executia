/**
 * BACKLOG-888 — homepage + /pilot films: markup, assets (faststart, audio facts), vercel.json headers.
 * Local-only checks; Vercel behaviour (206 / headers) is NOT verifiable here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse } from '../scripts/mp4-faststart.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const film = (name) => join(root, 'assets/film', name);

const HOME = { mp4: 'executia-the-missing-layer-web.mp4', poster: 'executia-the-missing-layer-poster.jpg', sha: { mp4: '1c38c9e2c44e58530266c4ecf25a4d82b045a3386f1a044a16fbfb689096730c', poster: '33768cd2ece571bd709450bda77e45407e59fa2befcce03dad7bac751414b176' } };
const PILOT = { mp4: 'executia-one-double-payment-web.mp4', poster: 'executia-one-double-payment-poster.jpg', sha: { mp4: '5f2fb9723de0835270be4a2f8fa079ae4e8f8ba218250af0347b2cab1cea11ff', poster: '84ab48309fcffd7c0baefb9f5a7f09f4fdcc334cd8f689475c37d25bd9e38ce4' } };

const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('F3 assets are byte-identical to inbox/homepage-film/final (sha256 pinned)', () => {
  for (const f of [HOME, PILOT]) {
    assert.equal(sha(film(f.mp4)), f.sha.mp4, f.mp4);
    assert.equal(sha(film(f.poster)), f.sha.poster, f.poster);
  }
});

test('F-FS every MP4 under assets/ is faststart (moov before mdat)', () => {
  const mp4s = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.mp4$/i.test(e.name)) mp4s.push(p); } };
  walk(join(root, 'assets'));
  assert.ok(mp4s.length >= 2);
  for (const f of mp4s) assert.equal(analyse(f).faststart, true, f);
});

test('F2 sound button exists only for a file with an audio track', () => {
  assert.equal(analyse(film(HOME.mp4)).hasAudio, true);
  assert.equal(analyse(film(PILOT.mp4)).hasAudio, false);
  assert.match(read('index.html'), /data-site-film-sound/);
  assert.doesNotMatch(read('pilot.html'), /data-site-film-sound/);
});

for (const [page, f] of [['index.html', HOME], ['pilot.html', PILOT]]) {
  test(`F1/F2 ${page}: muted autoplay loop playsinline preload=metadata, one poster, 16:9 attrs, no captions track`, () => {
    const html = read(page);
    const v = html.match(/<video class="site-film-video"[^>]*>/);
    assert.ok(v, 'film video present');
    for (const attr of ['autoplay', 'muted', 'loop', 'playsinline', 'preload="metadata"', 'width="1920"', 'height="1080"', `poster="/assets/film/${f.poster}"`]) {
      assert.ok(v[0].includes(attr), `${page}: ${attr}`);
    }
    assert.match(html, new RegExp(`<source src="/assets/film/${f.mp4}" type="video/mp4">`));
    assert.equal((html.match(/<source /g) || []).length, 1, 'one source only');
    assert.doesNotMatch(html, /<track\s/i);
    assert.match(html, /prefers-reduced-motion: reduce/);
    assert.match(html, /\/assets\/site-film\.css/);
    assert.match(html, /\/assets\/site-film\.js/);
    assert.match(html, /data-site-film-play/);
  });
}

test('homepage film sits after the hero; pilot film sits above the request form', () => {
  const h = read('index.html');
  assert.ok(h.indexOf('id="hero"') < h.indexOf('id="film"'));
  const p = read('pilot.html');
  assert.ok(p.indexOf('data-site-film') < p.indexOf('id="request-form"'));
});

test('site-film.css reserves a 16:9 box and has a visible keyboard focus', () => {
  const css = read('assets/site-film.css');
  assert.match(css, /aspect-ratio:\s*16\s*\/\s*9/);
  assert.match(css, /\.site-film-btn:focus-visible\s*\{[^}]*outline:\s*3px/);
  assert.match(css, /width:\s*44px;\s*height:\s*44px/);
});

test('site-film.js: sound only on tap, aria-pressed + labels, reduced-motion → no autoplay', () => {
  const js = read('assets/site-film.js');
  assert.match(js, /'Turn sound on'/);
  assert.match(js, /'Turn sound off'/);
  assert.match(js, /aria-pressed/);
  assert.match(js, /removeAttribute\('autoplay'\)/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(js, /\.muted\s*=\s*false[\s\S]{0,40}autoplay/);
  // sound is switched on only inside the click handler
  const first = js.indexOf('muted = false');
  assert.ok(first > js.indexOf("soundBtn.addEventListener('click'"));
});

test('F3 vercel.json: video/mp4 + image/jpeg header routes for /assets/film (continue:true, before catch-all routes)', () => {
  const v = JSON.parse(read('vercel.json'));
  const mp4 = v.routes.findIndex((r) => r.src === '^/assets/film/.*\\.mp4$');
  const jpg = v.routes.findIndex((r) => r.src === '^/assets/film/.*\\.jpg$');
  assert.ok(mp4 >= 0 && jpg >= 0);
  assert.equal(v.routes[mp4].headers['Content-Type'], 'video/mp4');
  assert.equal(v.routes[jpg].headers['Content-Type'], 'image/jpeg');
  assert.equal(v.routes[mp4].continue, true);
  assert.equal(v.routes[jpg].continue, true);
  assert.match(v.routes[mp4].headers['Cache-Control'], /public/);
  const firstDest = v.routes.findIndex((r) => r.dest);
  assert.ok(mp4 < firstDest && jpg < firstDest);
  assert.equal(v.headers, undefined, 'routes and headers cannot be mixed on Vercel');
});

test('legacy pilot film files are unreferenced by served pages', () => {
  for (const f of ['index.html', 'pilot.html', 'request.html', 'one.html']) {
    if (existsSync(join(root, f))) assert.doesNotMatch(read(f), /executia-pilot-film-v3\.2|pilot-film-slot\.js|pilot-film-poster-/);
  }
});
