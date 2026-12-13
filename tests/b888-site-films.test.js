/**
 * BACKLOG-888 — homepage + /pilot films: markup, assets (faststart, audio facts), vercel.json headers.
 * Local-only checks; Vercel behaviour (206 / headers) is NOT verifiable here.
 * r2 D848–D851: controls below frame; no autoplay/inline script/native controls in markup.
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

const HOME = { mp4: 'executia-the-missing-layer-web.mp4', poster: 'executia-the-missing-layer-poster.jpg', sha: { mp4: '1c38c9e2c44e58530266c4ecf25a4d82b045a3386f1a044a16fbfb689096730c', poster: 'bbdf720d96030470c734116971d2a41299fb85a79475e05366bc2448a410678e' } }; // D968d: 960@q40 LCP (mp4 unchanged)
const PILOT = { mp4: 'executia-one-double-payment-web.mp4', poster: 'executia-one-double-payment-poster.jpg', sha: { mp4: '5f2fb9723de0835270be4a2f8fa079ae4e8f8ba218250af0347b2cab1cea11ff', poster: '4841453c53c557d7c92adef343a7ef8c7ecd119eba3294e400f30f45997ce056' } }; // D968d: 854@q40 LCP (mp4 unchanged)
const LEGACY = {
  'executia-pilot-film-v3.2.mp4': '565a96142c5fd16121f3ed3777ab5e8f4f9ff805b5a7ef76c5ffc7ccdd6c72c0',
  'executia-pilot-film-v3.2-4x5.mp4': '75b76c8e50805363008623f9266295e96ccabf7549b310464e6ab77b4d5ff755',
};

const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('F3 mp4s byte-identical to final; posters may be D968d LCP recompress (sha pinned)', () => {
  for (const f of [HOME, PILOT]) {
    assert.equal(sha(film(f.mp4)), f.sha.mp4, f.mp4);
    assert.equal(sha(film(f.poster)), f.sha.poster, f.poster);
  }
});

test('D851 legacy v3.2 MP4s are byte-identical to b7a52f4', () => {
  for (const [name, expect] of Object.entries(LEGACY)) {
    assert.equal(sha(film(name)), expect, name);
  }
});

test('F-FS served web MP4s are faststart (moov before mdat); legacy v3.2 kept byte-identical to b7a52f4 (D851)', () => {
  // Only the films referenced by index/pilot must be faststart. Legacy v3.2 files are
  // unreferenced and restored byte-identical to b7a52f4 (4x5 was not faststart there).
  for (const f of [HOME, PILOT]) {
    assert.equal(analyse(film(f.mp4)).faststart, true, f.mp4);
  }
  const legacy = readdirSync(join(root, 'assets/film')).filter((n) => /pilot-film-v3\.2/.test(n));
  assert.ok(legacy.length >= 2, 'legacy files present');
});

test('F2 sound button exists only for a file with an audio track', () => {
  assert.equal(analyse(film(HOME.mp4)).hasAudio, true);
  assert.equal(analyse(film(PILOT.mp4)).hasAudio, false);
  assert.match(read('index.html'), /data-site-film-sound/);
  assert.doesNotMatch(read('pilot.html'), /data-site-film-sound/);
});

for (const [page, f] of [['index.html', HOME], ['pilot.html', PILOT]]) {
  test(`F1/F2 ${page}: muted loop playsinline preload=none, NO autoplay/controls/inline-script, one poster, 16:9 attrs`, () => {
    const html = read(page);
    const v = html.match(/<video class="site-film-video"[^>]*>/);
    assert.ok(v, 'film video present');
    // D890: preload=none until first play() resolves (keeps poster if autoplay blocked)
    // D968b: poster paint is <img.site-film-poster>; video has no poster= attr.
    assert.match(html, new RegExp(`class="site-film-poster"[^>]*src="/assets/film/${f.poster}"`));
    assert.doesNotMatch(html, new RegExp(`<video[^>]*poster="/assets/film/${f.poster}"`));
    for (const attr of ['muted', 'loop', 'playsinline', 'preload="none"', 'width="1920"', 'height="1080"']) {
      assert.ok(v[0].includes(attr), `${page}: ${attr}`);
    }
    assert.doesNotMatch(v[0], /\sautoplay\b/);
    assert.doesNotMatch(v[0], /\scontrols\b/);
    assert.match(html, new RegExp(`<source src="/assets/film/${f.mp4}" type="video/mp4">`));
    // D968p: count <source> only inside the video block (pilot <picture> adds image sources).
    const videoBlock = html.match(/<video class="site-film-video"[\s\S]*?<\/video>/);
    assert.ok(videoBlock, `${page}: video block`);
    assert.equal((videoBlock[0].match(/<source /g) || []).length, 1, 'one source only');
    assert.doesNotMatch(html, /<track\s/i);
    // No inline reduced-motion script next to the film (D849)
    assert.doesNotMatch(html, /prefers-reduced-motion: reduce[\s\S]{0,80}setAttribute\(["']controls/);
    assert.doesNotMatch(html, /document\.currentScript\.previousElementSibling/);
    assert.match(html, /\/assets\/site-film\.css/);
    assert.match(html, /\/assets\/site-film\.js/);
    assert.match(html, /data-site-film-play/);
    // D848: controls sibling after frame, not inside it
    const block = html.match(/data-site-film[\s\S]*?<\/div>\s*<\/div>\s*<\/section>/);
    assert.ok(block, 'film block');
    assert.match(block[0], /site-film-frame[\s\S]*?<\/div>(?:\s|<!--[\s\S]*?-->)*<div class="site-film-controls"/);
    // D871: control row ships hidden (JS reveals)
    assert.match(block[0], /<div class="site-film-controls" hidden>/);
  });
}

test('D870: play is last in control row; sound (if any) precedes it and ships hidden', () => {
  const index = read('index.html');
  const pilot = read('pilot.html');
  const indexCtrls = index.match(/<div class="site-film-controls"[^>]*>[\s\S]*?<\/div>/);
  assert.ok(indexCtrls);
  const soundIdx = indexCtrls[0].indexOf('data-site-film-sound');
  const playIdx = indexCtrls[0].indexOf('data-site-film-play');
  assert.ok(soundIdx > 0 && playIdx > soundIdx, 'index: sound before play (play right-most)');
  assert.match(indexCtrls[0], /data-site-film-sound[^>]*\bhidden\b/);
  const pilotCtrls = pilot.match(/<div class="site-film-controls"[^>]*>[\s\S]*?<\/div>/);
  assert.ok(pilotCtrls);
  assert.match(pilotCtrls[0], /data-site-film-play/);
  assert.doesNotMatch(pilotCtrls[0], /data-site-film-sound/);
});

test('D871: site-film.js reveals controls; sound only while playing (no empty slot CSS)', () => {
  const js = read('assets/site-film.js');
  assert.match(js, /controls\.hidden\s*=\s*false/);
  assert.match(js, /soundBtn\.hidden\s*=\s*video\.paused/);
  const css = read('assets/site-film.css');
  assert.match(css, /\.site-film-btn\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
  assert.match(css, /\.site-film-controls\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
  assert.match(css, /::-webkit-media-controls/);
  assert.doesNotMatch(css, /is-slot-empty/);
  assert.doesNotMatch(css, /min-width:\s*calc\(44px/);
  // D850: reserve 52px (8+44) while [hidden]; drop pad when JS reveals (no CLS on pf-receive).
  assert.match(css, /\.site-film\s*\{[^}]*padding-bottom:\s*52px/);
  assert.match(css, /\.site-film:has\(\.site-film-controls:not\(\[hidden\]\)\)\s*\{[^}]*padding-bottom:\s*0/);
});

test('homepage film sits after the hero; pilot film sits above the request form', () => {
  const h = read('index.html');
  assert.ok(h.indexOf('id="hero"') < h.indexOf('id="film"'));
  const p = read('pilot.html');
  assert.ok(p.indexOf('data-site-film') < p.indexOf('id="request-form"'));
});

test('site-film.css: 16:9 frame, controls below (not absolute overlay), 44×44 + focus', () => {
  const css = read('assets/site-film.css');
  assert.match(css, /aspect-ratio:\s*16\s*\/\s*9/);
  assert.match(css, /\.site-film-btn:focus-visible\s*\{[^}]*outline:\s*3px/);
  assert.match(css, /width:\s*44px;\s*height:\s*44px/);
  assert.match(css, /\.site-film-controls\s*\{[^}]*justify-content:\s*flex-end/);
  assert.match(css, /\.site-film-controls\s*\{[^}]*margin-top:\s*8px/);
  assert.match(css, /\.site-film-controls\s*\{[^}]*min-height:\s*44px/);
  assert.doesNotMatch(css, /\.site-film-controls\s*\{[^}]*position:\s*absolute/);
});

test('site-film.js: no markup autoplay; IO ≥15%; reduced-motion → no native controls; sound on tap only', () => {
  const js = read('assets/site-film.js');
  assert.match(js, /'Turn sound on'/);
  assert.match(js, /'Turn sound off'/);
  assert.match(js, /aria-pressed/);
  assert.match(js, /removeAttribute\('autoplay'\)/);
  assert.match(js, /removeAttribute\('controls'\)/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /threshold:\s*0\.15/);
  assert.doesNotMatch(js, /setAttribute\(['"]controls['"]/);
  assert.doesNotMatch(js, /\.muted\s*=\s*false[\s\S]{0,40}autoplay/);
  const first = js.indexOf('muted = false');
  assert.ok(first > js.indexOf("soundBtn.addEventListener('click'"));
});

test('D890/D902: preload=none until play resolves; restorePoster only for NotAllowedError before first start', () => {
  const js = read('assets/site-film.js');
  assert.match(js, /preload\s*=\s*['"]none['"]/);
  assert.match(js, /setAttribute\(['"]preload['"],\s*['"]none['"]\)/);
  assert.match(js, /NotAllowedError/);
  assert.match(js, /video\.load\(\)/);
  assert.match(js, /preload\s*=\s*['"]metadata['"]/);
  // D902: AbortError must not trigger restorePoster; only NotAllowedError + never played.
  assert.match(js, /name === 'NotAllowedError'/);
  assert.match(js, /!playAllowed && video\.currentTime === 0/);
  assert.doesNotMatch(js, /name === 'NotAllowedError' \|\| name === 'AbortError'/);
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
