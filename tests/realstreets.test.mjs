// The extra "Real streets": the towns stand on the real network where a cell is there, and on the invented one, unchanged, where it is not. Runs on the sample in extras/.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { Base } from '../web/src/raster.js'; import { Terrain } from '../web/src/terrain.js'; import { normal, dirFace, faceDir, DEG } from '../web/src/math.js'; import { needs } from '../web/src/city.js'; import { open, CELL } from '../web/src/realstreets.js'; import { towns } from '../tools/dev/town-link.mjs';
const src = fileURLToPath(new URL('../web/src/', import.meta.url)), A = fileURLToPath(new URL('../web/assets/', import.meta.url)), z = p => new Uint8Array(gunzipSync(readFileSync(A + p))), T = new Terrain(JSON.parse(readFileSync(A + '../../build/earth.json')), new Base(z('base.bin')), JSON.parse(readFileSync(A + '../../data/index.json')).places, z('countries.bin'));
// the files in the sample, read without a server
const X = new Uint8Array(readFileSync(new URL('../extras/streets/0.bin', import.meta.url))), files = new Map(); { const n = new DataView(X.buffer, X.byteOffset).getUint32(4, true), h = JSON.parse(gunzipSync(X.subarray(8, 8 + n))); let o = 8 + n; h.n.forEach((k, i) => { files.set(k, [o, o += h.s[i]]); }); }
const file = async n => { const f = files.get(n); return f ? X.slice(...f) : null; }, S = open(await file('streets/index.bin')), quiet = async f => { const w = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w; } };
const TOWNS = { Cologne: [50.9384, 6.94], Cairo: [30.05, 31.245], Lagos: [6.52, 3.36], Phoenix: [33.45, -112.07], Lima: [-12.06, -77.04], Tokyo: [35.67, 139.7] }, at = (la, lo, l, dx = 0, dy = 0) => { const q = dirFace(normal(la, lo)), n = 1 << l; return [q[0], l, ((q[1] + 1) / 2 * n | 0) + dx, ((q[2] + 1) / 2 * n | 0) + dy]; };
/** the view of a piece with all it needs, as worker.js gets it */
const view = async (w, a) => { const v = (await w(...a)).city; if (v) await w.city.ready(v, needs(...a, v.lat, v.lon), async () => {}); return v; };
const around = (la, lo, m) => { const d = m / 111195, e = d / Math.cos(la / DEG); return [lo - e, la - d, lo + e, la + d]; }, lines = (v, b, paths) => { v.c.now = v; return v.lines(b, paths).map(l => [l.cl, l.hw, l.id, l.one, l.dirt, ...Array.from(l.p, x => x.toFixed(7)), ...Array.from(l.s, x => x.toFixed(2))].join()).sort(); };
const houses = (v, b) => { const o = []; v.c.now = v; v.c.blocks(b, (B, x0, y0, x1, y1) => { for (let j = Math.floor(y0 / 600); j <= Math.floor(y1 / 600); j++) for (let i = Math.floor(x0 / 600); i <= Math.floor(x1 / 600); i++) for (const h of v.c.lots(B, i, j)) if (h.x >= x0 && h.x < x1 && h.y >= y0 && h.y < y1) o.push(h); }); return o; }, said = H => H.map(h => [h.x, h.y, h.a, h.w, h.d, h.h].map(x => x.toFixed(3)).join()).sort();
/** the lines of the squares around a point as plots() gets them: raw, in metres of their block, B */
const raw = (v, la, lo, m = 500) => { const o = new Map(); v.c.now = v; v.c.blocks(around(la, lo, m), (B, x0, y0, x1, y1) => v.c.squares(B, x0, y0, x1, y1, s => { for (const l of s.raw) o.set(l, B); })); return [...o].map(([l, B]) => ({ ...l, B })); };

