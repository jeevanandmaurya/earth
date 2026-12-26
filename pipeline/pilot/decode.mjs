// PILOT. node decode.mjs out/1_25_4 : regenerates every cell, times it, writes <name>.lines (for check.py)
import { readFileSync, writeFileSync } from 'node:fs'; import { cell } from './roads.mjs';
for (const name of process.argv.slice(2)) {
  const H = JSON.parse(readFileSync(name + '.json')), b = readFileSync(name + '.bin'), start = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 32768)), T = [], out = []; let km = 0, big = 0;
  for (let turn = 0; turn < 6; turn++) { let o = 32768; H.cells.forEach((c, i) => { const src = new Uint8Array(b.subarray(o, o + c.n)); o += c.n; if (!c.n) return; const t = performance.now(), r = cell(src, start, c.W, c.H, H.mode), d = performance.now() - t; (T[i] ||= []).push(d); if (!turn) { out.push({ i, x: r.x, y: r.y, lines: r.lines.map(l => [l.a, l.b, l.cl, l.ref, l.gap, l.p]) }); km += c.kept; big = Math.max(big, c.n); } }); }
  writeFileSync(name + '.lines', JSON.stringify(out)); const best = T.map(t => Math.min(...t)).filter(Boolean), firstrun = T.map(t => t[0]).filter(Boolean); console.log(JSON.stringify({ name, cells: best.length, ms_all: +best.reduce((a, c) => a + c, 0).toFixed(1), ms_slowest: +Math.max(...best).toFixed(1), ms_slowest_first_run: +Math.max(...firstrun).toFixed(1), us_per_km: +(best.reduce((a, c) => a + c, 0) * 1000 / km).toFixed(1), biggest_cell_bytes: big }));
}
