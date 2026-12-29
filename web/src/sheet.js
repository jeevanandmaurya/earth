// A map of the whole world in little memory: cut into blocks of 8 x 8 cells, and a block whose cells are all alike (sea, one rock, no ice) is stored once for each value. Nothing is lost.
export class Sheet {
  /** a: the map, w x h cells. Its numbers are copied, a is free afterwards */
  constructor(a, w, h) {
    const nx = this.nx = w + 7 >> 3, ny = h + 7 >> 3, at = new Uint32Array(nx * ny), flat = new Map(), big = a.BYTES_PER_ELEMENT, step = 4 / big, per = 8 / step, wide = w * big % 4 ? null : new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2), ww = w / step; /* four bytes compared at once */ this.w = w; this.h = h; this.length = w * h; let n = 0;
    for (let y = 0, b = 0; y < ny; y++) for (let x = 0; x < nx; x++, b++) {
      const o = y * 8 * w + x * 8, v = a[o]; let same = x * 8 + 8 <= w && y * 8 + 8 <= h; if (same && wide) { const f = v & (big > 1 ? 0xffff : 0xff), t = (big > 1 ? f * 0x10001 : f * 0x1010101) >>> 0; for (let j = 0, p = o / step; same && j < 8; j++, p += ww) for (let i = 0; i < per; i++) if (wide[p + i] !== t) { same = false; break; } } else for (let j = 0, p = o; same && j < 8; j++, p += w) if (a[p] !== v || a[p + 1] !== v || a[p + 2] !== v || a[p + 3] !== v || a[p + 4] !== v || a[p + 5] !== v || a[p + 6] !== v || a[p + 7] !== v) same = false;
      if (same) { let k = flat.get(v); if (k === undefined) flat.set(v, k = n++); at[b] = k; } else at[b] = n++;
    }
    const d = this.d = new a.constructor(n * 64); let done = 0; for (let y = 0, b = 0; y < ny; y++) for (let x = 0; x < nx; x++, b++) { const q = at[b] = at[b] * 64; if (q < done) continue; /* a value that is there already */ done = q + 64; const r = Math.min(8, w - x * 8); for (let j = 0, p = y * 8 * w + x * 8; j < 8 && p < a.length; j++, p += w) for (let i = 0; i < r; i++) d[q + j * 8 + i] = a[p + i]; } this.at = at;
  }
  /** a sheet that came from another worker, as a working object again */
  static wake(o) { return Object.assign(Object.create(Sheet.prototype), o); }
  cell(x, y) { return this.d[this.at[(y >> 3) * this.nx + (x >> 3)] + ((y & 7) << 3 | x & 7)]; }
  /** cell i, counted row by row */
  get(i) { const y = i / this.w | 0; return this.cell(i - y * this.w, y); }
}
