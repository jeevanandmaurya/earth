// Draws small plans (SVG) of quarters that come out of the rules: node docs/cloud/city-form/draw.mjs [name ...]
// Nothing here is a drawing by hand: facts -> cityForm -> blocks -> layBlock -> paths. Coordinates are whole decimetres, one <path> for each class.
import { writeFileSync } from 'node:fs'; import { cityForm, tradition } from '../../../web/src/rules/cityform.js'; import { blocks, layBlock, measure } from '../../../web/src/rules/block.js';
const LIMIT = 60000; // metres shown; bytes for a file
/** the facts of eight places; `iso` only picks the building custom of the region */
const PLANS = {
  'closed-19th-century': { say: 'Closed blocks of the 19th century: walls touch, courts inside', h: 11, iso: 'FR', density: 26000, income: 55000, pop: 10900000, dist: 2500, radius: 24000, year: 1870, slope: 1, temp: 12, rain: 640, lat: 48.9, use: 'home' },
  'small-plots-gaps': { say: 'Very small plots, narrow gaps between houses', h: 5, side: 200, iso: 'JP', density: 16000, income: 46000, pop: 37000000, dist: 9000, radius: 47000, year: 1955, slope: 1, temp: 16, rain: 1530, lat: 35.7, use: 'home' },
  'compound-houses': { say: 'Houses in walled yards, built up bit by bit', h: 7, iso: 'NG', density: 20000, income: 6000, pop: 15000000, dist: 9000, radius: 21000, year: 1975, slope: 0, temp: 27, rain: 1500, lat: 6.5, use: 'home' },
  'car-suburb': { say: 'Suburb made for the car: wide plots, front gardens, dead ends', h: 3, iso: 'US', density: 1400, income: 75000, pop: 4800000, dist: 21000, radius: 31000, year: 1985, slope: 1, temp: 24, rain: 200, lat: 33.4, use: 'home' },
  'panel-estate': { say: 'Estate of long blocks on common ground', h: 9, iso: 'RU', density: 11000, income: 38000, pop: 1500000, dist: 8000, radius: 13000, year: 1975, slope: 0, temp: 5, rain: 600, lat: 56, use: 'home' },
  'court-houses': { say: 'Houses round inner courts, dead-end lanes', h: 4, iso: 'MA', density: 40000, income: 9500, pop: 1200000, dist: 700, radius: 6500, year: 1300, slope: 3, temp: 18, rain: 480, lat: 34, use: 'home' },
  'steep-self-built': { say: 'Self-built on a steep slope: tiny plots, lanes', h: 6, side: 200, iso: 'BR', density: 45000, income: 9000, pop: 12500000, dist: 9000, radius: 25000, year: 1975, slope: 22, temp: 24, rain: 1200, lat: -22.9, use: 'home' },
  'tower-compound': { say: 'Towers and tall slabs in a green compound', h: 8, iso: 'CN', density: 24000, income: 28000, pop: 9000000, dist: 9000, radius: 17000, year: 2010, slope: 0, temp: 16, rain: 1100, lat: 30.6, use: 'home' }
};
const FLOORS = [[1, '#f6d9b8'], [2, '#eec08f'], [3, '#e2a169'], [5, '#cd7c48'], [8, '#ab5a33'], [14, '#7d3f28'], [1e9, '#4c2a20']], NAMES = ['1', '2', '3', '4-5', '6-8', '9-14', '15+'];
const GROUND = { garden: '#a9c98a', yard: '#e9dfc6', court: '#e9dfc6', paving: '#dfd6c2', bare: '#e3d2ad', parking: '#b9bcc0' }, STREET = '#e4e5e7';
/** a polygon as a closed path of whole steps of `u` decimetres */
function path(p, u = 1) { const q = v => Math.round(v * 10 / u) * u; let x = q(p[0]), y = q(p[1]), s = `M${x} ${y}l`, n = 0; for (let i = 2; i < p.length; i += 2) { const a = q(p[i]), b = q(p[i + 1]), dx = a - x, dy = b - y; if (!dx && !dy) continue; s += (n && dx >= 0 ? ' ' : '') + dx + (dy < 0 ? '' : ' ') + dy; x = a; y = b; n++; } return n > 1 ? s + 'z' : ''; }
export function plan(name, { say, h, iso, side: SIDE = 300 /* dense quarters are shown closer, to keep their files small */, ...facts }) {
  const form = cityForm({ ...facts, tradition: tradition(iso), h }), O = 150, W = SIDE + 2 * O, town = [-O, -O, W - O, -O, W - O, W - O, -O, W - O], cut = blocks(town, form, h); // a wider piece, so that the edge of the plan is no edge of the town
  const ground = {}, house = FLOORS.map(() => []), seen = b => { let a = 1e9, c = -1e9, e = 1e9, g = -1e9; for (let i = 0; i < b.length; i += 2) { a = Math.min(a, b[i]); c = Math.max(c, b[i]); e = Math.min(e, b[i + 1]); g = Math.max(g, b[i + 1]); } return c > 0 && a < SIDE && g > 0 && e < SIDE; }; let n = 0, foot = 0, floor = 0, land = 0;
  cut.blocks.forEach((b, i) => { if (!seen(b)) return; const r = layBlock(b, form, (h * 7919 + i * 104729) >>> 0), m = measure(r, b); let s = 0; for (let k = 0, j = b.length - 2; k < b.length; j = k, k += 2) s += b[j] * b[k + 1] - b[k] * b[j + 1]; s = Math.abs(s / 2); land += s; foot += m.cover * s; floor += m.far * s;
    for (const g of r.ground) if (seen(g.p)) (ground[g.kind] ||= []).push(g.p); for (const o of r.houses) if (seen(o.p)) { n++; house[FLOORS.findIndex(f => o.floors <= f[0])].push(o); } });
  const draw = (u, v) => { let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE * 10} ${SIDE * 10 + 230}" width="600" font-family="sans-serif" font-size="72"><title>${say}</title><path fill="#fff" d="M0 0h${SIDE * 10}v${SIDE * 10 + 230}h-${SIDE * 10}z"/><clipPath id="c"><path d="M0 0h${SIDE * 10}v${SIDE * 10}h-${SIDE * 10}z"/></clipPath><g clip-path="url(#c)"><path fill="${STREET}" d="M0 0h${SIDE * 10}v${SIDE * 10}h-${SIDE * 10}z"/>`;
    for (const k in ground) s += `<path fill="${GROUND[k] || '#e9dfc6'}" d="${ground[k].map(p => path(p, v)).join('')}"/>`;
    s += '<g stroke="#5b4638" stroke-width="2.5" stroke-linejoin="round" fill-rule="evenodd">'; house.forEach((l, i) => { if (l.length) s += `<path fill="${FLOORS[i][1]}" d="${l.map(o => path(o.p, u) + (o.hole ? path(o.hole, u) : '')).join('')}"/>`; }); s += '</g></g>';
    const y = SIDE * 10; s += `<g transform="translate(0 ${y})"><path stroke="#333" stroke-width="8" fill="none" d="M30 40v30h500v-30"/><text x="550" y="78">50 m</text>`; let x = 1010; s += `<text x="${x}" y="78">floors</text>`; x += 240; house.forEach((l, i) => { if (!l.length) return; s += `<path fill="${FLOORS[i][1]}" stroke="#5b4638" stroke-width="2.5" d="M${x} 24h60v60h-60z"/><text x="${x + 72}" y="78">${NAMES[i]}</text>`; x += 110 + NAMES[i].length * 40; });
    return s + `<text x="30" y="185" fill="#222">${say}</text></g></svg>\n`; };
  let out = draw(1, 1); for (const [u, v] of [[1, 5], [2, 10], [5, 20]]) if (out.length > LIMIT) out = draw(u, v);
  return { svg: out, form, houses: n, cover: foot / land, far: floor / land };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) { const only = process.argv.slice(2); for (const k in PLANS) if (!only.length || only.includes(k)) { const r = plan(k, PLANS[k]); writeFileSync(new URL(k + '.svg', import.meta.url), r.svg); console.log(`${k}.svg ${(r.svg.length / 1000).toFixed(1)} kB, ${r.houses} houses, covered ${r.cover.toFixed(2)}, floor area ratio ${r.far.toFixed(2)}, floors ${(r.far / r.cover).toFixed(1)}`); } }
