// Renders assets/*.svg (light and dark) and README.md from data/config.json, data/stats.json and data/mascots/.
// Usage: node scripts/render.mjs
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { SERIF, KAI, THEMES, STAR, esc, r1, compact, thousands, measure, fit, trim, sprite } from './lib.mjs';

const root = new URL('..', import.meta.url);
const readJson = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const cfg = await readJson('data/config.json');
const stats = await readJson('data/stats.json');
// The GitHub avatar as a data URI, if scripts/fetch.mjs has saved one.
const avatar = await (async () => {
  for (const [ext, type] of [['jpg', 'jpeg'], ['png', 'png']]) {
    try {
      return `data:image/${type};base64,${(await readFile(new URL(`data/avatar.${ext}`, root))).toString('base64')}`;
    } catch { /* try the other format */ }
  }
  return null;
})();
const mascots = { whale: await readJson('data/mascots/whale.json'), girl: await readJson('data/mascots/girl.json') };

const W = 900;
const slug = (full) => full.split('/')[1].toLowerCase().replace(/[^a-z0-9_.-]/g, '-');
const isMine = (repo) => repo.split('/')[0].toLowerCase() === cfg.user.toLowerCase();
const loop = (who) => trim(cfg.mascots[who].play.flatMap((key) => mascots[who].animations[key]));

// Daily contribution counts from the day the account was created (at most the last year).
const DAY = 864e5;
const utc = (day) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const calendar = (() => {
  const { start, counts } = stats.contributions;
  const skip = Math.min(Math.max(0, Math.round((utc(stats.joined || start) - utc(start)) / DAY)), counts.length - 1);
  return { first: utc(start) + skip * DAY, days: counts.slice(skip) };
})();
const dateText = (ms, options) => new Date(ms).toLocaleString('en-US', { timeZone: 'UTC', ...options });

// Sentences in the config may mention {repos}, {stars}, {followers}, {prs} and {contributions}.
const numbers = {
  repos: thousands(stats.publicRepos), stars: compact(stats.ownStars), followers: thousands(stats.followers),
  prs: thousands(stats.mergedPRs), contributions: thousands(calendar.days.reduce((sum, v) => sum + v, 0)),
};
const fill = (sentence) => sentence.replace(/\{(\w+)\}/g, (all, key) => numbers[key] ?? all);

const svg = (h, title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(title)}" font-family="${SERIF}"><title>${esc(title)}</title>${body}</svg>\n`;

function text(x, y, str, { size, fill: color, weight, anchor, spacing, italic, family } = {}) {
  const attrs = [
    `x="${r1(x)}" y="${y}" font-size="${size}" fill="${color}"`,
    weight ? `font-weight="${weight}"` : '',
    italic ? 'font-style="italic"' : '',
    family ? `font-family="${family}"` : '',
    anchor ? `text-anchor="${anchor}"` : '',
    spacing ? `letter-spacing="${spacing}"` : '',
  ].filter(Boolean).join(' ');
  return `<text ${attrs}>${str}</text>`;
}
const hairline = (x, y, w, t) => `<rect x="${r1(x)}" y="${y}" width="${r1(w)}" height="1" fill="${t.line}"/>`;

// ---------- small moving parts, shared by several pieces ----------
// Every animation is a CSS class; `motion` wraps a piece's rules and switches them off for reduced motion.
const motion = (rules, classes) => `${rules}@media (prefers-reduced-motion:reduce){${classes}{animation:none}}`;

// Reflections on water: a few strokes, shorter and fainter with depth, slowly breathing.
const RIPPLE = '@keyframes rp{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.78)}}.rp{transform-box:fill-box;transform-origin:center;animation:rp 5s ease-in-out infinite}';
const ripples = (t, cx, y, widths) => widths.map((w, i) =>
  `<rect class="rp" style="animation-delay:${-i * 0.9}s" x="${r1(cx - w / 2)}" y="${y + i * 8}" width="${w}" height="1.5" rx="0.75" fill="${t.accent}" opacity="${[0.55, 0.38, 0.24, 0.13][i]}"/>`).join('');

// A four-point sparkle that twinkles; `low` is how dim it gets.
const twinkle = (low) => `@keyframes tw{0%,100%{opacity:${low}}50%{opacity:1}}.tw{animation:tw 3.6s ease-in-out infinite}`;
const sparkle = (t, x, y, r, delay = 0) =>
  `<path class="tw" style="animation-delay:${-delay}s" transform="translate(${x} ${y})" d="M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z" fill="${t.accent}"/>`;

