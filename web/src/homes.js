// Draws the houses: keeps their records (form.js) in large textures, in pages of 480 texels, and draws all houses in sight with a few calls, one for each shape and texture.
// What is in sight and how fine it has to be is worked out by cells.js. Needs no vertices: the shader makes every corner from the number of the record and of the corner.
import { program, texture, buffer } from './gl.js'; import { sub, dot } from './math.js'; import { ICO, FACES } from './house.js'; import { LISTS, BOX, crownMesh, walls } from './form.js'; import { MESH, WHAT, Runs, count, seen, visible, more } from './cells.js'; import { fit } from './budget.js';
import { BLD_VS, BLD_FS, CAST_FS, CROWN_FS, KIND, PAGE, BANKW, PIECES } from './shaders/buildings.js';
const NAMES = Object.keys(LISTS), TEXELS = NAMES.map(k => LISTS[k] / 16), PER = TEXELS.map(t => PAGE / t), ACROSS = BANKW / PAGE, ROWS = 256, KITS = 4, RAG = [0, 1, 2].map(l => crownMesh(ICO, FACES, l)), quad = [0, 1, 2, 0, 2, 3], grid = [0, 1, 3, 4].flatMap(o => [o, o + 1, o + 4, o, o + 4, o + 3]);
/** kind in the shader, triangles of one record */
const HOW = [[KIND.box, BOX], [KIND.box, BOX.slice(0, 42)], [KIND.box, BOX.slice(0, 30)], [KIND.sheet, quad], [KIND.face, quad], [KIND.yard, grid], [KIND.strip, [...quad, ...quad.map(v => v + 4)]], ...RAG.map(m => [KIND.crown, [...m.i]])];
export class Homes {
  constructor(gl, solid, street) {
    this.gl = gl; this.street = street; this.solid = solid; this.leaf = program(gl, BLD_VS, BLD_FS, '#define LEAF\n'); this.cast = program(gl, BLD_VS, CAST_FS, '#define DEPTH\n'); this.crown = program(gl, BLD_VS, CROWN_FS, '#define DEPTH\n#define LEAF\n');
    this.banks = []; this.piece = texture(gl, { w: 4, h: PIECES, fmt: 'rgba32f', filter: 'nearest' }); this.table = new Float32Array(PIECES * 16); this.doors = new Float32Array(KITS * 12); this.runs = new Runs(); this.list = []; this.stats = { houses: 0, records: 0, bytes: 0, tris: 0, calls: 0, rough: 1, tiles: 0, instances: 0 };
    const I = []; this.shape = HOW.map(([kind, tri], q) => { const at = I.length; for (let r = 0; r < MESH[q].most; r++) for (const v of tri) I.push(r << 6 | v); return { kind, step: TEXELS[NAMES.indexOf(MESH[q].list)], ball: kind === KIND.crown ? RAG[q - 7].v : null, at: at * 2, n: I.length - at }; });
    this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); buffer(gl, new Uint16Array(I), gl.ELEMENT_ARRAY_BUFFER); gl.enableVertexAttribArray(0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null); this.main = gl.createBuffer(); this.other = gl.createBuffer(); this.place = (id, r, l) => { const p = id & 4095; return [id >> 12, (p % ACROSS) * PAGE + r * TEXELS[l] | (p / ACROSS | 0) << 16]; };
  }
  /** a page from the first texture that has one: the last ones empty themselves and are given back */
  page() { let i = this.banks.findIndex(b => b?.free.length); if (i < 0) { i = this.banks.findIndex(b => !b); if (i < 0) i = this.banks.length; this.banks[i] = { rec: texture(this.gl, { w: BANKW, h: ROWS, fmt: 'rgba32ui', filter: 'nearest' }), free: Array.from({ length: ROWS * ACROSS }, (_, k) => ROWS * ACROSS - 1 - k) }; this.stats.bytes += BANKW * ROWS * 16; } return i << 12 | this.banks[i].free.pop(); }
  add(n, build) {
    const gl = this.gl, m = build.small, B = m.basis; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); const pages = NAMES.map((k, l) => { const D = m[k], words = PAGE * 4, o = []; for (let a = 0; a < D.length; a += words) { const id = this.page(), p = id & 4095, len = Math.min(words, D.length - a); gl.bindTexture(gl.TEXTURE_2D, this.banks[id >> 12].rec.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, (p % ACROSS) * PAGE, p / ACROSS | 0, len / 4, 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, D, a); o.push(id); } return o; });
    const real = n.patch.real = { m: { tiles: m.tiles, at: m.at, unit: m.unit }, walls: walls(m), pages, E: [...B.subarray(0, 3)], N: [...B.subarray(3, 6)], up: [...B.subarray(6, 9)], kit: n.kit, houses: build.count }; this.stats.houses += real.houses; return real;
  }
  drop(real) { this.stats.houses -= real.houses; for (const id of real.pages.flat()) { const i = id >> 12, b = this.banks[i]; b.free.push(id & 4095); if (b.free.length === ROWS * ACROSS && this.banks.some((o, k) => o && k !== i)) { this.gl.deleteTexture(b.rec.tex); this.banks[i] = null; this.stats.bytes -= BANKW * ROWS * 16; } } }
  /** where every piece lies, seen from the camera. nodes: pieces of ground that may have houses */
  stand(nodes, C) {
    const L = this.list = [], T = this.table, kits = []; for (const n of nodes) { const h = n.patch?.real; if (!h || L.length === PIECES) continue; let k = kits.indexOf(h.kit); if (k < 0) { k = Math.min(kits.length, KITS - 1); if (kits.length < KITS) { this.doors.set(this.street.doors(h.kit), k * 12); kits.push(h.kit); } } h.b = sub(n.c, C); h.slot = L.length; h.r = n.r; const z = h.m.unit[2]; T.set([h.b[0] + h.up[0] * z, h.b[1] + h.up[1] * z, h.b[2] + h.up[2] * z, h.m.unit[0], ...h.up, h.m.unit[1], ...h.E, k, 0, 0, 0, 0], L.length * 16); L.push(h); }
    if (!L.length) return; const gl = this.gl; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.bindTexture(gl.TEXTURE_2D, this.piece.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, L.length, gl.RGBA, gl.FLOAT, T);
  }
  near(planes, room = 40) { return h => planes.every(p => dot(p, h.b) + (p[3] || 0) > -h.r - room); }
  /** what the camera sees. pix: metres a pixel at one metre; most: triangles it may cost. Everything is drawn a step more simply until it fits, the step depends on the view alone */
  look(planes, H, pix, most) {
    const ok = this.near(planes), L = this.list, V = seen(L.map(h => ok(h) ? h : { ...h, m: NONE }), planes, H), { rough } = fit(most, k => count(V, L, d => d * pix * .55 * k, WHAT.all)), R = this.runs; const all = R.lay(V, L, d => d * pix * .55 * rough, WHAT.all).take(L, PER, this.place), pre = R.lay(V.filter(v => v.d < 400), L, () => 0, WHAT.first).take(L, PER, this.place);
    const at = all.data.length, D = new Uint32Array(at + pre.data.length); D.set(all.data); D.set(pre.data, at); for (const d of pre.draws) d.off += at; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.main); gl.bufferData(gl.ARRAY_BUFFER, D, gl.DYNAMIC_DRAW); this.all = all; this.pre = pre; Object.assign(this.stats, { rough, tris: all.tris, records: all.records, tiles: V.length, instances: D.length / 2, calls: all.draws.length });
  }
  put(P, U, b, draws, leaf) {
    const gl = this.gl; let on = false; for (const d of draws) { const s = this.shape[d.mesh]; if (leaf !== undefined && leaf !== !!s.ball) continue; const V = { uRec: this.banks[d.bank].rec, uKind: s.kind, uStep: s.step, uBall: s.ball }; if (on) more(gl, P, V); else { P.use({ ...U, ...V, uPiece: this.piece, uFac: this.street.fac, uDoor: this.doors }); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, b); on = true; } gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 8, d.off * 4); gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, s.at, d.n); }
    if (on) gl.bindVertexArray(null); }
  /** lay down the depth of what stands near, before the ground is painted: the costly ground and wall shaders then run only where they are seen */
  first(U) { if (!this.pre?.draws.length) return; const gl = this.gl; gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2); this.put(this.cast, U, this.main, this.pre.draws); gl.colorMask(true, true, true, true); gl.disable(gl.POLYGON_OFFSET_FILL); }
  draw(U) { if (!this.all?.draws.length) return 0; this.put(this.solid, U, this.main, this.all.draws, false); this.put(this.leaf, U, this.main, this.all.draws, true); return this.all.tris; }
  /** into a shadow map. size: the smallest thing it can show */
  shade(U, planes, size) {
    const ok = this.near(planes), L = this.list, V = visible(L.map(h => ok(h) ? h : { ...h, m: NONE }), planes); if (!V.length) return 0; const gl = this.gl, s = () => size, a = this.runs.lay(V, L, s, WHAT.cast).take(L, PER, this.place), c = this.runs.lay(V, L, s, WHAT.crown).take(L, PER, this.place);
    for (const [q, P] of [[a, this.cast], [c, this.crown]]) if (q.draws.length) { gl.bindBuffer(gl.ARRAY_BUFFER, this.other); gl.bufferData(gl.ARRAY_BUFFER, q.data, gl.DYNAMIC_DRAW); this.put(P, U, this.other, q.draws); } return a.tris + c.tris;
  }
}
const NONE = { tiles: new Float32Array(0), at: {} };
