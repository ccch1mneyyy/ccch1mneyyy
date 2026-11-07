// Shared helpers for the profile SVG renderer: themes, fonts, text layout, pixel art.

export const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC',sans-serif`;
export const MONO = `'JetBrains Mono','Cascadia Code','SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace`;

export const THEMES = {
  light: {
    name: 'light',
    bgA: '#f6f8ff', bgB: '#e2eaff',
    panel: '#ffffff', panelB: '#f5f7ff', stroke: '#dbe2f4',
    text: '#18203d', sub: '#4a5576', muted: '#7c87a8',
    accent: '#4b6fff', accentText: '#3451dc', accentSoft: '#eaefff',
    titleA: '#3451dc', titleB: '#6a5cff', titleC: '#1fa2ff',
    grid: '#c3cff3', gridOpacity: 0.6,
    glow: '#ffffff', glowOpacity: 0.9,
    wave: ['#d3defe', '#aebffd', '#859dfc'],
    cell0: '#eceff7', cells: ['#c4d0ff', '#8fa5ff', '#5b78f6', '#2c47c9'], ripple: '#8da2ff',
    navy: '#1b2550', light: '#bee1ff',
  },
  dark: {
    name: 'dark',
    bgA: '#090e22', bgB: '#15214f',
    panel: '#0e142c', panelB: '#121a3a', stroke: '#242f5a',
    text: '#e9edff', sub: '#a9b3d8', muted: '#717ca6',
    accent: '#6b86ff', accentText: '#a3b6ff', accentSoft: '#1b2556',
    titleA: '#9fb4ff', titleB: '#c3a6ff', titleC: '#7ad7ff',
    grid: '#2b3772', gridOpacity: 0.5,
    glow: '#4766ff', glowOpacity: 0.45,
    wave: ['#142161', '#1c2f8c', '#2942b8'],
    cell0: '#161d3b', cells: ['#22348f', '#3553d4', '#6383ff', '#b0c6ff'], ripple: '#9fb8ff',
    navy: '#1b2550', light: '#bee1ff',
  },
};

export const LANG_COLORS = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Dart: '#00b4ab', Python: '#3572a5',
  Rust: '#dea584', Go: '#00add8', HTML: '#e34c26', CSS: '#663399', Shell: '#89e051',
};

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const r1 = (n) => Math.round(n * 10) / 10;

export function compact(n) {
  if (n >= 1e6) return `${r1(n / 1e6)}m`;
  if (n >= 1e4) return `${r1(n / 1e3)}k`;
  if (n >= 1e3) return `${r1(n / 1e3)}k`;
  return String(n);
}
export const thousands = (n) => n.toLocaleString('en-US');

// ---------- approximate text metrics (no font access inside an <img> SVG) ----------
const isWide = (c) =>
  (c >= 0x2e80 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xff00 && c <= 0xffef) || (c >= 0x3000 && c <= 0x303f);

