// Renders every SVG in assets/ from data/config.json + data/stats.json, in light and dark themes.
// Usage: node scripts/render.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {
  SANS, MONO, THEMES, LANG_COLORS, ICONS, esc, r1, compact, thousands, measure, wrap,
  pixelPalette, pixels, pixelSize, whale, pixelWave, svgOpen,
} from './lib.mjs';

const root = new URL('..', import.meta.url);
const readJson = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const cfg = await readJson('data/config.json');
const stats = await readJson('data/stats.json');
const whaleData = await readJson('data/whale.json');

const repoInfo = (full) => stats.repos?.[full] || {};
const nameOf = (full) => full.split('/')[1];
const prsRounded = () => {
  const n = stats.mergedPRs || 0;
  return n >= 100 ? Math.floor(n / 50) * 50 : n >= 10 ? Math.floor(n / 10) * 10 : n;
};

// ======================================================================================
// Header: animated whale + name + typing line
// ======================================================================================
function typingLine(phrases, { x, y, size, color, cursor }) {
  const cw = size * 0.6;
  const TYPE = 0.07, HOLD = 2.0, DEL = 0.025, GAP = 0.5;
  let t = 0;
  const segs = phrases.map((p) => {
    const n = [...p].length;
    const seg = { p, n, t0: t };
    t += n * TYPE + HOLD + n * DEL + GAP;
    return seg;
  });
  const T = r1(t);
  const kt = (v) => (v / T).toFixed(5);
  const defs = [];
  const body = [];
  const cursorEv = [[0, 0]];
  segs.forEach((s, k) => {
    const ev = [[0, 0]];
    for (let i = 1; i <= s.n; i++) ev.push([s.t0 + i * TYPE, i]);
    const td = s.t0 + s.n * TYPE + HOLD;
    for (let j = 1; j <= s.n; j++) ev.push([td + j * DEL, s.n - j]);
    // Static renderers (no SMIL) fall back to showing the first phrase in full.
    const base = k === 0 ? r1(s.n * cw) : 0;
    defs.push(
      `<clipPath id="ty${k}"><rect x="${x}" y="${y - size * 1.1}" height="${size * 1.6}" width="${base}">` +
      `<animate attributeName="width" dur="${T}s" repeatCount="indefinite" calcMode="discrete" ` +
      `keyTimes="${ev.map((e) => kt(e[0])).join(';')}" values="${ev.map((e) => r1(e[1] * cw)).join(';')}"/></rect></clipPath>`,
    );
    body.push(
      `<text x="${x}" y="${y}" textLength="${r1(s.n * cw)}" lengthAdjust="spacing" clip-path="url(#ty${k})" ` +
      `font-family="${MONO}" font-size="${size}" fill="${color}" xml:space="preserve">${esc(s.p)}</text>`,
    );
    cursorEv.push(...ev.slice(1));
  });
  cursorEv.sort((a, b) => a[0] - b[0]);
  const cur =
    `<rect x="${r1(x + segs[0].n * cw + 2)}" y="${r1(y - size * 0.82)}" width="${r1(cw * 0.55)}" height="${r1(size * 1.02)}" fill="${cursor}">` +
    `<animate attributeName="x" dur="${T}s" repeatCount="indefinite" calcMode="discrete" ` +
    `keyTimes="${cursorEv.map((e) => kt(e[0])).join(';')}" values="${cursorEv.map((e) => r1(x + e[1] * cw + 2)).join(';')}"/>` +
    `<animate attributeName="opacity" values="1;0.15" dur="1.06s" calcMode="discrete" repeatCount="indefinite"/></rect>`;
  return { defs: defs.join(''), body: body.join('') + cur };
}

