// Copies the two mascots named in data/config.json from their home repo into data/mascots/,
// both as palette-indexed pixel frames that scripts/render.mjs turns into animated SVG.
// The whale already ships in that format. The maid girl ships as PNG frames of scaled-up pixel art,
// so each PNG is sampled back to its pixel grid and its colours are folded into a small palette.
// Each mascot gets the animations it plays by day and the ones it plays at night.
// Run it again after changing `mascots` in the config.
// Usage: node scripts/mascots.mjs
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

const root = new URL('..', import.meta.url);
const { mascots } = JSON.parse(await readFile(new URL('data/config.json', root), 'utf8'));
const out = new URL('data/mascots/', root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

async function get(path) {
  const r = await fetch(`https://raw.githubusercontent.com/${mascots.repo}/main/${path}`);
  if (!r.ok) throw new Error(`${path} → HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
function pick(all, keys) {
  return keys.map((key) => {
    const found = all.animations.find((a) => a.key === key);
    if (!found) throw new Error(`no "${key}" animation; available: ${all.animations.map((a) => a.key).join(', ')}`);
    return found;
  });
}
const save = (name, data) => writeFile(new URL(name, out), `${JSON.stringify(data, null, 1)}\n`);

// ---------- whale: frame data as published ----------
{
  const all = JSON.parse((await get(mascots.whale.frames)).toString('utf8'));
  const animations = {};
  for (const a of pick(all, [...new Set([...mascots.whale.play, ...(mascots.whale.night || [])])])) animations[a.key] = a.frames.map(({ dur, rows }) => ({ dur, rows }));
  const used = new Set(Object.values(animations).flatMap((frames) => frames.flatMap((f) => [...f.rows.join('')])));
  const palette = Object.fromEntries(Object.entries(all.palette).filter(([ch]) => used.has(ch)));
  await save('whale.json', { source: `${mascots.repo}/${mascots.whale.frames}`, size: all.size, palette, animations });
}

// ---------- maid girl: PNG frames back to pixels ----------
// Decodes an 8-bit RGBA, non-interlaced PNG into { w, h, px } with px as RGBA bytes.
function decodePng(buf) {
  let at = 8, w, h;
  const idat = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), data = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error('expected an 8-bit RGBA, non-interlaced PNG');
    }
    if (type === 'IDAT') idat.push(data);
    at += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * 4, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? px[y * stride + i - 4] : 0, b = y ? px[(y - 1) * stride + i] : 0, c = y && i >= 4 ? px[(y - 1) * stride + i - 4] : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + i] = (line[i] + predicted) & 255;
    }
  }
  return { w, h, px };
}

// One colour per art pixel: the average of the middle of its cell, or null where it is mostly transparent.
function sample({ w, h, px }, [gw, gh]) {
  const pitch = w / gw, cells = [];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const cx = (i + 0.5) * pitch, cy = (j + 0.5) * pitch;
    let r = 0, g = 0, b = 0, alpha = 0, n = 0;
    for (let y = Math.round(cy - 1.2); y <= Math.round(cy + 0.2); y++) for (let x = Math.round(cx - 1.2); x <= Math.round(cx + 0.2); x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const o = (y * w + x) * 4, al = px[o + 3];
      r += px[o] * al; g += px[o + 1] * al; b += px[o + 2] * al; alpha += al; n++;
    }
    cells.push(alpha / n < 128 ? null : [Math.round(r / alpha), Math.round(g / alpha), Math.round(b / alpha)]);
  }
  return cells;
}

// Most common colours first; a colour within `tolerance` of an existing entry joins it.
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function buildPalette(frames, tolerance) {
  const counts = new Map();
  for (const cells of frames) for (const c of cells) if (c) counts.set(c.join(), (counts.get(c.join()) || 0) + 1);
  const entries = [], indexOf = new Map();
  for (const [key, n] of [...counts].sort((a, b) => b[1] - a[1])) {
    const c = key.split(',').map(Number);
    let best = -1, nearest = tolerance;
    entries.forEach((e, i) => {
      const d = Math.hypot(e.first[0] - c[0], e.first[1] - c[1], e.first[2] - c[2]);
      if (d < nearest) { nearest = d; best = i; }
    });
    if (best < 0) best = entries.push({ first: c, sum: [0, 0, 0], n: 0 }) - 1;
    const e = entries[best];
    e.sum = e.sum.map((v, k) => v + c[k] * n);
    e.n += n;
    indexOf.set(key, best);
  }
  const hex = (e) => `#${e.sum.map((v) => Math.round(v / e.n).toString(16).padStart(2, '0')).join('')}`;
  return { colors: entries.map(hex), indexOf };
}

{
  const { frames: framesPath, images, play, night = [], grid } = mascots.girl;
  const all = JSON.parse((await get(framesPath)).toString('utf8'));
  const picked = pick(all, [...new Set([...play, ...night])]);
  const sampled = [];
  for (const a of picked) {
    for (let i = 0; i < a.frames.length; i++) {
      sampled.push(sample(decodePng(await get(`${images}/${a.key}/${String(i).padStart(2, '0')}.png`)), grid));
    }
  }
  let tolerance = 10, palette = buildPalette(sampled, tolerance);
  while (palette.colors.length > CHARS.length) palette = buildPalette(sampled, (tolerance += 2));
  const [gw, gh] = grid;
  const toRows = (cells) => Array.from({ length: gh }, (_, j) =>
    Array.from({ length: gw }, (_, i) => { const c = cells[j * gw + i]; return c ? CHARS[palette.indexOf.get(c.join())] : '.'; }).join(''));
  const animations = {};
  let next = 0;
  for (const a of picked) animations[a.key] = a.frames.map(({ dur }) => ({ dur, rows: toRows(sampled[next++]) }));
  await save('girl.json', {
    source: `${mascots.repo}/${images}`, size: grid,
    palette: Object.fromEntries(palette.colors.map((c, i) => [CHARS[i], c])), animations,
  });
  console.log(`girl: ${next} frames, ${palette.colors.length} colours`);
}
console.log(`mascots copied from ${mascots.repo}`);
