// Copies the mascots named in data/config.json from their home repo into data/mascots/:
// the whale's frame data (only the animations it plays) and the maid portrait.
// Run it again after changing `mascots` in the config.
// Usage: node scripts/mascots.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const { mascots } = JSON.parse(await readFile(new URL('data/config.json', root), 'utf8'));
const out = new URL('data/mascots/', root);
await mkdir(out, { recursive: true });

async function get(path) {
  const r = await fetch(`https://raw.githubusercontent.com/${mascots.repo}/main/${path}`);
  if (!r.ok) throw new Error(`${path} → HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

const all = JSON.parse((await get(mascots.whale.frames)).toString('utf8'));
const animations = {};
for (const key of new Set(mascots.whale.play)) {
  const found = all.animations.find((a) => a.key === key);
  if (!found) throw new Error(`no "${key}" animation; available: ${all.animations.map((a) => a.key).join(', ')}`);
  animations[key] = found.frames.map(({ dur, rows }) => ({ dur, rows }));
}
const used = new Set(Object.values(animations).flatMap((frames) => frames.flatMap((f) => [...f.rows.join('')])));
const palette = Object.fromEntries(Object.entries(all.palette).filter(([ch]) => used.has(ch)));
const whale = { source: `${mascots.repo}/${mascots.whale.frames}`, size: all.size, palette, animations };
await writeFile(new URL('whale.json', out), `${JSON.stringify(whale, null, 1)}\n`);

await writeFile(new URL('girl.png', out), await get(mascots.girl.image));
console.log(`mascots: whale (${Object.keys(animations).join(', ')}) and girl copied from ${mascots.repo}`);
