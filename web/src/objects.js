// The object tree: every kind of thing on Earth, what it is, where it stands, how many there are and how two of a kind differ. The facts are data/objects/*.yaml,
// shipped as differences: a kind says only what sets it apart from the kind it extends. Nothing here knows how to draw. Used by workers, page, tools and tests.
import { choose } from './kit.js'; import { hash } from './math.js';
/** these belong to the node itself, its children do not inherit them */
export const OWN = new Set(['extends', 'group', 'what', 'share', 'where', 'when', 'sure', 'sources', 'note']);
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
/** a table by place, several words a line (`'NLD DNK': 9`) written out */
const OPEN = new WeakMap(), open = v => { let o = OPEN.get(v); if (!o) { o = {}; for (const k in v) for (const w of k.split(' ')) o[w] = v[k]; OPEN.set(v, o); } return o; };
/** a kind with everything it inherits. A table inside a node (vary, parts, far ...) is taken over entry by entry; an entry is replaced whole */
export function resolve(raw, id, seen = []) {
  const n = raw[id]; if (!n) throw Error('unknown kind ' + id); if (seen.includes(id)) throw Error('inheritance loop at ' + id); if (!n.extends) return structuredClone(n); const up = resolve(raw, n.extends, [...seen, id]), o = {};
  for (const k in up) if (!OWN.has(k)) o[k] = up[k]; for (const k in n) o[k] = plain(n[k]) && plain(o[k]) && !('default' in n[k]) && !('default' in o[k]) ? { ...o[k], ...n[k] } : n[k]; return o;
}
/** where a point lies, in every word a table by place may use: country code, region, biome, climate */
export class Place { constructor(iso, chain, climate = '', biome = '') { this.iso = iso; this.chain = chain; this.climate = climate; this.biome = biome; this.keys = [...(iso ? [iso] : []), ...chain, ...(biome ? [biome] : []), ...[3, 2, 1].filter(n => n <= climate.length).map(n => climate.slice(0, n))]; } }
export class Objects {
  /** sphere: tree.spheres.objects, { family: { id: node } }; kits: Kits of kit.js, for countries and regions */
  constructor(sphere, kits) {
    this.kits = kits; this.raw = {}; this.family = {}; this.kids = {}; this.done = new Map(); this.places = new Map(); this.picks = new Map();
    for (const f in sphere) if (plain(sphere[f])) for (const id in sphere[f]) { this.raw[id] = sphere[f][id]; this.family[id] = f; (this.kids[sphere[f][id].extends || ''] ||= []).push(id); }
  }
  /** a kind by name, complete: { id, family, ... } */
  kind(id) { let k = this.done.get(id); if (!k) { k = resolve(this.raw, id); k.id = id; k.family = this.family[id]; this.done.set(id, k); } return k; }
  /** every single kind below a group */
  leaves(id) { const n = this.raw[id]; if (!n) throw Error('unknown kind ' + id); return n.group ? (this.kids[id] || []).flatMap(k => this.leaves(k)) : [id]; }
  place(lat, lon, climate = '', biome = '') { const c = this.kits.country(lat, lon), k = c + climate + biome; let p = this.places.get(k); if (!p) { const chain = []; for (let n = c; n; n = this.kits.raw[n]?.extends) chain.push(n); this.places.set(k, p = new Place(this.kits.isoOf[c] || '', chain, climate, biome)); } return p; }
  /** a value that may be a table by place ({ default: 3, IND: 12, europe: 5 }): the nearest word wins */
  value(v, p) { if (!plain(v) || !('default' in v)) return v; const o = open(v); for (const k of p.keys) if (k in o) return o[k]; return v.default; }
  /** may this kind be here at all? */
  fits(n, p) { const w = n.where; if (!w) return true; const has = l => l.some(k => p.keys.includes(k)); return (!w.in || has(w.in)) && (!w.not || !has(w.not)); }
  /** how the children of a group share a place: [[id, part up to here], ...], parts of 1 */
  shares(id, p) { const key = id + '|' + p.keys.join(); let o = this.picks.get(key); if (o) return o; o = []; let t = 0; for (const k of this.kids[id] || []) { const n = this.raw[k]; if (!this.fits(n, p)) continue; const s = this.value(n.share ?? 1, p); if (s > 0 && (!n.group || this.shares(k, p).length)) o.push([k, t += s]); } for (const e of o) e[1] /= t; this.picks.set(key, o); return o; }
  /** one kind of a group at a place; h: a random number of 32 bits. null where the group has nothing */
  pick(id, p, h) { for (let i = 0; this.raw[id].group; i++) { const l = this.shares(id, p); if (!l.length) return null; const r = hash(h, 101 + i) / 4294967296; id = (l.find(e => r < e[1]) || l[l.length - 1])[0]; } return this.kind(id); }
  /** what sets one thing apart from the others of its kind, and nothing else: numbers from ranges, one of each list of choices. The same h always gives the same thing */
  differ(kind, p, h) { const o = {}; let i = 0; for (const k in kind.vary) { const v = this.value(kind.vary[k], p), r = hash(h, 201 + i++) / 4294967296; o[k] = Array.isArray(v) ? typeof v[0] === 'number' ? v[0] + (v[1] - v[0]) * r : v[Math.min(v.length - 1, Math.floor(r * v.length))] : plain(v) ? choose(v, r) : v; } return o; }
}
/** which version of a thing is worth drawing when it is px pixels high: 3 its own shape with everything, 2 its own shape, 1 the thin one, 0 only colour on the ground */
export const rung = px => px > 40 ? 3 : px > 5 ? 2 : px > .7 ? 1 : 0;
