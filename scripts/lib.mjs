// Shared helpers for the profile SVG renderer: themes, fonts, number and text formatting, pixel sprites.

export const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC',sans-serif`;

// Neutral greys that match GitHub's own page, plus a single accent. Backgrounds stay transparent.
export const THEMES = {
  light: { text: '#1f2328', sub: '#59636e', muted: '#818b98', line: '#d1d9e0', accent: '#4b6fff' },
  dark: { text: '#f0f6fc', sub: '#9198a1', muted: '#7d8590', line: '#30363d', accent: '#7c95ff' },
};

// Octicons "star" (MIT), drawn on a 16×16 grid.
export const STAR =
  'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const r1 = (n) => Math.round(n * 10) / 10;
export const compact = (n) => (n >= 1e6 ? `${r1(n / 1e6)}m` : n >= 1e3 ? `${r1(n / 1e3)}k` : String(n));
export const thousands = (n) => n.toLocaleString('en-US');

// Approximate text metrics: an SVG shown through <img> can't measure its own text.
const isWide = (c) =>
  (c >= 0x2e80 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xff00 && c <= 0xffef) || (c >= 0x3000 && c <= 0x303f);

function charWidth(ch) {
  if (isWide(ch.codePointAt(0))) return 1.0;
  if (/[mwMW@]/.test(ch)) return 0.84;
  if (/[A-Z]/.test(ch)) return 0.66;
  if (/[il.,:;'|! ]/.test(ch)) return 0.28;
  if (/[fjrt()\[\]]/.test(ch)) return 0.38;
  if (/[a-z0-9]/.test(ch)) return 0.56;
  return 0.6;
}
export const measure = (s, size) => [...String(s)].reduce((w, ch) => w + charWidth(ch), 0) * size;

/** Cuts text to one line of at most maxW, ending in an ellipsis when it had to cut. */
export function fit(text, size, maxW) {
  if (measure(text, size) <= maxW) return text;
  let cut = [...text];
  while (cut.length && measure(`${cut.join('')}…`, size) > maxW) cut.pop();
  return `${cut.join('').replace(/[\s,.;:·—-]+$/, '')}…`;
}

/**
 * Animated pixel sprite. `frames` is the sequence to loop: [{ dur: ms, rows: ['..KB..', …] }],
 * one palette character per pixel and '.' for empty. Pixels that never change are drawn once;
 * each distinct frame adds only what differs and is switched on by a stepped CSS animation.
 * Returns { css, svg, w, h }, with w and h in output units.
 */
export function sprite(palette, frames, { x = 0, y = 0, s = 1, id = 'sp' } = {}) {
  const distinct = [...new Map(frames.map((f) => [f.rows.join('\n'), f.rows])).values()];
  const indexOf = new Map(distinct.map((rows, i) => [rows.join('\n'), i]));
  const h = distinct[0].length, w = distinct[0][0].length;
  const fixed = (i, j) => distinct.every((rows) => rows[j][i] === distinct[0][j][i]);

  const draw = (rows, keep) => {
    const byColor = new Map();
    rows.forEach((row, j) => {
      for (let i = 0; i < w;) {
        const ch = row[i];
        if (ch === '.' || !keep(i, j)) { i++; continue; }
        let n = 1;
        while (i + n < w && row[i + n] === ch && keep(i + n, j)) n++;
        byColor.set(ch, `${byColor.get(ch) || ''}M${i} ${j}h${n}v1h-${n}z`);
        i += n;
      }
    });
    return [...byColor].map(([ch, d]) => `<path fill="${palette[ch]}" d="${d}"/>`).join('');
  };

  const total = frames.reduce((sum, f) => sum + f.dur, 0);
  const pct = (ms) => `${Math.round((ms / total) * 1e5) / 1e3}%`;
  let css = `.${id}{opacity:0;animation:${total}ms step-end infinite}.${id}0{opacity:1}`;
  let groups = '';
  distinct.forEach((rows, k) => {
    // Keyframes only where this frame turns on or off; step-end holds each value until the next stop.
    const stops = [];
    let at = 0;
    for (const f of frames) {
      const on = indexOf.get(f.rows.join('\n')) === k ? 1 : 0;
      if (!stops.length || stops.at(-1)[1] !== on) stops.push([at, on]);
      at += f.dur;
    }
    css += `@keyframes ${id}${k}{${stops.map(([ms, on]) => `${pct(ms)}{opacity:${on}}`).join('')}100%{opacity:${stops[0][1]}}}`;
    css += `.${id}${k}{animation-name:${id}${k}}`;
    groups += `<g class="${id} ${id}${k}">${draw(rows, (i, j) => !fixed(i, j))}</g>`;
  });
  css += `@media (prefers-reduced-motion:reduce){.${id}{animation:none}}`;
  const svg = `<g transform="translate(${r1(x)} ${r1(y)}) scale(${s})" shape-rendering="crispEdges">${draw(distinct[0], fixed)}${groups}</g>`;
  return { css, svg, w: w * s, h: h * s };
}
