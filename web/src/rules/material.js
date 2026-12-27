// How a surface looks, from a few numbers: one pattern for every wall, roof and road, and one step that makes it old.
// Pure functions without libraries: page, worker or Node. The same formulas in GLSL: web/src/shaders/material.js (tests/rules.material.test.mjs compares them).
// Two promises: (1) everything is an average over the width of a pixel, so a pattern goes over into its mean colour and never flickers;
// (2) the mean does not change on the way: every noise has the mean 0 and every stain covers exactly the share it is given.
const { floor, min, max, abs, sin, cos, exp, sqrt, PI, imul } = Math;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, step3 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fract = x => x - floor(x), mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k], luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];

// ---------------------------------------------------------------- chance and noise
const bits = x => { x ^= x >>> 15; x = imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = imul(x, 0x297A2D39); return (x ^ (x >>> 15)) >>> 0; };
/** a fixed number for a cell of a grid, evenly spread from -.5 to .5. Whole-number arithmetic, so the graphics card gives the very same */
export const cell = (i, j, s) => (bits(imul(i | 0, 0x9E3779B1) ^ imul(j | 0, 0x85EBCA77) ^ imul(s | 0, 0xC2B2AE3D)) >>> 8) / 16777216 - .5;
/** smooth noise -.5 .. .5 with the mean 0, and its slopes along x and y */
export function noise(x, y, s) { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = cell(i, j, s), b = cell(i + 1, j, s), c = cell(i, j + 1, s), d = cell(i + 1, j + 1, s), k = a - b - c + d; return [a + (b - a) * u + (c - a) * v + k * u * v, 6 * f * (1 - f) * (b - a + k * v), 6 * g * (1 - g) * (c - a + k * u)]; }
/** two sizes of noise together, spread evenly over 0..1: a share s of all points lies below s (worst error 0.0005) */
export function even(x, y, s) { const t = 2 * (.65 * noise(x, y, s)[0] + .35 * noise(x * 2.7 + 3.1, y * 2.7 + 5.7, s + 1)[0]), q = t * t; return clamp(.5 + t * (1.151978 + q * (-1.216135 + q * (.475405 + q * (.475033 - .414104 * q)))), 0, 1); }
/** a stain that covers exactly the share s of all points; e: how soft its edge is. u: from even() */
export function stain(u, s, e) { e = min(e, min(s, 1 - s)) + 1e-5; return clamp((s + e - u) / (2 * e), 0, 1); }
/** 1 while a thing is well larger than a pixel, 0 before it could flicker. t: pixel / size of the thing */
export const near = t => 1 - step3(.35, .8, t);

// ---------------------------------------------------------------- the one pattern
/** share of a window a wide that lies on a line w wide, d away from its middle */
const lap = (d, w, a) => clamp((.5 * (w + a) - d) / a, 0, min(1, w / a));
/** the same for a place x between two lines, P apart */
const between = (x, P, w, a) => min(1, lap(abs(x), w, a) + lap(abs(P - x), w, a));
export const PROFILE = { flat: 0, lapped: 0, ribbed: 0, round: 1, pillow: 2 };
/** the numbers of one material (data/anthroposphere/building_materials.yaml) as the 28 the shader reads: see `Mat` in web/src/shaders/material.js */
export function pack(m) {
  const [L, H] = m.unit_m || [0, 0], lo = m.low || m.albedo, hi = m.high || m.albedo, g = m.grain || [0, 0], A = m.age || {};
  return [...m.albedo, m.rough, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], m.vary || 0, ...(m.joint || m.albedo), m.wet ?? .7, L || 0, H || 0, m.joint_m || 0, m.bond || 0,
    PROFILE[m.profile] || 0, (m.relief_m || 0) * (m.profile === 'ribbed' ? -1 : 1), g[0] / 1000, g[1], m.f0 ?? .04, m.metal || 0, A.soot || 0, A.moss || 0, A.fade || 0, A.rust || 0, A.streak || 0, 0];
}
/** what a packed material looks like from far away, in dry and clean state */
export function mean(M) { const [L, H, w] = [M[12], M[13], M[14]]; if (!(H > 0)) return M.slice(0, 3); const j = 1 - (1 - min(1, w / H)) * (1 - (M[16] === 1 ? 0 : min(1, w / L))); return mix3(M, M.slice(8, 11), j); }
/** the surface at a place. M: packed material; u, v: metres along and up; a, b: width and height of the pixel on the surface, metres; seed: whole number of the house.
 *  Returns colour (linear), roughness, slopes of the relief along u and v, share of joint */
