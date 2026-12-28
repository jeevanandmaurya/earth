// Which building types stand at a place, by data/objects/building_types.yaml. For a look at the numbers and as the plain form of the rule.
//   node tools/building-mix.mjs DEU urban 8000        country, urban or rural, people per km2; then optional climate=Dfb year=1960
import { readFileSync } from 'node:fs'
import yaml from 'js-yaml'
const at = p => new URL('../data/' + p, import.meta.url)
export const TYPES = yaml.load(readFileSync(at('objects/building_types.yaml'), 'utf8')), SOCIETY = yaml.load(readFileSync(at('anthroposphere/society.yaml'), 'utf8')), SHARES = JSON.parse(readFileSync(at('facts/dwelling_shares.json'), 'utf8'))
const REGION = {}; for (const [r, l] of Object.entries(SHARES.relation.region_of)) for (const c of l.split(' ')) REGION[c] = r
export const regionOf = c => REGION[c]
export const types = () => Object.entries(TYPES).filter(([, t]) => t.counts_as || t.per)
export const society = c => Object.fromEntries(SOCIETY.columns.map((k, i) => [k, SOCIETY.countries[c].v[i]]))
const pick = (t, c) => typeof t === 'number' ? t : t[c] ?? t[REGION[c]] ?? t.default
export function ramp([a, b, c, d], x, log) { if (x <= a || x >= d) return 0; if (log) [a, b, c, d, x] = [a, b, c, d, x].map(Math.log); return x < b ? (x - a) / (b - a) : x > c ? (d - x) / (d - c) : 1 }
export function who(s, of) { const work = .42; return of === 'people' ? 1 : of === 'young' ? s.young / 100 : ['farm', 'industry', 'services'].includes(of) ? work * s[of] / 100 : (of === 'christians' ? Math.min(100, s.cath + s.prot + s.chri) : s[of]) / 100 }
// p: { iso, place, dens, climate, year }
export function factor(t, p) {
  const w = t.when, s = society(p.iso); let f = 1
  if (w.dens) f *= ramp(w.dens, p.dens, true)
  if (w.income) f *= ramp(w.income, s.income, true)
  if (w.built && p.year) f *= ramp(w.built, p.year)
  if (w.place) f *= w.place[p.place]
  if (w.region) f *= pick(w.region, p.iso)
  if (w.climate && p.climate) { let k = p.climate; while (k && !(k in w.climate)) k = k.slice(0, -1); f *= w.climate[k || 'default'] ?? 1 }
  if (w.religion) for (const [r, full] of Object.entries(w.religion)) f *= Math.min(1, who(s, r) / full)
  return f
}
export function homes(p) {
  const c = SHARES.countries[p.iso], own = c && c[p.place], base = own || (c ? c.all : SHARES.guessed[p.iso]), out = {}, lost = {}, T = TYPES.density_tilt, D = T.usual_dens
  // the density the shares speak of: town, country side, or the mean of both by how many live in towns
  const u = society(p.iso).urban / 100, usual = own ? D[p.place] : D.urban ** u * D.rural ** (1 - u), here = Math.min(T.clamp[1], Math.max(T.clamp[0], p.dens))
  const shares = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v * (here / usual) ** T[k]]))
  for (const [k, share] of Object.entries(shares)) {
    const l = types().filter(([, t]) => t.counts_as === k).map(([n, t]) => [n, t.weight * factor(t, p)]), sum = l.reduce((a, [, w]) => a + w, 0)
    if (!sum) { if (share) lost[k] = share; continue }
    for (const [n, w] of l) if (w) out[n] = share * w / sum
  }
  const all = Object.values(shares).reduce((a, b) => a + b), got = Object.values(out).reduce((a, b) => a + b, 0)
  for (const k in out) out[k] *= 100 / got
  for (const k in lost) lost[k] *= 100 / all
  return { homes: out, lost }
}
export function others(p, people = 100000) {
  const s = society(p.iso), out = {}
  for (const [n, t] of types()) if (t.per) { const k = people * who(s, t.per.of) / pick(t.per.n, p.iso) * factor(t, p); if (k > .05) out[n] = k }
  return out
}
if (process.argv[1]?.endsWith('building-mix.mjs')) {
  const [iso, place, dens, ...more] = process.argv.slice(2), o = Object.fromEntries(more.map(x => x.split('='))), p = { iso, place, dens: +dens, climate: o.climate, year: o.year && +o.year }, h = homes(p)
  const show = (l, d) => Object.entries(l).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${v.toFixed(d)}`).join(', ')
  console.log(`${iso} ${place} ${dens}/km2\n  homes %: ${show(h.homes, 1)}${Object.keys(h.lost).length ? '\n  no type fits: ' + show(h.lost, 1) : ''}\n  buildings for 100000 people: ${show(others(p), 1)}`)
}
