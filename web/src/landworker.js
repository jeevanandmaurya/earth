// Grows the land and works out its colours, for all ground workers together. To open the land takes .9 s and 79 MB, and every ground worker used to do it for itself, after every jump.
// They ask over the channel 'earth-land-<build>': { want: [name, tx, ty, who] }. Who asks first is told { send: name, to: who } and sends the causes of the tile (growth.js) over 'earth-causes-<build>', where only this worker listens.
// The answer goes to all: [name, land] or { fail: name, error }. If this worker is not there, worker.js does the work. A computer with room and hands to spare has two of them, each with its own tiles.
import { Land, files } from './land.js'; import { Store } from './store.js'; import { Extras } from './extras.js';
const REST = (globalThis.navigator?.deviceMemory ?? 4) > 4 ? 60000 : 4000; /* idle for so long: let the land go. Small devices need the room at once */
const store = new Store(), wants = new Map(), done = new Map(), line = new MessageChannel(), turns = []; line.port1.onmessage = () => turns.shift()(); const turn = () => new Promise(r => { turns.push(r); line.port2.postMessage(0); });
let land = null, talk = null, lent = null, at = null, on = false, idle = 0, me = 0, of = 1; const causes = new Map(), asked = new Map(), mine = ([, tx, ty]) => (tx + ty) % of === me;
const open = () => land ||= files(store, at.root, at.build).then(f => new Land(...f)).catch(e => { land = null; throw e; });
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!on) { land = null; done.clear(); } }, REST); };
async function draw() {
  if (on) return; on = true;
  try { const L = await open(); for (;;) { const ready = [...wants].find(([k]) => done.has(k) || causes.has(k)); if (!ready) break; const [k, [tx, ty]] = ready; wants.delete(k); asked.delete(k); let c = done.get(k); try { c ||= L.tile(tx, ty, causes.get(k)); causes.delete(k); done.delete(k); done.set(k, c); if (done.size > 4) done.delete(done.keys().next().value); talk.postMessage([k, c]); } catch (e) { talk.postMessage({ fail: k, error: String(e.message || e) }); } await turn(); } }
  catch (e) { asked.clear(); causes.clear(); for (const k of wants.keys()) talk.postMessage({ fail: k, error: String(e.message || e) }); wants.clear(); } // the files could not be read: whoever wanted a tile asks again
  on = false; rest(); if ([...wants.keys()].some(k => done.has(k) || causes.has(k))) draw();
}
/** the causes come from who asked; if that one is busy, the next who asks is told to send them too */
function want(w) { if (!mine(w)) return; const [k, tx, ty, who] = w; wants.set(k, [tx, ty]); if (done.has(k) || causes.has(k)) return draw(); const n = asked.get(k) || 0; if (n < 3) { asked.set(k, n + 1); talk.postMessage({ send: k, to: who }); } open().catch(e => { wants.delete(k); asked.delete(k); talk.postMessage({ fail: k, error: String(e.message || e) }); }); }
/** the share of the ground that lies under snow in a month (0 .. 11), as measured: 1800 x 900, 0..255. Forests do not hide it here: the ground below them is white too */
let helper = null, early = []; async function snow(m) { try { const L = (await open()).L, S = L.snow(0, 0, L.rows, L.cols, m), o = new Uint8Array(L.rows * L.cols); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(1, S[i * 2] / L.rules.snow.most)) * 255 + .5; postMessage({ snow: m, w: L.cols, h: L.rows, data: o }, [o.buffer]); rest(); } catch (e) { postMessage({ snow: m, error: String(e.message || e) }); } }
onmessage = ({ data: d }) => {
  if (d.snow !== undefined) { if (at) snow(d.snow); else early.push(d.snow); return; }
  if (d.bye) { talk?.close(); lent?.close(); helper?.postMessage(d); wants.clear(); return; } at = d; me = d.me || 0; of = d.of || 1; if (d.extras) store.extras = new Extras(d.extras.on, d.extras.root);
  talk = new BroadcastChannel('earth-land-' + d.build); talk.onmessage = ({ data: { want: w } }) => { if (w) want(w); }; lent = new BroadcastChannel('earth-causes-' + d.build); lent.onmessage = ({ data: [k, tx, ty, G] }) => { if (mine([k, tx, ty]) && wants.has(k) && !causes.has(k)) { causes.set(k, G); draw(); } };
  if (!me && of === 1 && (globalThis.navigator?.deviceMemory ?? 4) >= 8 && navigator.hardwareConcurrency >= 8 && globalThis.Worker) { const all = () => { helper = null; of = 1; talk.postMessage({ hello: 1 }); }; try { helper = new Worker(new URL('./landworker.js', import.meta.url), { type: 'module', name: 'land 2' }); helper.onerror = all; helper.postMessage({ ...d, me: 1, of: 2 }); of = 2; } catch { all(); } }
  talk.postMessage({ hello: 1 }); /* who asked too early asks again */ open().then(rest, () => { /* the first who wants a tile hears it */ }); for (const m of early) snow(m); early = [];
};
