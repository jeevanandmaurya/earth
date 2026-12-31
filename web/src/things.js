// Everything on Earth that is not ground, water or air: one file a family in things/, and this calls them. What a kind of thing is, where it stands and how it
// looks is written in data/objects/*.yaml (read by objects.js); a family only holds the few shapes its kinds share and the rules that place them. docs/OBJECTS.md
import { Thin } from './thin.js'; import { frame, mapRoads } from './street.js';
import * as houses from './things/houses.js'; import * as fittings from './things/fittings.js'; import * as towers from './things/towers.js'; import * as landmarks from './things/landmarks.js'; import * as woods from './things/woods.js'; import * as vehicles from './things/vehicles.js';
import * as people from './things/people.js'; import * as animals from './things/animals.js'; import * as water from './things/water.js'; import * as energy from './things/energy.js'; import * as farm from './things/farm.js'; import * as street from './things/street.js'; import * as rail from './things/rail.js'; import * as grounds from './things/grounds.js'; import * as wild from './things/wild.js'; import * as airport from './things/airport.js';
/** A family may export, all of it optional:
 *  far(c)     thin versions for a piece of ground of level 10 to 14 (9.8 km to 610 m wide): c.thin.put(...)
 *  claim(c)   before all others, near and far alike: c.hold(outline) for working ground no house may stand on (greenhouses, port yards)
 *  piece(c)   things standing on a piece of level 14, seen for some kilometres: c.props.put(...)
 *  road(c)    things along one road of a piece of level 15 or more: c.put(...), called by street.js
 *  shapes     { name: (MADE, face, ...arguments) => Mesh } for props.js; reach: { name: metres at which it is a pixel or two wide }; hours: { name: 24 numbers 0..1, the part that is there at each hour }
 *  when       { name: (recipe, month) => is it there now? }: things of one season
 *  check(raw, need)  its own rules for data/objects/<family>.yaml. c.tree: Objects of objects.js, c.where: the Place of the piece */
export const FAMILIES = { airport, landmarks, towers, houses, fittings, woods, vehicles, people, animals, water, energy, farm, grounds /* before street: petrol stations and markets keep off them */, street, rail, wild };
const each = (what, c) => { for (const k in FAMILIES) FAMILIES[k][what]?.(c); };
const GB = 131, LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
/** one piece of ground as the families see it. grid: the arrays of terrain.js, 131 x 131 with a border of one: LA, LO, H height, W height above water, URBF 0..1 town, VEG 4 numbers (trees, dry, sand, crop), T1S colour of the ground (129 x 129, gamma) */
export class Piece {
  constructor(T, c, pos, ctr, grid, biome, climate) {
    this.T = T; this.f = c.f; this.l = c.l; this.x = Math.round((c.u0 + 1) / c.S); this.y = Math.round((c.v0 + 1) / c.S); this.cell = c.cell; this.size = c.cell * 128; this.grid = grid; this.biome = biome; const F = this.F = frame(c.cd, ctr, pos); this.lat = F.lat; this.lon = F.lon; this.thin = new Thin(F); this.lived = T.lived; this.kinds = grid.kinds; this.city = c.city; this.people = T.epoch.people; this.held = []; this.ground_ = c;
    this.tree = T.objects; this.where = T.objects?.place(F.lat, F.lon, climate, biome); this.kit = T.kits.at(F.lat, F.lon); this.style = T.towns.style(F.lat, F.lon); this.cities = this.people > 0 ? T.towns.near(F.lat, F.lon) : []; this.land = c.maxH > -.5 && grid.W[GB * 65 + 65] > -400;
  }
  /** the real main roads to 60 m round the piece: searched once, for every family */
  mainRoads() { return this.roads_ ||= this.findRoads(60); }
  /** a piece may lie on up to four tiles of the map, and each knows only its own part of a road */
  findRoads(pad) {
    const { tileAt } = this.ground_, half = this.size / 2 + pad, seen = new Set(), out = []; if (!tileAt) return out;
    for (const [e, n] of [[0, 0], [-half, -half], [half, -half], [-half, half], [half, half]]) { const g = this.F.toLL(e, n), tx = (Math.floor((g.lon + 180) / 7.5) + 48) % 48, ty = Math.min(23, Math.max(0, (90 - g.lat) / 7.5 | 0)); if (seen.has(ty * 48 + tx)) continue; seen.add(ty * 48 + tx); const t = tileAt(tx, ty); if (t) mapRoads(t, this.F, this.f, this.size / 2, pad, out); }
    return out;
  }
  /** keep houses off an outline */
  hold(R) { this.held.push(R); }
  /** index in the grid of a point: steps of a cell from the corner of the piece, 0..128 */
  at(gx, gy) { return (Math.round(gy) + 1) * GB + Math.round(gx) + 1; }
  /** the same from metres east and north of the middle */
  of(E, N) { const g = this.F.inv(E, N); return this.at(Math.min(128, Math.max(0, g[0] * 2)), Math.min(128, Math.max(0, g[1] * 2))); }
  /** place on the ground for steps of a cell: [x, y, z, metres above water], relative to the centre of the piece */
  spot(gx, gy) { const p = this.pos0 ||= this.F.toEN(0, 0), a = this.pos1 ||= this.F.toEN(64, 0), b = this.pos2 ||= this.F.toEN(0, 64), u = gx / 128, v = gy / 128; return this.F.at(p[0] + (a[0] - p[0]) * u + (b[0] - p[0]) * v, p[1] + (a[1] - p[1]) * u + (b[1] - p[1]) * v); }
  /** colour of the ground there, linear */
  ground(gx, gy) { const o = (Math.round(gy) * 129 + Math.round(gx)) * 4, T = this.grid.T1S; return [LIN[T[o]], LIN[T[o + 1]], LIN[T[o + 2]]]; }
  /** 0..1, how much the middle of a large city this is */
  core(lat, lon) { return this.cities.length ? this.T.towns.core(this.cities, lat, lon) : 0; }
}
export { meets } from './math.js';
/** the thin things of a piece, or null */
export function far(T, c, pos, ctr, grid, biome, climate) { const p = new Piece(T, c, pos, ctr, grid, biome, climate); each('claim', p); each('far', p); return p.thin.done(); }
export const piece = c => { each('claim', c); each('piece', c); }, road = c => each('road', c);
/** shape -> kind, for those that no kind of the tree names itself */
export const KINDS = Object.assign({}, ...Object.values(FAMILIES).map(m => m.kinds || {}));
/** name -> shape and reach of every family, for props.js */
export const SHAPES = Object.assign({}, ...Object.values(FAMILIES).map(m => m.shapes || {})), REACH = Object.assign({}, ...Object.values(FAMILIES).map(m => m.reach || {})), HOURS = Object.assign({}, ...Object.values(FAMILIES).map(m => m.hours || {})), /* name -> (recipe, month 0..12): is it there this week? */ WHEN = Object.assign({}, ...Object.values(FAMILIES).map(m => m.when || {}));
