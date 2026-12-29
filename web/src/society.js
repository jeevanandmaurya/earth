// Which buildings stand where: from people per km2, the height and age of what is built (world.bin), and the country's income, homes, jobs and beliefs (society.yaml, dwelling_shares.json)
// follow the shares of the building types (data/objects/building_types.yaml says how), their sizes and how they stand together. No place has rules of its own. Pure; workers, tests and tools.
import { clamp, smooth, lerp } from './math.js'; import { R as RULE } from './rules.js';
const LOG = Math.log, ramp = ([a, b, c, d], x) => { if (!(x > a && x < d)) return 0; return x < b ? LOG(x / a) / LOG(b / a) : x > c ? LOG(d / x) / LOG(d / c) : 1; }, line = ([a, b, c, d], x) => x <= a || x >= d ? 0 : x < b ? (x - a) / (b - a) : x > c ? (d - x) / (d - c) : 1;
/** how unusual a number of floors is for a type, in standard deviations */
const off = (t, floors) => LOG(floors / t.storeys[1]) / Math.max(.24, LOG(t.storeys[2] / t.storeys[0]) / 2.56);
/** 0..1, how far a school or a supermarket has ground of its own: in the densest quarters it stands in the row */
export const roomy = dens => 1 - smooth(10000, 24000, dens);
const SAME = { KOS: 'XKX', PSX: 'PSE', SDS: 'SSD' }, OLD = [1890, 1920, 1950, 1970], WORKING = .42; /* codes that two sources write differently; share of the people with a job */
export class Society {
  /** soc: tree.spheres.anthroposphere */
  constructor(soc) {
    const { columns, countries } = soc.society, H = soc.homes; this.of = {}; this.H = H; this.kept = new Map(); this.region = {}; for (const [r, l] of Object.entries(H.region_of)) for (const c of l.split(' ')) this.region[c] = r;
    for (const [c, v] of Object.entries(countries)) this.of[c] = Object.fromEntries(columns.map((k, i) => [k, v[i]])); const mean = l => { const o = {}; for (const k of columns) { let s = 0, n = 0; for (const c of l) { const p = Math.sqrt(this.of[c].pop + .1); s += this.of[c][k] * p; n += p; } o[k] = s / n; } return o; }; this.world = mean(Object.keys(countries)); this.types = Object.entries(H.types).map(([id, t]) => ({ id, ...t }));
  }
  /** the building types as they are in a region of the world: a house in the USA is more than twice as large as one in Japan (measured, `in` of building_types.yaml) */
  local(iso) { const r = this.region[this.code(iso)] || '', M = this.locals ||= new Map(); let l = M.get(r); if (!l) M.set(r, l = this.types.map(t => { const v = t.in?.[r]; return v ? { ...t, short: v[0], long: v[1], storeys: v[2], usual: t.short[1] * t.long[1] } : t; })); return l; }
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
   *  dens: people per km2; high: mean height in metres or 0; kg: climate code; decade: of world.bin, or 0; work: share of the buildings there that are no homes (Terrain.work), -1 where nobody knows; quay: in a harbour */
  mix(iso, dens, high, kg, decade, work = -1, quay = false) {
    work = work < 0 ? -1 : Math.round(work * 12) / 12; const town = dens > 1200, d = Math.round(LOG(Math.max(20, dens)) * 3), h = high ? Math.round(LOG(high) * 5) : 0, id = `${iso}|${d}|${h}|${kg}|${decade}|${work}|${quay ? 1 : 0}`; let m = this.kept.get(id); if (m) return m; dens = Math.exp(d / 3); high = h ? Math.exp(h / 5) : 0; const S = this.land(iso), T = this.H.tilt, B = this.shares(iso), own = B[town ? 1 : 2], base = own || B[0], u = S.urban / 100, usual = own ? town ? 5000 : 80 : 5000 ** u * 80 ** (1 - u);
    const types = this.local(iso), homes = [], other = []; let sum = 0; this.H.classes.forEach((c, i) => { const share = base[i] * (clamp(dens, 20, 60000) / usual) ** (T[c] || 0), l = types.filter(t => t.counts === c).map(t => [t, t.weight * this.fits(t, iso, S, dens, kg, decade, town)]), all = l.reduce((a, [, w]) => a + w, 0); if (all) for (const [t, w] of l) if (w) { homes.push([t, share * w / all]); sum += share * w / all; } });
    // homes a building: its floors, of which four fifths are lived in, over the size of a home, which grows with income
    const size = clamp(20 * Math.sqrt(S.income / 1500), 24, 95) * Math.sqrt(clamp(S.home, 2, 6) / 3), area = t => t.short[1] * t.long[1] * t.storeys[1] * (1 - .25 * t.court), many = t => t.counts === 'detached' || t.counts === 'semi_row' ? 1.15 : Math.max(1, area(t) * .8 / size), people = 1e5, list = [];
    for (const [t, s] of homes) list.push({ t, n: people / S.home * s / sum / many(t) }); for (const t of types) if (t.per) { const each = typeof t.per.n === 'number' ? t.per.n : t.per.n[iso] ?? t.per.n[this.region[SAME[iso] || iso]] ?? t.per.n.default, n = people * this.who(S, t.per.of) / each * this.fits(t, iso, S, dens, kg, decade, town); if (n > .5) list.push({ t, n, made: n, work: true }); }
    // the measured height says which of them really stand here: types far lower or higher than it are rare
    if (high) for (const o of list) { o.n *= Math.exp(-.5 * Math.min(14, off(o.t, high / o.t.storey) ** 2)); }
    let n = 0, f = 0, j = 0, st = 0, c = 0; for (const o of list) { n += o.n; o.floor = o.n * area(o.t); f += o.floor; j += o.floor * (o.t.joined[1] * .5 + o.t.joined[2]); c += o.floor * o.t.court; st += o.floor * o.t.storeys[1]; } for (const o of list) { o.n /= n; o.floor /= f; } list.sort((a, b) => b.n - a.n);
    // chance: how many plots of each there are, for pick(). Homes: as many as the people need, the height chooses among them. Schools, clinics, town halls, hotels: as many as those who use them need, fewer and larger ones
    // where the houses are tall. Shops: as many as people who buy, but where houses are tall nearly all of them are on ground floors. Offices, workshops and stores fill what is left of the share of workplaces that satellites saw
    const suit = o => high ? Math.exp(-.5 * Math.min(14, off(o.t, high / o.t.storey) ** 2)) : 1, per = people / S.home, F = [0, 0, 0, 0], floors = high ? high / 3.05 : 2; let all = 0; for (const [t, s] of homes) all += s * suit({ t });
    for (const o of list) { const t = o.t, k = !o.work ? 0 : !t.fills ? 1 : t.id === 'shop' ? 2 : 3; o.chance = t.apart ? 0 : (t.grounds ? 1 - roomy(dens) : 1) * ( !k ? per * homes.find(h => h[0] === t)[1] * suit(o) / (all || 1) / many(t) : o.made / (t.together || 1) * (k === 1 ? 1 / Math.max(1, floors / t.storeys[1]) : k === 2 ? lerp(1, .1, smooth(2, 5, floors)) : suit(o))); F[k] += o.chance * area(t) * (k === 1 ? t.together || 1 : 1); }
    // offices or halls: counted in twelve towns there are as many of both where the houses are 9 m high, and ten times more offices at 17 m (data/facts/building_counts.json). A harbour has halls
    if (high) { const I = list.filter(o => /office|work|ware/.test(o.t.id)), sum = b => I.reduce((s, o) => s + (o.t.per.of === 'services' === b ? o.chance : 0), 0), a = sum(true), b = sum(false), q = clamp((high / 9) ** RULE.office, .1, 30) * (quay ? .05 : 1), all = a + b; if (a && b) { F[3] = 0; for (const o of I) { o.chance *= o.t.per.of === 'services' ? all * q / (1 + q) / a : all / (1 + q) / b; F[3] += o.chance * area(o.t); } } }
    const know = work < 0 ? .2 : Math.min(work, .98), want = Math.max(0, know / (1 - know) * F[0] - F[1]), shops = F[2] ? Math.min(1.5, want / F[2]) : 0, rest = F[3] ? Math.max(0, want - shops * F[2]) / F[3] : 0; for (const o of list) if (o.t.fills) o.chance *= o.t.id === 'shop' ? shops : rest;
    // how much larger the plots are than if there were homes only: offices and halls need more ground than houses
    const G = [0, 0, 0, 0]; for (const o of list) if (o.chance) { const a = o.t.short[1] * o.t.long[1]; G[0] += o.chance; G[1] += o.chance * a; if (!o.work) { G[2] += o.chance; G[3] += o.chance * a; } } const wide = G[0] && G[2] ? clamp(G[1] / G[0] / (G[3] / G[2]), 1, 6) : 1;
    let here = 0, there = 0; for (const o of list) if (!o.work && o.chance) { here += o.chance * o.t.short[1] * o.t.long[1]; there += o.chance * (o.t.usual || o.t.short[1] * o.t.long[1]); }
    m = { list, home: there ? here / there : 1 /* ground under a home here, against the whole world */, joined: j / f, court: c / f, storeys: st / f, wide, plot: G[0] ? G[1] / G[0] : 0 /* m2 of a usual building here */, iso, dens, high, usual: list.length };
    this.kept.set(id, m); if (this.kept.size > 1500) this.kept.delete(this.kept.keys().next().value); return m;
  }
  /** which of them stands on a plot: w along the street, d deep, floors: what the height asks for here; r 0..1 a random number of the plot */
  pick(m, w, d, floors, r) {
    // what never changes about the types of a mix lies side by side, seven numbers each: this is asked for every house
    let P = m.fast; if (!P) { const L = m.list.filter(o => o.chance), q = new Float64Array(L.length * 7), wide = (x, y) => Math.max(.25, LOG(y / x) / 2.56); L.forEach((o, i) => q.set([LOG(o.t.short[1]), 1 / wide(o.t.short[0], o.t.short[2]), LOG(o.t.long[1]), 1 / wide(o.t.long[0], o.t.long[2]), LOG(o.t.storeys[1] * o.t.storey / 3.05), 1 / Math.max(.24, LOG(o.t.storeys[2] / o.t.storeys[0]) / 2.56), o.chance], i * 7)); P = m.fast = { L, q, work: Uint8Array.from(L, o => o.work ? 1 : 0) }; }
    const l = P.L, q = P.q, T = P.work, a = LOG(Math.min(w, d)), b = LOG(Math.max(w, d)), f = LOG(floors), W = this.w ||= []; let N0 = 0, N1 = 0, L0 = 0, L1 = 0; for (let i = 0, k = 0; i < l.length; i++, k += 7) { const x = (a - q[k]) * q[k + 1], y = (b - q[k + 2]) * q[k + 3], z = (f - q[k + 4]) * q[k + 5], v = W[i] = Math.exp(-.5 * Math.min(18, x * x + y * y + z * z)) + 1e-6, n = q[k + 6]; if (T[i]) { N1 += n; L1 += n * v; } else { N0 += n; L0 += n * v; } }
    // home or workplace first: how common both are here, and how well the plot suits them, which may not turn that round. A large plot makes a school likelier, but not one in ten of them
    L0 /= N0 || 1; L1 /= N1 || 1; const odds = N1 / (N0 || 1e-9) * clamp(L1 / (L0 || 1e-9), .4, 2.5), p = odds / (1 + odds), work = r < p, mean = work ? L1 : L0; r = work ? r / p : (r - p) / (1 - p);
    let s = 0; for (let i = 0; i < l.length; i++) { W[i] = !!T[i] === work ? q[i * 7 + 6] * (work ? clamp(W[i] / mean, .4, 1.8) : W[i]) : 0; s += W[i]; } r *= s; let last = null; for (let i = 0; i < l.length; i++) if (W[i]) { last = l[i].t; if ((r -= W[i]) <= 0) break; } return last || m.list[0]?.t || null;
  }
}
/** people per km2 in a village: world.bin knows the countryside only roughly, the share of ground under roofs (0..1) knows better. From the 234 measured places of data/facts/density.json: floor per person falls with density */
export const settled = (dens, roofs, high, income) => { if (!(roofs > .004)) return dens; const est = (roofs * .8 * Math.max(1, (high || 4) / 3.6) * 1e6 / (58 * 5000 ** .52 * (Math.max(800, income) / 15000) ** .27)) ** (1 / .48); return lerp(Math.min(est, 20000), dens, smooth(900, 2500, dens)); };
