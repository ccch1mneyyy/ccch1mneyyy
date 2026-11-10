// Renders assets/*.svg (light and dark) and README.md from data/config.json, data/stats.json and data/mascots/.
// Usage: node scripts/render.mjs
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { SANS, THEMES, STAR, esc, r1, compact, thousands, measure, fit, sprite } from './lib.mjs';

const root = new URL('..', import.meta.url);
const readJson = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const cfg = await readJson('data/config.json');
const stats = await readJson('data/stats.json');
const whale = await readJson('data/mascots/whale.json');
const girl = await readFile(new URL('data/mascots/girl.png', root));
const girlSize = [girl.readUInt32BE(16), girl.readUInt32BE(20)]; // width and height from the PNG header

const W = 900;
const slug = (full) => full.split('/')[1].toLowerCase().replace(/[^a-z0-9_.-]/g, '-');
const describe = (item) => item[cfg.lang] || item.en || '';

const svg = (h, title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(title)}" font-family="${SANS}"><title>${esc(title)}</title>${body}</svg>\n`;

function text(x, y, str, { size, fill, weight, anchor, spacing } = {}) {
  const attrs = [
    `x="${r1(x)}" y="${y}" font-size="${size}" fill="${fill}"`,
    weight ? `font-weight="${weight}"` : '',
    anchor ? `text-anchor="${anchor}"` : '',
    spacing ? `letter-spacing="${spacing}"` : '',
  ].filter(Boolean).join(' ');
  return `<text ${attrs} style="font-variant-numeric:tabular-nums">${str}</text>`;
}
const rule = (y, t) => `<rect x="0" y="${y}" width="${W}" height="1" fill="${t.line}"/>`;

// Name and taglines on the left, the two mascots resting on the hairline on the right,
// four headline numbers underneath.
function hero(t) {
  const figures = [
    [compact(stats.ownStars), 'Stars'],
    [thousands(stats.followers), 'Followers'],
    [thousands(stats.mergedPRs), 'PRs merged upstream'],
    [thousands(stats.contributions.total), 'Contributions, past year'],
  ];
  const col = W / figures.length;
  const shelf = 178;

  // Maid portrait: cropped to its visible area and stood on the hairline, flush right.
  const [cx, cy, cw, ch] = cfg.mascots.girl.crop;
  const girlH = 172, girlW = (girlH * cw) / ch, girlX = W - girlW - 4;
  const portrait =
    `<svg x="${r1(girlX)}" y="${shelf - girlH}" width="${r1(girlW)}" height="${girlH}" viewBox="${cx} ${cy} ${cw} ${ch}">` +
    `<image width="${girlSize[0]}" height="${girlSize[1]}" href="data:image/png;base64,${girl.toString('base64')}"/></svg>`;

  // Pixel whale: blinks, and now and then spouts, just left of her.
  const px = 3;
  const frames = cfg.mascots.whale.play.flatMap((key) => whale.animations[key]);
  const pet = sprite(whale.palette, frames, { x: girlX - 18 - 38 * px, y: shelf - 29 * px, s: px, id: 'w' });

  const body = [
    `<style>${pet.css}</style>`,
    text(-2, 66, `${esc(cfg.name)}<tspan fill="${t.accent}">.</tspan>`, { size: 56, fill: t.text, weight: 700, spacing: -1.4 }),
    text(0, 110, esc(cfg.taglineZh), { size: 20, fill: t.sub }),
    text(0, 139, esc(cfg.taglineEn), { size: 16, fill: t.muted }),
    portrait,
    pet.svg,
    rule(shelf, t),
    ...figures.flatMap(([value, label], i) => [
      text(i * col, shelf + 49, value, { size: 30, fill: t.text, weight: 600, spacing: -0.4 }),
      text(i * col, shelf + 74, label, { size: 13, fill: t.muted }),
    ]),
  ];
  return svg(shelf + 86, `${cfg.name} — ${cfg.taglineZh}`, body.join(''));
}

// Small tracked heading that opens a section, with a hairline for the first row to sit on.
function label(t, title) {
  return svg(56, title, text(0, 38, esc(title.toUpperCase()), { size: 12, fill: t.muted, weight: 600, spacing: 1.8 }) + rule(55, t));
}

function starCount(t, right, y, n) {
  const value = compact(n);
  const x = right - measure(value, 14) - 19;
  return `<path transform="translate(${r1(x)} ${y - 11.5}) scale(0.8)" fill="${t.muted}" d="${STAR}"/>` + text(right, y, value, { size: 14, fill: t.muted, anchor: 'end' });
}

// One list entry: title and meta on the first line, a one-line description under it.
function row(t, { owner, name, description, right, stars }) {
  const title = owner
    ? `<tspan fill="${t.muted}" font-weight="400">${esc(owner)} / </tspan>${esc(name)}`
    : esc(name);
  const body = [
    text(0, 31, title, { size: 17, fill: t.text, weight: 600 }),
    right ? text(W, 31, esc(right), { size: 14, fill: t.sub, anchor: 'end' }) : '',
    stars === undefined ? '' : starCount(t, right ? W - 132 : W, 31, stars),
    text(0, 56, esc(fit(description, 14, W - 10)), { size: 14, fill: t.sub }),
    rule(79, t),
  ];
  return svg(80, `${owner ? `${owner}/` : ''}${name}: ${description}`, body.join(''));
}

