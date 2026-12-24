// Checks docs/features/*.yaml against the format in docs/features/README.md:  node tools/check-features.mjs [file...]
import { readFileSync, readdirSync } from 'node:fs'; import { basename } from 'node:path'; import yaml from 'js-yaml';
const ROOT = new URL('../', import.meta.url), text = f => readFileSync(new URL(f, ROOT), 'utf8');
const ISO = new Set([...text('data/anthroposphere/countries.yaml').matchAll(/iso: \[?([A-Z]{3}(?:, *[A-Z]{3})*)/g)].flatMap(m => m[1].split(/, */))), BIOMES = new Set(Object.keys(yaml.load(text('data/biosphere/biomes.yaml'))));
const KG = new Set('Af Am As Aw BWh BWk BSh BSk Csa Csb Csc Cwa Cwb Cwc Cfa Cfb Cfc Dsa Dsb Dsc Dsd Dwa Dwb Dwc Dwd Dfa Dfb Dfc Dfd ET EF'.split(' '));
const pair = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && v[0] > 0 && v[0] <= v[1], filled = v => typeof v === 'string' && v.trim().length > 0;
/** problems in one parsed file, as readable lines */
export function check(d, seen = new Map(), file = '') {
  const bad = [], src = new Set(Object.keys(d?.sources || {}).map(String)); if (!d || !Array.isArray(d.features)) return ['no features list'];
  for (const k of ['subject', 'summary']) if (!filled(d[k])) bad.push(`${k} is missing`); for (const [k, s] of Object.entries(d.sources || {})) if (!/^https?:\/\//.test(s?.url || '')) bad.push(`source ${k}: no url`);
  const place = (w, id, k) => { if (!w || typeof w !== 'object' || !Object.keys(w).length) return bad.push(`${id}: ${k} says nothing`); for (const [q, v] of Object.entries(w)) { const all = (S, name) => { if (!Array.isArray(v)) return bad.push(`${id}: ${k}.${q} is not a list`); for (const x of v) if (!S.has(x)) bad.push(`${id}: ${k}.${q}: unknown ${name} ${x}`); };
    if (q === 'countries') all(ISO, 'country'); else if (q === 'climate') all(KG, 'climate'); else if (q === 'biomes') all(BIOMES, 'biome'); else if (q === 'months') { if (!Array.isArray(v) || v.some(m => !(m >= 1 && m <= 12))) bad.push(`${id}: ${k}.months`); } else if (q === 'boxes') { if (!Array.isArray(v) || v.some(b => !Array.isArray(b) || b.length !== 4 || !(b[0] < b[2] && b[1] < b[3] && b[0] >= -180 && b[2] <= 180 && b[1] >= -90 && b[3] <= 90))) bad.push(`${id}: ${k}.boxes must be [west, south, east, north]`); } else if (!['world', 'setting'].includes(q)) bad.push(`${id}: ${k}.${q} is not in the format`); } };
  for (const f of d.features) { const id = f.id || '(no id)'; if (!/^[a-z][a-z0-9_]*$/.test(f.id || '')) bad.push(`${id}: bad id`); if (seen.has(id)) bad.push(`${id}: also in ${seen.get(id)}`); seen.set(id, file);
    for (const k of ['name', 'recipe', 'check', 'now']) if (!filled(f[k])) bad.push(`${id}: ${k} is missing`); if (!pair(f.size_m)) bad.push(`${id}: size_m must be [min, max] in metres`); if (!(f.seen_from_m > 0)) bad.push(`${id}: seen_from_m`); place(f.where, id, 'where'); if (f.never) place(f.never, id, 'never'); if (!f.numbers || !Object.keys(f.numbers).length) bad.push(`${id}: no numbers`);
    if (![0, 1, 2, 3].includes(f.clue)) bad.push(`${id}: clue is 0..3`); if (!['done', 'partly', 'missing', 'wrong'].includes(f.status)) bad.push(`${id}: status`); if (!['measured', 'observed', 'estimated'].includes(f.sure)) bad.push(`${id}: sure`); if (f.sure !== 'estimated' && !f.sources?.length) bad.push(`${id}: ${f.sure} but no source`); for (const s of f.sources || []) if (!src.has(String(s))) bad.push(`${id}: source ${s} is not listed`);
    const w = f.where?.countries, n = f.never?.countries; if (w && n) for (const c of w) if (n.includes(c)) bad.push(`${id}: ${c} is both where and never`); }
  for (const [t, m] of Object.entries(d.tables || {})) for (const c of Object.keys(m || {})) if (/^[A-Z]{3}$/.test(c) && !ISO.has(c)) bad.push(`table ${t}: unknown country ${c}`);
  return bad;
}
export { ISO };
if (process.argv[1] && basename(process.argv[1]) === 'check-features.mjs') {
  const files = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(new URL('docs/features/', ROOT)).filter(f => f.endsWith('.yaml')).map(f => 'docs/features/' + f), seen = new Map(); let worst = 0, total = 0;
  for (const f of files) { let d; try { d = yaml.load(readFileSync(/^([a-z]:|\/)/i.test(f) ? f : new URL(f, ROOT), 'utf8')); } catch (e) { console.log(`${f}: does not parse: ${e.message.split('\n').slice(0, 3).join(' ')}`); worst = 1; continue; } const bad = check(d, seen, basename(f)), n = d?.features?.length || 0, by = k => Object.entries((d.features || []).reduce((a, x) => (a[x[k]] = (a[x[k]] || 0) + 1, a), {})).map(e => e.join(' ')).join(', '); total += n;
    console.log(`${basename(f)}: ${n} features (${by('status')}; ${by('sure')}), ${Object.keys(d.sources || {}).length} sources, tables ${Object.entries(d.tables || {}).map(([k, v]) => `${k} ${Object.keys(v).filter(c => ISO.has(c)).length}/${ISO.size}`).join(', ') || 'none'}`); for (const b of bad.slice(0, 40)) console.log('  ! ' + b); if (bad.length) { console.log(`  ${bad.length} problems`); worst = 1; } }
  console.log(`${total} features in ${files.length} files`); process.exitCode = worst;
}
