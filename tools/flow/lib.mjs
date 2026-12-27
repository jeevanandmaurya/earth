// What all steps of the workflow share: files, hashes, fair chance, regions, and the generator without graphics. See tools/flow/README.md.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import yaml from 'js-yaml';

/** the folder of the project, with a slash at the end */
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const path = p => join(ROOT, p);
export const text = p => readFileSync(path(p), 'utf8');
export const has = p => existsSync(path(p));
export const json = p => JSON.parse(text(p));
export const yamlOf = p => yaml.load(text(p), { filename: p });
export const save = (p, v) => { mkdirSync(dirname(path(p)), { recursive: true }); writeFileSync(path(p), typeof v === 'string' ? v : JSON.stringify(v, null, 1) + '\n'); };

const SKIP = new Set(['node_modules', '.git', 'build']);
/** all files under a folder, as paths from the project with forward slashes, in a fixed order */
export function walk(dir = '') { const out = []; const go = d => { for (const n of readdirSync(join(ROOT, d)).sort()) { if (SKIP.has(n)) continue; const p = d ? d + '/' + n : n; statSync(join(ROOT, p)).isDirectory() ? go(p) : out.push(p); } }; if (existsSync(join(ROOT, dir))) go(dir.replace(/\/$/, '')); return out; }
/** files that fit patterns such as data/**\/*.yaml (** any folders, * anything but a slash) */
export function glob(patterns) { const out = new Set(); for (const p of [].concat(patterns)) { if (!/[*?]/.test(p)) { if (has(p)) statSync(path(p)).isDirectory() ? walk(p).forEach(f => out.add(f)) : out.add(p); continue; } const base = p.slice(0, p.search(/[*?]/)).replace(/[^/]*$/, ''), re = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0001/g, '(?:.*/)?') + '$'); for (const f of walk(base)) if (re.test(f)) out.add(f); } return [...out].sort(); }
/** one short hash of the contents of files (line ends do not count, so Windows and Linux agree) and of anything else that matters */
export function hash(files, more = '') { const h = createHash('sha256'); for (const f of files) { h.update(f + '\0'); let b = readFileSync(path(f)); if (/\.(mjs|js|yaml|yml|json|md|csv|css|html|txt)$/.test(f)) b = Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n')); h.update(b); } h.update('\0' + (typeof more === 'string' ? more : JSON.stringify(more))); return h.digest('hex').slice(0, 16); }

/** chance that can be repeated: the same seed gives the same numbers from 0 to 1 */
export function rng(seed) { let s = typeof seed === 'number' ? seed >>> 0 : parseInt(createHash('sha256').update(String(seed)).digest('hex').slice(0, 8), 16); return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** run fn for each item, at most n at a time, answers in order */
export async function pool(list, n, fn) { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(n, list.length)) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out; }
/** the same with worker threads: `file` (path from the project) has `export default async function (item, shared)`. A failed item gives { error } */
export async function workers(file, list, n = 2, shared = null) {
  const out = new Array(list.length); let i = 0, code = new URL('./worker.mjs', import.meta.url);
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, list.length)) }, () => new Promise((done, fail) => {
    let k = -1, w; const start = () => { w = new Worker(code, { workerData: { file: pathToFileURL(path(file)).href, shared } }); w.on('message', m => { out[k] = m.error ? { error: m.error } : m.value; give(); }); w.on('error', e => { if (k < 0) return fail(e); out[k] = { error: String(e.message || e) }; start(); give(); }); };
    const give = () => { if (i >= list.length) { k = -1; w.terminate().then(done, done); return; } k = i++; w.postMessage(list[k]); }; start(); give();
  }))); return out;
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
export const quantile = (a, q) => { const s = [...a].filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const k = (s.length - 1) * q, i = Math.floor(k); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i); };
export const median = a => quantile(a, .5);
export const round = (v, n = 2) => Number.isFinite(v) ? +v.toFixed(n) : null;
/** three meaningful digits */
export const short = v => !Number.isFinite(v) ? null : Math.abs(v) >= 1000 ? Math.round(v) : +v.toPrecision(3);
export const km = (a, b) => { const R = Math.PI / 180, s = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(s))); };