export function pattern(M, u, v, a, b, seed) {
  const L = M[12], H = M[13], w = M[14], bond = M[15], kind = M[16], relief = M[17]; let c = [M[0], M[1], M[2]], rough = M[3], su = 0, sv = 0, j = 0; const vary = M[7];
  if (H > 0) {
    const kv = near(b / H), ku = min(kv, near(a / L)), odd = bond < 0; let x = u, y = v;
    if (odd && kv > 0) { x += H * .7 * noise(u / (H * 2.3), v / (H * 2.3), seed + 5)[0]; y += H * .7 * noise(u / (H * 1.9), v / (H * 1.9), seed + 6)[0]; }
    y /= H; let r = floor(y), e0 = 0, e1 = 1; // the course: edges of odd courses move by up to a quarter
    if (odd) { const at = k => k + .5 * cell(k, 0, seed + 1); if (y < at(r)) r -= 1; else if (y >= at(r + 1)) r += 1; e0 = at(r) - r; e1 = at(r + 1) - r; }
    const y0 = (y - r - e0) * H, hh = (e1 - e0) * H; x = x / L + (odd ? cell(r, 7, seed + 1) : fract(r * bond)); let i = floor(x), d0 = 0, d1 = 1;
    if (odd) { const at = k => k + .6 * cell(k, r, seed + 2); if (x < at(i)) i -= 1; else if (x >= at(i + 1)) i += 1; d0 = at(i) - i; d1 = at(i + 1) - i; }
    const x0 = (x - i - d0) * L, ww = (d1 - d0) * L, wu = kind === 1 ? 0 : w, ju = mix(min(1, wu / L), between(x0, ww, wu, a), ku), jv = mix(min(1, w / H), between(y0, hh, w, b), kv); j = 1 - (1 - ju) * (1 - jv);
    const t1 = 3.4641 * vary * cell(i, r, seed + 3) * ku, t2 = 2 * vary * cell(i, r, seed + 4) * ku; for (let k = 0; k < 3; k++) c[k] = max(0, c[k] * (1 + t1) + M[4 + k] * t2);
    if (kind === 1) { const q = PI * min(a / L, 1), S = q > .001 ? sin(q) / q : 1, f = 2 * PI * (x0 / ww), g = relief * PI / L; su -= g * sin(f) * S; c = scale(c, 1 + min(.35, 1.2 * relief / L) * cos(f) * S); rough = sqrt(sqrt(rough ** 4 + g * g * (1 - S * S))); }
    else if (kind === 2) { const p = 2 * x0 / ww - 1, q = 2 * y0 / hh - 1, A = min(.3, 2 * relief / H) * ku; su -= 8 * relief / L * p * p * p * ku; sv -= 8 * relief / H * q * q * q * ku; const iu = (1 - wu / ww) ** 2, iv = (1 - w / hh) ** 2; c = scale(c, (1 + A * (.2 * iu * iu - p * p * p * p)) * (1 + A * (.2 * iv * iv - q * q * q * q))); } // the shading has the mean 0 over the stone itself, not over its joints
    if (relief !== 0) { su -= relief * (between(x0 + a * .5, ww, wu, a) - between(x0 - a * .5, ww, wu, a)) / a * ku; sv -= relief * (between(y0 + b * .5, hh, w, b) - between(y0 - b * .5, hh, w, b)) / b * kv; }
  }
  const big = near(max(a, b) / 1.7); if (big > 0) c = scale(c, 1 + 1.2 * vary * noise(u / 1.7, v / 1.7, seed + 8)[0] * big); // slow change over the wall: what is left of the single bricks from afar
  const gs = M[18]; if (gs > 0) { const k = near(max(a, b) / gs) * M[19]; if (k > 0) { const g = noise(u / gs, v / gs, seed + 9); c = scale(c, 1 + 2 * k * g[0]); su += .3 * k * g[1]; sv += .3 * k * g[2]; } }
  return { c: mix3(c, [M[8], M[9], M[10]], j), rough, su, sv, j };
}
// ---- end of the pattern, which the shader has too

