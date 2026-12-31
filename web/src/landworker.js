// Grows the land and works out its colours, for all ground workers together. To open the land takes .9 s and 79 MB, and every ground worker used to do it for itself, after every jump.
// They ask over the channel 'earth-land-<build>': { want: [name, tx, ty, who] }. Who asks first is told { send: name, to: who } and sends the causes of the tile (growth.js) over 'earth-causes-<build>', where only this worker listens.
// The answer goes to all: [name, land] or { fail: name, error }. If this worker is not there, worker.js does the work. A computer with room and hands to spare grows several tiles at once: grower.js, workers that hold the engine and nothing else.
import { Land, files } from './land.js'; import { Store } from './store.js'; import { Extras } from './extras.js';
const REST = (globalThis.navigator?.deviceMemory ?? 4) > 4 ? 60000 : 4000; /* idle for so long: let the land go. Small devices need the room at once */
const store = new Store(), wants = new Map(), done = new Map(), line = new MessageChannel(), turns = []; line.port1.onmessage = () => turns.shift()(); const turn = () => new Promise(r => { turns.push(r); line.port2.postMessage(0); });
let land = null, talk = null, lent = null, at = null, on = false, idle = 0; const causes = new Map(), asked = new Map(), growing = new Set(), HANDS = (globalThis.navigator?.deviceMemory ?? 4) >= 8 && navigator.hardwareConcurrency >= 8 && globalThis.Worker ? 3 : 0; let crew = null;
/** the growers; null if there are none or one has failed: then the land is grown here */
function hire(L) { if (crew || !HANDS || !L.code) return crew; let code; try { code = new WebAssembly.Module(L.code); } catch { return null; } crew = [...Array(HANDS)].map(() => { const w = new Worker(new URL('./grower.js', import.meta.url), { type: 'module', name: 'grower' }); w.jobs = new Map(); w.onmessage = ({ data: [k, S] }) => { const f = w.jobs.get(k); w.jobs.delete(k); f?.(S); }; w.onerror = e => { console.warn('a grower stopped, its work is done elsewhere:', e.message); w.dead = true; for (const f of w.jobs.values()) f(null); w.jobs.clear(); }; w.postMessage({ code, rules: L.learned }); return w; }); return crew; }
const dismiss = () => { for (const w of crew || []) w.terminate(); crew = null; };
/** { s, lean } from a grower, or null: grow it here */
function grow(L, tx, ty, G) { const w = hire(L)?.filter(w => !w.dead).sort((a, b) => a.jobs.size - b.jobs.size)[0], p = w && L.needs(tx, ty, G); if (!p) return null; const k = tx + '_' + ty; return new Promise(ok => { w.jobs.set(k, ok); w.postMessage([k, p], [p.buffer]); }); }
const open = () => land ||= files(store, at.root, at.build).then(f => new Land(...f)).catch(e => { land = null; throw e; });
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!on && !growing.size) { land = null; done.clear(); dismiss(); } }, REST); };
const say = (k, c) => { done.delete(k); done.set(k, c); if (done.size > 4) done.delete(done.keys().next().value); wants.delete(k); asked.delete(k); causes.delete(k); talk.postMessage([k, c]); }, sorry = (k, e) => { wants.delete(k); asked.delete(k); causes.delete(k); talk.postMessage({ fail: k, error: String(e.message || e) }); };
async function draw() {
  if (on) return; on = true;
  try { const L = await open(); for (;;) { const ready = [...wants].find(([k]) => done.has(k) || causes.has(k) && !growing.has(k)); if (!ready) break; const [k, [tx, ty]] = ready; if (done.has(k)) { say(k, done.get(k)); continue; } const G = causes.get(k);
    try { const S = grow(L, tx, ty, G); if (S) { growing.add(k); S.then(S => say(k, L.tile(tx, ty, G, S))).catch(e => sorry(k, e)).finally(() => { growing.delete(k); rest(); }); } else say(k, L.tile(tx, ty, G)); } catch (e) { sorry(k, e); } await turn(); } }
  catch (e) { for (const k of [...wants.keys()]) sorry(k, e); } // the files could not be read: whoever wanted a tile asks again
  on = false; rest(); if ([...wants.keys()].some(k => done.has(k) || causes.has(k) && !growing.has(k))) draw();
}
/** the causes come from who asked; if that one is busy, the next who asks is told to send them too */
function want(w) { const [k, tx, ty, who] = w; wants.set(k, [tx, ty]); if (done.has(k) || causes.has(k)) return draw(); const n = asked.get(k) || 0; if (n < 3) { asked.set(k, n + 1); talk.postMessage({ send: k, to: who }); } open().catch(e => { wants.delete(k); asked.delete(k); talk.postMessage({ fail: k, error: String(e.message || e) }); }); }
/** the share of the ground that lies under snow in a month (0 .. 11), as measured: 1800 x 900, 0..255. Forests do not hide it here: the ground below them is white too */
let early = []; async function snow(m) { try { const L = (await open()).L, S = L.snow(0, 0, L.rows, L.cols, m), o = new Uint8Array(L.rows * L.cols); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(1, S[i * 2] / L.rules.snow.most)) * 255 + .5; postMessage({ snow: m, w: L.cols, h: L.rows, data: o }, [o.buffer]); rest(); } catch (e) { postMessage({ snow: m, error: String(e.message || e) }); } }
onmessage = ({ data: d }) => {
  if (d.snow !== undefined) { if (at) snow(d.snow); else early.push(d.snow); return; }
  if (d.bye) { talk?.close(); lent?.close(); dismiss(); wants.clear(); return; } at = d; if (d.extras) store.extras = new Extras(d.extras.on, d.extras.root);
  talk = new BroadcastChannel('earth-land-' + d.build); talk.onmessage = ({ data: { want: w } }) => { if (w) want(w); }; lent = new BroadcastChannel('earth-causes-' + d.build); lent.onmessage = ({ data: [k, tx, ty, G] }) => { if (wants.has(k) && !causes.has(k)) { causes.set(k, G); draw(); } };
  talk.postMessage({ hello: 1 }); /* who asked too early asks again */ open().then(L => { hire(L); rest(); }, () => { /* the first who wants a tile hears it */ }); for (const m of early) snow(m); early = [];
};
