// Compile data/**/*.yaml into build/earth.json (plain, for tests and tools) and web/assets/earth.bin (the same, packed, for the app): resolve inheritance, check every reference.
import { fileURLToPath } from 'node:url'; import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs'; import { gzipSync, gunzipSync } from 'node:zlib';
import yaml from 'js-yaml'; import { createHash } from 'node:crypto';
import { checkFlora } from './check-flora.mjs'; import { checkObjects } from './check-objects.mjs';
const D = fileURLToPath(new URL('../data/', import.meta.url)), OUT = fileURLToPath(new URL('../build/', import.meta.url));
const read = f => yaml.load(readFileSync(f, 'utf8'));import { merge, WALLS, FACADES } from '../web/src/kit.js';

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
  for (const k in raw) get(k); return Object.fromEntries(Object.keys(raw).map(k => [k, out[k]])); // file order: 'first that fits' depends on it
}
const root = read(D + 'earth.yaml'), tree = { name: root.name, figure: root.figure, spheres: {} };
for (const [s, v] of Object.entries(root.spheres)) { tree.spheres[s] = { title: v.title }; for (const b of v.branches) tree.spheres[s][b] = s === 'objects' ? read(`${D}objects/${b}.yaml`) /* shipped as differences: web/src/objects.js resolves them */ : branch(s, b); }
const { biomes, plants } = tree.spheres.biosphere, mats = tree.spheres.geosphere.materials;
const KG = 'Af Am As Aw BSh BSk BWh BWk Cfa Cfb Cfc Csa Csb Csc Cwa Cwb Cwc Dfa Dfb Dfc Dfd Dsa Dsb Dsc Dsd Dwa Dwb Dwc Dwd EF ET'.split(' ');
const byKG = {};
for (const [id, b] of Object.entries(biomes)) {
  for (const c of b.climate) { need(KG.includes(c), `${id}: climate ${c}`); need(!byKG[c], `${c} claimed by ${byKG[c]} and ${id}`); byKG[c] = id; }
  for (const k in b.ground) need(mats[k], `${id}: ground ${k}`);
}
for (const c of KG) need(byKG[c], `no biome for climate ${c}`);
checkFlora(tree.spheres.biosphere, need, D);
// places: the `where` grammar shared by haze, clouds, seas and sea state (data/atmosphere/haze.yaml explains it)
const { haze, clouds } = tree.spheres.atmosphere, { seas } = tree.spheres.hydrosphere, WK = 'at spread belt climate on months rest season aod weight'.split(' ');
const places = (branch, nodes, amount, needs) => { for (const [id, n] of Object.entries(nodes)) { for (const k of needs) need(typeof n[k] === 'number' || Array.isArray(n[k]), `${branch}/${id}: needs ${k}`); need(Array.isArray(n.where) && n.where.length, `${branch}/${id}: needs where`); for (const w of n.where || []) {
  const at = `${branch}/${id}: where ${JSON.stringify(w)}`; for (const k in w) need(WK.includes(k), `${at}: unknown key ${k}`); need(w[amount] > 0, `${at}: needs ${amount}`); need(!w.at === !w.spread, `${at}: at and spread go together`); need(!w.months || !w.season, `${at}: months or season, not both`);
  if (w.at) need(Math.abs(w.at[0]) <= 90 && Math.abs(w.at[1]) <= 180, `${at}: [lat, lon]`); need(!w.season || ['summer', 'winter', 'spring', 'autumn'].includes(w.season), `${at}: season`); need(!w.on || w.on === 'sea' || w.on === 'land', `${at}: on`); for (const c of w.climate || []) need(KG.includes(c), `${at}: climate ${c}`); } } };
{ const { view, ...kinds } = haze; places('haze', kinds, 'aod', ['angstrom', 'single_scatter', 'forward', 'scale_height_km']); places('clouds', clouds, 'weight', ['cover', 'layered', 'base_km', 'top_km', 'cirrus', 'streets', 'fog']); places('seas/places', seas.places, 'weight', ['type']); places('seas/sea_state', seas.sea_state, 'weight', ['height_m']);
  for (const [id, c] of Object.entries(clouds)) need(c.top_km > c.base_km, `clouds/${id}: top below base`); for (const [id, p] of Object.entries(seas.places)) need(p.type >= 0 && p.type <= seas.water_types.length - 1, `seas/${id}: type`); need(seas.water_types.length === 7, 'seas: the shader holds 7 water types'); }
{ // measured sky: monthly cloud, haze and its colour at some 430 places (docs/features/sky.yaml, tables sky_month and sky_region). One string of numbers a place: lat, lon, 12 x cloud %, 12 x optical depth x100, 12 x Angstrom x10
  const { sky_month, sky_region, fog_places } = read('docs/features/sky.yaml').tables; // foggy mornings: lat, lon, reach N and E, base, top (m), hours it lasts after sunrise, 12 x mornings a month
  tree.spheres.atmosphere.fog_places = Object.entries(fog_places).map(([id, f]) => { need(f.mornings.length === 12 && f.mornings.every(v => v >= 0 && v <= 31) && f.top > (f.base || 0) && f.clears > 0, `fog ${id}`); return [...f.at, ...f.spread, f.base || 0, f.top, f.clears, ...f.mornings]; });
  const near = a => a.map((v, i) => { for (let d = 0; d < 7; d++) for (const k of [i - d, i + d]) { const q = a[(k + 12) % 12]; if (q !== null && q !== undefined) return q; } return null; });
  tree.spheres.atmosphere.measured = []; for (const [id, r] of [...Object.entries(sky_month), ...Object.entries(sky_region)]) { const c = near(r.cloud), a = near(r.aod), g = near(r.angstrom); need(c.length === 12 && a.length === 12, `sky ${id}: 12 months`); if (c.includes(null)) continue; need(c.every(v => v >= 0 && v <= 100), `sky ${id}: cloud`); tree.spheres.atmosphere.measured.push([...r.at, ...c, ...a.map(v => v === null ? -1 : Math.round(v * 100)), ...g.map(v => v === null ? -1 : Math.round(v * 10))]); } }
