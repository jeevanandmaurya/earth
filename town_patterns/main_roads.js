// The real main roads of branch `real-map` (web/src/roads.js, web/assets/roads) as grow.js wants them: per block of 1.40625 degrees, in block metres.
import { Roads, decode, finish, SIZE } from '../web/src/roads.js'; import { BLOCK, M } from '../web/src/townplan.js';
/** get(name) -> bytes of a file in web/assets/roads. await load(bx, by) before the block is grown; then roads(bx, by) */
export class MainRoads {
  constructor(get) { this.R = new Roads(get); this.cells = new Map(); this.blocks = new Map(); }
  async cell(cx, cy) { const k = cy * 192 + cx; if (this.cells.has(k)) return this.cells.get(k); const ix = await this.R.index(), fx = cx / 12 | 0, fy = cy / 12 | 0; let o = []; if (ix.have[fy * 16 + fx]) { const f = (await this.R.file(fx, fy))[(cy % 12) * 12 + cx % 12], [W, H] = ix.size[cy]; if (f) o = finish(decode(f.main, ix.start, W, H), W, H, 90 - cy * SIZE, f).filter(l => !l.tunnel).map(l => { const p = new Float64Array(l.p.length); for (let i = 0; i < p.length; i += 2) { p[i] = (cx + l.p[i] / W) * SIZE - 180; p[i + 1] = 90 - (cy + 1 - l.p[i + 1] / H) * SIZE; } return { cl: l.cl, p }; }); } this.cells.set(k, o); if (this.cells.size > 24) this.cells.delete(this.cells.keys().next().value); return o; }
  async load(bx, by) {
    const k = by * 256 + bx; if (this.blocks.has(k)) return; const lon = bx * BLOCK - 180, lat = 90 - by * BLOCK, cl = Math.cos((lat - BLOCK / 2) * Math.PI / 180), W = BLOCK * M * cl, H = BLOCK * M, out = [];
    for (let cy = Math.floor((90 - lat) / SIZE); cy <= Math.min(95, Math.floor((90 - lat + BLOCK) / SIZE)); cy++) for (let cx = Math.floor((lon + 180) / SIZE); cx <= Math.floor((lon + 180 + BLOCK) / SIZE); cx++) for (const l of await this.cell((cx + 192) % 192, cy)) { const p = new Float64Array(l.p.length); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { const x = p[i] = (l.p[i] - lon) * M * cl, y = p[i + 1] = (lat - l.p[i + 1]) * M; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } if (c > -500 && a < W + 500 && d > -500 && b < H + 500) out.push({ cl: l.cl, p }); }
    this.blocks.set(k, out); if (this.blocks.size > 6) this.blocks.delete(this.blocks.keys().next().value);
  }
  roads(bx, by) { return this.blocks.get(by * 256 + bx) || []; }
}
