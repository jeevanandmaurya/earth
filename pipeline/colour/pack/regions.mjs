// node regions.mjs regions.u16 : puts the table of regional colours (pipeline/colour/regions.py) into web/assets/facts.bin, behind the other facts, or replaces the one that is there.
// 60 layers of 144 x 288: months 0 3 6 9, each with tree, shrub, grass, crop, bare ground, each red, green, blue; the logarithm of (colour here / colour by the rules) is (q - zero) x step
import fs from 'node:fs'; import { code } from '../../../web/src/landcolor.js';
class Encoder {
  constructor() { this.write = true; this.out = []; this.low = 0; this.r = 0xffffffff; this.cache = 0; this.n = 1; this.model(); }
  model() { this.p = new Uint16Array(400).fill(32768); this.s = new Uint16Array(400).fill(32768); }
  bit(k, v) { const { p, s } = this, a = p[k], z = s[k], n = (this.r >>> 12) * (a + z >>> 5); if (!v) { this.r = n; p[k] = a + (65536 - a >> 4); s[k] = z + (65536 - z >> 7); } else { this.low += n; this.r -= n; p[k] = a - (a >> 4); s[k] = z - (z >> 7); } while (this.r < 16777216) { this.r = this.r << 8 >>> 0; this.shift(); } return v; }
  shift() { if (this.low < 0xff000000 || this.low > 0xffffffff) { const c = this.low > 0xffffffff ? 1 : 0; let t = this.cache; do { this.out.push(t + c & 255); t = 255; } while (--this.n); this.cache = Math.floor(this.low / 16777216) & 255; } this.n++; this.low = (this.low % 16777216) * 256; }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.out); }
}
const F = new URL('../../../web/assets/facts.bin', import.meta.url), b = fs.readFileSync(F), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n)), size = head.regions ? head.regions.at[0] : b.length - 4 - n, parts = [b.subarray(4 + n, 4 + n + size)], raw = fs.readFileSync(process.argv[2]), H = 144, W = 288, need = new Uint8Array(H * W).fill(1), at = []; let end = size;
for (let l = 0; l < 60; l++) { const q = new Uint16Array(H * W); for (let i = 0; i < q.length; i++) q[i] = raw.readUInt16LE((l * H * W + i) * 2); const e = new Encoder(); code(e, q, need, H, W); const p = e.end(); at.push(end); end += p.length; parts.push(p); }
head.regions = { rows: H, cols: W, step: .04, zero: 40, at }; const h = Buffer.from(JSON.stringify(head)), k = Buffer.alloc(4); k.writeUInt32LE(h.length); fs.writeFileSync(F, Buffer.concat([k, h, ...parts])); console.log('regions', end - size, 'bytes, facts.bin', 4 + h.length + end);