/** the `materials` table of building_materials.yaml with `extends` resolved (one level or more) */
export function library(raw) { const out = {}, get = id => { if (out[id]) return out[id]; const { extends: e, ...own } = raw[id]; return out[id] = e ? { ...get(e), ...own } : own; }; for (const id in raw) get(id); return out; }

// ---------------------------------------------------------------- age: the same pattern made old and wet
/** surf: from pattern(). E: { soot, moss, streak, fade, rust, dust, splash_m, wet } — ageing() of a material with readiness 1, plus wet 0..1 (rain now or just before).
 *  soil: linear colour of the dust of the place. v is the height above the ground. Each stain covers exactly its share, so far away it is its share of the colour. */
export function weather(M, surf, E, soil, u, v, a, b, seed) {
  let c = surf.c, rough = surf.rough; const p = max(a, b), at = (x, y, share, size, s) => share <= 0 ? 0 : mix(share, stain(even(x, y, s), share, .12), near(p / size));
  const fade = E.fade * M[24], grey = luma(c); c = mix3(c, [mix(c[0], grey, .5) * 1.12, mix(c[1], grey, .5) * 1.12, mix(c[2], grey, .5) * 1.12], fade);
  const soot = E.soot * M[22]; c = mix3(c, [.06, .058, .055], .75 * at(u / 1.3, v / 2.1, soot, 1.3, seed + 11));
  const run = E.streak * M[26]; c = mix3(c, [c[0] * .5, c[1] * .48, c[2] * .45], at(u / .14, v / 2.2, run, .14, seed + 13));
  const moss = E.moss * M[23], green = at(u / .35, v / .35, moss, .35, seed + 15); c = mix3(c, [.055, .07, .025], .85 * green); rough = mix(rough, 1, green);
  const rust = E.rust * M[25]; c = mix3(c, [.16, .06, .03], at(u / .5, v / 1.4, rust, .5, seed + 17));
  c = mix3(c, soil, E.dust);
  if (E.splash_m > 0) { const k = clamp(1 - v / E.splash_m, 0, 1); c = mix3(c, [soil[0] * .7, soil[1] * .7, soil[2] * .7], .6 * k * k); }
  const wet = E.wet || 0; c = scale(c, mix(1, M[11], wet)); rough = mix(rough, rough * .4, wet);
  return { c, rough, su: surf.su, sv: surf.sv, j: surf.j };
}
// ---- end of weathering