function charWidth(ch) {
  const c = ch.codePointAt(0);
  if (isWide(c)) return 1.0;
  if (/[mwMW@]/.test(ch)) return 0.84;
  if (/[A-Z]/.test(ch)) return 0.66;
  if (/[il.,:;'|!]/.test(ch)) return 0.28;
  if (/[fjrt()\[\]]/.test(ch)) return 0.38;
  if (ch === ' ') return 0.28;
  if (/[a-z0-9]/.test(ch)) return 0.56;
  return 0.6;
}
export const measure = (s, size) => [...s].reduce((w, ch) => w + charWidth(ch), 0) * size;

/** Greedy wrap: Latin words stay whole, CJK characters may break anywhere. */
export function wrap(text, size, maxW, maxLines = 2) {
  const tokens = text.match(/[⺀-鿿＀-￯　-〿]|[^\s⺀-鿿＀-￯　-〿]+|\s+/g) || [];
  const lines = [];
  let cur = '';
  for (const tok of tokens) {
    const next = cur + tok;
    if (measure(next.trimEnd(), size) <= maxW || !cur.trim()) { cur = next; continue; }
    lines.push(cur.trim());
    cur = /^\s+$/.test(tok) ? '' : tok;
  }
  if (cur.trim()) lines.push(cur.trim());
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && measure(`${last}…`, size) > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.replace(/[\s,.;:·—-]+$/, '')}…`;
    return kept;
  }
  return lines;
}

// ---------- pixel art ----------
export function pixelPalette(t) {
  return {
    o: '#142660', n: t.navy, l: t.light, b: t.accent, a: t.accentText, w: '#ffffff', m: t.muted,
    y: '#ffc23d', r: '#ff6b6b', g: '#3fcf7f',
    1: t.cells[0], 2: t.cells[1], 3: t.cells[2], 4: t.cells[3],
  };
}

/** rows: array of strings, one char per pixel ('.' = empty). */
export function pixels(rows, palette, { x = 0, y = 0, s = 1, cls = '' } = {}) {
  const byColor = new Map();
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    const col = palette[ch];
    if (!col) return;
    if (!byColor.has(col)) byColor.set(col, []);
    byColor.get(col).push(`M${i} ${j}h1v1h-1z`);
  }));
  const paths = [...byColor].map(([c, d]) => `<path fill="${c}" d="${d.join('')}"/>`).join('');
  return `<g${cls ? ` class="${cls}"` : ''} transform="translate(${r1(x)} ${r1(y)}) scale(${s})" shape-rendering="crispEdges">${paths}</g>`;
}
export const pixelSize = (rows) => ({ w: Math.max(...rows.map((r) => r.length)), h: rows.length });

export const ICONS = {
  phone: [
    '.oooooooo.',
    'onnnnnnnno',
    'onllllllno',
    'onllllllno',
    'onlbllblno',
    'onlbbbblno',
    'onllbbllno',
    'onllbbllno',
    'onllllllno',
    'onllllllno',
    'onnnnnnnno',
    'onnnwwnnno',
    '.oooooooo.',
  ],
  terminal: [
    'oooooooooooo',
    'oryglllllllo',
    'oooooooooooo',
    'onnnnnnnnnno',
    'onwnnnnnnnno',
    'onnwnnnnnnno',
    'onwnnllllnno',
    'onnnnnnnnnno',
    'oooooooooooo',
  ],
  pulse: [
    '.....b......',
    '....b.b.....',
    '....b.b.....',
    '...b...b....',
    'bbbb...b.bbb',
    '.......b.b..',
    '........b...',
  ],
  pi: [
    '.bbbbbbbbbb.',
    '.bbbbbbbbbb.',
    '...bb...bb..',
    '...bb...bb..',
    '...bb...bb..',
    '...bb...bb..',
    '..bb....bbb.',
    '.bb......bb.',
  ],
  star: [
    '....y....',
    '...yyy...',
    '...yyy...',
    'yyyyyyyyy',
    '.yyyyyyy.',
    '..yyyyy..',
    '..yyyyy..',
    '.yyy.yyy.',
    '.yy...yy.',
  ],
  people: [
    '...bbb...',
    '..bbbbb..',
    '..bbbbb..',
    '..bbbbb..',
    '...bbb...',
    '.........',
    '.bbbbbbb.',
    'bbbbbbbbb',
    'bbbbbbbbb',
  ],
  calendar: [
    '11.33.22',
    '11.33.22',
    '........',
    '44.22.33',
    '44.22.33',
    '........',
    '22.44.11',
    '22.44.11',
  ],
  merge: [
    'bbb......',
    'bbb......',
    'bbb......',
    '.b.b.....',
    '.b..b.bbb',
    '.b...bbbb',
    '.b....bbb',
    '.b.......',
    'bbb......',
    'bbb......',
    'bbb......',
  ],
  fork: [
    'mm...mm',
    'mm...mm',
    '.m...m.',
    '..m.m..',
    '...m...',
    '...m...',
    '..mmm..',
    '..mmm..',
  ],
  sparkle: [
    '...w...',
    '...w...',
    '..www..',
    'wwwwwww',
    '..www..',
    '...w...',
    '...w...',
  ],
};

// ---------- the dsh-TUI pixel whale ----------
let uid = 0;
/** Returns { css, svg, w, h } for the 8-frame animated whale. Frame 0 is the static fallback. */
export function whale(data, { x = 0, y = 0, s = 1, flip = false, prefix } = {}) {
  const p = prefix || `wh${uid++}`;
  const { x: gx, y: gy, w, h } = data.grid;
  const css = [
    `.${p}f{visibility:hidden;animation-duration:${data.durationMs}ms;animation-timing-function:step-end;animation-iteration-count:infinite}`,
    `.${p}0{visibility:visible}`,
    ...data.keyframes.map((k, i) => `.${p}${i}{animation-name:${p}k${i}}@keyframes ${p}k${i}{${k}}`),
  ].join('');
  const frames = data.frames
    .map((paths, i) => `<g class="${p}f ${p}${i}">${paths.map((q) => `<path fill="${q.fill}" d="${q.d}"/>`).join('')}</g>`)
    .join('');
  const flipT = flip ? ` translate(${w} 0) scale(-1 1)` : '';
  const svg = `<g transform="translate(${r1(x)} ${r1(y)}) scale(${s})${flipT}" shape-rendering="crispEdges"><g transform="translate(${-gx} ${-gy})">${frames}</g></g>`;
  return { css, svg, w: w * s, h: h * s };
}

/** A stepped, pixel-style wave band that scrolls horizontally forever. */
export function pixelWave({ width, base, amp, period, step = 8, color, dur, opacity = 1, reverse = false, bottom }) {
  const total = width + period;
  let d = `M0 ${bottom}`;
  for (let x = 0; x <= total; x += step) {
    const yy = base + Math.round((amp * Math.sin((2 * Math.PI * x) / period)) / 4) * 4;
    d += `V${yy}H${x + step}`;
  }
  d += `V${bottom}Z`;
  const from = reverse ? -period : 0;
  const to = reverse ? 0 : -period;
  return `<path d="${d}" fill="${color}" opacity="${opacity}" shape-rendering="crispEdges"><animateTransform attributeName="transform" type="translate" from="${from} 0" to="${to} 0" dur="${dur}s" repeatCount="indefinite"/></path>`;
}

export const svgOpen = (w, h, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>`;
