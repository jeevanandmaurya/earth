// Helper of check_water.py: node check_water.mjs spots.json ([[lon, lat of our road, lon, lat of the real one, 0 | 1 bridge | 2 tunnel, class]])
import { readFileSync as R } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { Base, Tile, unpack } from '../web/src/raster.js'; import { Terrain } from '../web/src/terrain.js'; import { Roads } from '../web/src/roads.js'; import { normal, dirFace, clamp } from '../web/src/math.js';
const W = p => new URL('../web/assets/' + p, import.meta.url), z = p => new Uint8Array(gunzipSync(R(W(p)))), tree = JSON.parse(R(W('earth.json'))), ix = JSON.parse(R(W('index.json'))), T = new Terrain(tree, new Base(z('base.bin')), ix.places, z('countries.bin')), rd = new Roads(async n => new Uint8Array(R(W('roads/' + n)))), tiles = new Map(); T.people = z('people.bin');
const tile = (x, y) => { const k = x + '_' + y; if (!tiles.has(k)) { if (tiles.size > 24) for (const q of [...tiles.keys()].slice(0, 8)) tiles.delete(q); const e = ix.tiles[y * 48 + x] === '1' && unpack(new Uint8Array(R(W(`packs/${x / 3 | 0}_${y / 3 | 0}.bin`)))).find(e => e.tx === x && e.ty === y), t = e ? new Tile(x, y, e.wave, new Uint8Array(gunzipSync(e.rest)), T.base, e.fine) : null; if (t) t.look = tile; tiles.set(k, t); } return tiles.get(k); };
const at = (lon, lat) => tile(clamp((lon + 180) / 7.5 | 0, 0, 47), clamp((90 - lat) / 7.5 | 0, 0, 23)), wet = (lon, lat) => { const r = T.point(lat, lon, at(lon, lat)); return r.level !== null && r.height < r.level; };
T.streets = () => null; let way = null; const carve = T.carve; T.carve = function (...a) { const r = carve.apply(this, a); if (a[8]) way = r; return r; };
const P = JSON.parse(R(process.argv[2])), S = { n: 0, ours: 0, real: 0, only: 0, chunks: 0, ground: 0, under: 0, before: 0 }, step = Math.max(1, Math.floor(P.length / 220)); let c = 0;
for (const [a, b, e, d, kind] of P) {
  if (kind === 2) continue; const x = wet(a, b), y = wet(e, d); S.n++; S.ours += x; S.real += y; S.only += x && !y; if (kind || !(x || c++ % step === 0) || S.chunks > 330) continue;
  const l = 15, [f, u, v] = dirFace(normal(b, a)), N = 1 << l, X = (u + 1) / 2 * N | 0, Y = (v + 1) / 2 * N | 0; way = null; await rd.near(tile, [[b, a]], .01); const q = T.chunk(f, l, X, Y, tile); if (!way) continue; S.chunks++; S.before += x;
  for (let j = 0; j < 65; j++) for (let k = 0; k < 65; k++) { const i = (j * 2 + 1) * 131 + k * 2 + 1; if (way.w[i] > 0 && way.d[i] <= way.w[i] / 2) { S.ground++; if (q.pos[(j * 65 + k) * 4 + 3] < 0) S.under++; } }
}
console.log(JSON.stringify(S));