test('streets are the same whoever asks first and from whichever piece, and so are the houses', async () => {
  const a = await towns(src, A, T, file), b = await towns(src, A, T, file); for (const [la, lo] of Object.values(TOWNS).reverse()) await view(b, at(la, lo, 13, 1, -1));
  for (const [name, [la, lo]] of Object.entries(TOWNS)) { const bx = around(la, lo, 150), v = await view(a, at(la, lo, 14)), w = await view(b, at(la, lo, 13)), u = await view(b, at(la, lo, 15)); assert.ok(v.C && !v.C.lacks, name); const L = lines(v, bx), H = said(houses(v, bx)); assert.ok(L.length > 5 && H.length > 10, `${name}: ${L.length} lines, ${H.length} houses`); for (const o of [w, u]) { assert.deepEqual(lines(o, bx), L, name); assert.deepEqual(said(houses(o, bx)), H, name); } }
});
test('streets stay joined: at junctions, at the borders of cells and between squares', async () => {
  const w = await towns(src, A, T, file); let ends = 0, free = 0;
  for (const [name, [la, lo]] of [...Object.entries(TOWNS), ['a border of cells', [90 - Math.round((90 - 50.9384) / CELL) * CELL, 6.94]], ['another', [50.95, Math.round((6.94 + 180) / CELL) * CELL - 180]]]) {
    const v = await view(w, at(la, lo, 13)), P = new Map(), R = raw(v, la, lo, 1500).filter(l => l.real), n = new Map(), c = 111195 * Math.cos(la / DEG), flat = (B, x, y) => [(B.lon0 + x / (111195 * B.cl) - lo) * c, (la - B.lat0) * 111195 + y] /* two blocks may meet here */; for (const l of R) for (const [k, i] of [[l.a, 0], [l.b, l.p.length - 2]]) { const q = P.get(k), e = flat(l.B, l.p[i], l.p[i + 1]); n.set(k, (n.get(k) || 0) + 1); if (!q) P.set(k, e); else assert.ok(Math.hypot(q[0] - e[0], q[1] - e[1]) < .02, `${name}: ${k} lies at two places`); }
    // a piece that was cut goes on: what is named as a cut has both its sides, but for the rim of what was asked
    for (const [k, q] of P) if ((k[0] === 'f' || k[0] === 'b') && Math.abs(q[0]) < 1400 && Math.abs(q[1]) < 1400) { ends++; if (n.get(k) < 2) free++; }
  }
  assert.ok(ends > 3000, ends + ' cuts'); assert.ok(free < ends * .002, `${free} of ${ends} cuts end in nothing`); // a tunnel begins at some of them
});
test('no road is drawn twice side by side, and streets reach the main roads', async () => {
  const w = await towns(src, A, T, file); let all = 0, twice = 0, touch = 0, meet = 0;
  for (const [name, [la, lo]] of Object.entries(TOWNS)) {
    const v = await view(w, at(la, lo, 14)), M = [], G = new Map(), K = (x, y) => Math.floor(x / 50) * 1e5 + Math.floor(y / 50); v.c.now = v; for (const cell of v.cells.values()) for (const l of cell) assert.ok(l.real && l.id >= 2 ** 41, `${name}: a main road that is not of the real cells`);
    v.c.blocks(around(la, lo, 1100), (B, x0, y0, x1, y1) => { for (const l of v.c.main(B, x0, y0, x1, y1)) for (let i = 2; i < l.p.length; i += 2) { const [x, y, X, Y] = l.p.subarray(i - 2), n = Math.hypot(X - x, Y - y), m = Math.ceil(n / 25); if (n < .1) continue; const s = [x, y, (X - x) / n, (Y - y) / n, n]; for (let k = 0; k <= m; k++) { const q = K(x + (X - x) * k / m, y + (Y - y) * k / m); G.has(q) ? G.get(q).add(s) : G.set(q, new Set([s])); } } });
    const near = (x, y, dx, dy, far) => { let o = false; for (let a = -50; a <= 50; a += 50) for (let b = -50; b <= 50; b += 50) for (const [X, Y, ux, uy, n] of G.get(K(x + a, y + b)) || []) { const e = Math.max(0, Math.min(n, (x - X) * ux + (y - Y) * uy)); if (Math.hypot(X + ux * e - x, Y + uy * e - y) < far && (dx === null || Math.abs(ux * dx + uy * dy) > .97)) o = true; } return o; };
    const R = raw(v, la, lo, 300), J = new Set(R.filter(l => l.real && l.cl < 4).flatMap(l => [l.a, l.b])); for (const l of R) { if (!l.real) { assert.ok(l.path, name + ': an invented street among the real ones'); continue; } if (l.cl < 4) continue; for (let i = 2; i < l.p.length; i += 2) { const [x, y, X, Y] = l.p.slice(i - 2, i + 2), n = Math.hypot(X - x, Y - y); if (n < 20) continue; all++; if (near((x + X) / 2, (y + Y) / 2, (X - x) / n, (Y - y) / n, 3)) twice++; }
      for (const [k, i] of [[l.a, 0], [l.b, l.p.length - 2]]) if (J.has(k) && Math.hypot((l.B.lon0 + l.p[i] / (111195 * l.B.cl) - lo) * Math.cos(la / DEG), l.B.lat0 - l.p[i + 1] / 111195 - la) * 111195 < 900) { meet++; if (near(l.p[i], l.p[i + 1], null, 0, .5)) touch++; } }
  }
  assert.ok(all > 1000 && meet > 100, `${all} ${meet}`); assert.ok(twice < all * .005, `${twice} of ${all} pieces lie on a main road`); assert.ok(touch > meet * .97, `${touch} of ${meet} ends lie on their main road`); // some main roads there are tunnels
});
test('houses stand along the streets, never on them', async () => {
  const w = await towns(src, A, T, file); let n = 0, on = 0; for (const [name, [la, lo]] of Object.entries(TOWNS)) { const v = await view(w, at(la, lo, 14)), H = houses(v, around(la, lo, 300)), R = raw(v, la, lo).filter(l => l.real && !l.out && l.cl > 4 && l.hw > 0); assert.ok(H.length > 50 && R.length > 20, name);
    for (const h of H) { n++; const c = Math.cos(h.a), s = Math.sin(h.a), P = [-1, 0, 1, 1, 1, 0, -1, -1].map((a, k) => { const u = a * h.w / 2, t = [-1, -1, -1, 0, 1, 1, 1, 0][k] * h.d / 2; return [h.x + u * c - t * s, h.y + u * s + t * c]; }); if (R.some(l => !(l.bb[0] > h.x + 70 || l.bb[2] < h.x - 70 || l.bb[1] > h.y + 70 || l.bb[3] < h.y - 70) && P.some(([x, y]) => { for (let i = 2; i < l.p.length; i += 2) { const X = l.p[i] - l.p[i - 2], Y = l.p[i + 1] - l.p[i - 1], t = Math.max(0, Math.min(1, ((x - l.p[i - 2]) * X + (y - l.p[i - 1]) * Y) / (X * X + Y * Y || 1))); if (Math.hypot(l.p[i - 2] + X * t - x, l.p[i - 1] + Y * t - y) < l.hw - .05) return true; } return false; }))) on++; } }
  assert.equal(on, 0, `${on} of ${n} houses on a street`);
});
test('a missing or damaged cell: the invented streets, and the ground knows that something lacks', async () => quiet(async () => {
  const [la, lo] = TOWNS.Cologne, x = Math.floor((lo + 180) / CELL), y = Math.floor((90 - la) / CELL), cell = S.file(x, y), a = at(la, lo, 14), bx = around(la, lo, 200), plain = await view(await towns(src, A, T), a), L = lines(plain, bx), H = said(houses(plain, bx));
  let there = false; const gone = await towns(src, A, T, async n => n === cell && !there ? null : file(n)), v = await view(gone, a); assert.ok(v.C.lacks); assert.deepEqual(lines(v, bx), L); assert.deepEqual(said(houses(v, bx)), H);
  // when it comes after all, the page is told, and the real streets stand
  let told = 0; gone.city.net.came = () => told++; there = true; gone.city.net.bad.clear(); await gone.city.net.load(x, y); assert.equal(told, 1); const u = await view(gone, a); assert.ok(!u.C.lacks); assert.notDeepEqual(lines(u, bx), L);
  // bytes that cannot be unpacked: an error that names the cell, and from then on as if it were missing
  const torn = await towns(src, A, T, async n => { const b = await file(n); if (n === cell) b.fill(0xA5, b.length >> 3); return b; }); let e = null; for (let k = 0; k < 9; k++) try { const t = await view(torn, a); assert.ok(t.C.lacks); assert.deepEqual(lines(t, bx), L); e ||= 'none'; break; } catch (x) { if (!x.cell) throw x; e = x; } assert.equal(e?.cell, x + '_' + y);
}));
test('without the extra, and where it has no cell, nothing changes', async () => {
  assert.doesNotMatch(readFileSync(src + 'worker.js', 'utf8'), /^import[^\n]*net\.js/m); // the reader is not even fetched
  const a = await towns(src, A, T), b = await towns(src, A, T, file); for (const [la, lo] of [[48.87, 2.36], [-1.29, 36.82], [41.9, -87.7]]) for (const l of [12, 14]) { const q = at(la, lo, l), v = await view(a, q), w = await view(b, q), bx = around(la, lo, 400); assert.equal(v.C, null); assert.equal(w.C, null); assert.deepEqual(lines(w, bx), lines(v, bx)); assert.deepEqual(said(houses(w, bx)), said(houses(v, bx))); }
});
test('the view from afar has the overview of the same network', async () => {
  const w = await towns(src, A, T, file); for (const [name, [la, lo]] of Object.entries(TOWNS)) { const v = await view(w, at(la, lo, 14)), f = (await w(...at(la, lo, 12))).city; assert.ok(f.C && !f.C.lacks, name); let near = 0, far = 0; const H = 1500, [bx, by] = v.c.town.constructor.at(la, lo), B = v.c.town.block(bx, by), [x, y] = v.c.town.flat(B, la, lo), inside = (X, Y) => Math.abs(X - x) < H && Math.abs(Y - y) < H;
    for (const l of raw(v, la, lo, H)) if (l.real && l.cl > 5) for (let i = 2; i < l.p.length; i += 2) if (inside((l.p[i] + l.p[i - 2]) / 2, (l.p[i + 1] + l.p[i - 1]) / 2)) near += Math.hypot(l.p[i] - l.p[i - 2], l.p[i + 1] - l.p[i - 1]);
    for (let a = -H + 25; a < H; a += 50) for (let b = -H + 25; b < H; b += 50) { const V = f.C.under(B, x + a, y + b).far; far += V.much(V.spot(x + a, y + b)) * 2500; } assert.ok(near > 1000 && Math.abs(far / near - 1) < .25, `${name}: ${near.toFixed(0)} m of streets, ${far.toFixed(0)} m in the overview`); }
});
