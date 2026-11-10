// Shared helpers for the profile SVG renderer: themes, fonts, number and text formatting.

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
