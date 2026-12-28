// Many small meshes in one pair of buffers, and the things made of them in one table, so that a whole street is drawn with a few calls: each call costs the page and the browser's
// graphics process time, however small the mesh is. props.js decides what is seen.
import { texture } from './gl.js';
const VERT = 28, WIDE = 2048, BATCH = 512; // bytes of a corner; texels in a row of the tables; draws in one call
/** first gap that is long enough in a list of [from, length] */
const cut = (gaps, n) => { const i = gaps.findIndex(g => g[1] >= n); if (i < 0) return -1; const g = gaps[i], at = g[0]; g[0] += n; if (!(g[1] -= n)) gaps.splice(i, 1); return at; };
const mend = (gaps, at, n) => { let i = gaps.findIndex(g => g[0] > at); if (i < 0) i = gaps.length; gaps.splice(i, 0, [at, n]); for (const k of [i, i - 1]) { const a = gaps[k], b = gaps[k + 1]; if (a && b && a[0] + a[1] === b[0]) { a[1] += b[1]; gaps.splice(k + 1, 1); } } };
export class Pool {
  constructor(gl) { this.gl = gl; this.V = { size: 0, gaps: [], b: null, unit: VERT, kind: gl.ARRAY_BUFFER }; this.I = { size: 0, gaps: [], b: null, unit: 4, kind: gl.ELEMENT_ARRAY_BUFFER }; this.va = gl.createVertexArray(); this.room(this.V, 120000); this.room(this.I, 400000); this.sheets = [null, null]; this.now = 0; this.at = new Uint32Array(BATCH); this.n = new Int32Array(BATCH); this.from = new Int32Array(BATCH); this.many = new Int32Array(BATCH); }
  /** a larger buffer, with all that was in the old one */
  room(S, more) {
    const gl = this.gl, was = S.size, b = gl.createBuffer(); S.size = was + Math.max(more, was >> 1); gl.bindVertexArray(null); gl.bindBuffer(S.kind, b); gl.bufferData(S.kind, S.size * S.unit, gl.STATIC_DRAW); if (S.b) { gl.bindBuffer(gl.COPY_READ_BUFFER, S.b); gl.copyBufferSubData(gl.COPY_READ_BUFFER, S.kind, 0, 0, was * S.unit); gl.deleteBuffer(S.b); } S.b = b; mend(S.gaps, was, S.size - was); if (!this.I.b) return;
    gl.bindVertexArray(this.va); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.I.b); gl.bindBuffer(gl.ARRAY_BUFFER, this.V.b); [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 2, gl.FLOAT, false, 20]].forEach(([l, n, t, z, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, z, VERT, o); }); gl.bindVertexArray(null);
  }
  put(S, d, n) { let at = cut(S.gaps, n); if (at < 0) { this.room(S, n); at = cut(S.gaps, n); } const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(S.kind, S.b); gl.bufferSubData(S.kind, at * S.unit, typeof d === 'function' ? d(at) : d); return at; }
  add({ v, i }) { const vn = v.length / 7, vo = this.put(this.V, v, vn), I = Uint32Array.from(i, k => k + vo); return { vo, vn, at: this.put(this.I, I, I.length), n: I.length }; }
  drop(m) { mend(this.V.gaps, m.vo, m.vn); mend(this.I.gaps, m.at, m.n); }
  // ---- the table: 8 numbers for each thing, two texels. A new one is filled bit by bit while the old one is drawn from
  /** begins a table for n things; lay() writes rows of it, turn() makes it the one that is drawn from */
  begin(n) { const k = this.now ^ 1, h = Math.max(1, Math.ceil(n * 2 / WIDE)), s = this.sheets[k]; if (s && s.h >= h) return; if (s) this.gl.deleteTexture(s.tex); this.sheets[k] = texture(this.gl, { w: WIDE, h: h + (h >> 1), fmt: 'rgba32f', filter: 'nearest' }); }
  lay(row, F, n) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.sheets[this.now ^ 1].tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, WIDE, n, gl.RGBA, gl.FLOAT, F); }
  turn() { this.now ^= 1; }
  /** a thing is gone: its size becomes nothing */
  wipe(i) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.sheets[this.now].tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, i * 2 % WIDE + 1, i * 2 / WIDE | 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); }
  /** which things a view shows, in the order of its draws: numbers of the table. v: the view, keeps the texture */
  picks(v, L, n) { const gl = this.gl, h = Math.ceil(n / WIDE); if (!v.t || v.t.h < h) { if (v.t) gl.deleteTexture(v.t.tex); v.t = texture(gl, { w: WIDE, h: h + 4, fmt: 'r32ui', filter: 'nearest' }); } if (!h) return; gl.bindTexture(gl.TEXTURE_2D, v.t.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, h, gl.RED_INTEGER, gl.UNSIGNED_INT, L.subarray(0, h * WIDE)); }
  /** draws a list of [mesh, first pick, how many, nearest metres] with the program in use; tell(numbers) hands the program where each draw begins */
  draw(list, tell, each) {
    const gl = this.gl, X = gl.multi, { at, n, from, many } = this; gl.bindVertexArray(this.va);
    for (let o = 0; o < list.length; o += BATCH) { const k = Math.min(BATCH, list.length - o); for (let i = 0; i < k; i++) { const [m, a, c, near] = list[o + i]; at[i] = a | Math.round(near * 20) << 24; n[i] = m.n; from[i] = m.at * 4; many[i] = c; } tell(at); if (X) X.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, n, 0, gl.UNSIGNED_INT, from, 0, many, 0, k); else for (let i = 0; i < k; i++) { each(i); gl.drawElementsInstanced(gl.TRIANGLES, n[i], gl.UNSIGNED_INT, from[i], many[i]); } }
    gl.bindVertexArray(null);
  }
}
