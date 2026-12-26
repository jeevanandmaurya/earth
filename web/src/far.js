// Draws the thin version of every thing that is too far away for its own shape (thin.js), all of them in one call: the records lie in one large texture, in pages
// of 128, and the shader fetches them. A piece of ground brings its records with it and they are shown exactly while that piece is shown.
import { buffer, program, texture } from './gl.js'; import { sub, dot, clamp } from './math.js'; import { FAR_VS, FAR_FS, PAGE, CORNERS, FACES, FACE } from './shaders/far.js'; import { RECORD } from './thin.js'; import { leafState } from './flora.js';
const ROW = 4 /* pages side by side in the texture */, PIECES = 1024, LINE = 8 /* texels a piece */, NONE = [0, 0, 0], FADE = 400 /* ms in which a piece gives way to its four parts, or they to it: thing by thing, so the town stays as dense as it was */;
/** share of the homes with a lamp on, by hour of the sun */
const LAMPS = [.22, .14, .10, .08, .10, .20, .42, .40, .28, .22, .2, .2, .2, .2, .2, .24, .36, .55, .70, .76, .76, .70, .56, .38];
export class Far {
  /** rows: height of the texture (4 pages a row, 8 kB); most: records drawn at once, the fixed budget */
  constructor(gl, P, planet, { rows = 1536, most = 260000, reach = 1.6 } = {}) {
    this.gl = gl; this.P = P; this.planet = planet; this.most = most; this.reach = reach; this.free = Array.from({ length: rows * ROW }, (_, i) => rows * ROW - 1 - i); this.rec = texture(gl, { w: ROW * PAGE, h: rows, fmt: 'rgba32ui', filter: 'nearest' }); this.piece = texture(gl, { w: LINE, h: PIECES, fmt: 'rgba32f', filter: 'nearest' });
    const I = new Uint16Array(PAGE * FACES * 3); for (let r = 0, o = 0; r < PAGE; r++) for (const c of FACE) I[o++] = r * CORNERS + c; this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); buffer(gl, I, gl.ELEMENT_ARRAY_BUFFER); this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 8, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null);
    this.table = new Float32Array(PIECES * LINE * 4); this.pages = new Uint16Array(4 * 4096); this.n = 0; this.shown = new Map(); this.left = []; this.today = {}; this.stats = { pieces: 0, pages: 0, records: 0, keep: 1, full: 0 }; planet.far = this;
  }
  add(n, r) {
    this.drop(n); const gl = this.gl, k = r.data.length / RECORD, m = Math.ceil(k / PAGE); if (m > this.free.length) { this.stats.full++; return; } const pages = []; gl.bindTexture(gl.TEXTURE_2D, this.rec.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (let i = 0; i < m; i++) { const p = this.free.pop(), c = Math.min(PAGE, k - i * PAGE); pages.push(p); gl.texSubImage2D(gl.TEXTURE_2D, 0, (p % ROW) * PAGE, p / ROW | 0, c, 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, r.data, i * PAGE * RECORD); } n.thin = { pages, n: k, basis: r.basis, grid: r.grid, box: r.box };
  }
  drop(n) { if (n?.thin) { this.free.push(...n.thin.pages); n.thin = null; } }
  /** what the time of the year and of the day does to leaves and windows. G: growth (data), T: running monthly mean at the camera, rising: does the year grow warmer? */
  mood(G, { rising, lat, lon, day, hour }) {
    const c = G.cold_deciduous, h = ((hour + lon / 15) % 24 + 24) % 24, i = Math.floor(h), s = id => { const q = leafState(G, id, { T: 20, rising, lat, day }); return [q.turn, q.fresh * .8, q.bare]; };
    this.today = { uCold: rising ? [c.flush_c[1], c.flush_c[1] + 5, c.flush_c[0], c.flush_c[1]] : [c.turn_c[1], c.turn_c[0], c.fall_c[1], c.fall_c[0]], uRise: rising ? 1 : 0, uDry: s('dry_deciduous'), uBrief: s('brief_dry_deciduous'), uLampOn: LAMPS[i] + (LAMPS[(i + 1) % 24] - LAMPS[i]) * (h - i), uThrough: G.optics.through_tint, uThroughK: G.optics.through_broad, uGloss: .12 };
  }
  /** what this view shows: every piece on the planet's list. A piece that has none of its own yet, because its houses are still being sorted, or because it is one of the small ones with streets, borrows a part of the piece above it.
   *  near: houses and trees are drawn in their own shape in this view */
  gather(C, near = true) {
    const T = this.table, now = performance.now(), F = this.planet.frame, L = []; let want = 0;
    const lend = (n, l, w) => { let a = n; while (a && a.l > l) a = a.up; if (!a?.thin) return; const k = 1 / (1 << n.l - l), s = 64 * k, W = [(n.x - a.x / k) * s, (n.y - a.y / k) * s, k]; if (w) { W[0] += w[0] * k; W[1] += w[1] * k; W[2] *= w[2]; } a.used = F; L.push([a, W, n, w]); want += a.thin.n * W[2] * W[2]; };
    for (const [n, d, v, w] of this.planet.list) { if (v !== 2) continue; if (n.l > 14) { lend(n, 14, w); if (!near) lend(n, 13, w); continue; } if (n.thin) { L.push([n, w || null, n, w]); want += n.thin.n * (w ? w[2] * w[2] : 1); } if (n.l === 14 && (!near || n.patch?.wait && !n.patch.real)) lend(n, 13, w); }
    // what is new here and what it takes the place of
    const next = new Map(), fresh = [], { shown } = this; for (const e of L) { const [a, , n, w] = e, k = a.l + ',' + a.x + ',' + a.y + ',' + n.f + ',' + n.l + ',' + n.x + ',' + n.y + (w ? ',' + w : ''); let s = shown.get(k); if (!s || s.t !== a.thin) { const q = 1 / (1 << n.l); s = { a, t: a.thin, W: e[1], f: n.f, x: (n.x + (w ? w[0] / 64 : 0)) * q, y: (n.y + (w ? w[1] / 64 : 0)) * q, s: q * (w ? w[2] : 1), since: 0 }; fresh.push(s); } next.set(k, s); e.s = s; }
    this.left = this.left.filter(g => now - g.since < FADE && g.t === g.a.thin); if (fresh.length) for (const [k, g] of shown) { if (next.has(k) || g.t !== g.a.thin) continue; let any = false; for (const s of fresh) if (s.a !== g.a && s.f === g.f && s.x < g.x + g.s * .999 && g.x < s.x + s.s * .999 && s.y < g.y + g.s * .999 && g.y < s.y + s.s * .999) { s.since = now; any = true; } if (any) this.left.push({ ...g, since: now }); }
    this.shown = next; for (const g of this.left) { g.a.used = F; const e = [g.a, g.W]; e.s = g; e.go = true; L.push(e); }
    const keep = this.stats.keep = Math.min(1, this.most / Math.max(1, want)), wide = Math.min(1.7, 1 / Math.sqrt(keep)); let k = 0, q = 0, sum = 0; if (L.length > PIECES) L.length = PIECES;
    for (const e of L) { const [n, w] = e, age = e.s.since ? clamp((now - e.s.since) / FADE, .001, 1) : 1, t = n.thin, m = Math.ceil(t.n * keep), b = sub(n.c, C), o = k * LINE * 4, B = t.basis, X = t.box; T.set([b[0], b[1], b[2], X[0], B[0], B[1], B[2], X[1], B[3], B[4], B[5], X[2], B[6], B[7], B[8], w || e.s.since ? 1 : clamp((now - n.born) / 350, 0, 1), t.grid[0], t.grid[1], t.grid[2], t.grid[3], t.grid[4], t.grid[5], wide, e.go ? -age : age, w ? w[0] : 0, w ? w[1] : 0, w ? w[2] * 64 : 64, w ? 1 : 0], o);
      for (let i = 0; i * PAGE < m; i++) { if (q * 4 === this.pages.length) { const a = this.pages; this.pages = new Uint16Array(a.length * 2); this.pages.set(a); } const g = q++ * 4; this.pages[g] = t.pages[i]; this.pages[g + 1] = k; this.pages[g + 2] = Math.min(PAGE, m - i * PAGE); } sum += m; k++; }
    const gl = this.gl; this.n = q; this.stats.pieces = k; this.stats.pages = q; this.stats.records = sum; if (!q) return; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.bindTexture(gl.TEXTURE_2D, this.piece.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LINE, k, gl.RGBA, gl.FLOAT, T); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.pages.subarray(0, q * 4), gl.DYNAMIC_DRAW);
  }
  /** eye: the sun, when a shadow map is drawn; least: metres, lower things throw no shadow there */
  draw(U, up, eye = null, least = 0) { if (!this.n) return 0; const gl = this.gl, P = eye ? this.cast ||= program(gl, FAR_VS, FAR_FS, '#define DEPTH\n') : this.P; if (!P.ready()) return 0; gl.disable(gl.CULL_FACE); P.use({ ...U, ...this.today, uRec: this.rec, uPiece: this.piece, uReach: this.reach, uUp: up, uEye: eye || NONE, uLeast: least }); gl.bindVertexArray(this.va); gl.drawElementsInstanced(gl.TRIANGLES, PAGE * FACES * 3, gl.UNSIGNED_SHORT, 0, this.n); gl.bindVertexArray(null); return this.stats.records * 6; }
}
