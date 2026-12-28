// Where the numbers of every object come from: node tools/basis.mjs [e]   prints the count by family, with "e" every guess.
import { readFileSync } from 'node:fs'; import { load } from 'js-yaml';
export const ASPECTS = ['amount', 'look', 'variety'], WORDS = { m: 'measured', o: 'observed', e: 'estimated' };
const at = f => new URL('../' + f, import.meta.url), yaml = f => load(readFileSync(at(f), 'utf8'));
/** { kinds: [{ id, family, amount: [letter, source, who says it], look, variety }], problems } */
export function basis(objects = JSON.parse(readFileSync(at('build/earth.json'))).spheres.objects, B = yaml('data/facts/basis.yaml')) {
  const raw = {}, family = {}, problems = []; for (const f in objects) if (typeof objects[f] === 'object') for (const id in objects[f]) if (objects[f][id] && typeof objects[f][id] === 'object') { raw[id] = objects[f][id]; family[id] = f; }
  for (const id in B) { if (!raw[id]) problems.push(`${id} is no kind`); for (const a in B[id]) if (!ASPECTS.includes(a) || !/^[moe]( .+)?$/.test(B[id][a])) problems.push(`${id}.${a}: ${B[id][a]}`); }
  const kinds = []; for (const id in raw) { if (raw[id].group || raw[id].building || family[id] === 'houses' && id !== 'yard_shed') continue; const k = { id, family: family[id] }; for (const a of ASPECTS) { let n = id; while (n && !B[n]?.[a]) n = raw[n]?.extends; if (!n) { problems.push(`${id}: nothing says where its ${a} comes from`); k[a] = ['?', '', '']; } else k[a] = [B[n][a][0], B[n][a].slice(2), n]; } kinds.push(k); }
  return { kinds, problems };
}
/** the names a source line points to: { F: [...], T: [...], facts: [...] } */
export const named = B => { const o = { F: new Set(), T: new Set(), facts: new Set() }; for (const id in B) for (const a in B[id]) { const [, t, n] = /^[moe] (F|T|facts\/)\s?([\w.]+)/.exec(B[id][a]) || []; if (t) o[t.replace('/', '')].add(n); } return o; };
export const guesses = k => k.kinds.reduce((n, q) => n + ASPECTS.filter(a => q[a][0] === 'e').length, 0);
if (process.argv[1]?.endsWith('basis.mjs')) {
  const r = basis(), F = {}; for (const k of r.kinds) for (const a of ASPECTS) { const o = (F[k.family] ||= { kinds: 0, amount: {}, look: {}, variety: {} }); if (a === 'amount') o.kinds++; o[a][k[a][0]] = (o[a][k[a][0]] || 0) + 1; }
  console.log('family      kinds | ' + ASPECTS.map(a => a.padEnd(15)).join('| ') + ' (measured observed estimated)'); for (const f in F) console.log(f.padEnd(12) + String(F[f].kinds).padStart(5) + ' | ' + ASPECTS.map(a => ['m', 'o', 'e'].map(l => String(F[f][a][l] || 0).padStart(4)).join('').padEnd(15)).join('| '));
  console.log(`${guesses(r)} of ${r.kinds.length * 3} are guesses`); if (r.problems.length) console.log(r.problems.join('\n')); if (process.argv[2] === 'e') for (const a of ASPECTS) console.log(`\n${a}: ` + r.kinds.filter(k => k[a][0] === 'e').map(k => k.id).join(' '));
}
