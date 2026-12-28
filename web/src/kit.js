// Street kits: which country a point is in, and what its streets are made of. Pure: used by workers, page, build tool and tests.
import { clamp } from './math.js';
const WHOLE = new Set(['mix', 'when', 'ground', 'understory', 'species', 'edge', 'field', 'street', 'planted', 'roofs']); // a child replaces these tables whole instead of extending its parent's
export const merge = (a, b) => { const o = structuredClone(a); for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !WHOLE.has(k) ? merge(o[k], b[k]) : b[k]; return o; };
/** follow `extends` up to the root */
export function resolve(raw, id, seen = []) { const n = raw[id]; if (!n) throw Error('unknown node ' + id); if (seen.includes(id)) throw Error('inheritance loop at ' + id); const { extends: e, ...own } = n; if (!e) return structuredClone(own); const up = resolve(raw, e, [...seen, id]); delete up.iso; delete up.zones; return { ...merge(up, own), is_a: e }; }
/** '#rrggbb' -> linear [r, g, b] */
export const rgb = h => { const v = parseInt(h.slice(1), 16); return [v >> 16, v >> 8 & 255, v & 255].map(c => Math.pow(c / 255, 2.2)); };
/** pick from {name: weight} with r in 0..1 */
export const choose = (mix, r) => { let t = 0; for (const k in mix) t += mix[k]; r *= t; let last; for (const k in mix) { last = k; if ((r -= mix[k]) < 0) return k; } return last; };
export const FACADES = 24; // size of the uniform table in the building shader
export class Kits {
  /** soc: tree.spheres.anthroposphere. grid: unzipped countries.bin, or null (everything is then `world`) */
  constructor(soc, grid = null) {
    this.raw = { ...soc.countries }; this.clues = {}; this.text = soc.writing || null; this.tongues = new Map(); this.isoOf = {}; this.facades = Object.keys(soc.facades); this.styles = Object.values(soc.facades); this.bays = this.styles.map(f => f.bay); this.things = null; /* the object tree, see objects.js */ this.towns = soc.settlement.city.styles; this.cache = new Map(); this.byIso = {};
    for (const [id, n] of Object.entries(this.raw)) [].concat(n.iso || []).forEach((c, i) => { const own = i ? id + '_' + c : id; if (i) this.raw[own] = { extends: id, iso: c }; this.byIso[c] = own; this.isoOf[own] = c; }); // islands that share an entry still get clues of their own
    for (const [path, rows] of Object.entries(soc.clues || {})) for (const [v, list] of rows) for (const c of list.split(' ')) (this.clues[c] ||= []).push([path.split('.'), v]);
    if (grid) { const v = new DataView(grid.buffer, grid.byteOffset), w = this.w = v.getUint16(0, true), h = this.h = v.getUint16(2, true), n = grid[4], t = new TextDecoder(); this.isos = [...Array(n)].map((_, i) => t.decode(grid.subarray(5 + i * 3, 8 + i * 3))); this.codes = this.isos.map(c => this.byIso[c] || 'world'); const g = this.g = grid.slice(5 + n * 3, 5 + n * 3 + w * h); for (let i = w; i < g.length; i++) g[i] += g[i - w]; }
  }
  /** node name of the country at a point */
  country(lat, lon) { if (!this.g) return 'world'; const x = ((Math.floor((lon + 180) / 360 * this.w) % this.w) + this.w) % this.w, y = clamp(Math.floor((90 - lat) / 180 * this.h), 0, this.h - 1); return this.codes[this.g[y * this.w + x]]; }
  /** three letters of the country at a point, '' at sea */
  iso(lat, lon) { if (!this.g) return ''; const x = ((Math.floor((lon + 180) / 360 * this.w) % this.w) + this.w) % this.w, y = clamp(Math.floor((90 - lat) / 180 * this.h), 0, this.h - 1); return this.isos[this.g[y * this.w + x]] || ''; }
  /** number of the country in the grid */
  spot(lat, lon) { if (!this.g) return 0; return this.g[clamp(Math.floor((90 - lat) / 180 * this.h), 0, this.h - 1) * this.w + ((Math.floor((lon + 180) / 360 * this.w) % this.w) + this.w) % this.w]; }
  /** full kit at a point; `zones` inside a large country refine it */
  at(lat, lon) { const c = this.country(lat, lon), k = this.get(c); for (const z in k.zones || {}) { const b = k.zones[z].box; if (lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3]) return this.get(c, z); } return k; }
  get(id, zone = '') { const key = id + '/' + zone; let k = this.cache.get(key); if (k) return k; k = resolve(this.raw, id); for (const [p, v] of this.clues[this.isoOf[id]] || []) { let o = k; for (const q of p.slice(0, -1)) o = o[q] ||= {}; o[p[p.length - 1]] = v; } /* clues.yaml has the last word on a country, its zones on a part of it */ if (zone) { const { box, ...own } = k.zones[zone]; k = { ...merge(k, own), zones: null }; } k.id = id; k.key = key; Object.defineProperty(k, 'kits', { value: this, enumerable: false, configurable: true }); k.bays = this.bays; k.left = k.side === 'left'; k.town = this.towns[k.house.town] || this.towns.elsewhere;
    const H = k.house; k.lin = { walls: H.walls.map(rgb), roofs: H.roof_tones.map(rgb) }; k.fac = H.facades.map(f => this.facades.indexOf(f)); k.facTall = H.tall.map(f => this.facades.indexOf(f)); this.cache.set(key, k); return k; }
  /** what is written at a point: {boards: [[languages, share]], looks: board colours, upright: share of tall signs, streets: street names, iso}. Regions come before their country */
  tongue(lat, lon) { const X = this.text, iso = this.isoOf[this.country(lat, lon)]; if (!X || !iso) return null; let key = iso, best = 1e9; const cl = Math.cos(lat * Math.PI / 180); for (const [id, r] of Object.entries(X.regions)) { if (r.iso !== iso) continue; for (let i = 0; i < r.at.length; i += 2) { const d = Math.hypot((r.at[i + 1] - lon) * cl, r.at[i] - lat) * 111.3; if (d < best && d < r.km) { best = d; key = id; } } }
    let t = this.tongues.get(key); if (t) return t; const line = X.regions[key]?.boards || X.boards[iso]; if (!line) return null; const w = line.split(' '), boards = [], sum = { n: 0 }; for (let i = 0; i < w.length; i += 2) { boards.push([w[i].split('+'), +w[i + 1]]); sum.n += +w[i + 1]; } const [look, upright = 0] = (X.look[iso] || 'plain').split(' ');
    this.tongues.set(key, t = { iso, key, boards, total: sum.n, looks: X.looks[look] || ['#ffffff'], upright: +upright, streets: X.streets[key] || X.streets[iso] || X.streets[boards[0][0][0]] || [] }); return t; }
  /** the same for who sets things up at a point: board(hash) -> text, tone(hash) -> board colour, streets, upright, hello: the word of welcome */
  writer(lat, lon) { const t = this.tongue(lat, lon); return t && { board: h => this.board(t, h), tone: h => parseInt(t.looks[h % t.looks.length].slice(1), 16), streets: t.streets, upright: t.upright, hello: this.text.welcome[t.boards[0][0][0]] || '' }; }
  /** one shop's board: up to two lines, each in its own language and letters, or null */
  board(t, h) { const X = this.text; let r = (h & 1023) / 1024 * t.total, b = t.boards[0][0]; for (const [l, s] of t.boards) { b = l; if ((r -= s) < 0) break; } const n = X.trades.length, L = X.local[t.key] || {}, C = X.local[t.iso] || {}; for (let i = 0; i < n; i++) { const k = (((h >>> 10) % n) + i * 5) % n, out = []; for (const l of b.slice(0, 2)) { const s = L[l]?.[X.trades[k]] || C[l]?.[X.trades[k]] || X.words[l]?.split('|')[k]; if (s) out.push(s); } if (out.length === Math.min(2, b.length)) return out.join('~'); } return null; }
  byKey(key) { return this.get(...key.split('/')); }
}
const WALL = ['render', 'brick', 'boards', 'panel', 'stone', 'corrugated', 'tiles', 'planks', 'logs', 'infill', 'mud', 'curtain'];
export const WALLS = WALL;
/** facades.yaml as the vec4 table the shader reads: [window, bay, sill] [frame colour, width] [shutter colour, on] [wall, columns, rows, arch] */
export function facadeTable(F) { const o = new Float32Array(FACADES * 16); Object.values(F).forEach((f, i) => o.set([...f.window, f.bay, f.sill, ...rgb(f.frame), f.frame_m, ...(f.shutter === 'none' ? [0, 0, 0, 0] : [...rgb(f.shutter), 1]), WALL.indexOf(f.wall), ...f.panes, f.arch], i * 16)); return o; }
