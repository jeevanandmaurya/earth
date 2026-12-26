// Everything on Earth that is not ground, water or air: one file a family in things/, and this calls them. What a kind of thing is, where it stands and how it
// looks is written in data/objects/*.yaml (read by objects.js); a family only holds the few shapes its kinds share and the rules that place them. docs/OBJECTS.md
import { DEG, RAD } from './math.js'; import { Thin } from './thin.js'; import { frame } from './street.js';
import * as houses from './things/houses.js'; import * as towers from './things/towers.js'; import * as landmarks from './things/landmarks.js'; import * as woods from './things/woods.js'; import * as vehicles from './things/vehicles.js';
import * as people from './things/people.js'; import * as animals from './things/animals.js'; import * as water from './things/water.js'; import * as energy from './things/energy.js'; import * as farm from './things/farm.js'; import * as street from './things/street.js';
/** A family may export, all of it optional:
 *  far(c)     thin versions for a piece of ground of level 10 to 14 (9.8 km to 610 m wide): c.thin.put(...)
 *  piece(c)   things standing on a piece of level 14, seen for some kilometres: c.props.put(...)
 *  road(c)    things along one road of a piece of level 15 or more: c.put(...), called by street.js
 *  shapes     { name: arguments => Mesh } for props.js; reach: { name: metres at which it is a pixel or two wide } */
export const FAMILIES = { houses, towers, landmarks, woods, vehicles, people, animals, water, energy, farm, street };
const each = (what, c) => { for (const k in FAMILIES) FAMILIES[k][what]?.(c); };
const GB = 131, LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
/** one piece of ground as the families see it. grid: the arrays of terrain.js, 131 x 131 with a border of one: LA, LO, H height, W height above water, URBF 0..1 town, VEG 4 numbers (trees, dry, sand, crop), T1S colour of the ground (129 x 129, gamma) */
export class Piece {
  constructor(T, c, pos, ctr, grid, biome) {
    this.T = T; this.f = c.f; this.l = c.l; this.x = Math.round((c.u0 + 1) / c.S); this.y = Math.round((c.v0 + 1) / c.S); this.cell = c.cell; this.size = c.cell * 128; this.grid = grid; this.biome = biome; const F = this.F = frame(c.cd, ctr, pos); this.lat = F.lat; this.lon = F.lon; this.thin = new Thin(F); this.lived = T.lived; this.city = c.city; this.people = T.epoch.people;
    this.kit = T.kits.at(F.lat, F.lon); this.style = T.towns.style(F.lat, F.lon); this.cities = this.people > 0 ? T.towns.near(F.lat, F.lon) : []; this.land = c.maxH > -.5 && grid.W[GB * 65 + 65] > -400;
  }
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
/** the thin things of a piece, or null */
export function far(T, c, pos, ctr, grid, biome) { const p = new Piece(T, c, pos, ctr, grid, biome); each('far', p); return p.thin.done(); }
export const piece = c => each('piece', c), road = c => each('road', c);
/** name -> shape and reach of every family, for props.js */
export const SHAPES = Object.assign({}, ...Object.values(FAMILIES).map(m => m.shapes || {})), REACH = Object.assign({}, ...Object.values(FAMILIES).map(m => m.reach || {}));
