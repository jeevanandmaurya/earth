// The Earth as one connected model: a few root facts of a country, and what follows from them. data/facts/links.json (tools/fit-model.mjs) holds the links: how each fact and each setting of the streets,
// vehicles, people and houses moves when its causes move, learned from the differences between countries within a region, so that culture stays with the region. Only links that foretell countries they have not seen are kept.
// What is measured stays as measured: the model gives only the change. Without a change every place is exactly as its facts say. A "what if", not a forecast.
import { clamp } from './math.js'; import { Kits, resolve } from './kit.js'; import { Objects, Place } from './objects.js'; import { Society } from './society.js';
const LOG = Math.log, EPS = .02;
/** the scales on which links are straight lines: share: 0..1; size: more than nothing; e: a small part of the usual size */
export const to = (kind, v, e = 0) => kind === 'share' ? LOG((clamp(v, 0, 1) + EPS) / (1 - clamp(v, 0, 1) + EPS)) : LOG(Math.max(0, v) + e);
export const from = (kind, x, e = 0) => { if (kind !== 'share') return Math.max(0, Math.exp(x) - e); const q = Math.exp(x); return clamp((q * (1 + EPS) - EPS) / (1 + q), 0, 1); };
/** the root facts: what a "what if" may change. The rest follows */
export const ROOTS = { income: ['Income per person', 'size'], pop: ['People', 'size'], urban: ['Living in towns', 'percent'] };
const KIND = { urban: 'percent', young: 'percent', old: 'percent', farm: 'percent', industry: 'percent', services: 'percent', jobless: 'percent', slum: 'percent', power: 'percent' };
/** a fact on its straight scale, and back */
export const scale = (k, v) => KIND[k] ? to('share', v / 100) : to('size', v, k === 'two' || k === 'cars' || k === 'kwh' ? 1 : 0), unscale = (k, x) => KIND[k] ? from('share', x) * 100 : from('size', x, k === 'two' || k === 'cars' || k === 'kwh' ? 1 : 0);
export class Model {
  /** links: { facts: { name: { by: {cause: slope} } } in order of cause and effect, settings: { name: { kind, e, low, high, by } }, place } */
  constructor(links) { this.L = links; this.changes = {}; this.kept = new Map(); }
  /** changes: { IND: { income: 3 }, '': { pop: 1.2 } } factors (percentages: points to add); '' stands for every country. null: as measured */
  set(changes) { this.changes = changes || {}; this.kept.clear(); return this; }
  get plain() { return !Object.keys(this.changes).length; }
  /** how far each fact of a country moves on its straight scale: { income: 1.1, cars: .8 ... } or null. measured: its numbers */
  moves(iso, measured) {
    const c = { ...this.changes[''], ...this.changes[iso] }, some = Object.keys(c).length; if (!some) return null; let o = this.kept.get(iso); if (o) return o; o = {};
    for (const k in ROOTS) if (k in c) o[k] = ROOTS[k][1] === 'size' ? LOG(Math.max(.02, c[k])) : scale(k, clamp(measured[k] + c[k], 0, 100)) - scale(k, measured[k]); o.dens = o.pop || 0; const from_ = LOG(measured.income), full = LOG(110000); if (o.income) o.income = clamp(from_ + o.income, LOG(300), Math.max(full, from_)) - from_;
    for (const [k, l] of Object.entries(this.L.facts)) { if (k in c) continue; let x = 0; for (const j in l.by) x += l.by[j] * (o[j] || 0); if (x) o[k] = x; } this.kept.set(iso, o); return o;
  }
  /** the facts of a country after the change */
  facts(iso, measured) { const m = this.moves(iso, measured); if (!m) return measured; const o = { ...measured }; for (const k in m) if (k in o) o[k] = unscale(k, scale(k, measured[k]) + m[k]); const s = o.farm + o.industry + o.services; for (const k of ['farm', 'industry', 'services']) o[k] *= 100 / s; return o; }
  /** a setting after the change. What a country does not have at all (0) does not appear by getting richer: that is culture */
  setting(name, v, m) { const l = m && this.L.settings[name]; if (!l || !v) return v; let x = 0; for (const j in l.by) x += l.by[j] * (m[j] || 0); if (!x) return v; const n = from(l.kind, to(l.kind, v, l.e) + x, l.e); return clamp(n, Math.min(v, l.low), Math.max(v, l.high)); }
  /** the changes as factors for what is known place by place: people in towns and in the country, height of the buildings, ground under roofs, lamps at night */
  place(m, was, now) {
    const f = (k, pop) => { let x = 0; for (const [j, b] of Object.entries(this.L.place[k].by)) x += b * (j === 'pop' ? pop : m[j] || 0); return Math.exp(x); }, pop = m.pop || 0, u = clamp(was.urban / 100, .02, .98), v = clamp(now.urban / 100, .02, .98), side = q => ({ people: Math.exp(pop) * q, height: f('height', pop + LOG(q)), roofs: f('roofs', pop + LOG(q)), light: f('light', pop + LOG(q)) });
    return { town: side(v / u), land: side((1 - v) / (1 - u)) };
  }
}
/** changes as they stand in the address of the page: "IND.income*3,world.pop*1.2,CHN.urban+10" <-> { IND: { income: 3 }, '': { pop: 1.2 }, CHN: { urban: 10 } }. What is no such change is passed over */
export const read = text => { const o = {}; for (const w of (text || '').replaceAll(' ', '+').split(',')) { const m = w.match(/^([A-Z]{3}|world)\.([a-z]+)([*+-])(\d+(?:\.\d+)?)$/), R = m && ROOTS[m[2]]; if (!R || (R[1] === 'size') !== (m[3] === '*')) continue; const v = R[1] === 'size' ? clamp(+m[4], .02, 50) : clamp(+(m[3] + m[4]), -100, 100); if (v !== (R[1] === 'size' ? 1 : 0)) (o[m[1] === 'world' ? '' : m[1]] ||= {})[m[2]] = v; } return o; };
export const write = c => Object.entries(c).flatMap(([iso, l]) => Object.entries(l).map(([k, v]) => `${iso || 'world'}.${k}${ROOTS[k][1] === 'size' ? '*' + v : (v < 0 ? '' : '+') + v}`)).join();
/** The data of the Earth after the changes: a new tree in which the numbers of the countries, the settings of their streets and houses and the tables of the object tree are rewritten, and tree.moved = { country: Model.place }.
 *  All that is built from the tree follows by itself; nothing asks whether there was a change. Without changes the tree itself comes back */
