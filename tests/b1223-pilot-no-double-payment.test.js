/**
 * BACKLOG-1223 / CTO-D2257 — /pilot without the double-payment story + homepage ONE film (§5).
 * No public HTML may carry double-payment / €40,000 / Duplicate payment copy;
 * pilot.html has no <video>; example card + steps 1/3 use the outdated-spec story;
 * index.html keeps only #film (missing-layer) — no opening-film / story-film / 105-second.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const FORBIDDEN = /double-payment|Duplicate payment|paid twice|duplicate payments|€40,000/i;

test('D2257: no root *.html matches double-payment / Duplicate payment / paid twice / duplicate payments / €40,000', () => {
  const files = readdirSync(root).filter((n) => n.endsWith('.html'));
  assert.ok(files.includes('pilot.html') && files.includes('index.html'));
  for (const name of files) {
    const html = read(name);
    assert.doesNotMatch(html, FORBIDDEN, name);
  }
});

test('D2257 pilot.html: no <video>; exact outdated-spec card + steps 1/3', () => {
  const html = read('pilot.html');
  assert.doesNotMatch(html, /<video\b/i);
  assert.match(html, /<h3>Order sent on an outdated specification<\/h3>/);
  assert.match(html, /Steel order approved on specification Rev A · Rev B issued before release/);
  assert.match(html, /Source: purchase order \+ specification Rev B/);
  assert.match(html, /Rule: execute only on the latest approved version/);
  assert.match(
    html,
    /Check before release: “are the facts still the ones that were approved\?”/,
  );
  assert.match(
    html,
    /You choose one process — for example, incoming invoice → booking → approval → payment\./,
  );
  assert.doesNotMatch(
    html,
    /purchase order → delivery → payment/,
  );
  assert.match(
    html,
    /We identify concrete risks — orders or payments released on outdated documents, payments without approval, amounts that do not match\./,
  );
});

test('D2257 §5 index.html: exactly ONE <video> (#film); no opening-film / story-film / 105-second / data-briefing', () => {
  const html = read('index.html');
  const videos = html.match(/<video\b/gi) || [];
  assert.equal(videos.length, 1, 'exactly one <video> on homepage');
  assert.match(html, /id="film"/);
  assert.match(html, /executia-the-missing-layer/);
  assert.doesNotMatch(html, /opening-film|story-film|105-second|data-briefing|Watch Film|homepage-story-film/i);
  // #film section is immediately followed by Trust (no opening-film gap)
  assert.match(
    html,
    /<\/section>\s*<section class="hp-section hp-institutional hp-trust[^"]*" id="trust"/,
  );
  assert.equal(existsSync(join(root, 'assets/homepage-story-film.js')), false);
  assert.equal(existsSync(join(root, 'assets/executia-briefing-poster.jpg')), false);
  assert.equal(existsSync(join(root, 'tests/b690-briefing-video.test.js')), false);
});