// A rule that reads as water: a shallow wave drifting sideways, clipped to its span.
const WATER = '@keyframes wl{to{transform:translateX(28px)}}.wl{animation:wl 7s linear infinite}';
function waterline(t, x, y, w) {
  const length = 28;
  let d = `M${r1(x - length)} ${y}`;
  for (let k = 0; k < Math.ceil(w / length) + 2; k++) d += `q${length / 4} -3 ${length / 2} 0t${length / 2} 0`;
  return `<clipPath id="span"><rect x="${r1(x)}" y="${y - 6}" width="${r1(w)}" height="12"/></clipPath>` +
    `<g clip-path="url(#span)"><path class="wl" d="${d}" fill="none" stroke="${t.accent}" stroke-width="1.2" opacity="0.5"/></g>`;
}

// The cover: avatar, name and tagline on the left; on the right the two mascots at the water's edge,
// under a sun by day and a moon by night. Below the horizon: the motto, then a sentence about the numbers.
function hero(t, theme) {
  const horizon = 236;

  const girlFrames = loop('girl'), whaleFrames = loop('whale');
  const girlH = 172, gs = girlH / girlFrames[0].rows.length, ws = 3;
  const girlW = girlFrames[0].rows[0].length * gs, whaleW = whaleFrames[0].rows[0].length * ws;
  const girlX = W - 4 - girlW, whaleX = girlX - 14 - whaleW;
  const girl = sprite(mascots.girl.palette, girlFrames, { x: girlX, y: horizon - girlH, s: gs, id: 'g' });
  const whale = sprite(mascots.whale.palette, whaleFrames, { x: whaleX, y: horizon - whaleFrames[0].rows.length * ws, s: ws, id: 'w' });

  // By day: the sun half-risen with a slow ring of rays, and two clouds drifting.
  // By night: a crescent with a faint halo, stars, and now and then a shooting star.
  const night = theme === 'dark';
  const sunX = whaleX - 96;
  const cloud = (x, y, s, delay) =>
    `<g class="cl" style="animation-delay:${-delay}s" fill="${t.accent}" opacity="0.16">` +
    [[3, 0, 4], [1, 1, 8], [0, 2, 11]].map(([cx, cy, cw]) => `<rect x="${x + cx * s}" y="${y + cy * s}" width="${cw * s}" height="${s}"/>`).join('') + '</g>';
  const sky = night
    ? `<circle class="ha" cx="548" cy="74" r="31" fill="none" stroke="${t.text}" stroke-width="1"/>` +
      `<path d="M556 57a19 19 0 1 0 0 34a22 22 0 0 1 0-34z" fill="${t.text}" opacity="0.9"/>` +
      [[392, 66, 2], [436, 30, 2], [470, 104, 2], [508, 44, 3], [604, 36, 2], [628, 112, 2], [672, 70, 3], [706, 28, 2], [588, 150, 2], [330, 24, 2], [650, 148, 2]]
        .map(([x, y, s], i) => `<rect class="st" style="animation-delay:${-i * 0.7}s" x="${x}" y="${y}" width="${s}" height="${s}" fill="${t.text}"/>`).join('') +
      `<path class="sh" d="M560 10l-30 12" fill="none" stroke="${t.text}" stroke-width="1.5" stroke-linecap="round"/>`
    : `<clipPath id="above"><rect x="0" y="0" width="${W}" height="${horizon}"/></clipPath>` +
      `<g clip-path="url(#above)"><circle class="ry" cx="${r1(sunX)}" cy="${horizon}" r="42" fill="none" stroke="${t.accent}" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="1 10" opacity="0.6"/></g>` +
      `<path d="M${r1(sunX - 30)} ${horizon}a30 30 0 0 1 60 0" fill="none" stroke="${t.accent}" stroke-width="1.5" opacity="0.65"/>` +
      cloud(404, 78, 4, 0) + cloud(606, 36, 3, 9);

  // The avatar sits before the name as a round portrait, inside a thin ring and a slow ring of dots.
  const nameX = avatar ? 94 : 0;
  const portrait = avatar
    ? `<clipPath id="face"><circle cx="42" cy="72" r="32"/></clipPath>` +
      `<image href="${avatar}" x="10" y="40" width="64" height="64" clip-path="url(#face)" preserveAspectRatio="xMidYMid slice"/>` +
      `<circle cx="42" cy="72" r="34.5" fill="none" stroke="${t.accent}" stroke-width="1.5" opacity="0.75"/>` +
      `<circle class="ry" cx="42" cy="72" r="39.5" fill="none" stroke="${t.accent}" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="1 8" opacity="0.55"/>`
    : '';

  const css = motion(
    RIPPLE +
    '@keyframes st{0%,100%{opacity:.2}50%{opacity:.95}}.st{animation:st 4.2s ease-in-out infinite}' +
    '@keyframes ha{0%,100%{opacity:.05}50%{opacity:.22}}.ha{animation:ha 6s ease-in-out infinite}' +
    '@keyframes sh{0%{opacity:0;transform:translate(0,0)}2%{opacity:1}9%,100%{opacity:0;transform:translate(-120px,48px)}}.sh{opacity:0;animation:sh 11s ease-in 3s infinite}' +
    '@keyframes ry{to{transform:rotate(360deg)}}.ry{transform-box:fill-box;transform-origin:center;animation:ry 80s linear infinite}' +
    '@keyframes cl{0%,100%{transform:translateX(0)}50%{transform:translateX(44px)}}.cl{animation:cl 28s ease-in-out infinite}' +
    '@keyframes dr{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.dr{animation:dr 1.6s .3s ease-out both}',
    '.rp,.st,.ha,.sh,.ry,.cl,.dr');

  const body = [
    `<style>${girl.css}${whale.css}${css}</style>`,
    sky,
    portrait,
    text(nameX - 3, 98, `${esc(cfg.name)}<tspan fill="${t.accent}" font-style="normal">.</tspan>`, { size: 66, fill: t.text, italic: true, spacing: -1 }),
    // A pen stroke under the name that draws itself once.
    `<path class="dr" pathLength="1" transform="translate(${nameX} 0)" d="M3 116C54 109 106 121 158 114S232 109 270 115" fill="none" stroke="${t.accent}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="1 1.2" opacity="0.7"/>`,
    text(1, 154, esc(cfg.taglineZh), { size: 22, fill: t.text, spacing: 2.5 }),
    text(1, 181, esc(cfg.taglineEn), { size: 15, fill: t.muted, italic: true }),
    girl.svg,
    whale.svg,
    hairline(0, horizon, W, t),
    ripples(t, whaleX + whaleW / 2, horizon + 9, [84, 56, 34, 16]),
    ripples(t, girlX + girlW / 2, horizon + 9, [150, 104, 62, 28]),
    night ? '' : ripples(t, sunX, horizon + 9, [44, 24]),
    text(0, horizon + 50, [
      `<tspan font-style="italic">${esc(cfg.motto.text)}</tspan>`,
      cfg.motto.zh ? `<tspan dx="16" font-size="17" fill="${t.sub}" font-family="${KAI}">${esc(cfg.motto.zh)}</tspan>` : '',
    ].join(''), { size: 25, fill: t.text }),
    text(1, horizon + 82, esc(fill(cfg.story.zh)), { size: 14.5, fill: t.muted, family: KAI }),
    text(1, horizon + 102, esc(fill(cfg.story.en)), { size: 12.5, fill: t.muted, italic: true }),
  ];
  return svg(horizon + 116, `${cfg.name} — ${cfg.taglineZh} ${cfg.motto.text} ${fill(cfg.story.zh)}`, body.join(''));
}

