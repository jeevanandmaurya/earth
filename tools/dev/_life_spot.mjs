import { piece } from './town-piece.mjs'; import { toGeo } from '../../web/src/math.js';
for (const [k, la, lo] of [['delhi', 28.6560, 77.2300]]) {
  const p = await piece(la, lo, 15), P = p.street.props, cows = [], folk = [];
  for (const id in P) { const a = P[id], L = id.startsWith('beast|quad|1.22,') ? cows : id.startsWith('folk') ? folk : null; if (L) for (let i = 0; i < a.length; i += 8) L.push(a.slice(i, i + 4)); }
  let best, bs = -1; for (const a of cows) { let c = 0; for (const b of folk) if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 14) c++; if (c > bs) { bs = c; best = a; } }
  const g = toGeo([0, 1, 2].map(i => best[i] + p.center[i])), head = Math.round(((90 - best[3] * 180 / Math.PI) % 360 + 360) % 360);
  console.log('cows', cows.length, 'folk', folk.length, 'near', bs, JSON.stringify([+g.lat.toFixed(6), +g.lon.toFixed(6), head]));
}
