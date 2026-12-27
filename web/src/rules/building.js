// Which ordinary building stands at a place, and what it looks like. The kinds and their facts are data/objects/houses.yaml (homes) and the `premises` part of
// data/objects/towers.yaml (everything else); this file only turns facts of the place into a choice. No rule names a town. Everything follows from facts and hashes:
// the same question gives the same answer. Pure: workers, page, tools, tests. Numbers without a source named beside them are estimates.
//
// facts: { place: Place of objects.js, setting: 'farm'|'village'|'edge'|'town'|'core', income: GDP a person in 1000 international $, year: the newest a building may be,
//          rain: mm a year, snow: 0 none .. 1 months of deep snow, coldest, hottest: mean of the month, C, forest, clay: 0..1, rock: word, flood: 0..1, cyclone: bool }
// Only place and setting are needed; the rest is guessed from the climate code, and `income` then counts as 15.
import { hash, clamp } from '../math.js'; import { choose } from '../kit.js';

/** rain, snow, coldest, hottest of a usual place of each Koeppen group, used where a fact is missing */
const CLIMATE = { Af: [2500, 0, 25, 28], Am: [2300, 0, 23, 29], Aw: [1200, 0, 22, 30], BWh: [100, 0, 15, 35], BWk: [120, .1, -5, 26], BSh: [500, 0, 15, 32], BSk: [350, .2, -3, 25], Csa: [550, 0, 8, 28], Csb: [700, 0, 7, 21], Cwa: [1200, 0, 13, 30], Cwb: [900, 0, 11, 21], Cfa: [1200, .05, 6, 28], Cfb: [800, .1, 3, 18], Cfc: [1200, .2, 0, 12], Dfa: [850, .4, -6, 24], Dfb: [650, .6, -8, 20], Dfc: [500, .8, -18, 16], Dwa: [600, .3, -9, 25], Dwb: [500, .4, -16, 21], Dsa: [350, .5, -5, 26], Dsb: [500, .6, -8, 20], ET: [300, .8, -25, 7], EF: [150, 1, -40, -5], '': [800, .1, 5, 22] };
export function complete(f) {
  const c = f.place?.climate || '', d = CLIMATE[c] || CLIMATE[c.slice(0, 2)] || CLIMATE[''];
  return { setting: 'village', income: 15, year: 2026, rain: d[0], snow: d[1], coldest: d[2], hottest: d[3], forest: .2, clay: .4, rock: '', flood: 0, cyclone: false, ...f };
}

/** 1 inside [lo, hi], falling fast below and slowly above */
const fit = (v, [lo, hi]) => v < lo ? Math.pow(Math.max(v, .1) / lo, 3) : v > hi ? Math.pow(hi / v, 2) : 1;
const FLATS = new Set(['flats_block']), AT = { farm: 0, village: .2, edge: .5, town: 1, core: 1.4 }, NOTHING = [];

