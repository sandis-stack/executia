/** BACKLOG-665C → #888 — no empty captions track on the pilot film (BACKLOG-888 F4: no invented captions). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('homepage film: no empty or invented captions track; /pilot has no film', () => {
  assert.doesNotMatch(read('index.html'), /<track\s/i);
  const pilot = read('pilot.html');
  assert.doesNotMatch(pilot, /<track\s/i);
  assert.doesNotMatch(pilot, /data-site-film|<video\b/i);
});

test('/pilot has no film poster (D2257); homepage keeps one poster img', () => {
  const pilot = read('pilot.html');
  assert.doesNotMatch(pilot, /data-poster-phone|data-poster-desk/);
  assert.equal((pilot.match(/class="site-film-poster"/g) || []).length, 0);
  assert.equal((pilot.match(/\sposter="/g) || []).length, 0);
  const home = read('index.html');
  assert.equal((home.match(/class="site-film-poster"/g) || []).length, 1);
});
