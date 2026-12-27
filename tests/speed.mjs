// Speed that does not depend on the machine. A limit in milliseconds fails on a slow or busy computer although nothing is wrong, and passes on a fast one although the code got slower.
// So the work is timed in turns with a fixed piece of the same kind of work (whole numbers, look-ups in tables of 1 MB, branches nobody can guess), and the two are compared.
const T = new Uint32Array(1 << 18); for (let i = 0, h = 1; i < T.length; i++) T[i] = h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d) + i | 0;
/** the fixed piece of work, about 31 ms on a Ryzen 5 5600H; gives its milliseconds */
export function unit() { const t = performance.now(); let a = 1, b = 0; for (let i = 0; i < 2400000; i++) { const v = T[a & 0x3ffff]; a = Math.imul(a ^ v, 0x9E3779B1) + i | 0; a ^= a >>> 15; if (v & 64) b += a >> 12; else { b ^= a; T[i & 0x3ffff] ^= b & 1; } } unit.sink = b; return performance.now() - t; }
/** how many units of work each job takes: the quickest of `rounds` tries of both, taken in turns so that a busy moment meets both */
export async function units(jobs, rounds = 5) { for (let i = 0; i < 6; i++) unit(); const o = []; for (const job of jobs) { let w = Infinity, u = Infinity; for (let r = 0; r < rounds; r++) { u = Math.min(u, unit()); w = Math.min(w, await job()); } o.push({ ms: w, unit: u, units: w / u }); } return o; }