// ---- rock and landforms: `where` is only for the pipeline; zones inherit from the landform they name
const { landforms: LF, rocks, zones } = tree.spheres.geosphere, PARAM = ['amplitude', 'floor', 'hurst', 'ridged', 'hetero', 'limit', 'carve', 'spacing_m', 'soil', 'soil_m', 'trough'];
for (const [id, f] of Object.entries(LF)) { const w = f.when || {}; need(f.when, `${id}: needs when`); need(f.weight > 0, `${id}: needs weight`); for (const r of w.rock || []) need(rocks[r], `${id}: rock ${r}`);
  for (const k of ['relief', 'dry', 'warm']) need(!w[k] || (w[k].length === 2 && w[k][0] < w[k][1]), `${id}: when.${k} must be [low, high]`);
  if (!w.coast && !w.sea) for (const k of PARAM) need(typeof f[k] === 'number', `${id}: needs ${k}`); if (f.strata) for (const b of f.strata.beds) need(b.length === 5 && b[0] > 0 && b[1] > 0, `${id}: bed ${b}`);
  for (const k of ['bumps', 'pits']) if (f[k]) need(f[k].radius <= .55, `${id}: ${k}.radius above 0.55 would be cut at cell borders`); }
for (const [id, z] of Object.entries(zones)) { need(LF[z.form], `${id}: form ${z.form}`); delete z.where; } for (const r of Object.values(rocks)) delete r.where;
for (const [id, r] of Object.entries(tree.spheres.geosphere.named_rocks)) { need(r.at?.length === 2 && Math.abs(r.at[0]) <= 90 && Math.abs(r.at[1]) <= 180, `${id}: at`); need(r.ground?.length === 24 && r.rings?.length > 1 && r.rings.every(q => q.length === 25 && q.every(Number.isFinite)), `${id}: 24 directions`); need(r.rings.every((q, i) => !i || q.every((v, k) => !k || v <= r.rings[i - 1][k])), `${id}: rings must lie inside each other`); }
{ // farm systems, crops, soils
  const { crops, farmland } = tree.spheres.anthroposphere, soils = tree.spheres.geosphere.soils, rgb = c => Array.isArray(c) && c.length === 3 && c.every(v => v >= 0 && v <= 1), kinds = ['none', 'path', 'bund', 'hedge', 'ditch', 'wall', 'belt'];
  const place = (id, s) => { need(s.where || s.climate, `${id}: needs where or climate`); for (const b of s.where || []) need(b.length === 4 && b[0] < b[2] && b[1] < b[3], `${id}: box ${b}`); for (const c of s.climate || []) need(KG.includes(c), `${id}: climate ${c}`); };
  for (const [id, s] of Object.entries(soils)) { place(id, s); need(s.munsell?.length === 3 && s.munsell[1] > 1 && s.munsell[1] < 9.5, `${id}: munsell`); need(s.wet > 0 && s.wet <= 1, `${id}: wet`); }
  for (const [id, c] of Object.entries(crops)) { need(['cereal', 'maize', 'bush', 'leafy', 'spray', 'flower', 'cane', 'vine', 'grass'].includes(c.grow?.habit) && c.grow.gap_m > 0 && c.grow.per_m2 > 0, `${id}: grow`); need(c.stages?.length > 1 && c.stages[0][0] === 0 && c.stages.at(-1)[0] === 1, `${id}: stages must run from 0 to 1`); for (const [i, s] of (c.stages || []).entries()) need(rgb(s[1]) && s[2] >= 0 && s[2] <= 1 && (!i || s[0] > c.stages[i - 1][0]), `${id}: stage ${i}`); for (const k in c.tree?.species || {}) need(plants[k], `${id}: tree ${k}`); }
  for (const [id, s] of Object.entries(farmland)) { place(id, s); need(kinds.includes(s.edge?.kind), `${id}: edge kind`); need(rgb(s.edge.color) && rgb(s.track.color), `${id}: colours`); need(s.block_m.every(v => v >= 40 && v <= 40000) && s.field_ha * 1e4 <= s.block_m[0] * s.block_m[1] * 1.5, `${id}: field larger than its block`);
    for (const k of [...Object.keys(s.edge.trees), ...Object.keys(s.field_trees.species)]) need(plants[k], `${id}: tree ${k}`); for (const c of s.crops) for (let i = 1; i < c.length; i += 3) { need(crops[c[i]], `${id}: crop ${c[i]}`); need(c[i + 1] >= 1 && c[i + 1] < 13 && (c[i + 2] === undefined || (c[i + 2] >= 1 && c[i + 2] < 13)), `${id}: months of ${c[i]}`); if (crops[c[i]] && c[i + 2] !== undefined) need(crops[c[i]].after || c.length === 4, `${id}: ${c[i]} needs 'after'`); } }
  need(Object.keys(farmland).length <= 132, 'at most 132 farm systems fit in the lookup texture');
}
// ---- people: every country must resolve to a full, valid kit
const soc = tree.spheres.anthroposphere, kits = soc.countries, WORLD = kits.world, hex = /^#[0-9a-f]{6}$/i, rawKits = read(D + 'anthroposphere/countries.yaml');
const ENUM = { side: 'left right', 'road.shoulder': 'gravel dirt grass sand', 'lines.centre': 'white yellow none', 'lines.edge': 'white yellow none', 'pavement.surface': 'slabs concrete brick asphalt cobble dirt grass', 'pole.form': 'wood round square ladder octagon steel lattice stobie', 'pole.arm': 'cross trident crucifix three vee alternate multi side tele bundle', 'pole.base': 'none white black plate concrete band band_olive black_yellow black_yellow_low black_yellow_ground red_white', 'lamp.form': 'arm double top', 'lamp.base': 'none black_white black_red', 'lines.stay': 'same white yellow', 'rail.form': 'wave box tube', 'marks.km': 'none stone plate', 'marks.post_box_form': 'box pillar', 'bollard.density': 'all some bends rare', 'signs.warning': 'diamond triangle', 'signs.speed': 'ring plate', 'signs.animal': 'deer moose kangaroo camel cow elephant sheep llama', 'bollard.form': 'none post wedge flat round stick stone', 'cars.plate': 'wide eu us jp', 'plot.kind': 'none wall block iron picket chain hedge sheet mudwall', 'house.roof': 'tile shingle seam corrugated thatch', 'house.rail': 'iron wood' };
const BODIES = 'hatch sedan estate suv van pickup truck bus schoolbus tuktuk kei keitruck classic jeepney minibus'.split(' ');
const MAYBE = 'signs.local bollard.foot signs.chevron signs.chevron_ink signs.route signs.route_ink marks.town marks.street marks.post_box cars.plate_left cars.plate_right cars.plate_top cars.plate_rim cars.taxi_top'.split(' '), POST = /^(striped(_red|_yellow)?|black_foot|black_quarter)$/; // a colour, or a word that says there is none
const check = (id, k, w, path) => { for (const f in k) { const p = path + f, v = k[f], d = w[f]; if (path === '' && ['iso', 'is_a', 'zones'].includes(f)) continue; if (!need(d !== undefined, `countries/${id}: ${p} is not a property of world`)) continue;
  if (ENUM[p]) need(ENUM[p].split(' ').includes(v), `countries/${id}: ${p} = ${v}`); else if (MAYBE.includes(p)) need(hex.test(v) || v === d, `countries/${id}: ${p} = ${v}`); else if (p === 'cars.mix') for (const b in v) need(BODIES.includes(b), `countries/${id}: car body ${b}`); else if (Array.isArray(d)) { need(Array.isArray(v) && v.length && (hex.test(d[0]) ? v.every(c => hex.test(c)) : typeof v[0] === typeof d[0]), `countries/${id}: ${p}`); } else if (d && typeof d === 'object') check(id, v, d, p + '.'); else need(typeof v === typeof d && (!hex.test(d) || hex.test(v) || (p === 'signs.post' && POST.test(v))), `countries/${id}: ${p} = ${v}`); } };
