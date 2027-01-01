// The grown land in Node, as the app has it: const g = await grown(); g.land (land.js), g.live(tx, ty) shares in cells of 1.85 km, g.tile(tx, ty) all the ground close by asks for, g.causes(tx, ty)
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { Base, Tile, unpack } from '../../web/src/raster.js'; import { Land } from '../../web/src/land.js'; import { World } from '../../web/src/world.js'; import { gather } from '../../web/src/growth.js';
const A = new URL('../../web/assets/', import.meta.url), f = p => new Uint8Array(readFileSync(new URL(p, A)));
export const land = () => new Land(f('facts.bin'), f('rules.json'), f('cover.bin'), f('../src/fast/grow.wasm'), f('growth.bin'));
export async function grown(L = land()) {
  const base = new Base(new Uint8Array(gunzipSync(f('base.bin')))), W = await World.open(f('world.bin')), packs = new Map(), entry = (tx, ty) => { const k = (tx / 3 | 0) + '_' + (ty / 3 | 0); if (!packs.has(k)) { let p = []; try { p = unpack(f(`packs/${k}.bin`)); } catch { /* sea */ } packs.set(k, p); if (packs.size > 4) packs.delete(packs.keys().next().value); } return packs.get(k).find(e => e.tx === tx && e.ty === ty); };
  const causes = (tx, ty) => { const e = entry(tx, ty); return e ? gather(new Tile(tx, ty, e.wave, new Uint8Array(gunzipSync(e.rest)), base, e.fine), base, W) : null; }; return { land: L, causes, live: (tx, ty) => L.live(tx, ty, causes(tx, ty)), tile: (tx, ty) => L.tile(tx, ty, causes(tx, ty)) };
}