function header(t) {
  const W = 1200, H = 380;
  const pal = pixelPalette(t);
  const wh = whale(whaleData, { s: 7, flip: true, prefix: 'hw' });
  const wx = 118, wy = 108;

  const phrases = cfg.typing.map((p) => p.replace('{prs}', prsRounded()));

  const sparkles = [
    [70, 52, 3, 0], [430, 70, 2, 1.2], [1110, 56, 3, 0.6], [868, 40, 2, 2.1], [1140, 196, 2, 1.6],
    [318, 58, 2, 2.6], [64, 250, 2, 1.9],
  ].map(([x, y, s, d]) => {
    const color = { w: t.name === 'dark' ? '#cfd9ff' : '#8ea3ff' };
    return `<g class="tw" style="animation-delay:${d}s">${pixels(ICONS.sparkle, color, { x, y, s })}</g>`;
  }).join('');

  // Bubbles rising from the blowhole (whale faces right after the flip).
  const bx = wx + 158, by = wy + 30;
  const bubbles = [[0, 6, 0], [14, 4, 1.1], [-8, 5, 2.0], [6, 3, 2.7]].map(([dx, s, delay]) =>
    `<rect x="${bx + dx}" y="${by}" width="${s}" height="${s}" fill="${t.name === 'dark' ? '#bee1ff' : '#7f98ff'}" opacity="0">` +
    `<animate attributeName="y" values="${by};${by - 84}" dur="3.2s" begin="${delay}s" repeatCount="indefinite"/>` +
    `<animate attributeName="opacity" values="0;0.9;0" keyTimes="0;0.2;1" dur="3.2s" begin="${delay}s" repeatCount="indefinite"/></rect>`,
  ).join('');

  const waves = [
    pixelWave({ width: W, base: 338, amp: 9, period: 300, color: t.wave[0], dur: 14, bottom: H, opacity: 0.9 }),
    pixelWave({ width: W, base: 352, amp: 8, period: 240, color: t.wave[1], dur: 10, bottom: H, reverse: true, opacity: 0.85 }),
    pixelWave({ width: W, base: 366, amp: 6, period: 200, color: t.wave[2], dur: 8, bottom: H }),
  ].join('');

  const css = `
    .tw{animation:tw 3.4s ease-in-out infinite}
    @keyframes tw{0%,100%{opacity:.18}50%{opacity:1}}
    .bob{animation:bob 4.2s ease-in-out infinite}
    @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
    ${wh.css}
    @media (prefers-reduced-motion: reduce){.tw,.bob{animation:none}}
  `;

  const label = `<text x="502" y="104" font-family="${MONO}" font-size="17" fill="${t.accentText}"><tspan fill="${t.muted}">~/github</tspan> $ whoami</text>`;
  const title = `<text x="498" y="172" font-family="${SANS}" font-size="66" font-weight="800" fill="url(#tg)" letter-spacing="-1">Hi, I'm ${esc(cfg.name)}</text>`;
  const nameEnd = 498 + measure(`Hi, I'm ${cfg.name}`, 66) - 66 * 0.15;
  const spark = `<g class="tw" style="animation-delay:.4s">${pixels(ICONS.sparkle, { w: '#ffc23d' }, { x: nameEnd + 16, y: 112, s: 4 })}</g>`;
  const zh = `<text x="502" y="222" font-family="${SANS}" font-size="29" font-weight="600" fill="${t.text}">${esc(cfg.taglineZh)}</text>`;
  const en = `<text x="502" y="257" font-family="${SANS}" font-size="18" fill="${t.sub}">${esc(cfg.taglineEn)}</text>`;
  const pill = `<rect x="486" y="278" width="654" height="44" rx="12" fill="${t.panel}" fill-opacity="${t.name === 'dark' ? 0.55 : 0.75}" stroke="${t.stroke}"/>` +
    `<text x="${502 - 2}" y="308" font-family="${MONO}" font-size="19" fill="${t.accent}" font-weight="700">›</text>`;
  const ty2 = typingLine(phrases, { x: 520, y: 308, size: 19, color: t.text, cursor: t.accent });

  return `${svgOpen(W, H, `Hi, I'm ${cfg.name} — ${cfg.taglineZh}`)}
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bgA}"/><stop offset="1" stop-color="${t.bgB}"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${t.glow}" stop-opacity="${t.glowOpacity}"/><stop offset="1" stop-color="${t.glow}" stop-opacity="0"/></radialGradient>
  <linearGradient id="tg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.titleA}"/><stop offset=".55" stop-color="${t.titleB}"/><stop offset="1" stop-color="${t.titleC}"/></linearGradient>
  <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><rect x="11" y="11" width="2" height="2" fill="${t.grid}"/></pattern>
  <clipPath id="frame"><rect width="${W}" height="${H}" rx="20"/></clipPath>
  ${ty2.defs}
