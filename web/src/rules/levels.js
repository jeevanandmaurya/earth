// Levels: how high above the ground a road runs, so that two roads that only cross on the map do not lie in one another. One rule: a bridge clears
// what passes under it, and every road joined to it climbs to it no steeper than its class allows. Pure; lines are those of a map tile.
// Clearances: road 5.3 m is asked of new bridges in Britain (DMRB CD 127), 4.9 m (16 ft) on US interstates; 5.3 m is taken. Over an electrified
// railway 5.8 m above the rail head is usual. Steepest slopes of highway design standards: about 4-5 % motorways, 6 % main roads, 8 % and more streets.
export const CLEAR = { road: 5.3, rail: 5.8 }, DECK = 1.2, STEEP = .12;
export const grade = w => w >= 14 ? .05 : w >= 12 ? .06 : .08;       // steepest slope of a road w metres wide
const BOX = 250, END = .75;                                          // metres; metres within which two ends are one node

/** where the segment a-b of one line cuts c-d of another, as fractions of each; null if not inside both */
function cut(ax, ay, bx, by, cx, cy, dx, dy) {
  const ex = bx - ax, ey = by - ay, fx = dx - cx, fy = dy - cy, D = ex * fy - ey * fx; if (Math.abs(D) < 1e-18) return null;
  const t = ((cx - ax) * fy - (cy - ay) * fx) / D, u = ((cx - ax) * ey - (cy - ay) * ex) / D; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

/** lines: { p: [x0, y0, x1, y1, ...], w, rail, bridge, tunnel }; scale(y) -> metres for one unit of x and of y there.
 *  Returns Map line -> { a, b: height at its first and last point, L: its length in metres, g, needs: [[s, height, half flat]], pa, pb: tied to the ground at that end } */
export function lifts(lines, scale) {
  const out = new Map(), bridges = lines.filter(r => r.bridge && !r.tunnel && !r.rail && r.p.length >= 4); if (!bridges.length) return out;
  // the bridges sorted into squares of 250 m, then every other road looked up against them
  const [KX, KY] = scale(bridges[0].p[1]), dx = BOX / KX, dy = BOX / KY, boxes = new Map(), key = (i, j) => i * 100003 + j;
  const each = (p, i, f) => { const x0 = Math.floor(Math.min(p[i], p[i + 2]) / dx), x1 = Math.floor(Math.max(p[i], p[i + 2]) / dx), y0 = Math.floor(Math.min(p[i + 1], p[i + 3]) / dy), y1 = Math.floor(Math.max(p[i + 1], p[i + 3]) / dy); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) f(key(x, y)); };
  const some = new Uint8Array(65536) /* most roads pass no bridge: one look at this tells */; for (const r of bridges) for (let i = 0; i + 3 < r.p.length; i += 2) each(r.p, i, k => { some[k & 65535] = 1; const a = boxes.get(k); a ? a.push([r, i]) : boxes.set(k, [[r, i]]); });
  const measure = r => { const [kx, ky] = scale(r.p[1]), D = [0]; for (let i = 2; i < r.p.length; i += 2) D.push(D[D.length - 1] + Math.hypot((r.p[i] - r.p[i - 2]) * kx, (r.p[i + 1] - r.p[i - 1]) * ky)); return D; };
  const M = new Map(), of = r => { let v = M.get(r); if (!v) { const D = measure(r); M.set(r, v = { D, a: 0, b: 0, L: D[D.length - 1], g: grade(r.w), needs: [], pa: false, pb: false }); } return v; };
  const node = new Map(), next = new Int32Array(lines.length * 2), last = new Int32Array(lines.length * 2), name = (r, i) => Math.round(r.p[i] * KX / END) * 33554432 + Math.round(r.p[i + 1] * KY / END) /* one scale for all, or shared ends would get two names */;
  // the ends of roads at one place, one after another: 2 * its number for the start of a road, 1 more for its end; next: the one after it, last: of the first one the last
  for (let q = 0; q < lines.length; q++) { const r = lines[q]; if (!r.tunnel && !r.rail && r.p.length >= 4) for (let z = 0; z < 2; z++) { const e = q * 2 + z, k = name(r, z ? r.p.length - 2 : 0), a = node.get(k); next[e] = -1; last[e] = e; if (a === undefined) node.set(k, e); else { next[last[a]] = e; last[a] = e; } } }
  const under = new Set(), over = new Set();
  for (const q of lines) if (!q.tunnel && !q.bridge) for (let j = 0; j + 3 < q.p.length; j += 2) each(q.p, j, k => {
    if (some[k & 65535]) for (const [r, i] of boxes.get(k) || []) {
      const c = cut(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], q.p[j], q.p[j + 1], q.p[j + 2], q.p[j + 3]); if (!c) continue;
      const v = of(r), s = v.D[i / 2] + (v.D[i / 2 + 1] - v.D[i / 2]) * c[0], qv = of(q), sq = qv.D[j / 2] + (qv.D[j / 2 + 1] - qv.D[j / 2]) * c[1];
      if ((s < END || s > v.L - END) && (sq < END || sq > qv.L - END)) continue; // they only meet at their ends
      if (v.needs.some(n => Math.abs(n[0] - s) < 1)) continue; under.add(q); over.add(r);
      const [kx, ky] = scale(r.p[1]), ex = (r.p[i + 2] - r.p[i]) * kx, ey = (r.p[i + 3] - r.p[i + 1]) * ky, fx = (q.p[j + 2] - q.p[j]) * kx, fy = (q.p[j + 3] - q.p[j + 1]) * ky, sin = Math.max(.35, Math.abs(ex * fy - ey * fx) / (Math.hypot(ex, ey) * Math.hypot(fx, fy) || 1));
      v.needs.push([s, (q.rail ? CLEAR.rail : CLEAR.road) + DECK, ((q.w || 8) / 2 + 2) / sin]);
    }
  });
  // what passes under stays on the ground, and so do the places where it meets other roads
  const tied = new Set(); for (const q of under) if (!over.has(q) && !q.rail) for (const i of [0, q.p.length - 2]) tied.add(name(q, i));
  // heights at the nodes: highest first, down every road that leads away
  const h = new Map(), todo = [], raise = (k, z) => { if (z > .05 && !tied.has(k) && z > (h.get(k) || 0) + .01) { h.set(k, z); todo.push(k); } };
  for (const r of over) { const v = of(r); for (const [s, z, flat] of v.needs) { raise(name(r, 0), z - v.g * Math.max(0, s - flat)); raise(name(r, r.p.length - 2), z - v.g * Math.max(0, v.L - s - flat)); } }
  while (todo.length) {
    let m = 0; for (let i = 1; i < todo.length; i++) if (h.get(todo[i]) > h.get(todo[m])) m = i; const k = todo[m]; todo[m] = todo[todo.length - 1]; todo.pop();
    for (let e = node.get(k) ?? -1; e >= 0; e = next[e]) { const r = lines[e >> 1], i = e & 1; if (under.has(r) && !over.has(r)) continue; const v = of(r); if (i) v.b = h.get(k); else v.a = h.get(k); raise(name(r, i ? 0 : r.p.length - 2), h.get(k) - v.g * v.L); }
  }
  for (const [r, v] of M) { if (r.rail || under.has(r) && !over.has(r)) continue; const down = k => { if (tied.has(k)) return true; for (let e = node.get(k) ?? -1; e >= 0; e = next[e]) { const o = lines[e >> 1]; if (o !== r && (!under.has(o) || over.has(o))) return false; } return true; } /* no road goes on from here */; v.pa = down(name(r, 0)); v.pb = down(name(r, r.p.length - 2)); if (v.a || v.b || v.needs.length) out.set(r, v); }
  return out;
}
/** height above the ground at s metres along a lifted line */
export function liftAt(v, s) {
  let z = Math.max(0, v.a - v.g * s, v.b - v.g * (v.L - s)); for (const [at, top, flat] of v.needs) z = Math.max(z, top - v.g * Math.max(0, Math.abs(s - at) - flat));
  if (!v.pa && !v.pb) return z; let must = 0; for (const [at, top, flat] of v.needs) must = Math.max(must, top - STEEP * Math.max(0, Math.abs(s - at) - flat)); // what passes below counts before the way down
  if (v.pa) z = Math.min(z, Math.max(must, STEEP * Math.max(0, s))); if (v.pb) z = Math.min(z, Math.max(must, STEEP * Math.max(0, v.L - s))); return z;
}
