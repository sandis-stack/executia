#!/usr/bin/env node
/**
 * BACKLOG-888 F-FS — MP4 atom order check + lossless faststart (moov before mdat).
 * No ffmpeg/ffprobe needed. Never re-encodes: only moves the `moov` box and shifts stco/co64 chunk offsets.
 *
 *   node scripts/mp4-faststart.mjs --check <file.mp4> [...]      print top-level atom order, tracks; exit 1 if any is not faststart
 *   node scripts/mp4-faststart.mjs --fix <in.mp4> <out.mp4>      write a faststart copy (refuses to overwrite in.mp4)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

function boxesIn(buf, start, end) {
  const out = [];
  let p = start;
  while (p + 8 <= end) {
    let size = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    let hdr = 8;
    if (size === 1) { size = Number(buf.readBigUInt64BE(p + 8)); hdr = 16; }
    else if (size === 0) size = end - p;
    if (size < hdr || p + size > end) throw new Error(`bad box ${type} at ${p}`);
    out.push({ type, start: p, size, hdr });
    p += size;
  }
  return out;
}

export function analyse(file) {
  const buf = fs.readFileSync(file);
  const top = boxesIn(buf, 0, buf.length);
  const moovIdx = top.findIndex((b) => b.type === 'moov');
  const mdatIdx = top.findIndex((b) => b.type === 'mdat');
  const moov = top[moovIdx];
  const tracks = [];
  for (const trak of boxesIn(buf, moov.start + moov.hdr, moov.start + moov.size).filter((b) => b.type === 'trak')) {
    const mdia = boxesIn(buf, trak.start + trak.hdr, trak.start + trak.size).find((b) => b.type === 'mdia');
    const inner = boxesIn(buf, mdia.start + mdia.hdr, mdia.start + mdia.size);
    const hdlr = inner.find((b) => b.type === 'hdlr');
    const handler = buf.toString('latin1', hdlr.start + hdlr.hdr + 8, hdlr.start + hdlr.hdr + 12);
    const minf = inner.find((b) => b.type === 'minf');
    const stbl = boxesIn(buf, minf.start + minf.hdr, minf.start + minf.size).find((b) => b.type === 'stbl');
    const stsd = boxesIn(buf, stbl.start + stbl.hdr, stbl.start + stbl.size).find((b) => b.type === 'stsd');
    tracks.push({ handler, codec: buf.toString('latin1', stsd.start + stsd.hdr + 12, stsd.start + stsd.hdr + 16) });
  }
  return {
    bytes: buf.length,
    atoms: top.map((b) => `${b.type}@${b.start}+${b.size}`),
    faststart: moovIdx >= 0 && mdatIdx >= 0 && moovIdx < mdatIdx,
    hasAudio: tracks.some((t) => t.handler === 'soun'),
    hasVideo: tracks.some((t) => t.handler === 'vide'),
    tracks,
    sha256: createHash('sha256').update(buf).digest('hex'),
  };
}

export function toFaststart(inFile, outFile) {
  if (path.resolve(inFile) === path.resolve(outFile)) throw new Error('refusing to overwrite the input');
  const buf = fs.readFileSync(inFile);
  const top = boxesIn(buf, 0, buf.length);
  const moov = top.find((b) => b.type === 'moov');
  const firstMdat = top.find((b) => b.type === 'mdat');
  if (!moov || !firstMdat) throw new Error('no moov/mdat');
  if (moov.start < firstMdat.start) { fs.copyFileSync(inFile, outFile); return { changed: false }; }
  const moovBuf = Buffer.from(buf.subarray(moov.start, moov.start + moov.size));
  const shift = moov.size;
  let patched = 0;
  const walk = (start, end, base) => {
    for (const b of boxesIn(moovBuf, start, end)) {
      if (['trak', 'mdia', 'minf', 'stbl'].includes(b.type)) walk(b.start + b.hdr, b.start + b.size, base);
      else if (b.type === 'stco') {
        const n = moovBuf.readUInt32BE(b.start + b.hdr + 4);
        for (let i = 0; i < n; i++) {
          const o = b.start + b.hdr + 8 + i * 4;
          const v = moovBuf.readUInt32BE(o) + shift;
          if (v > 0xffffffff) throw new Error('stco overflow (needs co64)');
          moovBuf.writeUInt32BE(v, o); patched++;
        }
      } else if (b.type === 'co64') {
        const n = moovBuf.readUInt32BE(b.start + b.hdr + 4);
        for (let i = 0; i < n; i++) {
          const o = b.start + b.hdr + 8 + i * 8;
          moovBuf.writeBigUInt64BE(moovBuf.readBigUInt64BE(o) + BigInt(shift), o); patched++;
        }
      }
    }
  };
  walk(8, moovBuf.length, 0);
  const parts = [];
  for (const b of top) {
    if (b === moov) continue;
    if (b === firstMdat) parts.push(moovBuf);
    parts.push(buf.subarray(b.start, b.start + b.size));
  }
  const out = Buffer.concat(parts);
  fs.writeFileSync(outFile, out);
  return { changed: true, shift, patchedOffsets: patched };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--check') {
    let bad = 0;
    for (const f of rest) {
      const a = analyse(f);
      console.log(`${f}\n  bytes=${a.bytes} sha256=${a.sha256}\n  atoms: ${a.atoms.join('  ')}\n  tracks: ${a.tracks.map((t) => `${t.handler}/${t.codec}`).join(', ')}\n  faststart=${a.faststart}`);
      if (!a.faststart) bad++;
    }
    process.exit(bad ? 1 : 0);
  } else if (mode === '--fix' && rest.length === 2) {
    console.log(JSON.stringify(toFaststart(rest[0], rest[1])));
  } else {
    console.error('usage: --check <files...> | --fix <in> <out>');
    process.exit(2);
  }
}
