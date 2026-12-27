// For tests and tools without a browser: the settlements under a piece of ground with their streets and houses, as worker.js hands them to Terrain.chunk().
//   const T = new Terrain(...), lived = towns(src, assets, T); await lived(f, l, x, y)
import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
/** src, A: folders of the program and of its files, with a slash at the end; T: the Terrain, for the numbers of each country */
export async function towns(src, A, T) {
  const I = p => import(pathToFileURL(src + p)), rd = p => new Uint8Array(readFileSync(A + p)), [{ Places }, { Link, under }, { Roads }, { City }, { faceDir, DEG }] = await Promise.all(['places.js', 'towns.js', 'roads.js', 'city.js', 'math.js'].map(I)), P = await Places.open(rd('places.bin'));
  const port = { async postMessage(d) { const r = d.info ? { countries: P.info.countries, share: P.info.share, boxes: Int32Array.from(P.areas.flatMap(a => a.box)), has: Uint8Array.from({ length: 2048 }, (_, k) => P.tiles[k] === P.tiles[k + 1] ? 0 : 1) } : d.tile !== undefined ? await P.tile(d.tile) : d.names ? await P.area(d.area) : await P.site(d.area); setTimeout(() => port.onmessage({ data: { id: d.id, r } })); } };
  const link = new Link(port, 60), roads = new Roads(async n => rd('roads/' + n)), city = new City(async () => rd('patterns.bin'), roads, (a, b) => T.towns.style(a, b));
  const lived = async (f, l, x, y) => { const g = await under(link, f, l, x, y); const S = 2 / (1 << l), n = faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S); if (l >= 10 && l <= 14 && lived.tile) await T.skyline?.ready(Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG, 10010 / (1 << l) * .8 + .3, { tile: lived.tile, cell: (a, b) => roads.cell(a, b) }); if (l < 11) return g; g.city = await city.view(g, Math.asin(n[2]) * DEG, Math.atan2(n[1], n[0]) * DEG, 10010 / (1 << l) * .75 + .15); return g; }; return Object.assign(lived, { link, roads, city, places: P });
}
