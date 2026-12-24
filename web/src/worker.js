// Chunk worker: fetches map packs on demand, runs the terrain function, hands typed arrays back.
import { Base, Tile, unpack, gunzip } from './raster.js';
import { Terrain } from './terrain.js';
import { faceDir, DEG, clamp } from './math.js';
import { Link, under } from './towns.js'; import { Roads } from './roads.js'; import { Store } from './store.js'; import { Ground } from './ground.js';
let towns, roads, terrain, root, have, store, ground, build = ''; const tiles = new Map(), packs = new Map(), queue = []; let busy = 0;
async function loadPack(k) { const r = await store.get(`${root}packs/${k}.bin?v=${build}`, 60000); const out = new Map(); for (const e of unpack(new Uint8Array(await r.arrayBuffer()))) out.set(e.tx + '_' + e.ty, e); return out; }
async function tile(tx, ty) {
  if (have[ty * 48 + tx] !== '1') return null; const k = tx + '_' + ty; let t = tiles.get(k); if (t) { tiles.delete(k); tiles.set(k, t); return t; }
  t = (async () => {
    const pk = (tx / 3 | 0) + '_' + (ty / 3 | 0); if (!packs.has(pk)) packs.set(pk, loadPack(pk).catch(e => { packs.delete(pk); throw e; })); if (packs.size > 6) packs.delete(packs.keys().next().value);
    const e = (await packs.get(pk)).get(k), o = new Tile(tx, ty, e.wave, await gunzip(e.rest), terrain.base, e.fine);
    try { const im = await createImageBitmap(new Blob([e.webp], { type: 'image/webp' })), c = new OffscreenCanvas(452, 452).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0); o.color = c.getImageData(0, 0, 452, 452).data; } catch { /* no OffscreenCanvas: global colour is used instead */ }
    return o;
  })(); tiles.set(k, t); if (tiles.size > 24) tiles.delete(tiles.keys().next().value); t.catch(() => tiles.delete(k)); return t;
}
const EDGE = .03; // degrees
function around(m, jobs, lat, lon) { const e = EDGE / Math.max(.05, Math.cos(lat / DEG)); for (const a of [-EDGE, EDGE]) for (const b of [-e, e]) { const tx = (Math.floor((lon + b + 180) / 7.5) + 48) % 48, ty = clamp((90 - lat - a) / 7.5 | 0, 0, 23), k = tx + '_' + ty; if (!m.has(k)) { m.set(k, null); jobs.push(tile(tx, ty).then(t => m.set(k, t))); } } }
async function need(f, l, x, y) { // tiles under a chunk, and those within 3 km of it: heights at a tile's edge are read from both sides
  const m = new Map(); if (l < 4) return m; const S = 2 / (1 << l), jobs = [];
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) for (const e of [-.07, .07]) { const n = faceDir(f, -1 + (x + i / 8 + e) * S, -1 + (y + j / 8 + e) * S); around(m, jobs, Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG); }
  await Promise.all(jobs); if (l >= 10) { const P = []; for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) { const n = faceDir(f, -1 + (x + i / 2) * S, -1 + (y + j / 2) * S); P.push([Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG]); } await roads.near((a, b) => m.get(a + '_' + b), P, l > 12 ? .008 : .02); } return m; // real roads, a little beyond the chunk
}
// A page that goes away while a worker is writing hangs the browser's tab. So the page says goodbye first, and before each write we look whether it has.
let bye = false; const line = new MessageChannel(), turns = []; line.port1.onmessage = () => turns.shift()(); const turn = () => new Promise(r => { turns.push(r); line.port2.postMessage(0); });
async function run(q) {
  try {
    if (q.query) { const { lat, lon } = q.query, tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); const m = new Map(), jobs = []; around(m, jobs, lat, lon); await Promise.all(jobs); const T = m.get(tx + '_' + ty) || null; if (T) T.look = (a, b) => m.get(a + '_' + b) || null; if (q.query.road) { await roads.near((a, b) => m.get(a + '_' + b), [[lat, lon]], .6); postMessage({ id: q.id, point: terrain.road(T, lat, lon) }); return; } postMessage({ id: q.id, point: terrain.point(lat, lon, T, q.query.cell) }); return; }
    let t = performance.now(); const id = [q.f, q.l, q.x, q.y].join('/'); let r = ground.get(id); const old = !!r; if (!r) { const want = towns && q.l >= 7; const [m, lived] = await Promise.all([need(q.f, q.l, q.x, q.y), want ? under(towns, q.f, q.l, q.x, q.y).catch(() => null) : null]); t = performance.now(); r = terrain.chunk(q.f, q.l, q.x, q.y, (a, b) => m.get(a + '_' + b) || null, null, lived); await turn(); if (!bye && (lived || !want)) ground.put(id, r); /* ground without its villages is shown, never kept */ }
    r.ms = performance.now() - t; r.old = old; r.saved = ground.at.has(id); postMessage({ id: q.id, chunk: r }, [...(r.bare ? [r.bare.buffer] : []), r.pos.buffer, r.t0.buffer, r.t1.buffer, r.t2.buffer, ...(r.build ? [r.build.v, r.build.i.buffer] : []), ...Object.values(r.props || {}).map(a => a.buffer), ...(r.street ? [r.street.v, r.street.i.buffer, r.street.wire.buffer, r.street.mids.buffer, ...Object.values(r.street.props).map(a => a.buffer)] : []), ...(r.scatter ? Object.values(r.scatter.list).map(a => a.buffer) : [])]);
  } catch (e) { postMessage({ id: q.id, error: String(e.message || e) }); }
}
async function pump() { while (busy < 8 && queue.length) { const q = queue.shift(); busy++; run(q).finally(() => { busy--; pump(); }); } }
onmessage = async e => {
  const d = e.data;
  if (d.init) { if (d.towns) towns = new Link(d.towns, 10); root = d.root; roads = new Roads(async n => new Uint8Array(await (await store.get(`${root}roads/${n}?v=${build}`, 60000)).arrayBuffer())); have = d.tiles; terrain = new Terrain(d.tree, new Base(d.base), d.places, d.countries); terrain.people = d.people; Object.assign(terrain.epoch, d.epoch); build = d.build; store = new Store(); ground = new Ground(); Ground.when(g => { if (bye) return g.close(); ground = g; postMessage({ keys: [...g.at.keys()] }); }, d.version && `${d.version}-${d.epochId}`, d.i, d.n); postMessage({ ready: 1 }); return; }
  if (d.bye) { bye = true; queue.length = 0; ground.close(); return; } queue.push(d); pump();
};