function projectRow(t, item) {
  const info = stats.repos?.[item.repo] || {};
  return row(t, { name: item.repo.split('/')[1], description: describe(item), stars: info.stars });
}

function contribRow(t, item) {
  const [owner, name] = item.repo.split('/');
  const n = stats.prs?.[item.repo];
  return row(t, {
    owner, name, description: describe(item), stars: stats.repos?.[item.repo]?.stars,
    right: n ? `${n} PR${n === 1 ? '' : 's'} merged` : '',
  });
}

// One thin bar per day since joining (at most the last year), with month ticks underneath.
function activity(t) {
  const DAY = 864e5;
  const { start, counts } = stats.contributions;
  const first = Date.parse(`${start}T00:00:00Z`);
  const joined = Date.parse(`${(stats.joined || start).slice(0, 10)}T00:00:00Z`);
  const skip = Math.min(Math.max(0, Math.round((joined - first) / DAY)), counts.length - 1);
  const days = counts.slice(skip);
  const base = 96, top = 12;
  const pitch = W / days.length;
  const barW = Math.max(1, pitch * 0.56);
  const max = Math.max(...days, 1);
  let bars = '';
  const months = [];
  days.forEach((v, i) => {
    const date = new Date(first + (skip + i) * DAY);
    if (date.getUTCDate() === 1 || i === 0) months.push({ x: i * pitch, name: date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) });
    if (!v) return;
    const h = Math.max(2, Math.sqrt(v / max) * (base - top));
    bars += `M${r1(i * pitch)} ${base}v${-r1(h)}h${r1(barW)}v${r1(h)}z`;
  });
  // The opening partial month only gets a label when it has room before the next one.
  if (months.length > 1 && months[1].x - months[0].x < 44) months.shift();
  const labels = months.filter((m) => m.x < W - 24).map((m) => text(m.x, 121, m.name, { size: 12, fill: t.muted })).join('');
  const total = days.reduce((a, b) => a + b, 0);
  return svg(130, `${thousands(total)} contributions, day by day`, `<path fill="${t.accent}" d="${bars}"/>${rule(base, t)}${labels}`);
}

// ---------- write assets ----------
const assets = new URL('assets/', root);
await rm(assets, { recursive: true, force: true });
await mkdir(assets, { recursive: true });
let files = 0;
async function emit(name, draw) {
  for (const [theme, t] of Object.entries(THEMES)) {
    await writeFile(new URL(`${name}-${theme}.svg`, assets), draw(t));
    files++;
  }
}
await emit('hero', hero);
await emit('label-projects', (t) => label(t, 'Projects'));
await emit('label-open-source', (t) => label(t, 'Open source'));
await emit('label-activity', (t) => label(t, 'Activity'));
for (const item of cfg.featured) await emit(`project-${slug(item.repo)}`, (t) => projectRow(t, item));
for (const item of cfg.contrib) await emit(`contrib-${slug(item.repo)}`, (t) => contribRow(t, item));
await emit('activity', activity);

// ---------- write README.md ----------
const RAW = `https://raw.githubusercontent.com/${cfg.user}/${cfg.user}/main/assets`;
const GH = 'https://github.com';
const pic = (name, alt) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="${RAW}/${name}-dark.svg"><img src="${RAW}/${name}-light.svg" alt="${esc(alt)}" width="100%"></picture>`;
const link = (href, inner) => `<a href="${href}">${inner}</a>`;
const names = (repos) => repos.map((r) => link(`${GH}/${r}`, r.split('/')[1])).join(' · ');
const mergedIn = (repo) => `${GH}/${repo}/pulls?q=is%3Apr+author%3A${cfg.user}+is%3Amerged`;
const mergedAll = `${GH}/search?q=is%3Apr+author%3A${cfg.user}+is%3Amerged+-user%3A${cfg.user}&type=pullrequests`;

const readme = `<!-- Generated by scripts/render.mjs from data/config.json. Edit the config, not this file. -->

<p>
  ${pic('hero', `${cfg.name} — ${cfg.taglineZh} ${cfg.taglineEn}`)}
</p>

<p>
  ${pic('label-projects', 'Projects')}
${cfg.featured.map((p) => `  ${link(`${GH}/${p.repo}`, pic(`project-${slug(p.repo)}`, `${p.repo.split('/')[1]}: ${describe(p)}`))}`).join('\n')}
</p>
${cfg.more?.length ? `\n<sub>Also&nbsp; ${names(cfg.more)}</sub>\n` : ''}
<p>
  ${pic('label-open-source', 'Open source')}
${cfg.contrib.map((c) => `  ${link(mergedIn(c.repo), pic(`contrib-${slug(c.repo)}`, `${c.repo}: ${stats.prs?.[c.repo] ?? 0} PRs merged`))}`).join('\n')}
</p>
${cfg.contribMore?.length ? `\n<sub>Also&nbsp; ${names(cfg.contribMore)} · ${link(mergedAll, 'all merged PRs')}</sub>\n` : ''}
<p>
  ${pic('label-activity', 'Activity')}
  ${pic('activity', 'Daily contributions over the past year')}
</p>
`;
await writeFile(new URL('README.md', root), readme);
console.log(`rendered ${files} SVGs and README.md`);