</defs>
<style>${css}</style>
<g clip-path="url(#frame)">
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#dots)" opacity="${t.gridOpacity}"/>
  <ellipse cx="${wx + 112}" cy="${wy + 78}" rx="230" ry="170" fill="url(#glow)"/>
  ${sparkles}
  ${bubbles}
  <g transform="translate(${wx} ${wy})"><g class="bob">${wh.svg}</g></g>
  ${label}${title}${spark}${zh}${en}${pill}${ty2.body}
  ${waves}
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="19.5" fill="none" stroke="${t.stroke}"/>
</svg>`;
}

// ======================================================================================
// Stats strip
// ======================================================================================
function statsStrip(t) {
  const W = 1200, H = 170;
  const pal = pixelPalette(t);
  const tiles = [
    { icon: 'star', value: compact(stats.ownStars || 0), en: 'Stars earned', zh: '收获的 Star' },
    { icon: 'people', value: thousands(stats.followers || 0), en: 'Followers', zh: '关注者' },
    { icon: 'calendar', value: thousands(stats.contributions?.total || 0), en: 'Contributions', zh: '近一年贡献' },
    { icon: 'merge', value: thousands(stats.mergedPRs || 0), en: 'PRs merged upstream', zh: '合并进他人仓库的 PR' },
  ];
  const tw = 285, gap = 20;
  const body = tiles.map((tile, i) => {
    const x = i * (tw + gap);
    const rows = ICONS[tile.icon];
    const { w, h } = pixelSize(rows);
    const s = 4;
    return `<g transform="translate(${x} 0)">
  <rect x=".5" y=".5" width="${tw - 1}" height="${H - 1}" rx="16" fill="url(#tile)" stroke="${t.stroke}"/>
  <rect x="22" y="22" width="52" height="52" rx="13" fill="${t.accentSoft}"/>
  ${pixels(rows, pal, { x: 22 + (52 - w * s) / 2, y: 22 + (52 - h * s) / 2, s })}
  <text x="88" y="45" font-family="${SANS}" font-size="${measure(tile.en, 19) > tw - 104 ? 17 : 19}" font-weight="600" fill="${t.sub}">${esc(tile.en)}</text>
  <text x="88" y="69" font-family="${SANS}" font-size="16" fill="${t.muted}">${esc(tile.zh)}</text>
  <text x="22" y="146" font-family="${SANS}" font-size="56" font-weight="800" fill="${t.text}" letter-spacing="-1">${esc(tile.value)}</text>
</g>`;
  }).join('\n');
  return `${svgOpen(W, H, 'GitHub stats')}