// Section title in two voices; a waterline runs off to the right and ends in a sparkle.
function label(t, zh, en) {
  const enX = measure(zh, 20) + zh.length * 6 + 8;
  const lineX = enX + measure(en, 14) + 18;
  const body = [
    `<style>${motion(WATER + twinkle(0.25), '.wl,.tw')}</style>`,
    text(0, 42, esc(zh), { size: 20, fill: t.text, spacing: 6 }),
    text(enX, 42, esc(en), { size: 14, fill: t.muted, italic: true }),
    waterline(t, lineX, 36, W - 22 - lineX),
    sparkle(t, W - 8, 36, 7),
  ];
  return svg(64, `${zh} · ${en}`, body.join(''));
}

// One entry of the list of works, set like a table of contents: numeral, title, a dotted leader
// whose dots drift toward the star count; then the description in Chinese and in English,
// with my part in it on the right.
const NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
function work(t, item, index) {
  const [owner, name] = item.repo.split('/');
  const mine = isMine(item.repo);
  const info = stats.repos?.[item.repo] || {};
  const prs = stats.prs?.[item.repo] ?? 0;
  const role = cfg.roles[mine ? 'author' : 'contributor'];
  const left = 46;
  const title = mine ? esc(name) : `<tspan fill="${t.muted}" font-size="17" font-style="italic">${esc(owner)} / </tspan>${esc(name)}`;
  const titleW = measure(name, 23) + (mine ? 0 : measure(`${owner} / `, 17) * 0.86); // the italic owner runs narrower
  const stars = info.stars === undefined ? '' : compact(info.stars);
  const leaderFrom = left + titleW + 16, leaderTo = W - 24 - measure(stars, 16) - 14;
  const roleW = 150;
  const css = motion('@keyframes ld{to{stroke-dashoffset:-8.1}}.ld{animation:ld 2.6s linear infinite}' + twinkle(0.45), '.ld,.tw');
  const body = [
    `<style>${css}</style>`,
    text(0, 32, `${NUMERALS[index] || index + 1}.`, { size: 17, fill: t.accent, italic: true }),
    text(left, 32, title, { size: 23, fill: t.text }),
    leaderTo - leaderFrom > 24
      ? `<line class="ld" x1="${r1(leaderFrom)}" y1="26" x2="${r1(leaderTo)}" y2="26" stroke="${t.muted}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0.1 8" opacity="0.7"/>`
      : '',
    stars ? text(W - 22, 32, stars, { size: 16, fill: t.sub, anchor: 'end' }) : '',
    stars ? `<path class="tw" style="animation-delay:${-index * 0.7}s" transform="translate(${W - 16} 18.5) scale(0.95)" fill="${t.accent}" d="${STAR}"/>` : '',
    text(left, 61, esc(fit(item.zh || '', 16, W - left - roleW)), { size: 16, fill: t.sub, family: KAI }),
    text(left, 83, esc(fit(item.en || '', 13, W - left - roleW)), { size: 13, fill: t.muted, italic: true }),
    text(W, 61, esc(role.zh.replace('{n}', prs)), { size: 14, fill: t.muted, family: KAI, anchor: 'end' }),
    text(W, 83, esc(role.en.replace('{n}', prs)), { size: 13, fill: t.muted, italic: true, anchor: 'end' }),
  ];
  return svg(106, `${item.repo}: ${item.en || item.zh || ''}`, body.join(''));
}

