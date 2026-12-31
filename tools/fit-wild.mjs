// How many things of open country stand on a km2 that suits them, from counts: node tools/fit-wild.mjs [write]
//   number of real ones in a country (data/facts/wild_counts.json, wild_published.json)  /  ground of that country that the placing rule takes (data/facts/wild_ground.json, made by tools/wild-ground.mjs)
// Things on hilltops come once to a top: there the number is turned into the chance that a top has one. With "write" the lines of data/objects/wild.yaml are changed.
import { readFileSync, writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const at = f => new URL('../' + f, import.meta.url), json = f => JSON.parse(readFileSync(at(f), 'utf8'));
const G = json('data/facts/wild_ground.json').countries, C = json('data/facts/wild_counts.json').countries, P = json('data/facts/wild_published.json').numbers, ALL = Object.keys(C);
const tag = (...k) => iso => k.reduce((n, q) => n + (C[iso]?.[q] || 0), 0), only = (f, ...l) => iso => l.includes(iso) ? f(iso) : 0, not = (f, ...l) => iso => l.includes(iso) ? 0 : f(iso);
/** kind -> number in a country; or a list of [countries, number together]. rest: what other countries get, a share of the middle of those counted */
export const NUMBERS = {
  cairn: { n: tag('cairn'), rest: .25 }, trig_pillar: { n: iso => P.trig_pillars[iso] || tag('trig')(iso), rest: 0 }, summit_cross: { n: tag('summit_cross') }, way_post: { n: tag('guidepost') },
  hut_ruin: { n: iso => Math.max(0, tag('ruin')(iso) - tag('castle_ruin')(iso)), rest: .5 }, tower_ruin: { n: tag('castle_ruin') }, temple_ruin: { n: tag('temple', 'temple2') },
  stone_circle: { list: [[['GBR', 'IRL'], P.stone_circles['GBR+IRL']], [['SEN', 'GMB'], P.stone_circles['SEN+GMB']]], n: not(tag('stone_circle'), 'GBR', 'IRL', 'SEN', 'GMB') }, dolmen: { list: [[['KOR', 'PRK'], P.dolmens['KOR+PRK']]], n: not(tag('dolmen'), 'KOR', 'PRK') },
  lighthouse: { n: tag('lighthouse'), rest: 1 }, mountain_hut: { n: tag('alpine_hut') }, high_seat: { n: tag('hunting_stand') }, fire_tower: { n: only(tag('watchtower', 'lookout'), 'USA', 'CAN', 'POL', 'PRT', 'ESP', 'DEU', 'EST', 'LVA', 'LTU', 'AUS', 'RUS', 'UKR', 'SWE', 'FIN', 'TUR', 'FRA', 'ITA', 'JPN', 'GRC') },
  dutch_mill: { n: only(tag('windmill'), 'NLD', 'BEL', 'DNK', 'DEU', 'GBR', 'SWE', 'FIN', 'EST', 'LVA', 'LTU', 'FRA', 'POL', 'IRL', 'UKR', 'HUN', 'ROU') }, white_mill: { n: only(tag('windmill'), 'GRC', 'ESP', 'PRT', 'TUR', 'ITA', 'MLT') },
  lifeguard_tower: { n: tag('lifeguard'), rest: .2 }, beach_hut: { n: iso => tag('beach_hut')(iso) / 6 /* six to a row */ }, picnic_table: { n: tag('picnic'), rest: .1 },
  quarry: { n: tag('quarry'), rest: .5 }, observatory: { n: tag('observatory'), rest: .2 }, dish: { n: tag('telescope'), rest: .2 }, ski_lift: { n: tag('chair_lift') }, ferris_wheel: { n: tag('wheel'), rest: .5 }, coaster: { n: tag('coaster'), rest: .5 },
  summer_farm: { list: [[['AUT'], P.alpine_pastures.AUT], [['CHE'], P.alpine_pastures.CHE]] }, ger: { list: [[['MNG'], P.herding_households.MNG]] },
  sea_stack: { list: [[['GBR', 'IRL'], P.sea_stacks['GBR+IRL']]], rest: 1 }, sea_arch: { n: not(tag('arch'), 'USA', 'CHN', 'JOR', 'DZA', 'SAU', 'CHE', 'AUT', 'TCD', 'EGY', 'NAM'), rest: .5 }, erratic: { n: only(tag('stone'), 'DEU', 'DNK', 'POL', 'EST', 'LVA', 'LTU', 'SWE', 'FIN', 'NOR', 'GBR', 'IRL', 'RUS', 'USA', 'CAN') },
};
const seenOf = g => Object.values(g.seen || {}).reduce((a, b) => a + b, 0), pool = {}, mean = (id, t, what) => pool[id + t + what] ??= (() => { let a = 0, b = 0; for (const c in G) { const s = G[c].seen?.[t]; if (!s) continue; a += (G[c][what]?.[id]?.[t] || 0) * s; b += s; } return b ? a / b : 0; })();
/** km2 of a country that suit a kind; few tries are drawn a little toward the mean of all countries */
const SAME = { ger: 'black_tent' }; /* kinds with the same needs as one that was measured */
const suits = (iso, name, what = 'share') => { const id = SAME[name] || name, g = G[iso]; if (!g) return 0; let s = 0; for (const t in g.km2) { const n = g.seen?.[t] || 0, k = 12; s += g.km2[t] * ((g[what]?.[id]?.[t] || 0) * n + mean(id, t, what) * k) / (n + k); } return s; };
const SEA = new Set(['lighthouse', 'lifeguard_tower', 'beach_hut', 'sea_stack', 'sea_arch']); export const capped = [];
export function fit(id) {
  const r = NUMBERS[id], out = {}, tops = Object.values(G).some(g => g.tops?.[id]); const one = (l, n) => { const a = l.reduce((s, c) => s + suits(c, id), 0); if (!(a > 0)) return null; if (!tops) return n / a; const t = l.reduce((s, c) => s + suits(c, id, 'tops'), 0); return -Math.log(1 - Math.min(.95, n / t)) * t / a; };
  for (const [l, n] of r.list || []) { const d = one(l, n); if (d) for (const c of l) out[c] = d; } if (r.n) for (const c of ALL) if (!(c in out) && G[c]) { const n = r.n(c); if (n > 0) { const d = one([c], n); if (d) out[c] = d; } }
  for (const c in out) if (SEA.has(id) && !G[c].km2.sea) delete out[c]; // no sea, no things of the sea: what the map has there stands on lakes
  // ground met only once or twice gives wild numbers. Where less than a five-hundredth of a country suits a thing, it gets at most three times the middle of the countries with enough ground; a hundredth of the middle is nothing
  const land = c => G[c].km2.inland + G[c].km2.shore + (SEA.has(id) ? G[c].km2.sea : 0), sure = Object.keys(out).filter(c => tops || suits(c, id) > land(c) * (SEA.has(id) ? .0004 : .002)), sort = l => l.map(c => out[c]).sort((a, b) => a - b), w = sort(sure.length > 4 ? sure : Object.keys(out)), mid = w[w.length >> 1];
  for (const c in out) if (id !== 'beach_hut' && !sure.includes(c) && out[c] > mid * 3) { capped.push(`${id} ${c}`); out[c] = mid * 3; } else if (out[c] < mid / 100) out[c] = 0; const v = sort(Object.keys(out)); return { out, rest: r.rest ? v[v.length >> 1] * r.rest : 0, zero: r.rest && r.n && !r.list ? ALL.filter(c => G[c] && !(c in out)) : [] };
}
/** { 'AUT CHE': .4, default: .1 }: countries that differ by less than a fifth share a number */
export const group = ({ out, rest, zero }) => { const f = x => x >= 100 ? Math.round(x / 10 ** (Math.floor(Math.log10(x)) - 1)) * 10 ** (Math.floor(Math.log10(x)) - 1) : +x.toPrecision(2), o = { default: f(rest) }, L = Object.entries(out).sort((a, b) => a[1] - b[1]); for (let i = 0; i < L.length;) { let j = i; if (!L[i][1]) { while (j < L.length && !L[j][1]) j++; zero = [...zero, ...L.slice(i, j).map(e => e[0])]; i = j; continue; } while (j < L.length && L[j][1] < L[i][1] * 1.4) j++; const q = L.slice(i, j), m = Math.exp(q.reduce((s, e) => s + Math.log(e[1]), 0) / q.length); o[q.map(e => e[0]).sort().join(' ')] = f(m); i = j; } zero = rest ? zero : []; if (zero.length) o[zero.sort().join(' ')] = 0; return o; };
export const line = o => '{ ' + Object.entries(o).map(([k, v]) => `${/ /.test(k) ? `'${k}'` : k}: ${v}`).join(', ') + ' }';
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let y = readFileSync(at('data/objects/wild.yaml'), 'utf8'); for (const id in NUMBERS) { const o = line(group(fit(id))), re = new RegExp(`^(${id}: .*?amount: \\{ per_km2: )(\\{[^}]*\\}|[\\d.]+)`, 'm'), m = re.exec(y); console.log(id.padEnd(15), o.length > 330 ? o.slice(0, 330) + ' ...' : o); if (!m) console.log('   NO LINE'); else y = y.replace(re, (_, a) => a + o); } console.log('held back:', capped.join(', ')); // does the rule put as many there as were counted? In the countries counted, and in all
  console.log('\nplaced / counted'); for (const id in NUMBERS) { const f = fit(id), r = NUMBERS[id], tops = Object.values(G).some(g => g.tops?.[id]); let a = 0, b = 0; for (const c in f.out) { const n = r.list?.some(l => l[0].includes(c)) ? 0 : r.n?.(c) || 0; if (!n) continue; b += n; const A = suits(c, id), t = tops ? suits(c, id, 'tops') : 0; a += tops ? t * (1 - Math.exp(-f.out[c] * A / t)) : f.out[c] * A; } if (b) console.log(id.padEnd(15), Math.round(a), '/', Math.round(b), (100 * a / b).toFixed(0) + ' %'); }
  if (process.argv[2] === 'write') writeFileSync(at('data/objects/wild.yaml'), y);
}
