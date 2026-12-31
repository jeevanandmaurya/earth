// The colours of the land, for all ground workers together. To open the land takes .9 s and 79 MB, and every ground worker used to do it for itself, after every jump.
// They ask over the channel 'earth-land-<build>': { want: [name, tx, ty, cover] }, and the answer goes to all: [name, colours] or { fail: name, error }. If this worker is not there, worker.js does the work.
import { Land, files } from './land.js'; import { Store } from './store.js'; import { Extras } from './extras.js';
const REST = (globalThis.navigator?.deviceMemory ?? 4) > 4 ? 60000 : 4000; /* idle for so long: let the land go. Small devices need the room at once */
const store = new Store(), wants = new Map(), done = new Map(), line = new MessageChannel(), turns = []; line.port1.onmessage = () => turns.shift()(); const turn = () => new Promise(r => { turns.push(r); line.port2.postMessage(0); });
let land = null, talk = null, at = null, on = false, idle = 0;
const open = () => land ||= files(store, at.root, at.build).then(f => new Land(...f)).catch(e => { land = null; throw e; });
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!on) { land = null; done.clear(); } }, REST); };
async function draw() {
  if (on) return; on = true;
  try { const L = await open(); while (wants.size) { const [k, [tx, ty, cover]] = wants.entries().next().value; wants.delete(k); let c = done.get(k); try { c ||= L.tile(tx, ty, cover); done.delete(k); done.set(k, c); if (done.size > 4) done.delete(done.keys().next().value); talk.postMessage([k, c]); } catch (e) { talk.postMessage({ fail: k, error: String(e.message || e) }); } await turn(); } }
  catch (e) { for (const k of wants.keys()) talk.postMessage({ fail: k, error: String(e.message || e) }); wants.clear(); } // the files could not be read: whoever wanted a tile asks again
  on = false; rest(); if (wants.size) draw();
}
/** the share of the ground that lies under snow in a month (0 .. 11), as measured: 1800 x 900, 0..255. Forests do not hide it here: the ground below them is white too */
let early = []; async function snow(m) { try { const L = (await open()).L, S = L.snow(0, 0, L.rows, L.cols, m), o = new Uint8Array(L.rows * L.cols); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(1, S[i * 2] / L.rules.snow.most)) * 255 + .5; postMessage({ snow: m, w: L.cols, h: L.rows, data: o }, [o.buffer]); rest(); } catch (e) { postMessage({ snow: m, error: String(e.message || e) }); } }
onmessage = ({ data: d }) => {
  if (d.snow !== undefined) { if (at) snow(d.snow); else early.push(d.snow); return; }
  if (d.bye) { talk?.close(); wants.clear(); return; } at = d; if (d.extras) store.extras = new Extras(d.extras.on, d.extras.root);
  talk = new BroadcastChannel('earth-land-' + d.build); talk.onmessage = ({ data: { want } }) => { if (want) { wants.set(want[0], want.slice(1)); draw(); } }; talk.postMessage({ hello: 1 }); /* who asked too early asks again */ open().then(rest, () => { /* the first who wants a tile hears it */ }); for (const m of early) snow(m); early = [];
};