// The past year as a sea: contributions per day, smoothed into a swell, with fainter lines inside it
// like depth contours that sway. Calm stretches keep a slight ripple so they still read as water,
// and today is a dot that pulses at the right edge.
function year(t) {
  const { first, days } = calendar;
  const n = days.length, base = 172, height = 118, width = W - 9;
  const x = (i) => (i / (n - 1)) * width;
  const smooth = (reach) => days.map((_, i) => {
    const from = Math.max(0, i - reach), to = Math.min(n - 1, i + reach);
    let sum = 0;
    for (let k = from; k <= to; k++) sum += days[k];
    return sum / (to - from + 1);
  });
  const top = Math.max(...smooth(3), 1);
  // Catmull-Rom through every third day (and the last one), written as cubic Béziers.
  const curve = (reach, scale, phase) => {
    const values = smooth(reach);
    const point = (i) => [x(i), base - Math.sqrt(Math.min(values[i] / top, 1)) * height * scale - 1.3 * Math.sin(i / 3.2 + phase) - 2];
    const pts = [];
    for (let i = 0; i < n - 1; i += 3) pts.push(point(i));
    pts.push(point(n - 1));
    let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
    }
    return { d, end: pts.at(-1) };
  };
  const surface = curve(3, 1, 0);

  const months = [];
  days.forEach((_, i) => {
    const date = new Date(first + i * DAY);
    if (date.getUTCDate() === 1 || i === 0) months.push({ x: x(i), name: dateText(date, { month: 'short' }) });
  });
  // The opening partial month only gets a label when it has room before the next one.
  if (months.length > 1 && months[1].x - months[0].x < 44) months.shift();

  const css = motion(
    '@keyframes sy{0%,100%{transform:translateY(0)}50%{transform:translateY(3px)}}.sy{animation:sy 6s ease-in-out infinite}' +
    '@keyframes pg{0%{transform:scale(1);opacity:.8}70%,100%{transform:scale(3);opacity:0}}.pg{transform-box:fill-box;transform-origin:center;animation:pg 2.6s ease-out infinite}',
    '.sy,.pg');
  const [nowX, nowY] = surface.end.map(r1);
  const body = [
    `<style>${css}</style>`,
    `<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.accent}" stop-opacity="0.3"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0.03"/></linearGradient></defs>`,
    `<path d="${surface.d}L${width} ${base + 6}L0 ${base + 6}Z" fill="url(#sea)"/>`,
    `<path class="sy" style="animation-delay:-2s;animation-duration:8s" d="${curve(7, 0.36, 2.1).d}" fill="none" stroke="${t.accent}" stroke-width="1" opacity="0.28"/>`,
    `<path class="sy" d="${curve(5, 0.68, 1.1).d}" fill="none" stroke="${t.accent}" stroke-width="1" opacity="0.5"/>`,
    `<path d="${surface.d}" fill="none" stroke="${t.accent}" stroke-width="1.7" stroke-linecap="round"/>`,
    `<circle class="pg" cx="${nowX}" cy="${nowY}" r="3" fill="none" stroke="${t.accent}" stroke-width="1.2"/>`,
    `<circle cx="${nowX}" cy="${nowY}" r="3" fill="${t.accent}"/>`,
    text(1, 30, esc(fill(cfg.year.zh)), { size: 17, fill: t.sub, family: KAI }),
    text(1, 52, esc(fill(cfg.year.en)), { size: 13, fill: t.muted, italic: true }),
    months.filter((m) => m.x < W - 24).map((m) => text(m.x, base + 30, m.name, { size: 12, fill: t.muted, italic: true })).join(''),
  ];
  return svg(base + 42, fill(cfg.year.en), body.join(''));
}

