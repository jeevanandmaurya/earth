import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TYPES, SHARES, SOCIETY, types, homes, others, regionOf } from '../tools/building-mix.mjs'
const json = p => JSON.parse(readFileSync(new URL('../data/facts/' + p, import.meta.url), 'utf8')), SIZES = json('building_sizes.json').classes, STREETS = json('building_streets.json').kinds
const near = (a, b) => Math.abs(a - b) < .011, sum = o => Object.values(o).reduce((a, b) => a + b, 0), at = (o, p) => { const [k, r] = p.split('/'); return r ? o[k].in[r] : o[k] }

test('every building type is whole: sizes in order, shares that add up, known regions', () => {
  assert.ok(types().length >= 40 && types().length <= 60)
  for (const [n, t] of types()) {
    for (const k of ['short_m', 'long_m', 'storeys', 'storey_m', 'roofs', 'pitch_deg', 'short_to_street', 'road_line_m', 'front_garden_m', 'side_gap_m', 'joined', 'court', 'bay_m', 'glass', 'walls', 'roof_cover', 'door', 'parts', 'when']) assert.ok(t[k] !== undefined, `${n} has no ${k}`)
    for (const k of ['short_m', 'long_m', 'storeys', 'pitch_deg', 'road_line_m', 'front_garden_m', 'side_gap_m']) assert.ok(t[k].length === 3 && t[k][0] <= t[k][1] && t[k][1] <= t[k][2], `${n}.${k}`)
    for (const i of [0, 1, 2]) assert.ok(t.short_m[i] <= t.long_m[i], `${n} short over long`)
    for (const k of ['roofs', 'walls', 'roof_cover', 'joined']) assert.ok(Math.abs(sum(t[k]) - 1) < .05, `${n}.${k} adds to ${sum(t[k])}`)
    for (const v of [...Object.values(t.parts), t.glass, t.court, t.short_to_street]) assert.ok(v >= 0 && v <= 1, n)
    for (const k of ['dens', 'income', 'built']) if (t.when[k]) assert.ok(t.when[k].every((v, i, a) => !i || a[i - 1] <= v), `${n}.when.${k}`)
    for (const o of [t.when.region, t.per?.n]) if (o && typeof o === 'object') { assert.ok('default' in o, n); for (const k in o) assert.ok(k === 'default' || SHARES.relation.region_of[k] || SOCIETY.countries[k], `${n}: ${k}`) }
    let g = TYPES[t.extends]; while (g.extends) g = TYPES[g.extends]; assert.equal(g, TYPES.building)
    if (t.counts_as) assert.ok(t.counts_as in SHARES.types)
  }
})
test('what is marked as measured is what the facts files say', () => {
  for (const [n, t] of types()) if (t.measured) for (const f of t.measured.fields) {
    if (f === 'short_m' || f === 'long_m' || f === 'storeys') assert.deepEqual(t[f], at(SIZES, t.measured.size)[f], `${n}.${f}`)
    if (f === 'court') assert.ok(near(t.court, at(SIZES, t.measured.size).court.share), n)
    if (f === 'road_line_m' || f === 'side_gap_m') assert.deepEqual(t[f], at(STREETS, t.measured.street)[f], `${n}.${f}`)
  }
})
test('every country gets homes that add to 100, in town and country side', () => {
  for (const iso of Object.keys(SOCIETY.countries)) if (regionOf(iso)) for (const [place, dens] of [['urban', 8000], ['rural', 60]]) {
    const h = homes({ iso, place, dens }).homes; assert.ok(Math.abs(sum(h) - 100) < .01, `${iso} ${place}`); for (const v of Object.values(others({ iso, place, dens }))) assert.ok(v > 0 && v < 5000, iso)
  }
})
test('known places get their own types', () => {
  const top = (iso, place, dens, climate) => Object.entries(homes({ iso, place, dens, climate }).homes).sort((a, b) => b[1] - a[1]).map(x => x[0])
  assert.equal(top('MNG', 'rural', 1, 'BSk')[0], 'yurt'); assert.equal(top('KHM', 'rural', 90, 'Aw')[0], 'stilt_house'); assert.equal(top('HKG', 'urban', 60000, 'Cwa')[0], 'high_tower')
  assert.ok(top('VNM', 'urban', 20000, 'Aw').slice(0, 2).includes('tube_house')); assert.ok(top('FRA', 'urban', 25000, 'Cfb').slice(0, 2).includes('perimeter_block')); assert.equal(top('RUS', 'rural', 10, 'Dfb')[0], 'timber_village_house')
  assert.deepEqual(top('USA', 'urban', 1500, 'Cfa').slice(0, 2).sort(), ['bungalow', 'detached_house']); assert.equal(top('GBR', 'urban', 5000, 'Cfb')[0], 'row_house')
})
