// A worker that only carves ground (relief.js, pipeline/erode). The ground workers put together what has to be known and send it; what is carved goes to all of them at once.
import { Relief } from './relief.js';
let E = null, line = null, hall = null, me = 0, busy = false; const todo = [], done = new Map();
async function work() { if (busy) return; busy = true; while (todo.length) { const { k, o } = todo.shift(); try { const t = E.run(o); hall.postMessage([k, t]); done.set(k, t); if (done.size > 12) done.delete(done.keys().next().value); } catch (e) { console.warn('carving ' + k + ' failed:', e.message); } await new Promise(r => setTimeout(r)); } busy = false; }
onmessage = async ({ data: d }) => {
  if (d.bye) { line?.close(); hall?.close(); close(); return; }
  me = d.me; hall = new BroadcastChannel('earth-relief-' + d.build); line = new BroadcastChannel('earth-carve-' + d.id);
  line.onmessage = ({ data: q }) => { if (q.who) return line.postMessage({ here: me }); if (q.to !== me || todo.some(t => t.k === q.k)) return; if (done.has(q.k)) return hall.postMessage([q.k, done.get(q.k)]); todo.push(q); if (E) work(); }; // two ground workers may ask for the same block at the same moment
  line.postMessage({ here: me }); E = new Relief(await WebAssembly.compile(await (await fetch(new URL('./fast/erode.wasm', import.meta.url))).arrayBuffer())); work();
};