// Colophon: the whale again, small, on its own patch of water; a closing line; and the small print.
function footer(t) {
  const frames = loop('whale');
  const s = 1.5, w = frames[0].rows[0].length * s, h = frames[0].rows.length * s, top = 16;
  const mark = sprite(mascots.whale.palette, frames, { x: (W - w) / 2, y: top, s, id: 'c' });
  const note = [cfg.footer.note, stats.updated?.slice(0, 10)].filter(Boolean).join(' · ');
  const body = [
    `<style>${mark.css}${motion(RIPPLE, '.rp')}</style>`,
    mark.svg,
    ripples(t, W / 2, top + h + 5, [46, 26, 12]),
    text(W / 2, top + h + 58, esc(cfg.footer.quote), { size: 17, fill: t.sub, family: KAI, anchor: 'middle', spacing: 2 }),
    text(W / 2, top + h + 82, esc(note), { size: 12, fill: t.muted, italic: true, anchor: 'middle' }),
  ];
  return svg(top + h + 98, cfg.footer.quote, body.join(''));
}

// ---------- write assets ----------
const assets = new URL('assets/', root);
await rm(assets, { recursive: true, force: true });
await mkdir(assets, { recursive: true });
let files = 0;
async function emit(name, draw) {
  for (const [theme, t] of Object.entries(THEMES)) {
    await writeFile(new URL(`${name}-${theme}.svg`, assets), draw(t, theme));
    files++;
  }
}
await emit('hero', hero);
await emit('label-works', (t) => label(t, cfg.labels.works.zh, cfg.labels.works.en));
for (const [i, item] of cfg.works.entries()) await emit(`work-${slug(item.repo)}`, (t) => work(t, item, i));
await emit('label-year', (t) => label(t, cfg.labels.year.zh, cfg.labels.year.en));
await emit('year', year);
await emit('footer', footer);

// ---------- write README.md ----------
const RAW = `https://raw.githubusercontent.com/${cfg.user}/${cfg.user}/main/assets`;
const GH = 'https://github.com';
const pic = (name, alt) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="${RAW}/${name}-dark.svg"><img src="${RAW}/${name}-light.svg" alt="${esc(alt)}" width="100%"></picture>`;
const link = (href, inner) => `<a href="${href}">${inner}</a>`;
const names = (repos) => repos.map((r) => link(`${GH}/${r}`, r.split('/')[1])).join(' · ');
const mergedAll = `${GH}/search?q=is%3Apr+author%3A${cfg.user}+is%3Amerged+-user%3A${cfg.user}&type=pullrequests`;

const readme = `<!-- Generated by scripts/render.mjs from data/config.json. Edit the config, not this file. -->

<p>
  ${pic('hero', `${cfg.name} — ${cfg.taglineZh} ${cfg.taglineEn} ${cfg.motto.text}`)}
</p>

<p>
  ${pic('label-works', `${cfg.labels.works.zh} · ${cfg.labels.works.en}`)}
${cfg.works.map((p) => `  ${link(`${GH}/${p.repo}`, pic(`work-${slug(p.repo)}`, `${p.repo}: ${p.en || p.zh || ''}`))}`).join('\n')}
</p>
${cfg.more?.length ? `\n<sub>${cfg.labels.more}&nbsp; ${names(cfg.more)} · ${link(mergedAll, 'all merged PRs')}</sub>\n` : ''}
<p>
  ${pic('label-year', `${cfg.labels.year.zh} · ${cfg.labels.year.en}`)}
  ${pic('year', fill(cfg.year.en))}
  ${link(`${GH}/${cfg.mascots.repo}`, pic('footer', cfg.footer.quote))}
</p>
`;
await writeFile(new URL('README.md', root), readme);
console.log(`rendered ${files} SVGs and README.md`);