// ---------------------------------------------------------------- which material where
// A place is a set of facts: { rock (class of data/geosphere/rocks.yaml), rain (mm a year), temp (yearly mean C), forest 0..1, gdp (dollars a person, purchasing power),
// year (built), urban 0..1, coast_km, port_km, iso }. Every candidate gets a weight from those facts; custom (by country, from the data) multiplies it.
const up = (x, a, b) => step3(a, b, x), down = (x, a, b) => 1 - step3(a, b, x);
const HARD = { granite: 1, limestone: 1, sandstone: .9, schist: .8, basalt: .7, andesite: .7, shale: .25, sediment: .2, alluvium: .08, loess: .02 };
const CLAY = { alluvium: 1, loess: .9, shale: .9, sediment: .8, sandstone: .45, limestone: .4, schist: .35, andesite: .35, basalt: .3, granite: .3 };
export const STONE = { granite: 'stone_granite', limestone: 'stone_limestone', sandstone: 'stone_sandstone', sediment: 'stone_sandstone', shale: 'stone_dark_schist', schist: 'stone_dark_schist', basalt: 'stone_basalt', andesite: 'stone_basalt', alluvium: 'stone_granite', loess: 'stone_limestone' };
const fill = p => ({ rock: 'sediment', rain: 700, temp: 14, forest: .3, gdp: 12000, year: 1980, urban: .5, coast_km: 200, port_km: p.coast_km ?? 200, iso: '', ...p });
function weights(q) {
  const P = fill(q), poor = down(P.gdp, 2500, 16000), rich = up(P.gdp, 12000, 40000), old = down(P.year, 1890, 1960), modern = up(P.year, 1950, 1990), rural = 1 - P.urban;
  const dry = down(P.rain, 250, 800), wet = up(P.rain, 900, 2000), cold = down(P.temp, 3, 11), hot = up(P.temp, 18, 25), hard = HARD[P.rock] ?? .3, clay = CLAY[P.rock] ?? .5, trees = P.forest, reach = down(P.port_km, 100, 1200);
  const wall = {
    earth: (.02 + poor * (.3 + 1.2 * dry) * (.3 + .7 * rural)) * (1 - .8 * wet) * (1 - .6 * modern * (1 - poor)) * (1 - .7 * cold),
    stone: hard * (.05 + 1.2 * old + .25 * poor * rural * dry) * (1 - .5 * trees),
    wood: trees * trees * 3 * (.35 + .9 * cold + .5 * hot * poor + .3 * old) + .06 * up(P.gdp, 15000, 40000) * (.5 + .5 * reach), // sawn timber is also traded
    brick: clay * (.15 + .9 * up(P.gdp, 1200, 7000)) * (1 - .35 * dry) * (1 - .4 * cold * trees),
    block: up(P.gdp, 900, 5000) * modern * (.15 + .7 * down(P.gdp, 15000, 45000)) * (.5 + .5 * reach) * (1 - .5 * cold) * (.55 + .45 * P.urban),
    hollow: up(P.gdp, 1500, 7000) * modern * clay * .08 * (1 - .6 * cold),
    render: .1 + .5 * P.urban + .4 * dry * up(P.gdp, 3000, 15000) + .3 * old * P.urban,
    concrete: modern * P.urban * (.15 + .3 * hot), panel: up(P.year, 1955, 1968) * down(P.year, 1992, 2010) * P.urban * (.1 + .7 * cold) * (1 - .8 * up(P.gdp, 35000, 55000)), ceramic: .02 + .08 * modern * wet * P.urban,
  };
  const roof = {
    thatch: poor * poor * rural * (.3 + .7 * wet) * (1 - .6 * modern) * 1.2,
    metal: .06 + up(P.gdp, 700, 3000) * modern * (.35 + 1.1 * poor) * (.5 + .5 * reach),
    tile: clay * (.3 + .8 * old + .4 * (1 - cold)) * (1 - .5 * dry * poor) * (.2 + .8 * max(old, up(P.gdp, 1000, 6000))) * (1 - .75 * up(trees, .5, .85)), // kilns need fuel and buyers; in deep forest timber and leaves are nearer than clay
    slate: (P.rock === 'schist' || P.rock === 'shale' ? 1 : .03) * (.15 + 1.2 * old) * up(P.rain, 450, 900),
    concrete: modern * (.15 + .5 * P.urban + .9 * dry) * up(P.gdp, 1200, 6000) * (1 - .8 * cold) * (1 - .5 * wet * rich),
    bitumen: modern * up(P.gdp, 6000, 25000) * (.08 + .3 * P.urban * cold),
    wood: trees * trees * cold * (.2 + 1.5 * old),
    mud: poor * dry * rural * 1.2,
  };
  return { P, wall, roof, old };
}
const fit = (C, custom, iso) => { for (const c of custom || []) if (c.countries.includes(iso)) for (const k in c) if (k in { wall: 1, roof: 1 }) for (const n in c[k]) { if (n in C[k]) C[k][n] *= c[k][n]; else if (k === 'wall' && (n === 'wood_painted' || n === 'wood_grey')) C.wall.wood *= c[k][n]; } };
const norm = o => { let t = 0; for (const k in o) t += o[k]; for (const k in o) o[k] /= t; return o; };
/** shares of wall and roof materials at a place, keyed by names of building_materials.yaml. D: that file, parsed */
export function materialsAt(place, D = {}) {
  const C = weights(place), { P, old } = C; fit(C, D.custom, P.iso); norm(C.wall); norm(C.roof);
  const poor = down(P.gdp, 2500, 12000), buff = P.rock === 'limestone' || P.rock === 'loess' ? .7 : .05, cold = down(P.temp, 3, 11), wet = up(P.rain, 900, 2000), W = {}, R2 = {}, add = (o, k, v) => { if (v > 0) o[k] = (o[k] || 0) + v; }, w = C.wall, r = C.roof;
  add(W, P.rain < 400 ? 'adobe' : 'mud_plaster', w.earth); add(W, STONE[P.rock] || 'stone_sandstone', w.stone);
  add(W, 'brick_clamp', w.brick * poor * (1 - buff)); add(W, 'brick_red', w.brick * (1 - poor) * (1 - buff)); add(W, 'brick_buff', w.brick * buff);
  add(W, 'concrete_block', w.block); add(W, 'brick_hollow', w.hollow); add(W, P.temp > 18 ? 'render_white' : 'render_beige', w.render); add(W, 'concrete_cast', w.concrete); add(W, 'concrete_panel', w.panel); add(W, 'ceramic_tile', w.ceramic);
  add(W, P.gdp > 9000 || cold > .5 && P.gdp > 5000 ? 'wood_painted' : 'wood_grey', w.wood);
  add(R2, 'thatch_straw', r.thatch); add(R2, P.gdp > 20000 ? 'metal_painted' : 'metal_galv', r.metal); add(R2, P.year < 1970 || wet < .5 && P.gdp < 20000 ? 'tile_clay_barrel' : P.temp < 11 ? 'tile_clay_flat' : 'tile_clay_barrel', r.tile * (1 - .5 * up(P.gdp, 20000, 40000) * up(P.year, 1970, 2000))); add(R2, 'tile_concrete', r.tile * .5 * up(P.gdp, 20000, 40000) * up(P.year, 1970, 2000));
  add(R2, 'slate', r.slate); add(R2, 'concrete_cast', r.concrete); add(R2, 'bitumen_felt', r.bitumen); add(R2, 'wood_shingle', r.wood); add(R2, 'mud_plaster', r.mud);
  const road = P.gdp < 4000 && P.urban < .3 ? (P.temp > 18 && P.rain > 800 ? { laterite_road: .7, asphalt_old: .3 } : { gravel: .6, asphalt_old: .4 }) : old > .5 && P.urban > .5 ? { sett_stone: .6, asphalt_old: .4 } : { asphalt_old: .85 - .3 * up(P.gdp, 20000, 50000), asphalt_new: .15 + .3 * up(P.gdp, 20000, 50000) };
  return { wall: norm(W), roof: norm(R2), road };
}

