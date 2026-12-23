// Compile data/**/*.yaml into web/assets/earth.json: resolve inheritance, check every reference.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import yaml from 'js-yaml'; import { createHash } from 'node:crypto';
const D = new URL('../data/', import.meta.url).pathname, OUT = new URL('../web/assets/earth.json', import.meta.url).pathname;
const read = f => yaml.load(readFileSync(f, 'utf8'));
const merge = (a, b) => { const o = structuredClone(a); for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && k !== 'mix' && k !== 'ground' && k !== 'understory' && k !== 'species' && k !== 'edge' ? merge(o[k], b[k]) : b[k]; return o; };
const errors = [], need = (ok, msg) => ok || errors.push(msg);
function branch(sphere, name) {
  const p = `${D}${sphere}/${name}`; let raw = {};
  if (existsSync(p + '.yaml')) raw = read(p + '.yaml');
  else if (existsSync(p) && statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) Object.assign(raw, read(`${p}/${f}`));
  else { errors.push(`missing branch ${sphere}/${name}`); return {}; }
  const out = {}, get = (k, seen = []) => {
    if (out[k]) return out[k];
    need(raw[k], `${sphere}/${name}: unknown node ${k}`); need(!seen.includes(k), `${name}: inheritance loop at ${k}`);
    const n = raw[k]; if (!n || typeof n !== 'object' || Array.isArray(n) || !n.extends) return out[k] = n;
    const { extends: e, ...own } = n; return out[k] = { ...merge(get(e, [...seen, k]), own), is_a: e };
  };
  for (const k in raw) get(k); return Object.fromEntries(Object.keys(raw).map(k => [k, out[k]])); // file order: 'first that fits' depends on it
}
const root = read(D + 'earth.yaml'), tree = { name: root.name, figure: root.figure, spheres: {} };
for (const [s, v] of Object.entries(root.spheres)) { tree.spheres[s] = { title: v.title }; for (const b of v.branches) tree.spheres[s][b] = branch(s, b); }
const { biomes, plants, regions } = tree.spheres.biosphere, mats = tree.spheres.geosphere.materials;
const KG = 'Af Am As Aw BSh BSk BWh BWk Cfa Cfb Cfc Csa Csb Csc Cwa Cwb Cwc Dfa Dfb Dfc Dfd Dsa Dsb Dsc Dsd Dwa Dwb Dwc Dwd EF ET'.split(' ');
const byKG = {};
for (const [id, b] of Object.entries(biomes)) {
  for (const c of b.climate) { need(KG.includes(c), `${id}: climate ${c}`); need(!byKG[c], `${c} claimed by ${byKG[c]} and ${id}`); byKG[c] = id; }
  for (const k in b.trees.mix) need(plants[k], `${id}: tree ${k}`);
  for (const k in b.understory) need(plants[k], `${id}: understory ${k}`);
  for (const k in b.ground) need(mats[k], `${id}: ground ${k}`);
}
for (const c of KG) need(byKG[c], `no biome for climate ${c}`);
for (const [id, r] of Object.entries(regions)) for (const [a, b] of Object.entries(r.swap)) need(plants[a] && plants[b], `${id}: swap ${a} -> ${b}`);
for (const [id, p] of Object.entries(plants)) need(p.form && p.height_m && p.leaf, `${id}: needs form, height_m, leaf`);
{ // farm systems, crops, soils
  const { crops, farmland } = tree.spheres.anthroposphere, soils = tree.spheres.geosphere.soils, rgb = c => Array.isArray(c) && c.length === 3 && c.every(v => v >= 0 && v <= 1), kinds = ['none', 'path', 'bund', 'hedge', 'ditch', 'wall', 'belt'];
  const place = (id, s) => { need(s.where || s.climate, `${id}: needs where or climate`); for (const b of s.where || []) need(b.length === 4 && b[0] < b[2] && b[1] < b[3], `${id}: box ${b}`); for (const c of s.climate || []) need(KG.includes(c), `${id}: climate ${c}`); };
  for (const [id, s] of Object.entries(soils)) { place(id, s); need(s.munsell?.length === 3 && s.munsell[1] > 1 && s.munsell[1] < 9.5, `${id}: munsell`); need(s.wet > 0 && s.wet <= 1, `${id}: wet`); }
  for (const [id, c] of Object.entries(crops)) { need(['cereal', 'maize', 'bush', 'leafy', 'spray', 'flower', 'cane', 'vine', 'grass'].includes(c.grow?.habit) && c.grow.gap_m > 0 && c.grow.per_m2 > 0, `${id}: grow`); need(c.stages?.length > 1 && c.stages[0][0] === 0 && c.stages.at(-1)[0] === 1, `${id}: stages must run from 0 to 1`); for (const [i, s] of (c.stages || []).entries()) need(rgb(s[1]) && s[2] >= 0 && s[2] <= 1 && (!i || s[0] > c.stages[i - 1][0]), `${id}: stage ${i}`); for (const k in c.tree?.species || {}) need(plants[k], `${id}: tree ${k}`); }
  for (const [id, s] of Object.entries(farmland)) { place(id, s); need(kinds.includes(s.edge?.kind), `${id}: edge kind`); need(rgb(s.edge.color) && rgb(s.track.color), `${id}: colours`); need(s.block_m.every(v => v >= 40 && v <= 40000) && s.field_ha * 1e4 <= s.block_m[0] * s.block_m[1] * 1.5, `${id}: field larger than its block`);
    for (const k of [...Object.keys(s.edge.trees), ...Object.keys(s.field_trees.species)]) need(plants[k], `${id}: tree ${k}`); for (const c of s.crops) for (let i = 1; i < c.length; i += 3) { need(crops[c[i]], `${id}: crop ${c[i]}`); need(c[i + 1] >= 1 && c[i + 1] < 13 && (c[i + 2] === undefined || (c[i + 2] >= 1 && c[i + 2] < 13)), `${id}: months of ${c[i]}`); if (crops[c[i]] && c[i + 2] !== undefined) need(crops[c[i]].after || c.length === 4, `${id}: ${c[i]} needs 'after'`); } }
  need(Object.keys(farmland).length <= 44, 'at most 44 farm systems fit in the lookup texture');
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
tree.sources = read(D + 'sources.yaml'); const as = new URL('../web/assets/', import.meta.url).pathname; tree.build = createHash('sha1').update(['base.bin', 'people.bin', 'index.json', 'night.webp', ...[0, 1, 2, 3].map(i => `season_${i}.webp`), ...readdirSync(as + 'packs').sort().map(f => 'packs/' + f)].map(f => createHash('sha1').update(readFileSync(as + f)).digest('hex')).join()).digest('hex').slice(0, 10);
tree.climate_index = { codes: KG, biome: KG.map(c => byKG[c]) };
writeFileSync(OUT, JSON.stringify(tree));
let n = 0; for (const s of Object.values(tree.spheres)) for (const b of Object.values(s)) if (typeof b === 'object') n += Object.keys(b).length;
console.log(`earth.json: ${Object.keys(tree.spheres).length} spheres, ${n} nodes, ${(JSON.stringify(tree).length / 1024).toFixed(1)} KB`);
