// Chunk worker: fetches map packs on demand, runs the terrain function, hands typed arrays back.
import { Tile, unpack, gunzip } from './raster.js'; import { maps, give } from './farm.js'; import { Light } from './lamps.js';
import { Terrain } from './terrain.js'; import { World } from './world.js';
import { faceDir, DEG, clamp } from './math.js';
import { Link, under } from './towns.js'; import { Roads } from './roads.js'; import { City, needs } from './city.js'; import { Store } from './store.js'; import { Ground, record, facts } from './ground.js'; import { Land, files } from './land.js'; import { gather } from './growth.js'; import { small, hand } from './form.js'; import { Extras } from './extras.js'; import { open as kernels } from './fast/fast.js';
small(true, false); /* houses as records */ let afar = null, gpu = null, land, towns, city, roads, terrain, making, make, opened, root, have, store, plain, extras, ground, build = ''; const tiles = new Map(), shapes = new Map(), packs = new Map(), queue = []; let busy = 0;
async function loadPack(k) { const r = await store.get(`${root}packs/${k}.bin?v=${build}`, 60000); let b = await r.arrayBuffer(); const z = new Uint8Array(b, 0, 2); if (z[0] === 31 && z[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); /* those that gain by it are packed once more */ const out = new Map(); for (const e of unpack(new Uint8Array(b))) out.set(e.tx + '_' + e.ty, e); return out; }
async function tile(tx, ty) {
  if (have[ty * 48 + tx] !== '1') return null; const k = tx + '_' + ty; let t = tiles.get(k); if (t) { tiles.delete(k); tiles.set(k, t); return t; }
  t = shape(tx, ty).then(async o => Object.assign(o, await colours(k, tx, ty, o))); // what grows there and its colours
  tiles.set(k, t); if (tiles.size > 24) tiles.delete(tiles.keys().next().value); t.catch(() => tiles.delete(k)); return t;
}
/** heights, climate and roads of a tile, without what grows on it: enough for large pieces, whose land comes from globeworker.js */
function shape(tx, ty) {
  if (have[ty * 48 + tx] !== '1') return null; const k = tx + '_' + ty; let t = shapes.get(k); if (t) { shapes.delete(k); shapes.set(k, t); return t; }
  t = (async () => {
    const pk = (tx / 3 | 0) + '_' + (ty / 3 | 0); if (!packs.has(pk)) packs.set(pk, loadPack(pk).catch(e => { packs.delete(pk); throw e; })); if (packs.size > 6) packs.delete(packs.keys().next().value);
    const e = (await packs.get(pk)).get(k), o = new Tile(tx, ty, e.wave, await gunzip(e.rest), terrain.base, e.fine);
    return o;
  })(); shapes.set(k, t); if (shapes.size > 24) shapes.delete(shapes.keys().next().value); t.catch(() => shapes.delete(k)); return t;
}
// To grow the land of a map tile and work out its colours takes up to .7 s, and every worker needs the same ones after a jump. One worker makes them for all (landworker.js). Only if it is not there (alone) they are made here, and shared: whoever begins one says so, the others take another, and what is ready goes to all.
let talk = null, shared = '', me = 0, drawing = false, heard = null, alone = false; const wants = new Map(), begun = new Map(), spare = new Map();
function share(i, name) {
  me = i || 0; shared = name; if (!globalThis.BroadcastChannel) return; talk = new BroadcastChannel('earth-land-' + name);
  talk.onmessage = ({ data: d }) => { if (d.want) return; if (d.send) { if (d.to === who) lend(d.send); return; } if (d.hello) { if (!alone) for (const [k, w] of wants) ask(k, w); return; } if (d.fail) { const w = wants.get(d.fail); wants.delete(d.fail); w?.fail(Error(d.error)); return; } const [k, c] = d; if (!c) { begun.set(k, performance.now()); return; } begun.delete(k); const w = wants.get(k); if (w) { wants.delete(k); w.done(c); } else { spare.delete(k); spare.set(k, c); if (spare.size > 8) spare.delete(spare.keys().next().value); } heard?.(); };
}
/** what this worker knows of the tile goes to the one that grows it, and to nobody else */
const who = Math.random(), causes = w => w.G ||= gather(w.t, terrain.base, terrain.world || null), lend = k => { const w = wants.get(k); if (!w) return; const c = new BroadcastChannel('earth-causes-' + shared); c.postMessage([k, w.tx, w.ty, causes(w)]); c.close(); };
function colours(k, tx, ty, t) {
  const c = spare.get(k); if (c) { spare.delete(k); return c; } let w = wants.get(k); if (w) return w.p;
  w = { tx, ty, t }; w.p = new Promise((a, b) => { w.done = a; w.fail = b; }); wants.set(k, w); if (talk && !alone) { ask(k, w); setTimeout(() => { if (wants.get(k) === w) solo(); }, 20000); } else draw(); return w.p;
}
const ask = (k, w) => talk.postMessage({ want: [k, w.tx, w.ty, who] }), solo = () => { alone = true; if (wants.size) draw(); };
/** The opened land takes 79 MB, in each worker, and is needed for new tiles only: let go when none was wanted for some seconds. To open it again takes this worker half a second.
 *  On a computer with 8 GB the memory ran out, and while Windows moved it to the disk the picture stood still for seconds */
let idle = 0; const REST = 4000;
async function draw() {
  if (drawing) return; drawing = true; clearTimeout(idle);
  try {
    const L = await (land ||= files(store, root, build).then(f => new Land(...f)));
    while (wants.size) {
      await turn(); const now = performance.now(), free = [...wants.keys()].filter(k => !(now - begun.get(k) < 700)); /* one begun long ago may never come */
      if (!free.length) { if (wants.size) await new Promise(r => { heard = r; setTimeout(r, 100); }); heard = null; continue; }
      const k = free[me % free.length], w = wants.get(k); talk?.postMessage([k]); let c; try { c = L.tile(w.tx, w.ty, causes(w)); } catch (e) { wants.delete(k); w.fail(e); continue; } wants.delete(k); w.done(c); talk?.postMessage([k, c]);
    }
  } catch (e) { land = null; for (const w of wants.values()) w.fail(e); wants.clear(); }
  drawing = false; if (wants.size) draw(); else idle = setTimeout(() => { if (!drawing) land = null; }, REST);
}
/** the settlements under a piece also learn their streets and houses, where these can be seen */
async function town(g, { f, l, x, y }) { if (l < 11 || !(terrain.epoch.people > 0)) return g; const S = 2 / (1 << l), n = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S); g.city = await city.view(g, Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG, 10010 / (1 << l) * .75 + .15); return g; }
const FAR = 5; // up to this level (cells of 2.4 km) the land is worked out from the mixtures alone; the grown tiles have cells of 1.85 km
const EDGE = .03; // degrees
function around(m, jobs, lat, lon, tile_ = tile) { const e = EDGE / Math.max(.05, Math.cos(lat / DEG)); for (const a of [-EDGE, EDGE]) for (const b of [-e, e]) { const tx = (Math.floor((lon + b + 180) / 7.5) + 48) % 48, ty = clamp((90 - lat - a) / 7.5 | 0, 0, 23), k = tx + '_' + ty; if (!m.has(k)) { m.set(k, null); jobs.push(Promise.resolve(tile_(tx, ty)).then(t => m.set(k, t))); } } }
async function need(f, l, x, y) { // tiles under a chunk, and those within 3 km of it: heights at a tile's edge are read from both sides
  const m = new Map(); if (l < 4) return m; const S = 2 / (1 << l), jobs = [];
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) for (const e of [-.07, .07]) { const n = faceDir(f, -1 + (x + i / 8 + e) * S, -1 + (y + j / 8 + e) * S); around(m, jobs, Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG, l <= FAR ? shape : tile); }
  await Promise.all(jobs); if (l >= 10) { const P = []; for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) { const n = faceDir(f, -1 + (x + i / 2) * S, -1 + (y + j / 2) * S); P.push([Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG]); } await roads.near((a, b) => m.get(a + '_' + b), P, l > 12 ? .008 : .02); } return m; // real roads, a little beyond the chunk
}
// A page that goes away while a worker is writing hangs the browser's tab. So the page says goodbye first, and before each write we look whether it has.
let bye = false; const line = new MessageChannel(), turns = []; line.port1.onmessage = () => turns.shift()(); const turn = () => new Promise(r => { turns.push(r); line.port2.postMessage(0); });
const settled = q => under(towns, q.f, q.l, q.x, q.y).then(g => town(g, q));
/** Grown squares of towns are kept too, apart from the ground: under tree.plan, a number for all data and program files that they follow from, so they outlive a change of everything else */
const notes = []; async function note(k, p) { if (extras?.missed) return; notes.push([k, p]); if (notes.length > 1) return; while (notes.length) { await turn(); const D = city.plans.disk; if (bye || !D) { notes.length = 0; return; } D.put(notes[0][0] + '', notes[0][1]); notes.shift(); } }
async function plans(d) { const key = d.tree.plan && d.tree.plan + (extras?.sign || ''); if (!d.tree.plan || d.tree.moved) return; for (let k = 0; k < 12 && !bye; k++) { const g = await Ground.open(key, d.i, d.n, d.n * 8e7, 'earth-plans'); if (g) { if (bye) return g.close(); g.facts = null; city.plans.open(g); city.plans.save = note; return; } if (!globalThis.navigator?.storage?.getDirectory) return; await new Promise(r => setTimeout(r, 400)); } }
/** the plans of the tall buildings around a piece (skyline.js): made once a city, the same for every level */
const skyline = q => { if (q.l < 10 || q.l > 14 || !(terrain.epoch.people > 0) || !terrain.skyline) return null; const S = 2 / (1 << q.l), n = faceDir(q.f, -1 + (q.x + .5) * S, -1 + (q.y + .5) * S); return terrain.skyline.ready(Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG, 10010 / (1 << q.l) * .8 + .3, { tile, cell: (a, b) => roads.cell(a, b) }); };
/** Towns could not be read: the ground is shown without them, the page hears why, and the same question is asked again until it is answered. Then the page orders anew what was left without towns */
let mending = false; async function hurt(q, e) { if (mending) return; mending = true; postMessage({ lost: String(e?.stack || e) }); for (let ms = 1000; !bye; ms = Math.min(ms * 2, 30000)) { await new Promise(r => setTimeout(r, ms)); try { await settled(q); break; } catch { /* not yet */ } } mending = false; if (!bye) postMessage({ healed: 1 }); }
async function run(q) {
  try {
    if (q.atlas) { await (making ||= make()); const { draw, warm, about } = await import('./atlas.js'), e = { T: terrain, W: terrain.world || null, tile, roads, towns, city, turn }, r = await (q.atlas.z === undefined ? about : q.atlas.layer ? warm : draw)(q.atlas, e); postMessage({ id: q.id, point: r }, r.px ? [r.px.buffer, r.homes.buffer] : r.heat ? [r.heat.buffer] : []); return; }
    if (q.query) { await (making ||= make()); const { lat, lon } = q.query, tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); const m = new Map(), jobs = []; around(m, jobs, lat, lon); await Promise.all(jobs); const T = m.get(tx + '_' + ty) || null; if (T) T.look = (a, b) => m.get(a + '_' + b) || null; if (q.query.road) { await roads.near((a, b) => m.get(a + '_' + b), [[lat, lon]], .6); postMessage({ id: q.id, point: terrain.road(T, lat, lon) }); return; } postMessage({ id: q.id, point: terrain.point(lat, lon, T, q.query.cell) }); return; }
    const O = performance.timeOrigin; let t = performance.now(); const t0 = t, id = [q.f, q.l, q.x, q.y].join('/'); let r = ground.get(id); const old = !!r; if (!r) { await (making ||= make()); const want = towns && q.l >= 7; let lacks = false; const [m, lived, , land] = await Promise.all([need(q.f, q.l, q.x, q.y), want ? settled(q).catch(e => { lacks = true; hurt(q, e); return null; }) : null, skyline(q), q.l <= FAR ? afar?.ask({ f: q.f, l: q.l, x: q.x, y: q.y }) : null]); if (lived?.city && q.l > 12) await city.ready(lived.city, needs(q.f, q.l, q.x, q.y, lived.city.lat, lived.city.lon), turn); await turn(); /* orders that came meanwhile are heard first */ t = performance.now(); const g = !q.whole && gpu?.(terrain, q, m, lived, t); if (g) { g.lacks = lacks; postMessage({ id: q.id, chunk: g }, g.move); return; } /* the graphics card does the rest */ r = terrain.chunk(q.f, q.l, q.x, q.y, (a, b) => m.get(a + '_' + b) || null, null, lived, land || null); r.lacks = lacks; if (ground.files.length && (lived || !want) && !extras?.missed) keep(id, r); /* ground without its villages is shown, never kept */ }
    r.at = [q.t, t0 + O, t + O, performance.now() + O, city.plans.grew, city.plans.got, city.plans.idle]; /* asked, begun, maps there, done; squares of towns grown and received so far, ms spent waiting for them: for tools/perf-trace */ r.ms = performance.now() - t; r.old = old; postMessage({ id: q.id, chunk: r }, [...(r.bare ? [r.bare.buffer] : []), ...(r.lamp ? [r.lamp.buffer] : []), r.pos.buffer, r.t0.buffer, r.t1.buffer, r.t2.buffer, ...(r.build ? hand(r.build.small) : []), ...Object.values(r.props || {}).map(a => a.buffer), ...(r.street ? [r.street.v, r.street.i.buffer, r.street.wire.buffer, r.street.mids.buffer, ...Object.values(r.street.props).map(a => a.buffer)] : []), ...(r.scatter ? Object.values(r.scatter.list).map(a => a.buffer) : []), ...(r.far ? [r.far.data.buffer] : [])]);
  } catch (e) { postMessage({ id: q.id, error: String(e.message || e) }); }
}
// the page gets its chunk first and the disk after it, from a copy
const bills = []; async function keep(id, r) { bills.push([record(id, r), facts(r)]); if (bills.length > 1) return; while (bills.length) { await turn(); if (bye) return; const [b, m] = bills[0]; ground.write(...b); bills.shift(); if (ground.at.has(b[0])) postMessage({ keys: [[b[0], m]] }); } }
/** Nothing to do for some seconds: what belongs to places left behind goes, the newest stays. Tiles alone take 3 MB each, 24 of them in every worker; one is opened again in a tenth of a second */
let quiet = 0; const less = (m, n) => { for (const k of m?.keys() || []) { if (m.size <= n) return; m.delete(k); } };
function tidy() { if (busy || queue.length || drawing) return; less(tiles, 8); less(shapes, 8); less(spare, 2); less(packs, 2); less(roads?.done, 12); if (city) { less(city.streets, 24); less(city.grown, 24); less(city.houses, 32); less(city.plans.mail, 100); } }
async function pump() { clearTimeout(quiet); while (busy < 8 && queue.length) { const k = queue.findIndex(q => !q.query && ground.at.has([q.f, q.l, q.x, q.y].join('/'))), q = queue.splice(Math.max(k, 0), 1)[0]; /* what only has to be read goes first */ busy++; run(q).finally(() => { busy--; pump(); }); } if (!busy) quiet = setTimeout(tidy, REST); }
onmessage = async e => {
  const d = e.data;
  if (d.give) return give(d.give, () => { making ||= make(); return opened; }); if (d.gpu >= 0) { gpu = d.gpu ? (await import('./gpukit.js')).give : null; return; } if (d.init) { if (d.towns) towns = new Link(d.towns, 10); if (d.afar) afar = new Link(d.afar); root = d.root; store = new Store(); plain = new Store(); roads = new Roads(async n => new Uint8Array(await (await plain.get(`${root}roads/${n}?v=${build}`, 60000)).arrayBuffer())); if (d.extras) { extras = store.extras = new Extras(d.extras.on, d.extras.root); if (d.extras.on.some(e => e.adds?.includes('roads/'))) roads = new Roads(async n => { const u = await extras.get('roads/' + n); if (!u) throw Error('no finer roads'); return u; }, roads); } have = d.tiles; build = d.build; city = new City(async again => new Uint8Array(await (await store.get(`${root}patterns.bin?v=${build}`, 60000, again)).arrayBuffer()), roads, (la, lo) => terrain.towns.style(la, lo), (la, lo, r) => terrain.folk(la, lo, r)); share(d.i, build); if (globalThis.BroadcastChannel) city.plans.join(new BroadcastChannel('earth-plans-' + build + d.version + (d.tree.moved ? JSON.stringify(d.tree.moved).slice(0, 4000) : '')), d.i || 0); plans(d); ground = new Ground();
    make = async () => { const [base, people, countries, light, world] = await Promise.all([opened ||= maps(d.base, d.tree, d.maps), ...[d.people, d.countries, d.light].map(gunzip), d.world.arrayBuffer().then(b => World.open(new Uint8Array(b)))]); terrain = new Terrain(d.tree, base, d.places, countries); { const k = await fetch(new URL('./fast/kernels.wasm', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); terrain.fast = k && kernels(k, true); terrain.fast?.forms(terrain.land); } /* noise and landforms in C++, single precision: millimetres apart from JavaScript, which goes on alone where this cannot run */ world.room = 12e6; terrain.world = world; terrain.have = d.tiles; terrain.people = people; terrain.light = new Light(light); if (terrain.tree.moved) towns.more = (la, lo) => terrain.moved(la, lo, 'roofs'); Object.assign(terrain.epoch, d.epoch); }; // what was built before only has to be read: that needs none of the maps
    const take = g => { if (bye) return g.close(); ground = g; postMessage({ keys: g.facts }); g.facts = null; }, a = [d.version && `${d.version}-${d.epochId}`, d.i, d.n], opening = Ground.open(...a), late = g => { if (g) take(g); else Ground.when(take, ...a); }, g = await Promise.race([opening, new Promise(r => setTimeout(r, 1200, 'late'))]); if (g === 'late') opening.then(late); else late(g); /* a page that has just gone can hold the disk for good: a start never waits for it */ postMessage({ ready: 1 }); if (d.card && !d.i) { await (making ||= make()); postMessage({ chunk: { gpu: 1, tables: (await import('./gpukit.js')).tables(terrain) } }); } return; }
  if (d.alone) return solo(); if (d.make) { making ||= make(); return; } if (d.bye) { bye = Ground.gone = true; talk?.close(); talk = null; city.plans.close(); queue.length = 0; ground.close(); return; } d.t = performance.now() + performance.timeOrigin; queue.push(d); pump();
};