/** the kinds that can stand here with their weights, heaviest first: [[kind, weight]]. root: 'dwelling' or 'premises' */
export function weights(tree, facts, root = 'dwelling') {
  const f = complete(facts), p = f.place, out = [];
  for (const id of tree.leaves(root)) {
    const k = tree.kind(id), raw = tree.raw[id], P = k.parts; if (!tree.fits(raw, p)) continue;
    let w = tree.value(raw.share ?? 1, p) * (P.at?.[f.setting] ?? 0) * fit(f.income, P.income || [0, 200]);
    if (P.since > f.year) continue;
    const wall = k.vary.wall_mat || {}, timber = ((wall.timber_board || 0) + (wall.timber_log || 0) + (wall.timber_frame || 0)) / sum(wall);
    w *= 1 - timber * clamp((.15 - f.forest) * 5, 0, .7); // wood far from any forest costs more
    if (P.base === 'stilts' || P.base === 'platform') w *= (1 + 4 * f.flood) * (f.rain < 800 && f.flood < .3 ? .1 : 1); // houses stand high where water rises or the ground is damp
    if (P.mountain && f.snow < .4) w *= .02; // built for deep snow on slopes
    if (f.snow > .5 && (k.vary.roof?.flat || 0) / sum(k.vary.roof || {}) > .8 && !FLATS.has(raw.extends)) w *= .4;
    if (w > 0) out.push([k, w, FLATS.has(raw.extends)]);
  }
  // houses against flats: the share of people in flats of the country (Eurostat 2023 for Europe, estimates elsewhere), higher towards the centre
  if (root === 'dwelling') {
    const want = clamp(tree.value(tree.kind('dwelling').parts.flats, p) * (AT[f.setting] ?? 1), 0, .97), flats = out.reduce((s, e) => s + (e[2] ? e[1] : 0), 0), all = out.reduce((s, e) => s + e[1], 0);
    if (flats > 0 && flats < all) for (const e of out) e[1] *= e[2] ? want / (flats / all) : (1 - want) / (1 - flats / all);
  }
  return out.filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).map(([k, w]) => [k, w]);
}
const sum = o => Object.values(o).reduce((a, b) => a + b, 0) || 1;
const U = (h, i) => (hash(h, 401 + i) >>> 0) / 4294967296;
/** one kind of the list by a number 0..1 */
export function pickKind(list, r) { let t = 0; for (const [, w] of list) t += w; r *= t; for (const [k, w] of list) if ((r -= w) < 0) return k; return list.at(-1)?.[0] || null; }

/** least pitch in degrees each covering stays tight at. FAO, Farm structures, table 5.10 (https://www.fao.org/4/s1250e/S1250E0l.htm) for sheet 12, tiles 30, slate 25,
 *  wood shingle 35, palm 34, grass 45, earth 6, fibre cement 20; the others are estimates */
export const LEAST = { sheet_zinc: 12, sheet_painted: 12, clay_tile: 30, concrete_tile: 22, slate: 25, stone_slab: 20, wood_shingle: 35, thatch_palm: 34, thatch_reed: 45, thatch_grass: 45, earth: 6, fibre_cement: 20, asphalt_shingle: 18, seam_metal: 4, membrane: 2, concrete_slab: 0, glass: 18, plastic_film: 18, canvas: 25 };
const PITCHED = new Set(['gable', 'hip', 'half_hip', 'gablet', 'mansard', 'gambrel', 'pyramid', 'cone', 'vault', 'sawtooth', 'swept', 'swept_hip', 'shed', 'dome']);
const STONE = { limestone: ['#d9ccaa', '#c8bc9e'], sandstone: ['#c89a6a', '#b8865a'], granite: ['#a8a6a0', '#8f8c86'], basalt: ['#5a5856', '#6a6660'], slate: ['#6a6e72', '#7a7c7a'], tuff: ['#c0a878', '#a89870'], laterite: ['#9a5a3a', '#a86a42'] };
const SOIL = { laterite: ['#a85a38', '#b8683f'], loess: ['#c8a46e', '#b8965f'], sand: ['#d0b488', '#c4a574'], basalt: ['#6e5a4a', '#7a6450'] };
const pickOf = (a, r) => a[Math.min(a.length - 1, Math.floor(r * a.length))];
/** roof materials that the place allows, weighed again: earth washes away in rain, thatch goes as money comes, tiles need clay, slate its rock */
function covering(mix, f, r) {
  const o = {}; for (const [m, w] of Object.entries(mix)) o[m] = w * (m === 'earth' ? clamp((600 - f.rain) / 300, 0, 1) : m.startsWith('thatch') ? Math.exp(-f.income / 8) : m === 'clay_tile' ? .4 + 1.5 * f.clay : m === 'slate' && f.rock === 'slate' ? 4 : 1);
  return Object.values(o).some(w => w > 0) ? choose(o, r) : f.rain < 400 ? 'concrete_slab' : 'sheet_zinc';
}

