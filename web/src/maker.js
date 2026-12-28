// Grows shapes beside the picture, so that it never waits for one: plants with their leaves and bark, and the things of a street. plants.js and props.js order them.
import { grow, leafImage, coverMips, barkImage } from './grow.js'; import { Shapes } from './props.js';
let S = null; const had = new Set(), first = k => !had.has(k) && !!had.add(k);
function plant({ id, d, n }) {
  const H = (d.height_m[0] + d.height_m[1]) / 2, m = grow({ ...d, barkScale: H / (d.bark?.tile_m || 1) }, 1), L = d.leaf, bark = d.bark?.pattern || 'smooth', o = { plant: id, H, m, leaf: null, bark, skin: first('b' + bark) ? barkImage(bark, n) : null };
  if (d.form !== 'tuft') { const b = Math.round(Math.log2(Math.max(.02, L.size_m / Math.max(.1, m.spray * H))) * 2) / 2; o.leaf = L.shape + b + (L.hang > .5 ? 'h' : ''); if (first(o.leaf)) o.mips = coverMips(new Uint8Array(leafImage({ ...L, size_m: 2 ** b, spray_m: 1 }, n).getContext('2d').getImageData(0, 0, n, n).data.buffer), n); }
  return o;
}
const held = (o, l = new Set()) => { if (ArrayBuffer.isView(o)) l.add(o.buffer); else if (o && typeof o === 'object') for (const k in o) held(o[k], l); return l; };
onmessage = ({ data: q }) => { if (q.tall) { S = new Shapes(q.tall); return; } if (q.renew) { S.renew(); return; } let r; try { r = q.d ? plant(q) : { ...S.make(q.id, q.tol), id: q.id, l: q.l, gen: q.gen }; } catch (e) { r = { error: `${q.id}: ${e.message}`, k: q.l + q.id }; } postMessage(r, [...held(r)]); };
postMessage({ up: 1 });
