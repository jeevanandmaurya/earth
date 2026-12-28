// Which buildings stand where: from people per km2, the height and age of what is built (world.bin), and the country's income, homes, jobs and beliefs (society.yaml, dwelling_shares.json)
// follow the shares of the building types (data/objects/building_types.yaml says how), their sizes and how they stand together. No place has rules of its own. Pure; workers, tests and tools.
import { clamp, smooth, lerp } from './math.js';
const LOG = Math.log, ramp = ([a, b, c, d], x) => { if (!(x > a && x < d)) return 0; return x < b ? LOG(x / a) / LOG(b / a) : x > c ? LOG(d / x) / LOG(d / c) : 1; }, line = ([a, b, c, d], x) => x <= a || x >= d ? 0 : x < b ? (x - a) / (b - a) : x > c ? (d - x) / (d - c) : 1;
/** how unusual a number of floors is for a type, in standard deviations */
const off = (t, floors) => LOG(floors / t.storeys[1]) / Math.max(.24, LOG(t.storeys[2] / t.storeys[0]) / 2.56);
const SAME = { KOS: 'XKX', PSX: 'PSE', SDS: 'SSD' }, OLD = [1890, 1920, 1950, 1970], WORKING = .42; /* codes that two sources write differently; share of the people with a job */
export class Society {
  /** soc: tree.spheres.anthroposphere */
  constructor(soc) {
    const { columns, countries } = soc.society, H = soc.homes; this.of = {}; this.H = H; this.kept = new Map(); this.region = {}; for (const [r, l] of Object.entries(H.region_of)) for (const c of l.split(' ')) this.region[c] = r;
    for (const [c, v] of Object.entries(countries)) this.of[c] = Object.fromEntries(columns.map((k, i) => [k, v[i]])); const mean = l => { const o = {}; for (const k of columns) { let s = 0, n = 0; for (const c of l) { const p = Math.sqrt(this.of[c].pop + .1); s += this.of[c][k] * p; n += p; } o[k] = s / n; } return o; }; this.world = mean(Object.keys(countries)); this.types = Object.entries(H.types).map(([id, t]) => ({ id, ...t }));
  }
  /** numbers of a country; the mean of the world for a code nobody has numbers for */
  code(iso) { return SAME[iso] || iso; }
  land(iso) { return this.of[SAME[iso] || iso] || this.world; }
  shares(iso) { iso = SAME[iso] || iso; return this.H.shares[iso] || this.H.shares.FRA; }
  /** how worn the buildings of a place look, 0..1: from the decade they were built in (world.bin; the first one stands for everything older), what the people can spend, and the weather */
  wear(iso, decade, kg) { const W = this.H.wear, rich = clamp(this.land(iso).income / W.rich, 0, 1) ** .5, age = decade ? W.now - (decade > 1970 ? decade + 5 : 1955) : 30; return clamp(age / W.years * lerp(W.upkeep[0], W.upkeep[1], rich) * (/^(Af|Am|Cf)/.test(kg) ? W.wet : kg.startsWith('B') ? W.dry : 1), .04, 1); }
  /** the share of houses that stand empty and fall apart: the young have left, the old have died */
  empty(iso, dens) { const E = this.H.empty, S = this.land(iso); return E.least + E.most * smooth(...E.births, S.births) * smooth(...E.old, S.old) * lerp(1, E.town, smooth(...E.dens, dens)); }
  /** how likely a type is under these conditions, 0..1 and more */
  fits(t, iso, S, dens, kg, decade, town) {
    const w = t.when, R = this.region[SAME[iso] || iso], pick = o => typeof o === 'number' ? o : o[iso] ?? o[R] ?? o.default ?? 1; let f = 1; if (w.dens) f *= ramp(w.dens, dens); if (w.income) f *= ramp(w.income, S.income); if (w.built && decade) f *= Math.max(.1, ...(decade > 1970 ? [decade + 5] : OLD).map(y => line(w.built, y))); /* 1970 means: at any time before 1980 */ if (w.place) f *= w.place[town ? 'urban' : 'rural'] ?? 1; if (w.region) f *= pick(w.region);
    if (w.climate) { let k = kg; while (k && !(k in w.climate)) k = k.slice(0, -1); f *= w.climate[k || 'default'] ?? 1; } if (w.religion) for (const r in w.religion) f *= Math.min(1, this.who(S, r) / w.religion[r]); return f;
  }
  who(S, of) { return of === 'people' ? 1 : of === 'young' ? S.young / 100 : of === 'farm' || of === 'industry' || of === 'services' ? WORKING * S[of] / 100 : of === 'christians' ? Math.min(100, S.cath + S.prot + S.chri) / 100 : (S[of] || 0) / 100; }
  /** the buildings of a place: { list: [{ t, n (share of all buildings), floor (share of the floor area) }], joined (share of walls shared with a neighbour, by floor area), storeys (mean by floor area) }.
   *  dens: people per km2; high: mean height in metres or 0; kg: climate code; decade: of world.bin, or 0 */
  mix(iso, dens, high, kg, decade) {
    const town = dens > 1200, d = Math.round(LOG(Math.max(20, dens)) * 3), h = high ? Math.round(LOG(high) * 5) : 0, id = `${iso}|${d}|${h}|${kg}|${decade}`; let m = this.kept.get(id); if (m) return m; dens = Math.exp(d / 3); high = h ? Math.exp(h / 5) : 0; const S = this.land(iso), T = this.H.tilt, B = this.shares(iso), own = B[town ? 1 : 2], base = own || B[0], u = S.urban / 100, usual = own ? town ? 5000 : 80 : 5000 ** u * 80 ** (1 - u);
    const homes = [], other = []; let sum = 0; this.H.classes.forEach((c, i) => { const share = base[i] * (clamp(dens, 20, 60000) / usual) ** (T[c] || 0), l = this.types.filter(t => t.counts === c).map(t => [t, t.weight * this.fits(t, iso, S, dens, kg, decade, town)]), all = l.reduce((a, [, w]) => a + w, 0); if (all) for (const [t, w] of l) if (w) { homes.push([t, share * w / all]); sum += share * w / all; } });
    // homes a building: its floors, of which four fifths are lived in, over the size of a home, which grows with income
    const size = clamp(20 * Math.sqrt(S.income / 1500), 24, 95) * Math.sqrt(clamp(S.home, 2, 6) / 3), area = t => t.short[1] * t.long[1] * t.storeys[1] * (1 - .25 * t.court), many = t => t.counts === 'detached' || t.counts === 'semi_row' ? 1.15 : Math.max(1, area(t) * .8 / size), people = 1e5, list = [];
    for (const [t, s] of homes) list.push({ t, n: people / S.home * s / sum / many(t) }); for (const t of this.types) if (t.per) { const each = typeof t.per.n === 'number' ? t.per.n : t.per.n[iso] ?? t.per.n[this.region[SAME[iso] || iso]] ?? t.per.n.default, n = people * this.who(S, t.per.of) / each * this.fits(t, iso, S, dens, kg, decade, town); if (n > .5) list.push({ t, n, work: true }); }
    // the measured height says which of them really stand here: types far lower or higher than it are rare
    if (high) for (const o of list) { o.n *= Math.exp(-.5 * Math.min(14, off(o.t, high / o.t.storey) ** 2)); }
    let n = 0, f = 0, j = 0, st = 0, c = 0; for (const o of list) { n += o.n; o.floor = o.n * area(o.t); f += o.floor; j += o.floor * (o.t.joined[1] * .5 + o.t.joined[2]); c += o.floor * o.t.court; st += o.floor * o.t.storeys[1]; } for (const o of list) { o.n /= n; o.floor /= f; } list.sort((a, b) => b.n - a.n); m = { list, joined: j / f, court: c / f, storeys: st / f, iso, dens, high, usual: list.length };
    this.kept.set(id, m); if (this.kept.size > 400) this.kept.delete(this.kept.keys().next().value); return m;
  }
  /** which of them stands on a plot: w along the street, d deep, floors: what the height asks for here; r 0..1 a random number of the plot */
  pick(m, w, d, floors, r) {
    const a = LOG(Math.min(w, d)), b = LOG(Math.max(w, d)), W = this.w ||= []; let s = 0; for (let i = 0; i < m.list.length; i++) { const { t, n } = m.list[i], x = (a - LOG(t.short[1])) / Math.max(.25, LOG(t.short[2] / t.short[0]) / 2.56), y = (b - LOG(t.long[1])) / Math.max(.25, LOG(t.long[2] / t.long[0]) / 2.56), z = off(t, floors); s += W[i] = n * Math.exp(-.5 * Math.min(18, x * x + y * y + z * z)) + n * 1e-6; }
    r *= s; for (let i = 0; i < m.list.length; i++) if ((r -= W[i]) <= 0) return m.list[i].t; return m.list[0]?.t || null;
  }
}
/** people per km2 in a village: world.bin knows the countryside only roughly, the share of ground under roofs (0..1) knows better. From the 234 measured places of data/facts/density.json: floor per person falls with density */
export const settled = (dens, roofs, high, income) => { if (!(roofs > .004)) return dens; const est = (roofs * .8 * Math.max(1, (high || 4) / 3.6) * 1e6 / (58 * 5000 ** .52 * (Math.max(800, income) / 15000) ** .27)) ** (1 / .48); return lerp(Math.min(est, 20000), dens, smooth(900, 2500, dens)); };
