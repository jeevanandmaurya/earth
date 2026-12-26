// helper of realroads.test.mjs, in a thread of its own so that a loop without end can be stopped
import { parentPort, workerData } from 'node:worker_threads'; import { ground } from '../pipeline/roads/ground.mjs';
const G = ground(); for (const [lat, lon] of workerData) { const r = await G(lat, lon); parentPort.postMessage([lat, lon, r.broken, r.streets]); }
