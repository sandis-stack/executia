/** BACKLOG-665C — phone poster 4:5; no empty captions track (music only). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('pilot film: 4:5 poster data attrs + no empty captions track', () => {
  const html = read('pilot.html');
  assert.match(html, /data-poster-phone="\/assets\/film\/pilot-film-poster-4x5\.jpg"/);
  assert.match(html, /data-poster-desk="\/assets\/film\/pilot-film-poster-16x9\.jpg"/);
  assert.doesNotMatch(html, /<track\s+kind="captions"/);
  assert.match(html, /soundtrack\/music only|music only/i);
});

test('pilot-film-slot.js swaps poster on max-width 767', () => {
  const js = read('assets/pilot-film-slot.js');
  assert.match(js, /matchMedia\('\(max-width: 767px\)'\)/);
  assert.match(js, /data-poster-phone/);
});
