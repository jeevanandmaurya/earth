// Where a town ends, as the app itself knows it: Ground.at of web/src/towns.js, asked without a worker. For the test and as an example; inside the app the chunk already has its Ground.
import { Link } from '../web/src/towns.js'; import { Places } from '../web/src/places.js';
/** strength of Ground.at from which streets grow: the best of .05, .15, .30, .45 on test towns */
export const EDGE = .05;
/** bytes of places.bin -> { places, link }; then town = await near(link, lat, lon, km) */
export async function outline(bytes) {
  const p = await Places.open(bytes), port = { async postMessage(d) { const r = d.info ? { countries: p.info.countries, share: p.info.share, boxes: Int32Array.from(p.areas.flatMap(a => a.box)), has: Uint8Array.from({ length: 2048 }, (_, k) => p.tiles[k] === p.tiles[k + 1] ? 0 : 1) } : d.tile !== undefined ? await p.tile(d.tile) : await p.site(d.area); port.onmessage({ data: { id: d.id, r } }); } };
  return { places: p, link: new Link(port, 60) };
}
/** town(lat, lon) -> 1 inside a town, 0 outside, good within km of a point. Asked at the point itself, never on the grid of a chunk: neighbouring chunks must hear the same */
export async function near(link, lat, lon, km, edge = EDGE) {
  const g = await link.around(lat, lon, km), c = Math.cos(lat * Math.PI / 180); g.list = g.list.filter(p => { let e = Math.abs(p.lon - lon); if (e > 180) e = 360 - e; return Math.hypot((p.lat - lat) * 111.2, e * 111.2 * c) < km * 1.5 + p.r * .0016; });   // settlements that can reach
  return (la, lo) => g.at(la, lo) > edge ? 1 : 0;
}
