// How a quarter is laid out, as rules. No city is named here: facts go in (people, income, year, place, custom of the region), a form comes out.
// The chain: income -> floor space per person -> floor space wanted per plot (far) -> ground covered -> floors -> plot size -> block and street size.
// 'estimate' marks a number chosen so that the tested quarters come out right; the others carry their source.
import { hash } from '../townplan.js';

const { min, max, exp, log, sqrt, tan, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, sig = x => 1 / (1 + exp(-x));
const ramp = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const any = (...p) => 1 - p.reduce((q, x) => q * (1 - clamp(x, 0, 1)), 1);   // at least one of several independent causes
const gauss = (h, k) => { let s = 0; for (let i = 0; i < 4; i++) s += hash(h, k, i, 71) / 4294967296; return (s - 2) * 1.732; };   // about normal, s.d. 1

// Five ages of town building; the weights add up to 1. Borders: horse and foot until the first railways and trams (about 1850), flats and tram suburbs
// until the first war, garden city laws (Howard 1902, Housing Act 1919), cars and state building after 1950, towers and self-built growth after 1990.
export function ERAS(year) {
  const s = y => sig((year - y) / 7), a = s(1850), b = s(1920), c = s(1950), d = s(1990);
  return { walk: 1 - a, tram: a - b, garden: b - c, car: c - d, now: d };
}

// Dwelling floor space per person, m2 (net). Points: UN-Habitat Urban Indicators 1993-98 (6-8 m2 in the poorest cities, 12-20 in middle ones), Eurostat and
// national housing surveys 2015-2020 (30-45 m2 in western Europe, 65-75 in the USA). Small flats in towers (Hong Kong: 16 m2, HK Census 2021) take away.
const SPACE = [[1000, 4.5], [2000, 6], [5000, 12], [15000, 20], [40000, 31], [60000, 41], [100000, 50]];
export function floorSpace(income, t = MID) {
  const x = log(clamp(income, 1000, 100000)); let i = 1; while (i < SPACE.length - 1 && log(SPACE[i][0]) < x) i++;
  const [a, b] = [SPACE[i - 1], SPACE[i]], base = lerp(a[1], b[1], (x - log(a[0])) / (log(b[0]) - log(a[0])));
  return base * (1 + .4 * t.car * t.car * ramp(income, 15000, 60000)) * (1 - .55 * t.small * t.high);
}

// Share of floor space by use, and of town land left open. Shops and offices pay most for reach, so they gather in the middle (Alonso 1964);
// about 60-65 % of all floor space in rich cities is housing, 80-90 % in outer or poor quarters (estimate from land registers of large cities).
export function useShares(f) {
  const r = clamp((f.dist || 0) / max(500, f.radius || 5000), 0, 2), big = ramp(log(max(f.pop || 1e5, 1e3)), log(2e4), log(5e6)), rich = ramp(log(f.income), log(3000), log(45000));
  const mid = exp(-r / .16), E = ERAS(f.year), t = f.tradition || MID;
  let u = { home: 1, shop: .07 + .16 * mid + .05 * (E.walk + E.tram) * t.wall, office: (.015 + .07 * E.tram * t.wall + .5 * mid * big) * rich, work: .05 + .05 * (1 - rich) + .04 * E.walk, civic: .05 + .04 * mid + .03 * t.state };
  const k = { centre: { office: .8 * rich + .1, shop: .35 }, industry: { work: 6 }, port: { work: 7 }, campus: { civic: 7 }, market: { shop: 4 }, office: { office: 5 } }[f.use];
  if (k) { u.home = .35; for (const n in k) u[n] += k[n]; }
  const open = clamp(.04 + .07 * t.law * (1 - E.walk) + .03 * ramp(r, .3, 1), .02, .3), s = u.home + u.shop + u.office + u.work + u.civic;
  for (const n in u) u[n] /= s; u.open = open; return u;
}

export function cityForm(f) {
  const t = f.tradition || MID, h = (f.h ?? 1) >>> 0, inc = clamp(f.income || 15000, 600, 150000), den = clamp(f.density || 3000, 50, 250000);
  const year = f.year ?? 1970, slope = f.slope || 0, lat = Math.abs(f.lat ?? 40), temp = f.temp ?? 27 - .012 * lat * lat, rain = f.rain ?? 800;
  const E = ERAS(year), r = clamp((f.dist || 0) / max(500, f.radius || 5000), 0, 2), vary = (k, s) => exp(s * clamp(gauss(h, k), -2, 2));
  const motor = E.garden * .35 + E.car + E.now;                                  // how far cars could shape the street in that age
  const poor = 1 - clamp(log(inc / 2500) / log(16), 0, 1), rich = 1 - poor;       // 1 at $2500 and less, 0 at $40000 and more
  const dry = ramp(temp, 15, 23) * (1 - ramp(rain, 250, 900)), wet = ramp(temp, 20, 26) * ramp(rain, 900, 1600), steep = ramp(slope, 4, 17);
  // Self-built without a permit: weak law, low income, crowding, and steep land which the legal market leaves over. After 1945, when towns of the south grew
  // 3-6 % a year. Reference: 50-60 % of people in Lagos, Cairo, Nairobi, about 20 % in Rio (UN-Habitat 2003, 2016).
  const self = sig((year - 1945) / 8) * poor ** .35 * sig(3.2 * (1 - 2 * t.law) + .13 * max(0, slope - 4) + .9 * log(den / 25000) + .5);

  // --- floor space wanted ---------------------------------------------------------------------------------------------------------------------------
  // Crowded land is dear, so each person takes less (elasticity -0.12, estimate); houses of older ages are smaller where new ones grew with the car.
  const space = floorSpace(inc, t) * clamp((den / 10000) ** -(.12 + .22 * self * poor), .4, 1.15) * (1 - .22 * t.car * (E.walk + E.tram + E.garden));
  const u = useShares({ ...f, income: inc, year, tradition: t });
  // Stairs, walls and landings take 5 % in a hut or bungalow and 22 % in a block of flats; empty or unfinished flats are common where building is a savings bank.
  const crowd = ramp(log(den), log(4000), log(30000)), gross = 1 / (1 - .05 - .17 * crowd * (1 - .75 * poor)) * (1 + .4 * self * rich * t.high);
  const lanes = clamp(.13 + .15 * t.law * (1 - E.walk) * (1 - .55 * t.small) - .03 * self, .08, .3);   // land in streets: 10-15 % old or self-built, 25-30 % planned (UN-Habitat 2013)
  const need = den * space * gross / 1e6 / u.home;                                // m2 of floor on each m2 of town land
  const want = need / (1 - lanes - u.open);                                       // the same on private plots only

  // --- touching walls -------------------------------------------------------------------------------------------------------------------------------
  // Dear street front, custom and a town for walkers pull houses together; the car and cheap land push them apart.
  const wall0 = sig(5 * (t.wall - .45) + 1.1 * log(den / 9000) + 1.6 * (E.walk + .7 * E.tram) - 2.5 * t.car * motor + 2 * t.small * self * ramp(log(den), log(12000), log(50000)) - .5 * wet
    - 2.5 * E.garden + 2.5 * (E.walk + E.tram) * ramp(log(den), log(9000), log(28000)));
  const business = exp(-r / .09) * ramp(log(max(f.pop || 1e5, 1e3)), log(5e5), log(8e6));
  const wall = clamp(lerp(wall0, .85, business * (1 - .6 * t.car * motor)) * vary(1, .04), 0, .98);

  // --- estates of free standing blocks on common ground: a state or one large builder owns the land (1955 to about 2015), on flat land, at the edge first ------
  const atEdge = lerp(ramp(r, .1, .45), 1, t.state ** 2), owners = any(t.state ** 1.6 * (1 - sig((year - 2022) / 5)), .7 * t.high ** 2 * ramp(t.law, .5, .8) * sig((year - 1975) / 6));
  const slab = f.use === 'estate' ? .98 : f.use === 'houses' ? 0 : clamp(owners * sig((year - 1953) / 3) * atEdge * (1 - .92 * ramp(slope, 5, 12)) * ramp(log(den), log(1500), log(7000)) * (1 - self) * 1.02, 0, .97);

  // --- ground covered first, then floors ------------------------------------------------------------------------------------------------------------
  // Upper limit of cover: wall-to-wall 0.65 under a building law (light courts of Paris 1884, Berlin 1887) and up to 0.95 without one;
  // free standing 0.6 where cars are few (Japanese law: 50-60 %) and 0.35 where lots were laid out for cars; walled yards of hot dry lands may fill 0.6.
  const lawNow = t.law * (1 - .7 * E.walk) * (1 - .6 * self), shade = dry * (.4 + .6 * t.court);
  let cap = clamp(lerp(.62 - .27 * t.car * rich * motor ** .3 + .2 * shade, .95 - .32 * lawNow, wall), .25, .95);
  // Where land is scarcest, and in the business middle of a great city, the building takes nearly the whole plot.
  cap = lerp(cap, .93, any(ramp(log(den), log(45000), log(110000)), business * ramp(want, 1.5, 4)));
  // How readily a house goes up instead of out: dear land up; cheap land, poverty (a concrete slab costs more than ground), small plots and shade out (estimate).
  const up = lerp(.5, 1.45, ramp(log(den), log(1500), log(12000))) * (1 - .6 * poor) * (1 - .5 * t.small * (1 - crowd * t.high)) * (1 - .45 * shade) * (1 - .4 * E.walk) * (1 - .5 * self);
  let cover = cap * (1 - exp(-want / (cap * up)));
  // Limits of height: no lift before about 1885 (6-7 floors at most, less for poorer ages), mud and iron sheet carry one floor, brick infill in a concrete frame 6-7,
  // a house for one family 2-2.5; lifts and steel afterwards, as far as people like towers and the law lets them.
  const flat0 = ramp(want, 1.1, 2.4), walkup = 3.4 + 3.4 * ramp(log(den), log(8000), log(38000)), lift = sig((year - 1955) / 6) * rich * t.high;
  const height = max(.06, r) ** -.3;                                              // towns fall from the centre like r^-0.3 (Schläpfer, Lee, Bettencourt 2015)
  let floorsMax = lerp(lerp(2, 2.7, wall), walkup + lift * (5 + 9 * height * crowd), flat0);
  floorsMax = lerp(floorsMax, 1 + 6 * rich ** .75, self);
  const grand = ramp(inc, 15000, 36000), early = E.walk + E.tram + E.garden;
  // Houses outlive the crowding that raised them: closed quarters of the old great towns of Europe keep their four to six floors (Paris 1884, Berlin 1887 limits).
  const size = ramp(log(max(f.pop || 1e5, 1e3)), log(1e5), log(5e6)), old = (E.walk + E.tram) * min(1, 1.35 * max(t.wall, .8 * size * max(0, 1 - 4 * r)))   /* the middle of a great old city is closed whatever the custom */ * ramp(t.high, .1, .5) * grand * ramp(log(den), log(5000), log(16000)) * (1 - .5 * min(r, 1));
  const stock = lerp(1, ((2.6 + 1.8 * size) * E.walk + (3.4 + 2.6 * size) * E.tram) / max(.001, E.walk + E.tram), clamp(old * 1.4, 0, 1));
  // Concrete frames where the law is weak: a floor is added whenever money comes, and how high people build is custom (Cairo, Istanbul against Lagos, Nairobi).
  const frame = max(sig((year - 1955) / 5), .85 * ramp(log(den), log(12000), log(30000)) /* old quarters are rebuilt floor on floor */) * sig(10 * (.64 - t.law)) * ramp(log(den), log(5000), log(20000));
  const habit = 1 + 4.3 * t.high * frame * ramp(inc, 2500, 9000) * (1 - .3 * steep);
  // Before steel and cheap glass a poorer town stayed low: two floors of the walking age, three of the tram age.
  floorsMax = lerp(floorsMax, min(floorsMax, 1.8 + 1.4 * (E.tram + E.garden)), early * (1 - grand) * (1 - .5 * self));
  floorsMax = lerp(floorsMax, min(floorsMax, habit), self * frame);   // beyond the custom people crowd, they do not build higher
  floorsMax = max(floorsMax, stock, habit);
  if (f.use === 'houses') floorsMax = min(floorsMax, 5);
  // A large home is stacked on two floors; a walled town had two to three; where people build for their children a floor is added each generation (Turner 1976).
  const family = lerp(5.2, 2.5, ramp(log(inc), log(4000), log(45000))) + 1.9 * (1 - sig((year - 1935) / 14)) + 2.2 * t.court * (.35 + .65 * E.walk) + 2.5 * t.court * (E.car + E.now);   // people per home when it was built (UN 2017; census 1900: 4.5-5)
  const home = space * family * (1 + .35 * t.court) * lerp(1.05, 1.22, flat0);    // m2; guest rooms apart from family rooms in court lands
  const least = 1 + max(.95 * ramp(t.law, .6, .9) * ramp(t.wall, .25, .8) * (E.tram + E.garden + E.car + E.now) * (1 - self), .95 * ramp(home, 200, 400) * (1 - self) * (1 - flat0), 1.3 * E.walk * wall * (1 - .5 * poor), self * rich * clamp((2020 - year) / 22, 0, 2.5) * wall);
  // Who builds for himself fills his plot, however few live there; a walled house of hot dry lands fills half of it; a rich house is never a hut.
  cover = max(cover, any(self, .8 * frame) * lerp(.52, .82, ramp(log(den), log(8000), log(40000))) * ramp(log(den), log(3000), log(9000)), .66 * t.court * dry * (1 - self), .17 * rich * (1 - slab), .36 * wall * (1 - slab) * ramp(log(den), log(2500), log(7000)));
  cover = min(cover, .95);
  let floors = max(want / cover, least, stock, habit);
  if (floors > floorsMax) { floors = floorsMax; cover = min(.95, max(cover, want / floors)); if (want / cover > floors) floors = min(want / cover, floorsMax * (1.6 - .6 * max(self, early * (1 - grand)))); }
  cover = min(cover, cap + .3 * (1 - cap)); if (floors <= 1.02) { floors = 1.02; cover = clamp(want / floors, .1, .95); }
  // Free standing blocks: height by the age of the prefabricated series (5 floors 1955-70, 9 until 1985, 12-16 and more later), pulled a little by what is needed.
  const plate = 12 + 2.5 * E.now, series = 4.8 + 4 * ramp(year, 1964, 1982) + 8 * t.high ** 4 * ramp(year, 1966, 1990) + (1 + 6 * t.high) * ramp(year, 1985, 2003) * (.6 + .4 * height);
  // Room for the sun: the next block starts where the shadow at noon of the spring day ends, so high latitudes stand wide apart (SNiP II-60-75, GB 50180-93 use the same idea).
  const sun = tan(clamp(90 - lat, 18, 62) * PI / 180), slabCover = n => clamp(.68 * plate / (plate + n * 2.85 / sun), .1, .3);
  const nSlab = clamp(series ** .75 * max(1.5, want / slabCover(series)) ** .25, 3.5, 34), cSlab = slabCover(nSlab);
  const pf = floors, pc = cover;                                                  // of the private plots, needed for plot size
  floors = exp(lerp(log(floors), log(max(nSlab, series * .9)), slab)); cover = exp(lerp(log(cover), log(cSlab), slab));
  floors = max(1, floors * vary(2, .06)); cover = clamp(cover * vary(3, .05), .06, .95);

  // --- plots ----------------------------------------------------------------------------------------------------------------------------------------
  // A plot is as large as the homes on one floor divided by the cover. One family: its home over all floors. Flats: two to four round a stair.
  // Poor towns with large plots let rooms: several households on a floor (Lagos, Accra: 8-16 rooms round a passage; Peil 1976).
  const flats = any(ramp(pc * pf, 1.3, 2.6) * ramp(pf, 2.3, 3.8), .75 * self), rooms = 5.5 * poor * (1 - t.small) ** 1.5 * ramp(log(den), log(4000), log(25000)) * (E.car + E.now + E.garden);
  const perFloor = lerp(1 / pf, .9 + 3.3 * (1 - t.small) ** 1.2 * (1 - self) + rooms, flats);
  const area = clamp(home / max(.75, u.home) * .85 * perFloor / pc * (1 - .45 * (E.walk + E.tram) * flats) * (1 - .62 * self * ramp(log(den), log(80000), log(220000))) * vary(4, .1), 18, 6000);
  // Narrow and deep where many share a paid street front (terraces 5 x 28 m, Chicago lots 25 x 125 ft); wide for cars; nearly square where land was split by families.
  const aspect = 1.25 + 4.1 * (1 - flats) * (.45 * E.walk + E.tram + .8 * E.garden) * (1 - t.small) ** 1.4 * t.law + .65 * (t.car * motor + E.tram * flats) * (1 - .5 * t.small) + .5 * rooms / 5.5
    + 3.2 * wall * (1 - flats) * (1 - .9 * ramp(t.car, .4, .85) * (E.car + E.now)) * (1 - self) + 2.5 * wall * (E.walk + E.tram) * t.grid;
  const plotW = clamp(sqrt(area / aspect), 3.2, 70), plotD = clamp(area / plotW, 7, 110);
  const spread = clamp((.16 + .3 * (1 - t.law) + .22 * E.walk + .12 * self - .1 * t.car * motor) * vary(5, .1), .08, .7);

  // --- streets --------------------------------------------------------------------------------------------------------------------------------------
  const plan = t.grid * (1 - .35 * self) + (1 - t.grid) * t.law * (.55 * E.tram + .4 * E.garden + .3 * E.car + .35 * E.now) * (1 - self);
  const order = clamp((.08 + .92 * plan - .5 * E.walk * (1 - t.grid) * .3 - .35 * t.car * (E.car + E.now) * t.dead) * (1 - .75 * steep) * vary(6, .07), .02, .98);
  const radial = clamp((1 - t.grid) * (.25 + .5 * E.tram + .2 * E.garden + .15 * E.walk) * (1 - .6 * self) * (1 - .5 * steep) * (1 - .5 * ramp(r, .5, 1.3)) * vary(7, .12), 0, .9);
  const dead = clamp(any(t.dead * (E.walk + (1 - E.walk) * (.2 + .35 * self)), t.dead * t.car * (.1 * E.garden + .75 * E.car + .9 * E.now), .22 * self * (1 - t.grid), .25 * steep, .3 * slab) * vary(8, .08), 0, .92);
  // Local street: 3-6 m where nobody plans or plots are tiny, 12-20 m under a law (light and fire rules, by-laws 1858-1875), wider for parked cars.
  const wLocal = clamp((3.6 + 10.5 * t.law * (1 - E.walk) * (1 - .85 * t.small) * (1 - .75 * self) + 5 * t.car * motor * (1 - .4 * self) + 3 * slab) * (1 - .35 * steep) * vary(9, .08), 2, 24);
  const wLane = clamp(lerp(wLocal * .62, 1.6 + 1.6 * (1 - poor) , any(self * .8, E.walk * .85)) * (1 - .15 * shade), 1.2, 9);
  const great = ramp(log(max(f.pop || 1e5, 1e3)), log(1e4), log(1e7)), wMain = clamp((9 + 17 * great * (1 - .75 * E.walk) * (.4 + .6 * t.law) + 13 * t.car * motor + 14 * slab * t.state) * (1 - .4 * steep) * vary(10, .1), 6, 70);
  const pave = clamp((.6 + 3 * t.law * (E.tram + .5 * E.garden + .45 * E.car + .6 * E.now) * (1 - .8 * t.small)) * (1 - .8 * self) * (1 - .7 * E.walk), 0, 5);
  // Length of a block: how far people let the next side street be. Walkers 50-80 m, trams 90-130, US grid 180-200, car suburbs 200-300 (Siksna 1997; Southworth 1993).
  const lenW = lerp(85, 62, t.dead), lenT = 95 + 95 * t.car, lenC = lerp(95, 270, t.car * (1 - .8 * t.small));
  let blockL = exp(E.walk * log(lenW) + (E.tram + .6 * E.garden) * log(lenT) + (.4 * E.garden + E.car + E.now) * log(lenC));
  blockL = exp(lerp(lerp(log(blockL), log(lerp(80, 110, t.grid)), .8 * self), log(290), .85 * slab)) * (1 - .3 * steep) * vary(11, .1);
  // Width of a block: two plots back to back; big closed blocks keep an inner yard; slope and self-building leave narrow strips between lanes.
  const heart = 1 + .3 * flats * wall * t.law * (1 - self) * (.4 + .6 * t.grid + .3 * E.tram);
  let blockW = exp(lerp(log(2.04 * plotD * heart * (1 + .7 * E.walk * t.court)), log(185), .9 * slab)) * (1 - .15 * steep); blockW = clamp(blockW, 14, 260); blockL = clamp(max(blockL, blockW * 1.05), 30, 420);
  const superL = clamp(lerp(lerp(280, 620, any(t.state * (E.car + E.now), .8 * t.car * motor)), 200, E.walk) * vary(12, .12), max(150, blockL), 1700);

  // --- house on its plot ----------------------------------------------------------------------------------------------------------------------------
  const lot = 1 - wall, storey = clamp(2.55 + .75 * (E.walk * .35 + E.tram) * rich * wall + .3 * ramp(temp, 18, 27) * (1 - poor * .7) + .1 * t.car - .15 * self * poor, 2.2, 3.8);
  // Free side: the law asks for 0.5 m in Japan (civil code 234), 1.5-3 m in car suburbs; it cannot take more than the plot has.
  const side = clamp((.5 + 1.9 * t.car * motor + 1.2 * (1 - t.small) * t.law * lot + .8 * wet * lot) * sqrt(plotW / 14) * vary(13, .1), .4, .22 * plotW);
  const front = clamp((lot * (1 + 6.5 * t.car * (motor + .6 * E.tram) * (1 - .8 * t.small)) + 1.6 * (1 - flats) * E.tram * t.law + 5 * slab) * (1 - .8 * self) * (1 - .6 * crowd * wall) * (1 - .3 * shade) * vary(14, .1), 0, .3 * plotD);
  const court = clamp(t.court * any(E.walk, .55 * E.tram, .25 * dry) * (1 - .6 * self) * ramp(area, 35, 90) * (1 - slab) * vary(15, .05), 0, .95);
  // Depth with light from two sides: 8-9 m without electric light and glass, 10-13 m for flats, 12-15 for estates (Steadman 2014).
  const deep = clamp(lerp(lerp(8.5, 11.5, any(flats, .3 * motor * rich)), plate, slab) * (1 - .15 * t.small) * vary(16, .05), 4, 16);
  const back = clamp((plotD * (1 - pc / max(.3, lerp(1 - 2 * side / plotW, 1, wall))) - front) * .8 * (1 - court), 0, .6 * plotD);
  const infill = clamp(ramp(pc, .42, .72) * wall * (.75 + .25 * (E.walk + E.tram)) * (1 - slab), 0, 1);
  // Towers: a lift, a law which lets them, and land dear enough: the middle of big cities, or anywhere people readily live high.
  const dear = any(exp(-r / .1) * size * rich, .5 * t.high * crowd * size * rich), tower = clamp((lift * .5 * dear + sig((year - 1925) / 12) * rich * t.car * exp(-r / .06) * size * .5) * (1 - self) * (1 - steep) * flat0
    + .7 * t.high ** 2 * crowd * size * sig((year - 1962) / 7) * ramp(inc, 8000, 24000) * (1 - ramp(t.law, .55, .72)) * exp(-((r / .28) ** 2)) * (1 - self) * (1 - steep), 0, .8) * (f.use === 'houses' ? 0 : 1);
  const towerFloors = clamp((10 + 9 * height * size * (.5 + t.high) * rich) * (1 + .5 * E.now) * vary(17, .15), 6, 90);
  // Neighbours agree on one height where a law or one builder set it: cornice line of 19th century streets, terraces, estates.
  const cornice = clamp(any(t.law * wall * (E.tram + .5 * E.garden + .3 * E.walk + .25 * E.car + .2 * E.now), .85 * slab) * (1 - .6 * self), 0, .97);
  const floorsSpread = clamp((.42 - .3 * cornice + .12 * self * rich + .15 * tower) * (1 - .55 * ramp(1.8 - floors, 0, .8)), .04, .6);
  floorsMax = max(slab > .5 ? nSlab * 1.4 : floorsMax, floors * 1.05);

  // --- open ground inside plots ---------------------------------------------------------------------------------------------------------------------
  // Green needs water and room: rain or a hose (rich car suburbs in the desert), and less than half the plot built on. Trodden ground of crowded yards stays bare.
  const water = clamp(ramp(rain, 200, 750) * (1 - .15 * ramp(temp, 22, 28)) + .4 * dry * rich * t.car * (1 - t.court), 0, 1), room = 1 - ramp(pc, .3, .85) * (1 - slab);
  let green = clamp(water * (.12 + .7 * room) * (1 - .75 * self) * (1 - .35 * t.small) * vary(18, .1), 0, .85);
  let parking = clamp(rich * (.32 * t.car * motor * (1 - .4 * room) + .22 * slab * E.now + .25 * t.car * dear * motor), 0, .6);
  let paved = clamp((1 - green - parking) * lerp(.35, .95, any(rich * .7, wall * t.law, .3 * dry)), 0, 1);
  const g = green + parking + paved; if (g > 1) { green /= g; parking /= g; paved /= g; }

  // What the plots offer beyond the need is land not used for homes: parks, schools, belts, empty lots.
  floors = min(floors, 19.9 / cover); const far = cover * floors; u.open = clamp(1 - lanes - need / far, u.open, .62);
  return { order, radial, dead, blockL, blockW, superL, wMain: max(wMain, wLocal), wLocal, wLane: min(wLane, wLocal), pave, plotW, plotD, spread, wall, front, side, back, cover, deep, court, infill, slab, tower, towerFloors,
    floors, floorsSpread, floorsMax, storey, cornice, green, paved, parking, use: u, far };
}

// Width between the street lines by class: 'main' | 'local' | 'lane'.
export const streetLine = (form, cl) => cl === 'main' ? form.wMain : cl === 'lane' ? form.wLane : form.wLocal;

// --- custom of the region ---------------------------------------------------------------------------------------------------------------------------
// Nine numbers 0..1 for each region of the world (all estimates, from the histories named beside them): grid wall court state law car dead small high
const row = (grid, wall, court, state, law, car, dead, small, high) => ({ grid, wall, court, state, law, car, dead, small, high });
export const TRADITION = {
  northam: row(.85, .2, .03, .06, .92, .95, .5, .1, .3),    // Land Ordinance 1785, frame houses on own lots, zoning since 1916, cars early
  oceania: row(.55, .25, .03, .12, .9, .85, .5, .15, .25),  // surveyed colonial towns, bungalow suburbs
  british: row(.15, .82, .02, .42, .9, .45, .4, .35, .15),  // by-law terraces 1875, council estates, few towers
  westeu: row(.3, .85, .12, .35, .9, .4, .15, .3, .6),      // closed blocks with cornice laws, large estates 1955-75
  mideu: row(.3, .6, .15, .38, .92, .45, .15, .25, .5),     // tenement blocks before 1914, free standing houses and rows later
  nordic: row(.35, .4, .1, .55, .92, .5, .25, .15, .5),     // timber towns, planned suburbs of flats
  southeu: row(.4, .9, .3, .18, .7, .4, .2, .45, .8),       // party walls, extension grids (Cerdà 1859), private flats
  easteu: row(.3, .55, .12, .8, .75, .35, .15, .25, .65),   // closed blocks before 1945, panel estates after
  soviet: row(.5, .3, .1, .95, .82, .35, .1, .2, .85),      // microdistricts (SNiP), timber houses at the edge
  midasia: row(.45, .55, .55, .75, .55, .4, .4, .3, .5),    // court houses, then Soviet blocks
  turkey: row(.25, .6, .25, .4, .45, .35, .3, .5, .85),     // legalised self-built land rebuilt as flats
  maghreb: row(.2, .92, .9, .3, .4, .3, .92, .6, .45),      // medinas with dead-end lanes, French new towns
  nile: row(.3, .9, .4, .3, .22, .25, .5, .9, .9),          // field strips cut into tiny plots, concrete frames
  levant: row(.25, .6, .5, .15, .4, .45, .45, .4, .75),     // stone flats, old court houses
  gulf: row(.6, .4, .75, .25, .7, .88, .3, .15, .35),       // walled villas on free land, wide streets
  iran: row(.4, .9, .8, .25, .55, .45, .75, .4, .6),        // houses to the north of the plot, wall to wall
  southasia: row(.2, .8, .55, .2, .28, .2, .5, .8, .4),     // dense bazaars, tiny plots, weak control
  indochina: row(.35, .85, .15, .25, .4, .25, .6, .8, .4),  // tube houses 4 m wide, deep alleys
  islands: row(.25, .45, .05, .12, .4, .35, .4, .7, .3),    // kampung lanes, gated suburbs
  malaya: row(.35, .75, .1, .45, .75, .7, .3, .4, .65),     // shop houses, link houses, large builders
  china: row(.75, .45, .55, .96, .82, .4, .3, .3, .97),     // wards and courts, work units, gated towers
  japan: row(.4, .07, .1, .22, .75, .25, .35, .88, .3),     // fields split into small lots, gap of half a metre (civil code)
  korea: row(.45, .3, .3, .75, .8, .4, .3, .6, .95),        // new towns of towers, small walk-ups
  portcity: row(.5, .8, .1, .65, .75, .15, .15, .8, 1),     // little land, much trade: tenements and towers
  taiwan: row(.45, .85, .15, .15, .6, .35, .35, .7, .75),   // shop houses with arcades
  hispanic: row(.85, .75, .5, .15, .42, .4, .12, .45, .4),  // Laws of the Indies 1573: square blocks, patios
  cone: row(.92, .75, .3, .18, .62, .45, .08, .35, .65),    // the same net, European flats
  brazil: row(.5, .5, .1, .15, .5, .5, .2, .6, .75),        // private subdivisions, hillside self-building, towers
  caribbean: row(.45, .25, .1, .15, .45, .5, .3, .4, .15),  // wooden houses on small yards
  westafrica: row(.45, .12, .45, .06, .3, .4, .25, .2, .1), // plots of 50 x 100 ft sold by families, compounds
  sahel: row(.55, .5, .8, .05, .25, .2, .3, .2, .05),       // earthen compounds behind walls, state plots
  eastafrica: row(.3, .3, .1, .08, .33, .35, .35, .6, .15), // garden city core for few, room rows for many
  horn: row(.25, .3, .4, .35, .35, .2, .4, .5, .3),         // compounds, state flats after 2005
  southafrica: row(.5, .1, .03, .35, .7, .85, .4, .2, .15), // townships and car suburbs apart
};
const MID = { ...row(.4, .5, .25, .3, .5, .45, .3, .4, .4) };
const LANDS = {
  northam: 'US CA PM GL BM', oceania: 'AU NZ NF CC CX', british: 'GB IE IM JE GG GI FK SH', westeu: 'FR BE NL LU MC', mideu: 'DE AT CH LI', nordic: 'SE NO DK FI IS FO AX SJ',
  southeu: 'ES IT PT GR MT CY SM VA AD', easteu: 'PL CZ SK HU RO BG RS HR SI BA ME MK AL XK', soviet: 'RU UA BY MD EE LV LT KZ', midasia: 'UZ TM TJ KG AZ AM GE MN', turkey: 'TR',
  maghreb: 'MA DZ TN LY EH', nile: 'EG', levant: 'SY LB JO PS IL IQ', gulf: 'SA AE KW QA BH OM YE', iran: 'IR AF', southasia: 'IN PK BD NP LK BT MV', indochina: 'VN KH LA TH MM', islands: 'ID PH TL PG',
  malaya: 'MY BN', china: 'CN', japan: 'JP', korea: 'KR KP', portcity: 'HK SG MO', taiwan: 'TW', hispanic: 'MX GT SV HN NI CR PA CU DO CO VE EC PE BO PR', cone: 'AR UY CL PY', brazil: 'BR',
  caribbean: 'JM HT TT BB BS BZ GY SR GF GD LC VC AG DM KN AI MS VG VI TC KY AW CW SX BQ MF BL GP MQ', westafrica: 'NG GH CI TG BJ LR SL GN GW GM CM GA GQ CG CD CF AO ST CV',
  sahel: 'SN ML BF NE TD MR', eastafrica: 'KE TZ UG RW BI MW ZM MZ MG KM SC MU RE YT', horn: 'ET ER DJ SO SD SS', southafrica: 'ZA NA BW ZW LS SZ',
};
const OF = {}; for (const k in LANDS) for (const c of LANDS[k].split(' ')) OF[c] = k;
for (const c of 'FJ SB VU NC PF WS TO TV KI NR MH FM PW GU MP AS CK NU TK WF PN UM IO HM GS TF BV AQ'.split(' ')) OF[c] = OF[c] || 'caribbean';   // small islands: light houses on open yards
export const region = iso2 => OF[String(iso2 || '').toUpperCase()] || null;
export const tradition = iso2 => ({ ...(TRADITION[region(iso2)] || MID) });
export const mix = (a, b, t = .5) => { const o = {}; for (const k in MID) o[k] = lerp(a[k], b[k], t); return o; };

// Ranges in which a form makes sense; returns what is wrong, or an empty list.
const RANGE = { order: [0, 1], radial: [0, 1], dead: [0, 1], blockL: [25, 450], blockW: [12, 300], superL: [120, 2000], wMain: [5, 80], wLocal: [1.8, 28], wLane: [1, 12], pave: [0, 6], plotW: [3, 80], plotD: [6, 120],
  spread: [0, .8], wall: [0, 1], front: [0, 40], side: [0, 18], back: [0, 80], cover: [.05, .96], deep: [3.5, 18], court: [0, 1], infill: [0, 1], slab: [0, 1], tower: [0, 1], towerFloors: [5, 100], floors: [1, 45],
  floorsSpread: [0, .8], floorsMax: [1, 90], storey: [2.1, 4.2], cornice: [0, 1], green: [0, 1], paved: [0, 1], parking: [0, 1], far: [.04, 20] };
export function check(f) {
  const bad = [];
  for (const k in RANGE) if (!(f[k] >= RANGE[k][0] - 1e-9 && f[k] <= RANGE[k][1] + 1e-9)) bad.push(`${k} ${f[k]}`);
  if (f.green + f.paved + f.parking > 1 + 1e-6) bad.push('open ground over 1');
  if (Math.abs(f.far - f.cover * f.floors) > 1e-6) bad.push('far');
  if (f.wLane > f.wLocal + 1e-9 || f.wLocal > f.wMain + 1e-9) bad.push('street order');
  if (f.blockW > f.blockL + 1e-9) bad.push('block sides'); if (f.floorsMax < f.floors) bad.push('floorsMax');
  const u = f.use, s = u.home + u.shop + u.office + u.work + u.civic; if (Math.abs(s - 1) > 1e-6) bad.push('use ' + s);
  return bad;
}
