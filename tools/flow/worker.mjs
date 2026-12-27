// One worker thread of lib.mjs workers(): loads a file with `export default async function (item, shared)` and answers item by item.
import { parentPort, workerData } from 'node:worker_threads';
const { default: work } = await import(workerData.file);
parentPort.on('message', async item => { try { parentPort.postMessage({ value: await work(item, workerData.shared) }); } catch (e) { parentPort.postMessage({ error: String(e?.stack || e).split('\n').slice(0, 3).join(' | ') }); } });