for (const [id, k] of Object.entries(kits)) { check(id, k, WORLD, ''); need(soc.settlement.city.styles[k.house.town], `countries/${id}: town plan ${k.house.town}`); for (const f of [...k.house.facades, ...k.house.tall]) need(soc.facades[f], `countries/${id}: facade ${f}`); for (const z in rawKits[id].zones || {}) { const { box, ...own } = rawKits[id].zones[z]; need(box?.length === 4, `countries/${id}: zone ${z} needs a box`); check(id + '/' + z, own, WORLD, ''); } }
for (const [id, f] of Object.entries(soc.facades)) need(WALLS.includes(f.wall) && f.window?.length === 2 && f.bay > f.window[0], `facades/${id}`); need(Object.keys(soc.facades).length <= FACADES, 'too many facades for the shader table');
{ const seen = {}; for (const [id, k] of Object.entries(rawKits)) for (const c of [].concat(k.iso || [])) { need(!seen[c], `${c} claimed by ${seen[c]} and ${id}`); seen[c] = id; } }
{ // facts per country: known countries, each once per property, and not already said in countries.yaml
  const home = {}; for (const [id, k] of Object.entries(rawKits)) [].concat(k.iso || []).forEach((c, i) => { home[c] = i ? null : id; });
  for (const [p, rows] of Object.entries(soc.clues)) { const path = p.split('.'), seen = {}; for (const [v, list] of rows) { check(`clues/${p}`, path.reduceRight((o, k) => ({ [k]: o }), v), WORLD, ''); for (const c of list.split(' ')) { need(home[c] !== undefined, `clues/${p}: ${c} is no country`); need(!seen[c], `clues/${p}: ${c} twice`); seen[c] = 1; need(!home[c] || path.reduce((o, k) => o?.[k], rawKits[home[c]]) === undefined, `clues/${p}: ${c} has a value in countries.yaml too`); } } }
  const X = soc.writing, langs = s => s.split(' ').filter((_, i) => !(i % 2)).flatMap(b => b.split('+')); for (const [c, s] of [...Object.entries(X.boards), ...Object.entries(X.regions).map(([k, r]) => [k, r.boards])]) for (const l of langs(s)) need(X.words[l]?.split('|').length === X.words.en.split('|').length, `writing/${c}: no words for ${l}`);
  for (const [k, s] of Object.entries(X.look)) { need(home[k] !== undefined, `writing/look: ${k}`); need(X.looks[s.split(' ')[0]]?.every(c => hex.test(c)), `writing/look: ${k} ${s}`); } for (const [k, r] of Object.entries(X.regions)) need(home[r.iso] !== undefined && r.at.length % 2 === 0 && r.km > 0, `writing/regions: ${k}`); }