/** what one building looks like. h: its own number; row: the number its row shares (the same as h where it stands alone) */
export function look(kind, facts, h, row = h) {
  const f = complete(facts), P = kind.parts, v = kind.vary, planned = P.row === 'planned', cornice = planned || P.row === 'cornice';
  const own = i => U(h, i), shared = i => U(planned ? row : h, i), level = i => U(cornice ? row : h, i), pick = (mix, r) => mix ? choose(mix, r) : null;
  // storeys: more where land is dear
  const [lo, hi] = v.storeys || v.floors || [1, 1], push = { farm: -.15, village: -.1, edge: 0, town: .1, core: .35 }[f.setting] || 0, floors = lo + Math.min(hi - lo, Math.floor(clamp(Math.pow(level(1), 1.3) + push, 0, .999) * (hi - lo + 1)));
  const floorM = (P.storey_m || P.floor_m || 2.8) + (f.hottest > 29 && (P.floor_m || 2.8) < 3.2 && (P.floor_m || 2.8) > 2.4 ? .15 : 0) + (level(2) - .5) * .2;
  // roof: family of the kind, a covering the place allows, the pitch that covering and the weather ask for
  let family = pick(v.roof, shared(3)) || 'gable', material = covering(v.roof_mat || { sheet_zinc: 1 }, f, shared(4));
  if (material === 'earth' && f.rain > 600) material = 'sheet_zinc';
  if (material === 'concrete_slab' && PITCHED.has(family) && family !== 'dome') material = P.court || kind.vary.roof_mat?.clay_tile ? 'clay_tile' : 'sheet_painted';
  if (family === 'flat' && !['concrete_slab', 'membrane', 'earth'].includes(material)) material = f.rain < 450 && (v.roof_mat?.earth) ? 'earth' : (v.roof_mat?.membrane ? 'membrane' : 'concrete_slab');
  let pitch = 0;
  if (family !== 'flat') {
    const least = LEAST[material] ?? 15, weather = least + 4 * clamp(f.rain / 1000, 0, 2) + 10 * f.snow;
    pitch = P.pitch ? P.pitch[0] + (P.pitch[1] - P.pitch[0]) * shared(5) : clamp(weather + (shared(5) - .5) * 8, Math.max(least, 6), 55);
    if (f.cyclone && family === 'gable' && shared(6) < .5) family = 'hip'; // hipped roofs stand storms better
  }
  const wet = clamp(f.rain / 1000, .25, 1.6), eave = clamp((P.eave_m ?? .4) * (family === 'flat' ? .4 : .5 + .5 * wet), 0, 1.6);
  // walls
  const mat = pick(v.wall_mat, shared(7)) || 'brick_rendered', earth = mat === 'adobe' || mat === 'rammed_earth' || mat === 'wattle_daub', stone = mat === 'rubble_stone' || mat === 'cut_stone';
  let wall = pickOf(v.walls || ['#cccccc'], own(8)); if (stone && STONE[f.rock]) wall = pickOf(STONE[f.rock], own(8)); if (earth && SOIL[f.rock]) wall = pickOf(SOIL[f.rock], own(8));
  const thick = earth ? .45 : stone ? (mat === 'cut_stone' ? .4 : .55) : f.coldest < -10 ? .5 : f.coldest < 0 ? .38 : /sheet|metal|board|bamboo|palm|felt|fibre|vinyl|glass/.test(mat) ? .12 : .25;
  let roofCol = pickOf(v.roofs || ['#888888'], shared(9)); if (material.startsWith('thatch')) roofCol = pickOf(['#8a7648', '#7a6a44', '#9a8a58'], own(9)); if (material === 'earth') roofCol = SOIL[f.rock]?.[0] || '#a87a52';
  // windows: small against cold and against glaring dry heat, large in the warm wet, larger since 2000
  const share = clamp((P.window ?? .15) * (f.coldest < -10 ? .8 : f.coldest > 18 ? 1.15 : 1) * (f.hottest > 30 && f.rain < 350 ? .75 : 1) * (f.year >= 2000 && f.income > 15 && (P.since || 0) >= 1975 ? 1.15 : 1) * (.85 + .3 * shared(10)), 0, .65);
  const words = f.place?.keys || NOTHING, is = w => words.includes(w), open = P.shop && f.setting !== 'farm' && own(11) < P.shop;
  const opening = share <= 0 ? 'none' : f.coldest > 18 && f.income < 25 && shared(12) < .5 ? 'jalousie' : share < .08 ? 'hole' : is('british_isles') || is('north_america') ? 'sash' : is('east_asia') || f.year >= 2000 && f.income > 20 ? 'sliding' : 'casement';
  const shutters = share > 0 && (P.since || 0) < 1975 && (f.place?.climate?.startsWith('Cs') || is('europe_south') || is('latin_america') || is('maghreb')) && shared(13) < .7;
  const bars = share > 0 && f.income < 35 && f.coldest > 5 && !shutters && own(14) < .75;
  // what stands under, before and beside
  let base = P.base || 'none'; if (base === 'plinth' && f.rain < 200) base = 'none'; if (base === 'none' && f.flood > .5) base = 'platform';
  const baseH = { none: 0, plinth: .25 + .3 * shared(15), stone_base: .8, platform: .5 + .6 * f.flood, stilts: 1.6 + 1.1 * shared(15), podium: 3.6, half_basement: 1.1, open_ground: 2.7 }[base] ?? 0;
  const ac = P.ac != null ? P.ac * clamp((f.hottest - 16) / 12, 0, 1) * clamp(f.income / 25, .1, 1) : clamp((f.hottest - 24) / 10, 0, 1) * clamp((f.income - 4) / 30, 0, .8);
  const things = { chimney: (P.chimney || 0) * (f.coldest < 8 ? 1 : .2), tank: (P.tank || 0) * clamp(1.3 - f.income / 80, .5, 1.3), ac, solar: (P.solar || 0) * (f.hottest > 18 ? 1 : .5), dish: (P.dish || 0) * clamp(1.4 - f.income / 60, .2, 1) };
  const has = {}; let i = 30; for (const t in things) has[t] = own(i++) < things[t];
  return {
    kind: kind.id, what: kind.what, floors, floorM, height: floors * floorM, size: kind.size_m, touch: P.touch || 0, court: !!P.court && kind.size_m[0] >= 8,
    roof: { family, pitch, material, colour: roofCol, eave, verge: eave * .6, parapet: family === 'flat' && (material === 'concrete_slab' || material === 'earth') ? .35 + .7 * own(16) : family === 'flat' ? .4 : 0 },
    wall: { material: mat, colour: wall, thick }, window: { share, family: opening, shutters, bars }, shop: !!open,
    base: { family: base, height: baseH }, porch: P.porch && P.porch !== 'none' && shared(17) < .85 ? P.porch : 'none', balcony: { family: floors > 1 || P.balcony === 'timber_gallery' ? P.balcony || 'none' : 'none', share: P.balconies || 0 },
    stair: P.stair && P.stair !== 'none' && (floors > 1 || baseH > .3) ? P.stair : 'none', cornice: cornice && family !== 'flat' || P.row === 'cornice' ? 'cornice' : family === 'flat' ? 'parapet' : 'none', corner: mat === 'cut_stone' ? 'quoins' : 'plain',
    fence: P.fence && P.fence !== 'none' && own(18) < .8 && f.setting !== 'core' ? P.fence : 'none', things: has, wear: clamp(.1 + f.rain / 6000 + (f.income < 5 ? .35 : f.income < 20 ? .2 : .05) + .3 * (own(19) - .5), 0, 1),
  };
}

/** kind and look of one building. root: 'dwelling' or 'premises'. list: weights() of these facts, to be worked out once a piece and reused. null: nothing fits */
export function building(tree, facts, h, row = h, root = 'dwelling', list = weights(tree, facts, root)) {
  let kind = pickKind(list, U(row, 0)); if (!kind) return null;
  if (!kind.parts.row) kind = pickKind(list, U(h, 0)); // only what is built as one, or along one line, is the same all along the row; else every plot has its own
  return look(kind, facts, h, row);
}