export function grown(tree, changes) {
  if (!Object.keys(changes || {}).length) return tree; const A0 = tree.spheres.anthroposphere, kits = new Kits(A0), O = new Objects(tree.spheres.objects, kits), S = new Society(A0), M = new Model(tree.links).set(changes), A = { ...A0, countries: { ...A0.countries }, society: { ...A0.society, countries: { ...A0.society.countries } }, clues: structuredClone(A0.clues || {}) }, objects = structuredClone(tree.spheres.objects), moved = {}, seen = {}, hit = new Set();
  const names = Object.keys(M.L.settings), own = names.filter(n => n.startsWith('kit ')).map(n => [n, n.slice(4).split('.')]), tables = names.filter(n => !n.startsWith('kit ')).map(n => { const [part, rest] = n.split(' '), [id, k] = rest.split('.'); return [n, id, part === 'weight' ? null : part, k]; }), reach = (o, p) => { for (const q of p.slice(0, -1)) o = o?.[q]; return o; };
  const step = iso => { const c = S.code(iso), f = S.of[c]; if (!f) return null; return seen[c] ||= { f, m: M.moves(c, f), now: M.facts(c, f) }; }, adjust = (o, m) => { for (const [n, p] of own) { const q = reach(o, p), k = p[p.length - 1]; if (typeof q?.[k] === 'number') q[k] = M.setting(n, q[k], m); } return o; };
  for (const [key, iso] of Object.entries(kits.isoOf)) { const s = step(iso); if (!s?.m) continue; hit.add(key); moved[iso] = M.place(s.m, s.f, s.now); A.society.countries[S.code(iso)] = A0.society.countries[S.code(iso)] && A0.society.columns.map(k => s.now[k]);
    const chain = []; for (let n = key; n; n = kits.raw[n]?.extends) chain.push(n); const p = new Place(iso, chain); for (const [n, id, part, k] of tables) { const node = objects[O.family[id]][id], at = part ? node[part] : node, name = part ? k : 'share', v = O.value(at[name], p), w = M.setting(n, v, s.m); if (w !== v) at[name] = { ...at[name], [iso]: w }; } }
  // a country's own entry gets every number written out; one that builds on a changed entry keeps what it had
  for (const key in kits.raw) { let up = kits.raw[key].extends, near = hit.has(key); while (up && !near) { near = hit.has(up); up = kits.raw[up]?.extends; } if (!near) continue; const { is_a, ...n } = resolve(kits.raw, key), iso = kits.isoOf[key], m = hit.has(key) ? step(iso).m : null;
    for (const [path, rows] of Object.entries(A.clues)) for (const r of rows) if (iso && typeof r[0] === 'number' && r[1].split(' ').includes(iso) && M.L.settings['kit ' + path]) { r[1] = r[1].split(' ').filter(c => c !== iso).join(' '); const p = path.split('.'); reach(n, p)[p[p.length - 1]] = r[0]; }
    if (m) { adjust(n, m); n.zones = n.zones && Object.fromEntries(Object.entries(n.zones).map(([z, o]) => [z, adjust(structuredClone(o), m)])); if (!n.zones) delete n.zones; } A.countries[key] = { ...n, ...(iso && !kits.raw[key].iso ? { iso } : {}), extends: is_a || kits.raw[key].extends }; if (!A.countries[key].extends) delete A.countries[key].extends; }
  // islands that share an entry have one of their own now
  for (const key in A.countries) { const l = [].concat(A.countries[key].iso || []); if (l.length > 1) A.countries[key] = { ...A.countries[key], iso: l.filter((c, i) => !i || !A.countries[key + '_' + c]) }; }
  return { ...tree, moved, spheres: { ...tree.spheres, anthroposphere: A, objects } };
}