<defs><linearGradient id="tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.panelB}"/><stop offset="1" stop-color="${t.panel}"/></linearGradient></defs>
${body}
</svg>`;
}

// ======================================================================================
// Project cards
// ======================================================================================
function langBadge(t, lang, x, y) {
  if (!lang) return { svg: '', w: 0 };
  const col = LANG_COLORS[lang] || t.muted;
  const label = `<circle cx="${x + 6}" cy="${y - 5}" r="6" fill="${col}"/><text x="${x + 18}" y="${y}" font-family="${SANS}" font-size="14" fill="${t.sub}">${esc(lang)}</text>`;
  return { svg: label, w: 18 + measure(lang, 14) + 14 };
}

function chips(t, tags, x, y) {
  let cx = x;
  return tags.map((tag) => {
    const w = measure(tag, 12.5) + 20;
    const s = `<rect x="${r1(cx)}" y="${y - 16}" width="${r1(w)}" height="23" rx="11.5" fill="${t.accentSoft}"/>` +
      `<text x="${r1(cx + w / 2)}" y="${y}" text-anchor="middle" font-family="${SANS}" font-size="12.5" font-weight="600" fill="${t.accentText}">${esc(tag)}</text>`;
    cx += w + 8;
    return s;
  }).join('');
}

function featuredCard(t, item) {
  const W = 480, H = 214;
  const pal = pixelPalette(t);
  const info = repoInfo(item.repo);
  const rows = ICONS[item.icon] || ICONS.terminal;
  const { w, h } = pixelSize(rows);
  const s = Math.min(42 / w, 42 / h);
  const enLines = wrap(item.en, 15.5, W - 44, 2);
  const zhLines = wrap(item.zh, 14, W - 44, 1);
  const lang = langBadge(t, info.language, 22, 192);
  const starStr = compact(info.stars ?? 0);
  const starW = measure(starStr, 15);
  return `${svgOpen(W, H, `${nameOf(item.repo)} — ${item.en}`)}
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.panelB}"/><stop offset=".6" stop-color="${t.panel}"/></linearGradient>
</defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="16" fill="url(#bg)" stroke="${t.stroke}"/>
<rect x="22" y="22" width="56" height="56" rx="14" fill="${t.accentSoft}"/>
${pixels(rows, pal, { x: 22 + (56 - w * s) / 2, y: 22 + (56 - h * s) / 2, s })}
<text x="94" y="47" font-family="${SANS}" font-size="23" font-weight="700" fill="${t.text}">${esc(nameOf(item.repo))}</text>
${pixels(ICONS.star, pal, { x: 94, y: 59, s: 1.6 })}
<text x="114" y="72" font-family="${SANS}" font-size="15" font-weight="700" fill="${t.text}">${esc(starStr)}</text>
${pixels(ICONS.fork, pal, { x: 114 + starW + 18, y: 59.5, s: 1.8 })}
<text x="${r1(114 + starW + 36)}" y="72" font-family="${SANS}" font-size="15" fill="${t.sub}">${esc(compact(info.forks ?? 0))}</text>
${enLines.map((l, i) => `<text x="22" y="${110 + i * 22}" font-family="${SANS}" font-size="15.5" fill="${t.sub}">${esc(l)}</text>`).join('')}
${zhLines.map((l) => `<text x="22" y="${110 + enLines.length * 22 + 6}" font-family="${SANS}" font-size="14" fill="${t.muted}">${esc(l)}</text>`).join('')}
${lang.svg}
${chips(t, item.tags || [], 22 + lang.w, 192)}
</svg>`;
}

function avatarHref(owner) {
  const p = new URL(`data/avatars/${owner}.png`, root);
  if (!existsSync(p)) return null;
  return p;
}

async function contribCard(t, item) {
  const W = 480, H = 176;
  const pal = pixelPalette(t);
  const info = repoInfo(item.repo);
  const [owner, name] = item.repo.split('/');
  const prs = stats.prs?.[item.repo] ?? 0;
  const enLines = wrap(item.en, 15, W - 44, 2);
  let avatar = `<rect x="22" y="22" width="46" height="46" rx="12" fill="${t.accentSoft}"/>`;
  const ap = avatarHref(owner);
  if (ap) {
    const buf = await readFile(ap);
    const mime = buf[0] === 0xff && buf[1] === 0xd8 ? 'image/jpeg' : 'image/png';
    avatar = `<clipPath id="av"><rect x="22" y="22" width="46" height="46" rx="12"/></clipPath>` +
      `<image x="22" y="22" width="46" height="46" clip-path="url(#av)" href="data:${mime};base64,${buf.toString('base64')}"/>` +
      `<rect x="22.5" y="22.5" width="45" height="45" rx="11.5" fill="none" stroke="${t.stroke}"/>`;
  }
  const prLabel = `${prs} PR${prs === 1 ? '' : 's'} merged`;
  const pw = measure(prLabel, 13) + 42;
  const lang = langBadge(t, info.language, 22, 152);
  return `${svgOpen(W, H, `${item.repo} — ${prLabel}`)}
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.panelB}"/><stop offset=".6" stop-color="${t.panel}"/></linearGradient></defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="16" fill="url(#bg)" stroke="${t.stroke}"/>
${avatar}
<text x="82" y="40" font-family="${SANS}" font-size="14" fill="${t.muted}">${esc(owner)} /</text>
<text x="82" y="63" font-family="${SANS}" font-size="20" font-weight="700" fill="${t.text}">${esc(name)}</text>
<rect x="${r1(W - 22 - pw)}" y="24" width="${r1(pw)}" height="28" rx="14" fill="${t.accentSoft}"/>
${pixels(ICONS.merge, pal, { x: W - 22 - pw + 13, y: 30.5, s: 1.4 })}
<text x="${r1(W - 22 - pw + 31)}" y="43" font-family="${SANS}" font-size="13" font-weight="700" fill="${t.accentText}">${esc(prLabel)}</text>
${enLines.map((l, i) => `<text x="22" y="${100 + i * 21}" font-family="${SANS}" font-size="15" fill="${t.sub}">${esc(l)}</text>`).join('')}
${lang.svg}
${pixels(ICONS.star, pal, { x: 22 + lang.w, y: 140, s: 1.5 })}
<text x="${r1(22 + lang.w + 19)}" y="152" font-family="${SANS}" font-size="14" font-weight="600" fill="${t.sub}">${esc(compact(info.stars ?? 0))}</text>
</svg>`;
}

// ======================================================================================
// Contribution graph with a swimming whale
// ======================================================================================
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function graph(t) {
  const W = 1200, H = 330;
  const c = stats.contributions;
  const start = Date.parse(`${c.start}T00:00:00Z`);
  const days = c.counts.map((n, i) => ({ n, d: new Date(start + i * 864e5) }));
  // Weeks start on Sunday. Only show the weeks since joining (capped at one year).
  const joined = stats.joined ? Date.parse(stats.joined) : start;
  let first = Math.max(0, days.findIndex((x) => x.d.getTime() + 864e5 > joined));
  first -= days[first].d.getUTCDay();
  first = Math.max(0, first);
  const shown = days.slice(first);
  const weeks = Math.ceil((shown.length + shown[0].d.getUTCDay()) / 7);

  const nz = shown.map((x) => x.n).filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => (nz.length ? nz[Math.min(nz.length - 1, Math.floor(p * (nz.length - 1)))] : 0);
  const th = [q(0.25), q(0.5), q(0.8)];
  const level = (n) => (n <= 0 ? 0 : n <= th[0] ? 1 : n <= th[1] ? 2 : n <= th[2] ? 3 : 4);

  const pitch = Math.min(26, Math.floor(1060 / weeks));
  const cell = pitch - 5;
  const gw = weeks * pitch - 5;
  const x0 = Math.round((W - gw + 44) / 2);
  const y0 = 118;

  const T = 16; // seconds per swim
  const xStart = -130, xEnd = W + 40;
  const v = (xEnd - xStart) / T;
  const whaleScale = 2.4;
  const wh = whale(whaleData, { s: whaleScale, flip: true, prefix: 'gw' });
  const nose = xStart + wh.w * 0.92;

  // Cells are always drawn; the whale leaves a short-lived ripple on each column it passes.
  const base = [];
  const cols = new Map();
  shown.forEach((day, i) => {
    const idx = i + shown[0].d.getUTCDay();
    const col = Math.floor(idx / 7), row = day.d.getUTCDay();
    const x = x0 + col * pitch, y = y0 + row * pitch;
    const lv = level(day.n);
    const rect = `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4"`;
    base.push(lv ? `${rect} fill="${t.cells[lv - 1]}"/>` : `${rect}/>`);
    if (!cols.has(col)) cols.set(col, []);
    cols.get(col).push(`${rect}/>`);
  });
  const ripple = [...cols].map(([col, rects]) => {
    const cx = x0 + col * pitch + cell / 2;
    const delay = Math.max(0, (cx - nose) / v);
    return `<g class="rp" style="animation-delay:${delay.toFixed(2)}s">${rects.join('')}</g>`;
  }).join('');

  // Month labels at the first column where a new month starts.
  const months = [];
  let lastMonth = -1, lastCol = -9;
  for (let col = 0; col < weeks; col++) {
    const i = col * 7 - shown[0].d.getUTCDay();
    const d = shown[Math.max(0, Math.min(shown.length - 1, i))].d;
    const m = d.getUTCMonth();
    if (m !== lastMonth && col - lastCol >= 3) {
      months.push(`<text x="${x0 + col * pitch}" y="${y0 - 12}">${MONTHS[m]}</text>`);
      lastCol = col;
    }
    lastMonth = m;
  }
  const weekdays = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]
    .map(([r, l]) => `<text x="${x0 - 12}" y="${y0 + r * pitch + cell - 6}" text-anchor="end">${l}</text>`).join('');

  const legendX = W - 36;
  const legendCells = [t.cell0, ...t.cells].map((col, i) =>
    `<rect x="${legendX - 42 - (4 - i) * 20 - 14}" y="38" width="14" height="14" rx="3" fill="${col}"/>`).join('');
  const joinedDate = new Date(joined);
  const sinceJoin = start <= joined
    ? `since joining GitHub in ${MONTHS[joinedDate.getUTCMonth()]} ${joinedDate.getUTCFullYear()}`
    : 'in the last year';

  const wy = y0 + 3.5 * pitch - wh.h / 2 - 4;
  return `${svgOpen(W, H, `${thousands(c.total)} contributions in the last year`)}
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.panelB}"/><stop offset=".7" stop-color="${t.panel}"/></linearGradient>
  <clipPath id="frame"><rect width="${W}" height="${H}" rx="20"/></clipPath>
</defs>
<style>
  .rp{opacity:0;animation:rp ${T}s linear infinite}
  @keyframes rp{0%{opacity:0}1.2%{opacity:.8}9%{opacity:0}100%{opacity:0}}
  .bob{animation:bob 1.6s ease-in-out infinite}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
  ${wh.css}
  @media (prefers-reduced-motion: reduce){.rp,.bob{animation:none}.swim{display:none}}
</style>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<text x="36" y="54" font-family="${SANS}" font-size="24" font-weight="700" fill="${t.text}">${thousands(c.total)} contributions <tspan fill="${t.muted}" font-weight="400" font-size="19">${esc(sinceJoin)}</tspan></text>
<g font-family="${SANS}" font-size="16" fill="${t.muted}">
  <text x="${legendX - 42 - 5 * 20 - 10}" y="51" text-anchor="end">Less</text>${legendCells}<text x="${legendX - 34}" y="51">More</text>
  ${months.join('')}${weekdays}
</g>
<g fill="${t.cell0}">${base.join('')}</g>
<g fill="${t.ripple}">${ripple}</g>
<g class="swim"><g transform="translate(0 ${r1(wy)})"><g><animateTransform attributeName="transform" type="translate" from="${xStart} 0" to="${xEnd} 0" dur="${T}s" repeatCount="indefinite"/><g class="bob">${wh.svg}</g></g></g></g>
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="19.5" fill="none" stroke="${t.stroke}"/>
</svg>`;
}

