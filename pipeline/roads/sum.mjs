import { decode, finish } from '../../web/src/roads.js';
/** checksum (FNV-1a) of a cell as unpacked (whole numbers) and as finished (1/16 unit, with carriageways, bridges and tunnels) */
export async function sum(R, cx, cy) {
  const ix = await R.index(), f = (await R.file(cx / 12 | 0, cy / 12 | 0))[(cy % 12) * 12 + cx % 12]; if (!f) return 0; const [W, H] = ix.size[cy], c = decode(f.main, ix.start, W, H); let h = 0x811C9DC5; const add = v => { for (let i = 0; i < 4; i++) { h = Math.imul(h ^ (v >>> i * 8 & 255), 0x01000193); } };
  for (const l of c.lines) { add(l.a); add(l.b); add(l.cl); add(l.ref); add(l.gap); l.p.forEach(add); } for (const l of finish(c, W, H, 90 - cy * 1.875, f)) { add(l.i); add(l.twin); add(l.bridge ? 1 : l.tunnel ? 2 : 0); l.p.forEach(v => add(Math.round(v * 16))); } return h >>> 0;
}
