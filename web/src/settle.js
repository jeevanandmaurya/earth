// Towns: the numbers of a country's towns and how near the middle of a city a point is. The streets and houses themselves come from city.js.
import { clamp, RAD } from './math.js';
/** the lot now being built on (width, depth in metres), for the yard around the house; 0 when no lot belongs to it */
export const LOT = { w: 0, d: 0, dp: 0 };
export class Settlement {
  constructor(tree, places, kits) { this.kits = kits; this.places = (places || []).filter(p => p[3] > 40000); }
  /** street width, greenery and roof colours of the country here */
  style(lat, lon) { const k = this.kits.at(lat, lon); return k.plan ||= { ...k.town, roofs: k.lin.roofs, kit: k }; }
  /** how downtown a point is, 0..1, from the real population of nearby cities */
  near(lat, lon, km = 45) { const c = Math.cos(lat * RAD), o = []; for (const p of this.places) { const dy = (p[1] - lat) * 111.3, dx = (p[2] - lon) * 111.3 * c; if (dx * dx + dy * dy < km * km) o.push(p); } return o; }
  core(list, lat, lon) { let k = 0; const c = Math.cos(lat * RAD); for (const p of list) { const s = .35 + 1.55 * Math.sqrt(p[3] / 1e6), dy = (p[1] - lat) * 111.3, dx = (p[2] - lon) * 111.3 * c; k = Math.max(k, Math.exp(-(dx * dx + dy * dy) / (2 * s * s)) * clamp(p[3] / 9e5, .12, 1)); } return k; }
}
