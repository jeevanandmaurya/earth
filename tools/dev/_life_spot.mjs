import { piece } from './town-piece.mjs'; import { toGeo } from '../../web/src/math.js';
const S = { delhi: [28.6560, 77.2300], lagos: [6.5095, 3.3711], tokyo: [35.6938, 139.7034], cairo: [30.0505, 31.2475], hanoi: [21.0340, 105.8500], mexico: [19.4330, -99.1360], oslo: [59.9140, 10.7430] };
const out = {};
for (const [k, [la, lo]] of Object.entries(S)) {
  let p, L = 0, ms; for (const l of [15, 14, 16]) { const t = Date.now(); p = await piece(la, lo, l); p.props = p.street?.props || p.props; if (!p.street) continue; ms = Date.now() - t; if (Object.keys(p.props || {}).some(i => i.startsWith('folk'))) { L = l; break; } }
  if (!L) { console.log(k, 'no folk', p.street && Object.keys(p.street)); continue; }
  const f = []; let n = 0, ids = 0, an = 0; const cen = p.center;
  for (const id in p.props) { const a = p.props[id]; if (id.startsWith('folk')) { ids++; for (let i = 0; i < a.length; i += 8) f.push([a[i], a[i + 1], a[i + 2], a[i + 3]]); } if (/^(pet|beast|fowl)/.test(id)) an += a.length / 8; }
  let best = null, bs = 0; for (const a of f) { let c = 0; for (const b of f) if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 18) c++; if (c > bs) { bs = c; best = a; } }
  const g = toGeo([best[0] + cen[0], best[1] + cen[1], best[2] + cen[2]]), head = ((90 - best[3] * 180 / Math.PI) % 360 + 360) % 360;
  out[k] = [+g.lat.toFixed(6), +g.lon.toFixed(6), 22, 82, Math.round(head)];
  console.log(k, 'level', L, ms, 'ms folk', f.length, 'meshes', ids, 'animals', an, 'near', bs, 'h', g.h.toFixed(1), JSON.stringify(out[k]));
}
