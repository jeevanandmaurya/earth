// Chunk worker: fetches map packs on demand, runs the terrain function, hands typed arrays back.
import { Base, Tile, unpack, gunzip } from './raster.js';
import { Terrain } from './terrain.js';
import { faceDir, DEG, clamp } from './math.js';
import { Stream, Store, mercX, mercY } from './stream.js';
import { paint } from './mapdata.js';
let stream = null;
let terrain, root, have, store, build = ''; const tiles = new Map(), packs = new Map(), queue = []; let busy = 0;
async function loadPack(k) { const r = await store.get(`${root}packs/${k}.bin?v=${build}`, 60000); const out = new Map(); for (const e of unpack(new Uint8Array(await r.arrayBuffer()))) out.set(e.tx + '_' + e.ty, e); return out; }
async function tile(tx, ty) {
  if (have[ty * 48 + tx] !== '1') return null; const k = tx + '_' + ty; let t = tiles.get(k); if (t) { tiles.delete(k); tiles.set(k, t); return t; }
  t = (async () => {
    const pk = (tx / 3 | 0) + '_' + (ty / 3 | 0); if (!packs.has(pk)) packs.set(pk, loadPack(pk).catch(e => { packs.delete(pk); throw e; })); if (packs.size > 6) packs.delete(packs.keys().next().value);
    const e = (await packs.get(pk)).get(k), o = new Tile(tx, ty, e.wave, await gunzip(e.rest), terrain.base);
    try { const im = await createImageBitmap(new Blob([e.webp], { type: 'image/webp' })), c = new OffscreenCanvas(452, 452).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0); o.color = c.getImageData(0, 0, 452, 452).data; } catch { /* no OffscreenCanvas: global colour is used instead */ }
    return o;
  })(); tiles.set(k, t); if (tiles.size > 24) tiles.delete(tiles.keys().next().value); t.catch(() => tiles.delete(k)); return t;
}
async function need(f, l, x, y) { // tiles under a chunk
  const m = new Map(); if (l < 4) return m; const S = 2 / (1 << l), jobs = [];
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) for (const e of [-.07, .07]) { const n = faceDir(f, -1 + (x + i / 8 + e) * S, -1 + (y + j / 8 + e) * S), tx = clamp((Math.atan2(n[1], n[0]) * DEG + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - Math.asin(n[2]) * DEG) / 7.5 | 0, 0, 23), k = tx + '_' + ty; if (!m.has(k)) { m.set(k, null); jobs.push(tile(tx, ty).then(t => m.set(k, t))); } }
  await Promise.all(jobs); return m;
}
/** real tiles under a chunk: {height, image, vec} - any of them may be missing */
async function live(f, l, x, y, late) {
  if (!stream || l < 3) return null; const S = 2 / (1 << l), mid = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S), m0 = mercX(Math.atan2(mid[1], mid[0]) * DEG); let x0 = 9, y0 = 9, x1 = -9, y1 = -9, top = 0;
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { const n = faceDir(f, -1 + (x + (i / 8 - .5) * 1.02 + .5) * S, -1 + (y + (j / 8 - .5) * 1.02 + .5) * S), la = Math.asin(n[2]) * DEG; let u = mercX(Math.atan2(n[1], n[0]) * DEG); if (u - m0 > .5) u--; if (u - m0 < -.5) u++; const v = mercY(la); top = Math.max(top, Math.abs(la)); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  if (top > 83) return null; const hi = top > 62 ? 0 : 1, s = stream.src, clon = Math.atan2(mid[1], mid[0]) * DEG, clat = Math.asin(mid[2]) * DEG, zo = stream.zooms(l + hi, clon, clat, (m0 + 1) % 1, mercY(clat), late), zh = zo.height, zi = zo.image, zv = Math.min(s.vector.max_zoom, l + 1);
  const [height, image, vec] = await Promise.all([stream.mosaic('terrain', zh, x0, y0, x1, y1, late), stream.mosaic('imagery', zi, x0, y0, x1, y1, late), l >= 9 ? stream.mosaic('vector', zv, x0, y0, x1, y1, late) : null]);
  return { wait: late.length > 0, height, image, vec: vec || null, src: [zo.area && image ? zo.area.id : null, zh > 14 ? 'fine' : null].filter(Boolean), paint, mercX, mercY };
}
async function run(q) {
  try {
    if (q.query) { const { lat, lon } = q.query, tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); const T = await tile(tx, ty); if (q.query.road) { postMessage({ id: q.id, point: terrain.road(T, lat, lon) }); return; } let real = null; if (stream && Math.abs(lat) < 83) { const z = 13, n = 2 ** z * 256, X = mercX(lon) * n, Y = mercY(lat) * n, h = await stream.tile('terrain', z, X >> 8, Y >> 8); if (h) real = h[(Y & 255) * 256 + (X & 255)]; } postMessage({ id: q.id, point: terrain.point(lat, lon, T, q.query.cell, real) }); return; }
    // build at once from what is here (a blurrier parent tile, or the bundled map) and again when the sharp tiles have arrived
    let late = [], [m, L] = await Promise.all([need(q.f, q.l, q.x, q.y), live(q.f, q.l, q.x, q.y, late)]); if (late.length) { await Promise.race([Promise.all(late), new Promise(r => setTimeout(r, 140))]); late = []; L = await live(q.f, q.l, q.x, q.y, late); }
    const t = performance.now(), r = terrain.chunk(q.f, q.l, q.x, q.y, (a, b) => m.get(a + '_' + b) || null, L); r.live = !!L?.image; r.partial = late.length > 0; r.src = L?.src || [];
    r.ms = performance.now() - t; postMessage({ id: q.id, chunk: r }, [...(r.bare ? [r.bare.buffer] : []), r.pos.buffer, r.t0.buffer, r.t1.buffer, r.t2.buffer, ...(r.build ? [r.build.v, r.build.i.buffer] : []), ...Object.values(r.props || {}).map(a => a.buffer), ...(r.street ? [r.street.v, r.street.i.buffer, r.street.wire.buffer, r.street.mids.buffer, ...Object.values(r.street.props).map(a => a.buffer)] : []), ...(r.scatter ? Object.values(r.scatter.list).map(a => a.buffer) : [])]);
    if (late.length) Promise.all(late).then(v => postMessage({ again: [q.f, q.l, q.x, q.y], failed: v.includes(undefined) }));
  } catch (e) { postMessage({ id: q.id, error: String(e.message || e) }); }
}
async function pump() { while (busy < 8 && queue.length) { const q = queue.shift(); busy++; run(q).finally(() => { busy--; pump(); }); } }
onmessage = async e => {
  const d = e.data;
  if (d.init) { root = d.root; have = d.tiles; terrain = new Terrain(d.tree, new Base(d.base), d.places, d.countries); terrain.people = d.people; Object.assign(terrain.epoch, d.epoch); build = d.build; store = new Store(d.sources?.cache_mb || 600); if (d.live && d.sources) stream = new Stream(d.sources); postMessage({ ready: 1 }); return; }
  if (d.stats) { const s = stream?.store; postMessage({ info: s && { net: s.miss, disk: s.hits, busy: s.busy, line: s.line.length, dropped: s.dropped || 0, wait: Math.round(s.took / Math.max(1, s.miss)), byHost: s.hosts, down: Object.entries(stream.down).filter(q => q[1]).map(q => q[0] + ':' + q[1].n + ':' + (q[1].why || '')), mem: stream.done.size, chunks: queue.length + busy } }); return; }
  queue.push(d); pump();
};
