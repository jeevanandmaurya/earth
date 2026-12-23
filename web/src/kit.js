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
    this.raw = soc.countries; this.facades = Object.keys(soc.facades); this.bays = Object.values(soc.facades).map(f => f.bay); this.towns = soc.settlement.city.styles; this.cache = new Map(); this.byIso = {};
    for (const [id, n] of Object.entries(this.raw)) for (const c of [].concat(n.iso || [])) this.byIso[c] = id;
    if (grid) { const v = new DataView(grid.buffer, grid.byteOffset), w = this.w = v.getUint16(0, true), h = this.h = v.getUint16(2, true), n = grid[4], t = new TextDecoder(); this.codes = [...Array(n)].map((_, i) => this.byIso[t.decode(grid.subarray(5 + i * 3, 8 + i * 3))] || 'world'); const g = this.g = grid.slice(5 + n * 3, 5 + n * 3 + w * h); for (let i = w; i < g.length; i++) g[i] += g[i - w]; }
  }
  /** node name of the country at a point */
  country(lat, lon) { if (!this.g) return 'world'; const x = ((Math.floor((lon + 180) / 360 * this.w) % this.w) + this.w) % this.w, y = clamp(Math.floor((90 - lat) / 180 * this.h), 0, this.h - 1); return this.codes[this.g[y * this.w + x]]; }
  /** full kit at a point; `zones` inside a large country refine it */
  at(lat, lon) { const c = this.country(lat, lon), k = this.get(c); for (const z in k.zones || {}) { const b = k.zones[z].box; if (lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3]) return this.get(c, z); } return k; }
  get(id, zone = '') { const key = id + '/' + zone; let k = this.cache.get(key); if (k) return k; k = resolve(this.raw, id); if (zone) { const { box, ...own } = k.zones[zone]; k = { ...merge(k, own), zones: null }; } k.id = id; k.key = key; k.bays = this.bays; k.left = k.side === 'left'; k.town = this.towns[k.house.town] || this.towns.elsewhere;
    const H = k.house; k.lin = { walls: H.walls.map(rgb), roofs: H.roof_tones.map(rgb) }; k.fac = H.facades.map(f => this.facades.indexOf(f)); k.facTall = H.tall.map(f => this.facades.indexOf(f)); this.cache.set(key, k); return k; }
  byKey(key) { return this.get(...key.split('/')); }
}
const WALL = ['render', 'brick', 'boards', 'panel', 'stone', 'corrugated', 'tiles', 'planks', 'logs', 'infill', 'mud', 'curtain'];
export const WALLS = WALL;
/** facades.yaml as the vec4 table the shader reads: [window, bay, sill] [frame colour, width] [shutter colour, on] [wall, columns, rows, arch] */
export function facadeTable(F) { const o = new Float32Array(FACADES * 16); Object.values(F).forEach((f, i) => o.set([...f.window, f.bay, f.sill, ...rgb(f.frame), f.frame_m, ...(f.shutter === 'none' ? [0, 0, 0, 0] : [...rgb(f.shutter), 1]), WALL.indexOf(f.wall), ...f.panes, f.arch], i * 16)); return o; }