/** the regions of docs/flow/regions.yaml */
let REG; export function regions() { if (!REG) { REG = { of: {}, list: [], iso: {} }; for (const [name, codes] of Object.entries(yamlOf('docs/flow/regions.yaml'))) { REG.list.push(name); REG.iso[name] = codes.split(' '); for (const c of REG.iso[name]) REG.of[c] = name; } } return REG; }
export const regionOf = iso => regions().of[iso] || 'none';
/** the five main climates of Koppen, in plain words */
export const CLIMATES = { A: 'tropical', B: 'dry', C: 'mild', D: 'cold winters', E: 'polar' };

/** build/earth.json is not in git: made here when it is missing or older than data/ (quick, and it does not touch web/) */
export async function ensureTree() {
  const f = path('build/earth.json'), newest = Math.max(...glob(['data/**/*.yaml', 'tools/build-tree.mjs']).map(p => statSync(path(p)).mtimeMs)); if (existsSync(f) && statSync(f).mtimeMs >= newest) return;
  // the project's own build also writes web/assets/earth.bin and web/version.json; both are put back, since this only wants the plain file
  const { spawnSync } = await import('node:child_process'), keep = ['web/assets/earth.bin', 'web/version.json'].filter(has).map(p => [p, readFileSync(path(p))]), r = spawnSync(process.execPath, [path('tools/build-tree.mjs')], { cwd: ROOT, encoding: 'utf8' });
  for (const [p, b] of keep) if (!b.equals(readFileSync(path(p)))) writeFileSync(path(p), b); if (r.status) throw Error('data/ does not build: ' + (r.stderr || r.stdout).trim().split('\n').slice(0, 5).join(' '));
}
/** the maps of the app without its generator, quick to load: country, ISO code, region, climate, people, height at a point */
let MAPS; export async function maps() {
  if (MAPS) return MAPS; await ensureTree(); const I = p => import(pathToFileURL(path('web/src/' + p)).href), z = p => new Uint8Array(gunzipSync(readFileSync(path('web/assets/' + p)))), [{ Kits }, { Base }] = await Promise.all([I('kit.js'), I('raster.js')]), tree = json('build/earth.json'), base = new Base(z('base.bin')), kits = new Kits(tree.spheres.anthroposphere, z('countries.bin')), people = z('people.bin');
  const iso = (lat, lon) => kits.isoOf[kits.country(lat, lon)] || null, KG = tree.spheres?.biosphere && base.kg;
  return MAPS = { tree, base, kits, people, iso, country: (lat, lon) => kits.country(lat, lon), region: (lat, lon) => regionOf(iso(lat, lon)), I, z, KG };
}

/** `--name value`, `--flag` and plain words of a command line; numbers become numbers */
export function args(list = process.argv.slice(2)) { const opt = {}, words = []; for (let i = 0; i < list.length; i++) { const a = list[i]; if (!a.startsWith('--')) { words.push(a); continue; } const [k, v] = a.slice(2).split('='); let x = v; if (x === undefined) x = i + 1 < list.length && !list[i + 1].startsWith('--') ? list[++i] : true; opt[k] = x === 'true' ? true : x === 'false' ? false : x !== true && x.trim() !== '' && Number.isFinite(+x) ? +x : x; } return { opt, words }; }
export const isMain = url => !!process.argv[1] && fileURLToPath(url) === fileURLToPath(pathToFileURL(process.argv[1]));
/** run one step by itself, print what it found */
export async function alone(step) { const { flow } = await import('./flow.mjs'); process.exitCode = await flow([step.name, ...process.argv.slice(2)]); }
export { relative, sep, yaml };
