import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { Roads, decode, finish, loose } from '../web/src/roads.js'; import { sum } from '../pipeline/roads/sum.mjs';
// tests/roads.json holds random points of the real map, taken from the raw data by pipeline/roads/test_data.py, not from the packed files
const J = JSON.parse(readFileSync(new URL('roads.json', import.meta.url))), R = new Roads(async n => new Uint8Array(readFileSync(new URL('../web/assets/roads/' + n, import.meta.url)))), ix = await R.index(), S = 1.875, M = 111195.0797343687;
const raw = async (cx, cy) => (await R.file(cx / 12 | 0, cy / 12 | 0))[(cy % 12) * 12 + cx % 12];
test('roads unpack to the same numbers everywhere', async () => { const bad = []; for (const c of J.cells) if (await sum(R, ...c.c) !== c.sum) bad.push(c.c); assert.deepEqual(bad, []); });
test('no real road is further than 50.5 m from ours, with the right class and number', async t => {
  let worst = 0, n = 0, cls = 0, num = 0, has = 0; const all = [];
  for (const { c: [cx, cy], p } of J.cells) {
    const f = await raw(cx, cy); assert.ok(f, `no roads in ${cx} ${cy}`); const [W, H] = ix.size[cy], L = finish(decode(f.main, ix.start, W, H), W, H, 90 - cy * S, f), k = Math.cos((90 - (cy + .5) * S) * Math.PI / 180), ux = S * M * k / W, uy = S * M / H;
    for (const [lon, lat, cl, ref] of p) { const x = ((lon + 180) / S - cx) * W * ux, y = ((lat - 90) / S + cy + 1) * H * uy; let best = 1e9, okc = false, okr = false; for (const l of L) { let d = 1e9; for (let i = 2; i < l.p.length; i += 2) { const ax = l.p[i - 2] * ux, ay = l.p[i - 1] * uy, ex = l.p[i] * ux - ax, ey = l.p[i + 1] * uy - ay, s = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(x - ax - ex * s, y - ay - ey * s)); } best = Math.min(best, d); if (d < 51) { okc ||= l.cl === cl; okr ||= !!l.ref && f.refs[l.ref - 1] === ref; } } all.push(best); worst = Math.max(worst, best); n++; cls += okc; if (ref) { has++; num += okr; } }
  }
  all.sort((a, b) => a - b); t.diagnostic(`${n} points: middle ${all[n >> 1].toFixed(1)} m, worst ${worst.toFixed(1)} m; class ${(cls / n).toFixed(4)}, number ${(num / has).toFixed(4)}`); assert.ok(worst <= 50.5, worst + ' m'); assert.ok(all[n >> 1] <= 15); assert.ok(cls / n >= .998); assert.ok(num / has >= .985);
});
test('roads meet at the borders of cells', async t => {
  let ends = 0, met = 0; const on = async (cx, cy, e) => { const f = await raw((cx + 192) % 192, cy); if (!f) return []; const [W, H] = ix.size[cy], c = decode(f.main, ix.start, W, H), v = []; finish(c, W, H, 90 - cy * S, f); for (const l of c.lines) for (const o of [0, l.p.length - 2]) { const x = l.p[o], y = l.p[o + 1]; if (e === 1 ? x === W : e === 0 ? x === 0 : e === 2 ? y === 0 : y === H) v.push(e < 2 ? y / H : x / W); } return v; };
  for (const { c: [cx, cy] } of J.cells.slice(0, 40)) for (const [e, dx, dy, o] of [[1, 1, 0, 0], [2, 0, 1, 3]]) { const a = await on(cx, cy, e), b = await on(cx + dx, cy + dy, o); for (const v of a) { ends++; if (b.some(w => Math.abs(w - v) * S * M < 95)) met++; } }
  t.diagnostic(`${met} of ${ends} ends have a partner`); assert.ok(met / ends >= .995);
});
test('a cell unpacks fast', async t => { const T = []; for (const { c: [cx, cy] } of J.cells) { const f = await raw(cx, cy), [W, H] = ix.size[cy]; let b = 1e9; for (let k = 0; k < 3; k++) { const t = performance.now(); finish(decode(f.main, ix.start, W, H), W, H, 90 - cy * S, f); b = Math.min(b, performance.now() - t); } T.push(b); } T.sort((a, b) => a - b); t.diagnostic(`typical ${T[60].toFixed(1)} ms, slowest ${T.at(-1).toFixed(1)} ms`); assert.ok(T[60] < 50); assert.ok(T.at(-1) < 300); });