checkObjects(tree.spheres.objects, rawKits, KG, biomes, need);
soc.countries = rawKits; // shipped as differences; web/src/kit.js resolves them
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const as = fileURLToPath(new URL('../web/assets/', import.meta.url)); tree.build = createHash('sha1').update(['base.bin', 'people.bin', 'countries.bin', 'places.bin', 'patterns.bin', 'tree.bin', '../../data/index.json', 'night.webp', 'light.bin', 'facts.bin', 'rules.json', 'cover.bin', 'globe_0.webp', 'globe_1.webp', 'globe_2.webp', 'globe_3.webp', ...readdirSync(as + 'packs').sort().map(f => 'packs/' + f), ...readdirSync(as + 'roads').sort().map(f => 'roads/' + f)].map(f => createHash('sha1').update(readFileSync(as + f)).digest('hex')).join()).digest('hex').slice(0, 10);
// what the streets and houses of towns follow from: the files above, the numbers of the countries, and the program that grows them. Squares that are kept on the device (plans.js) stay good as long as this does not change
tree.plan = createHash('sha1').update(tree.build + JSON.stringify(soc)).update(['townplan', 'city', 'plans', 'patterns', 'roads', 'towns', 'places', 'settle', 'kit', 'noise', 'wave', 'units', 'raster', 'math', 'lamps'].map(f => readFileSync(as + '../src/' + f + '.js', 'utf8').replaceAll('\r\n', '\n')).join('')).digest('hex').slice(0, 10);
tree.climate_index = { codes: KG, biome: KG.map(c => byKG[c]) };
const plain = JSON.stringify(tree), pack = (name, text) => { const f = as + name, b = gzipSync(text, { level: 9 }); b[9] = 255; /* not which system packed it */ if (!existsSync(f) || gunzipSync(readFileSync(f)).toString() !== text) writeFileSync(f, b); }; mkdirSync(OUT, { recursive: true }); writeFileSync(OUT + 'earth.json', plain); pack('earth.bin', plain); pack('index.bin', readFileSync(D + 'index.json', 'utf8'));
let n = 0; for (const s of Object.values(tree.spheres)) for (const b of Object.values(s)) if (typeof b === 'object') n += Object.keys(b).length;
console.log(`earth.json: ${Object.keys(tree.spheres).length} spheres, ${n} nodes, ${(plain.length / 1024).toFixed(1)} KB, packed ${(statSync(as + 'earth.bin').size / 1024).toFixed(1)} KB`);
// one id for the whole program, so a browser can tell that an update has arrived (index.html)
const W = fileURLToPath(new URL('../web/', import.meta.url)), files = ['src/app.css', 'assets/earth.bin', ...['src', 'src/shaders', 'src/things'].flatMap(d => readdirSync(W + d).filter(f => f.endsWith('.js')).sort().map(f => `${d}/${f}`))], hash = createHash('sha1'); for (const f of files) hash.update(f === 'assets/earth.bin' ? plain : readFileSync(W + f, 'utf8').replaceAll('\r\n', '\n')); // the same id on Windows and Linux
writeFileSync(W + 'version.json', JSON.stringify({ id: hash.digest('hex').slice(0, 12), files }));
