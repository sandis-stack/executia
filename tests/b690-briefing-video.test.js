/**
 * BACKLOG-690 F4 — briefing mp4 src only after HEAD 200; no static src on <video>.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('index.html video has no static src for missing briefing mp4', () => {
  const html = read('index.html');
  const videoBlock = html.match(/<video[\s\S]*?data-briefing-video[\s\S]*?<\/video>/);
  assert.ok(videoBlock, 'briefing video present');
  assert.doesNotMatch(videoBlock[0], /\ssrc=["'][^"']+["']/);
  assert.match(videoBlock[0], /preload=["']none["']/);
});

test('homepage-story-film.js sets video.src only after HEAD 200', () => {
  const js = read('assets/homepage-story-film.js');
  assert.match(js, /fetch\(VIDEO_SRC,\s*\{\s*method:\s*'HEAD'/);
  assert.match(js, /res\.status\s*!==\s*200/);
  assert.match(js, /video\.src\s*=\s*VIDEO_SRC/);
  // src assignment must appear after the HEAD status check in source order
  const headIdx = js.indexOf("method: 'HEAD'");
  const statusIdx = js.indexOf('res.status !== 200', headIdx);
  const assignIdx = js.indexOf('video.src = VIDEO_SRC', statusIdx);
  assert.ok(headIdx >= 0 && statusIdx > headIdx && assignIdx > statusIdx);
});