// ---------------------------------------------------------------- one street: neighbours share
const pick = (o, r) => { let last; for (const k in o) { last = k; if ((r -= o[k]) < 0) return k; } return last; };
/** a house of a street. mix: from materialsAt; street, house: whole numbers. Seven houses in ten take the material of their street; painted walls take their colour from a few
 *  choices of the street. Returns { wall, roof, paint: name or null, colour: linear rgb of the wall face or null } */
export function house(mix, D, iso, street, n) {
  const u = (s, k) => cell(s, k, 97) + .5, share = (m, key) => u(n, key) < .7 ? pick(m, u(street, key)) : pick(m, u(n, key + 1)), wall = share(mix.wall, 1), roof = share(mix.roof, 3);
  let paint = null; const fam = /^render/.test(wall) ? 'render' : /^concrete_(cast|block|panel)/.test(wall) ? 'concrete' : wall;
  if (D.paints && /^(render|concrete|wood_painted)/.test(fam)) {
    const custom = D.paints.customs.find(c => c.countries.includes(iso) && c.on.includes(fam)), own = custom && u(street, 9) * .5 + u(n, 9) * .5 < custom.share;
    const table = own ? custom.colours : fam === 'concrete' && u(n, 11) < .5 ? null : D.paints.plain.share; if (table) paint = u(n, 5) < .5 ? pick(table, u(street, 6 + Math.floor((u(n, 7)) * 3))) : pick(table, u(n, 8));
  }
  return { wall, roof, paint, colour: paint ? D.paints.colours[paint] : null };
}

