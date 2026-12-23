// Compile data/**/*.yaml into web/assets/earth.json: resolve inheritance, check every reference.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import yaml from 'js-yaml'; import { createHash } from 'node:crypto';
const D = new URL('../data/', import.meta.url).pathname, OUT = new URL('../web/assets/earth.json', import.meta.url).pathname;
const read = f => yaml.load(readFileSync(f, 'utf8'));
const merge = (a, b) => { const o = structuredClone(a); for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && k !== 'mix' && k !== 'when' && k !== 'ground' && k !== 'understory' ? merge(o[k], b[k]) : b[k]; return o; };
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
  for (const k in raw) get(k); return out;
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
// ---- rock and landforms: `where` is only for the pipeline; zones inherit from the landform they name
const { landforms: LF, rocks, zones } = tree.spheres.geosphere, PARAM = ['amplitude', 'floor', 'hurst', 'ridged', 'hetero', 'limit', 'carve', 'spacing_m', 'soil', 'soil_m', 'trough'];
for (const [id, f] of Object.entries(LF)) { const w = f.when || {}; need(f.when, `${id}: needs when`); need(f.weight > 0, `${id}: needs weight`); for (const r of w.rock || []) need(rocks[r], `${id}: rock ${r}`);
  for (const k of ['relief', 'dry', 'warm']) need(!w[k] || (w[k].length === 2 && w[k][0] < w[k][1]), `${id}: when.${k} must be [low, high]`);
  if (!w.coast && !w.sea) for (const k of PARAM) need(typeof f[k] === 'number', `${id}: needs ${k}`); if (f.strata) for (const b of f.strata.beds) need(b.length === 5 && b[0] > 0 && b[1] > 0, `${id}: bed ${b}`);
  for (const k of ['bumps', 'pits']) if (f[k]) need(f[k].radius <= .55, `${id}: ${k}.radius above 0.55 would be cut at cell borders`); }
for (const [id, z] of Object.entries(zones)) { need(LF[z.form], `${id}: form ${z.form}`); delete z.where; } for (const r of Object.values(rocks)) delete r.where;
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
tree.sources = read(D + 'sources.yaml'); const as = new URL('../web/assets/', import.meta.url).pathname; tree.build = createHash('sha1').update(['base.bin', 'people.bin', 'index.json', 'night.webp', ...[0, 1, 2, 3].map(i => `season_${i}.webp`), ...readdirSync(as + 'packs').sort().map(f => 'packs/' + f)].map(f => createHash('sha1').update(readFileSync(as + f)).digest('hex')).join()).digest('hex').slice(0, 10);
tree.climate_index = { codes: KG, biome: KG.map(c => byKG[c]) };
writeFileSync(OUT, JSON.stringify(tree));
let n = 0; for (const s of Object.values(tree.spheres)) for (const b of Object.values(s)) if (typeof b === 'object') n += Object.keys(b).length;
console.log(`earth.json: ${Object.keys(tree.spheres).length} spheres, ${n} nodes, ${(JSON.stringify(tree).length / 1024).toFixed(1)} KB`);
