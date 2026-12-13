/** BACKLOG-665C → #888 — no empty captions track on the pilot film (BACKLOG-888 F4: no invented captions). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('pilot + homepage films: no empty or invented captions track', () => {
  for (const f of ['pilot.html', 'index.html']) {
    assert.doesNotMatch(read(f), /<track\s/i, f);
  }
});

test('pilot film uses one poster (no phone/desktop poster swap, no double fetch)', () => {
  const html = read('pilot.html');
  assert.doesNotMatch(html, /data-poster-phone|data-poster-desk/);
  // D968b: one explicit poster <img>; video has no poster= attr.
  assert.equal((html.match(/class="site-film-poster"/g) || []).length, 1);
  assert.equal((html.match(/\sposter="/g) || []).length, 0);
});