// ---------------------------------------------------------------- ageing: how much of each kind, from the place and the face
/** env: { years since built or cleaned, rain mm, rh 0..1, temp C, pm10 ug/m3, coast_km, dust 0..1 (bare dry land around), shade 0..1 (1: the side away from the noon sun), gdp }
 *  Returns shares 0..1 for a material's readiness m.age: { soot, moss, streak, fade, rust, dust, splash_m } */
export function ageing(m, env) {
  const E = { years: 15, rain: 700, rh: .65, temp: 14, pm10: 30, coast_km: 200, dust: 0, shade: .5, gdp: 12000, ...env }, A = m.age || {};
  const repaint = mix(25, 9, up(E.gdp, 3000, 40000)), painted = /render|paint/.test(env.name || ''), years = painted ? min(E.years, repaint) : E.years;
  const soot = (1 - exp(-3.96e-6 * E.pm10 * years * 365)) * (A.soot || 0) * (1 - .4 * up(E.rain, 600, 1800)); // dose-response of painted steel, ICP Materials
  const damp = up(E.rh, .6, .9) * up(E.rain, 400, 1600) * up(E.temp, -2, 10), moss = damp * (.25 + .75 * E.shade) * (1 - exp(-years / 8)) * (A.moss || 0) * .6;
  const streak = up(E.rain, 150, 1400) * (1 - exp(-years / 10)) * (A.streak || 0) * .45, fade = (1 - exp(-years / 12)) * (1 - .6 * E.shade) * (A.fade || 0);
  // zinc: the coating of cheap sheet (about 15 um a side) goes at a rate set by damp and salt air; red rust follows
  const rate = mix(.4, 1.5, up(E.rh, .45, .85)) + 4 * down(E.coast_km, .5, 8), rust = step3(.7, 2, years / (15 / rate)) * (A.rust || 0);
  const dust = E.dust * down(E.rain, 150, 900) * .5, splash = .15 + .35 * up(E.rain, 200, 1500) + .5 * up(E.rh, .7, .9) * up(years, 20, 60);
  return { soot, moss, streak, fade, rust, dust, splash_m: splash };
}

/** the table the shader reads under MATERIALS: one material (7 vec4) for each wall pattern of kit.js WALLS, in that order */
export const WALL_LOOK = { render: 'render_beige', brick: 'brick_red', boards: 'wood_painted', panel: 'concrete_panel', stone: 'stone_limestone', corrugated: 'metal_galv', tiles: 'ceramic_tile', planks: 'wood_grey', logs: 'wood_grey', infill: 'brick_hollow', mud: 'mud_plaster', curtain: 'ceramic_tile' };
export function wallTable(D, walls) { const M = library(D.materials), o = new Float32Array(walls.length * 28); walls.forEach((k, i) => o.set(pack(M[WALL_LOOK[k]]), i * 28)); return o; }
