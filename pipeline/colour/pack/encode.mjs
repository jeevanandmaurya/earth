// node encode.mjs DATA_FOLDER: work/layers.bin + .json -> out/facts.bin, then checks that the reader gives every number back
import fs from 'node:fs'; import { code, codeMask, needed, open } from '../../../web_reader/landcolor.js';
class Encoder {
  constructor() { this.write = true; this.out = []; this.low = 0; this.r = 0xffffffff; this.cache = 0; this.n = 1; this.model(); }
  model() { this.p = new Uint16Array(400).fill(32768); this.s = new Uint16Array(400).fill(32768); }
  bit(k, v) { const { p, s } = this, a = p[k], z = s[k], n = (this.r >>> 12) * (a + z >>> 5); if (!v) { this.r = n; p[k] = a + (65536 - a >> 4); s[k] = z + (65536 - z >> 7); } else { this.low += n; this.r -= n; p[k] = a - (a >> 4); s[k] = z - (z >> 7); } while (this.r < 16777216) { this.r = this.r << 8 >>> 0; this.shift(); } return v; }
  shift() { if (this.low < 0xff000000 || this.low > 0xffffffff) { const c = this.low > 0xffffffff ? 1 : 0; let t = this.cache; do { this.out.push(t + c & 255); t = 255; } while (--this.n); this.cache = Math.floor(this.low / 16777216) & 255; } this.n++; this.low = (this.low % 16777216) * 256; }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.out); }
}
const dir = process.argv[2], head = JSON.parse(fs.readFileSync(dir + '/work/layers.json')), raw = fs.readFileSync(dir + '/work/layers.bin'), R = head.rows, C = head.cols, parts = []; let at = 0, o = 0;
const mask = new Uint8Array(raw.subarray(raw.length - R * C)), add = e => { const b = e.end(); parts.push(b); const a = at; at += b.length; return a; };
{ const e = new Encoder(); codeMask(e, mask, R, C); head.mask = add(e); } const truth = [];
for (const l of head.layers) { const H = R * 2 / l.k, W = C * 2 / l.k, q = new Uint16Array(H * W); for (let i = 0; i < H * W; i++) q[i] = raw.readUInt16LE(o + i * 2); o += H * W * 2; const e = new Encoder(), need = needed(mask, l.k, R, C); code(e, q, need, H, W); l.at = add(e); console.log(l.name, at - l.at, 'estimate', l.est); delete l.est; truth.push([q, need]); }
const h = new TextEncoder().encode(JSON.stringify(head)), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, h.length, true); const all = Buffer.concat([n, h, ...parts]); const f = new URL('../../../out/facts.bin', import.meta.url); fs.writeFileSync(f, all);
let t = performance.now(); const L = open(all); t = performance.now() - t; let bad = 0; L.layers.forEach((l, i) => { const [q, need] = truth[i]; for (let j = 0; j < q.length; j++) if (need[j] && q[j] !== l.q[j]) bad++; }); for (let i = 0; i < mask.length; i++) if (mask[i] !== L.mask[i]) bad++; console.log('facts.bin', all.length, 'bytes, header', h.length, 'wrong numbers', bad, 'open ms', t.toFixed(0));
