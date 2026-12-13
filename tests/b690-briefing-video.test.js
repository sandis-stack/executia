/**
 * BACKLOG-690 F4 — briefing mp4 src only after HEAD 200; no static src on <video>.
 * Missing asset must not be probed (HEAD 404 still console-errors in Chromium).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('index.html video has no static src for missing briefing mp4', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // BACKLOG-888: another <video> (site film) now precedes the briefing → anchor the match on the briefing element itself.
  const videoBlock = html.match(/<video(?:(?!<video)[\s\S])*?data-briefing-video[\s\S]*?<\/video>/);
  assert.ok(videoBlock, 'briefing video present');
  assert.doesNotMatch(videoBlock[0], /\ssrc\s*=/);
  assert.doesNotMatch(videoBlock[0], /data-briefing-mp4/);
});

test('homepage-story-film.js sets video.src only after opt-in + HEAD 200', () => {
  const js = fs.readFileSync(path.join(root, 'assets/homepage-story-film.js'), 'utf8');
  assert.match(js, /data-briefing-mp4/);
  assert.match(js, /fetch\(briefingMp4,\s*\{\s*method:\s*'HEAD'/);
  assert.match(js, /if\s*\(\s*!briefingMp4\s*\)/);
  assert.match(js, /video\.src\s*=\s*briefingMp4/);
  const headIdx = js.indexOf("method: 'HEAD'");
  const assignIdx = js.indexOf('video.src = briefingMp4', headIdx);
  assert.ok(headIdx >= 0 && assignIdx > headIdx, 'src assign after HEAD in source order');
});
