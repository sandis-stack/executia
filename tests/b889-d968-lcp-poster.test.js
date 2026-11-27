/**
 * BACKLOG-889 D968 — above-fold film poster is preload + fetchpriority=high <img>
 * so LCP is not stuck on video.site-film-video elementRenderDelay.
 * Asserts built HTML (index + pilot) and site-film CSS/JS poster sync.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const PAGES = [
  {
    file: 'pilot.html',
    poster: '/assets/film/executia-one-double-payment-poster.jpg',
  },
  {
    file: 'index.html',
    poster: '/assets/film/executia-the-missing-layer-poster.jpg',
  },
];

for (const { file, poster } of PAGES) {
  test(`D968 ${file}: preload as=image fetchpriority=high for film poster`, () => {
    const html = read(file);
    const re = new RegExp(
      `<link\\s+rel="preload"\\s+as="image"\\s+href="${poster.replace(/\./g, '\\.')}"\\s+fetchpriority="high"\\s*/?>`,
    );
    assert.match(html, re);
  });

  test(`D968 ${file}: site-film-poster img fetchpriority=high before video; video keeps preload=none + poster`, () => {
    const html = read(file);
    const frame = html.match(/<div class="site-film-frame"[\s\S]*?<video class="site-film-video"[\s\S]*?<\/video>/);
    assert.ok(frame, `${file}: frame+video`);
    const block = frame[0];
    const imgIdx = block.indexOf('class="site-film-poster"');
    const vidIdx = block.indexOf('class="site-film-video"');
    assert.ok(imgIdx >= 0 && vidIdx > imgIdx, `${file}: poster img before video`);
    assert.match(
      block,
      new RegExp(
        `<img class="site-film-poster"[^>]*src="${poster.replace(/\./g, '\\.')}"[^>]*fetchpriority="high"`,
      ),
    );
    assert.match(block, /<img class="site-film-poster"[^>]*width="1920"[^>]*height="1080"/);
    assert.doesNotMatch(block, /<img class="site-film-poster"[^>]*loading="lazy"/);
    const v = block.match(/<video class="site-film-video"[^>]*>/);
    assert.ok(v);
    assert.ok(v[0].includes('preload="none"'), 'video preload=none');
    assert.ok(v[0].includes(`poster="${poster}"`), 'video keeps poster attr');
  });
}

test('D968 site-film.css: poster absolute fill; hidden while .is-playing', () => {
  const css = read('assets/site-film.css');
  assert.match(css, /\.site-film-poster\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.site-film-poster\s*\{[^}]*object-fit:\s*contain/);
  assert.match(css, /\.site-film\.is-playing\s+\.site-film-poster\s*\{[^}]*visibility:\s*hidden/);
});

test('D968 site-film.js: syncPoster toggles .is-playing (hide img once playback started)', () => {
  const js = read('assets/site-film.js');
  assert.match(js, /site-film-poster/);
  assert.match(js, /syncPoster/);
  assert.match(js, /classList\.toggle\(\s*['"]is-playing['"]/);
  assert.match(js, /restorePoster[\s\S]*syncPoster/);
});
