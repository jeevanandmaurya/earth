// The Earth as seen from afar, worked out live from the same facts and mixtures as the ground close by (growth.js, pipeline/grow/src/world.rs). No picture of it is stored.
// { months: [..] } -> the whole globe in these months (0 .. 11; 12: each half in its own summer, as the ground is painted), 1800 x 900: rgba, alpha the share of the ground free of snow; snow, the rest of it.
// { spot: [lat, lon, month] } -> the colours of the eleven surfaces there.
// { f, l, x, y } -> what grows on the grid of a large piece of ground and its colour in its own summer, 131 x 131 x 6 bytes: r, g, b, wood, fields, grass. null where WebAssembly cannot run: then the globe alone is shown.
import { Globe, grid } from './growth.js'; import { Land, files } from './land.js'; import { Store } from './store.js'; import { Extras } from './extras.js'; import { clamp } from './math.js';
const REST = (globalThis.navigator?.deviceMemory ?? 4) > 4 ? 60000 : 4000, store = new Store(); let at = null, begun = null, idle = 0, early = [];
const open = () => begun ||= files(store, at.root, at.build).then(([facts, rules, cover, code]) => { try { return new Globe(code, facts, rules, cover); } catch (e) { console.warn('the globe is worked out the slow way:', e.message); return new Slow(facts, rules, cover); } }).catch(e => { begun = null; throw e; });
/** the same by JavaScript, seconds instead of tenths, and without pieces */
class Slow {
  constructor(facts, rules, cover) { this.land = new Land(facts, rules, cover); }
  months(list) { const L = this.land, w = L.L.cols, h = L.L.rows, out = list.map(() => new Uint8Array(w * h * 4)), all = '1'.repeat(1152); for (let ty = 0; ty < 24; ty++) { const { y, rows } = L.row(ty, list, w, h, all); rows.forEach((a, i) => out[i].set(a, y * w * 4)); } list.forEach((m, i) => { const S = L.L.snow(0, 0, h, w, m), most = L.L.rules.snow.most; for (let k = 0; k < w * h; k++) out[i][k * 4 + 3] = 255.5 - 255 * clamp(S[k * 2] / most, 0, 1); }); return out; }
  far() { return null; }
}
async function run(d, port) {
  try {
    const G = await open(); clearTimeout(idle); idle = setTimeout(() => { begun = null; }, REST); // it takes 60 MB, and .8 s to open again
    if (d.months) { const own = d.months.includes(12), ask = own ? [...new Set(d.months.flatMap(m => m === 12 ? [6, 0] : [m]))] : d.months, got = G.months(ask), of = m => got[ask.indexOf(m)], all = d.months.map(m => { if (m !== 12) return of(m).slice(); const a = of(6).slice(), h = a.length / 2; a.set(of(0).subarray(h), h); return a; }).map(data => { const snow = new Uint8Array(data.length >> 2); for (let i = 0; i < snow.length; i++) snow[i] = 255 - data[i * 4 + 3]; return { w: 1800, h: 900, data, snow }; }); port.postMessage({ id: d.id, r: all }, all.flatMap(a => [a.data.buffer, a.snow.buffer])); return; }
    if (d.spot) { const r = G.surfaces?.(...d.spot) || null; port.postMessage({ id: d.id, r }); return; }
    const r = G.far(...grid(d.f, d.l, d.x, d.y)); port.postMessage({ id: d.id, r }, r ? [r.buffer] : []);
  } catch (e) { port.postMessage({ id: d.id, error: String(e.message || e) }); }
}
const hear = (d, port) => { if (at) run(d, port); else early.push([d, port]); };
onmessage = ({ data: d }) => { if (d.bye) return close(); if (d.port) { d.port.onmessage = e => hear(e.data, d.port); return; } if (d.root) { at = d; if (d.extras) store.extras = new Extras(d.extras.on, d.extras.root); open().catch(() => { /* who asks hears it */ }); for (const e of early) run(...e); early = []; return; } hear(d, globalThis); };