// ======================================================================================
// Footer
// ======================================================================================
function footer(t) {
  const W = 1200, H = 150;
  const wh = whale(whaleData, { s: 1.6, flip: true, prefix: 'fw' });
  const waves = [
    pixelWave({ width: W, base: 104, amp: 9, period: 300, color: t.wave[0], dur: 14, bottom: H, opacity: 0.9 }),
    pixelWave({ width: W, base: 118, amp: 8, period: 240, color: t.wave[1], dur: 10, bottom: H, reverse: true, opacity: 0.85 }),
    pixelWave({ width: W, base: 132, amp: 6, period: 200, color: t.wave[2], dur: 8, bottom: H }),
  ].join('');
  return `${svgOpen(W, H, 'Thanks for stopping by')}
<style>${wh.css}.bob{animation:bob 1.8s ease-in-out infinite}@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}@media (prefers-reduced-motion: reduce){.bob{animation:none}}</style>
<defs><linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".12" stop-color="#fff"/><stop offset=".88" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="m"><rect width="${W}" height="${H}" fill="url(#fade)"/></mask></defs>
<text x="${W / 2}" y="40" text-anchor="middle" font-family="${SANS}" font-size="19" font-weight="600" fill="${t.sub}">Thanks for stopping by <tspan fill="${t.accent}">·</tspan> 感谢来访</text>
<g mask="url(#m)">
  <g transform="translate(0 66)"><g><animateTransform attributeName="transform" type="translate" from="-80 0" to="${W + 20} 0" dur="26s" repeatCount="indefinite"/><g class="bob">${wh.svg}</g></g></g>
  ${waves}
</g>
</svg>`;
}

// ======================================================================================
const out = new URL('assets/', root);
await mkdir(out, { recursive: true });
const files = {};
for (const t of Object.values(THEMES)) {
  files[`header-${t.name}.svg`] = header(t);
  files[`stats-${t.name}.svg`] = statsStrip(t);
  files[`graph-${t.name}.svg`] = graph(t);
  files[`footer-${t.name}.svg`] = footer(t);
  for (const item of cfg.featured) files[`card-${nameOf(item.repo).toLowerCase()}-${t.name}.svg`] = featuredCard(t, item);
  for (const item of cfg.contrib) files[`contrib-${nameOf(item.repo).toLowerCase()}-${t.name}.svg`] = await contribCard(t, item);
}
for (const [name, svg] of Object.entries(files)) {
  await writeFile(new URL(name, out), `${svg.replace(/\n\s*\n/g, '\n').trim()}\n`);
}
console.log(`rendered ${Object.keys(files).length} SVGs into assets/`);
