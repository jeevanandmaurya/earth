// Compile data/**/*.yaml into web/assets/earth.json: resolve inheritance, check every reference.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import yaml from 'js-yaml'; import { createHash } from 'node:crypto';
const D = new URL('../data/', import.meta.url).pathname, OUT = new URL('../web/assets/earth.json', import.meta.url).pathname;
const read = f => yaml.load(readFileSync(f, 'utf8'));
import { merge, WALLS, FACADES } from '../web/src/kit.js';
const errors = [], need = (ok, msg) => { if (!ok) errors.push(msg); return !!ok; };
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
// ---- people: every country must resolve to a full, valid kit
const soc = tree.spheres.anthroposphere, kits = soc.countries, W = kits.world, hex = /^#[0-9a-f]{6}$/i, rawKits = read(D + 'anthroposphere/countries.yaml');
const ENUM = { side: 'left right', 'road.shoulder': 'gravel dirt grass sand', 'lines.centre': 'white yellow none', 'lines.edge': 'white yellow none', 'pavement.surface': 'slabs concrete brick asphalt cobble dirt grass', 'pole.form': 'wood round square ladder octagon steel lattice stobie', 'pole.arm': 'cross trident crucifix three vee alternate multi side tele bundle', 'pole.base': 'none white concrete band black_yellow black_yellow_low red_white', 'lamp.form': 'arm double top', 'signs.warning': 'diamond triangle', 'signs.speed': 'ring plate', 'signs.animal': 'deer moose kangaroo camel cow elephant sheep llama', 'bollard.form': 'none post wedge flat stone', 'cars.plate': 'wide eu us jp', 'plot.kind': 'none wall block iron picket chain hedge sheet mudwall', 'house.roof': 'tile shingle seam corrugated thatch', 'house.rail': 'iron wood' };
const BODIES = 'hatch sedan estate suv van pickup truck bus schoolbus tuktuk kei keitruck classic jeepney'.split(' ');
const check = (id, k, w, path) => { for (const f in k) { const p = path + f, v = k[f], d = w[f]; if (path === '' && ['iso', 'is_a', 'zones'].includes(f)) continue; if (!need(d !== undefined, `countries/${id}: ${p} is not a property of world`)) continue;
  if (ENUM[p]) need(ENUM[p].split(' ').includes(v), `countries/${id}: ${p} = ${v}`); else if (p === 'cars.mix') for (const b in v) need(BODIES.includes(b), `countries/${id}: car body ${b}`); else if (Array.isArray(d)) { need(Array.isArray(v) && v.length && (hex.test(d[0]) ? v.every(c => hex.test(c)) : typeof v[0] === typeof d[0]), `countries/${id}: ${p}`); } else if (d && typeof d === 'object') check(id, v, d, p + '.'); else need(typeof v === typeof d && (!hex.test(d) || hex.test(v) || (p === 'signs.post' && /^striped(_red)?$/.test(v))), `countries/${id}: ${p} = ${v}`); } };
for (const [id, k] of Object.entries(kits)) { check(id, k, W, ''); need(soc.settlement.city.styles[k.house.town], `countries/${id}: town plan ${k.house.town}`); for (const f of [...k.house.facades, ...k.house.tall]) need(soc.facades[f], `countries/${id}: facade ${f}`); for (const z in rawKits[id].zones || {}) { const { box, ...own } = rawKits[id].zones[z]; need(box?.length === 4, `countries/${id}: zone ${z} needs a box`); check(id + '/' + z, own, W, ''); } }
for (const [id, f] of Object.entries(soc.facades)) need(WALLS.includes(f.wall) && f.window?.length === 2 && f.bay > f.window[0], `facades/${id}`); need(Object.keys(soc.facades).length <= FACADES, 'too many facades for the shader table');
{ const seen = {}; for (const [id, k] of Object.entries(rawKits)) for (const c of [].concat(k.iso || [])) { need(!seen[c], `${c} claimed by ${seen[c]} and ${id}`); seen[c] = id; } }
soc.countries = rawKits; // shipped as differences; web/src/kit.js resolves them
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
tree.sources = read(D + 'sources.yaml'); const as = new URL('../web/assets/', import.meta.url).pathname; tree.build = createHash('sha1').update(['base.bin', 'people.bin', 'countries.bin', 'index.json', 'night.webp', ...[0, 1, 2, 3].map(i => `season_${i}.webp`), ...readdirSync(as + 'packs').sort().map(f => 'packs/' + f)].map(f => createHash('sha1').update(readFileSync(as + f)).digest('hex')).join()).digest('hex').slice(0, 10);
tree.climate_index = { codes: KG, biome: KG.map(c => byKG[c]) };
writeFileSync(OUT, JSON.stringify(tree));
let n = 0; for (const s of Object.values(tree.spheres)) for (const b of Object.values(s)) if (typeof b === 'object') n += Object.keys(b).length;
console.log(`earth.json: ${Object.keys(tree.spheres).length} spheres, ${n} nodes, ${(JSON.stringify(tree).length / 1024).toFixed(1)} KB`);
