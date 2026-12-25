// Compares ground built by the graphics card with the same ground built by the processor, piece by piece. Runs in Node, without a browser:
//   npm install --no-save gl@10.0.0-rc.3        WebGL2 for Node: ANGLE, the layer Chrome uses, on SwiftShader when there is no graphics card
//   node tools/check-gpu.mjs random 0 60         pieces 0 to 59 of a fixed random list, land and shores of the whole Earth
//   node tools/check-gpu.mjs [places] [levels] [-v]      e.g.  node tools/check-gpu.mjs alps,tokyo 8,13
// HEADLESS_GL=path/to/node_modules/gl uses a copy elsewhere. Prints the largest and typical errors; exits with 1 if a limit is broken.
import { rig, PLACES, compare, summary } from './dev/gpurig.mjs';
const arg = process.argv.slice(2).filter(a => a !== '-v'), verbose = process.argv.includes('-v'), random = arg[0] === 'random', only = random ? [] : arg[0] && arg[0] !== 'all' ? arg[0].split(',') : Object.keys(PLACES), levels = (random ? '' : arg[1] || '5,6,7,8,9,10,11,12,13').split(',').map(Number);
const R = await rig(); console.log(R.renderer); const all = [];
for (const name of only) for (const l of levels) for (const r of compare(R, await R.pieces(name, l))) { all.push(r); if (verbose || r.bad) console.log(r.text); }
if (random) for (let i = +arg[1] || 0; i < (+arg[2] || 40); i++) for (const r of compare(R, await R.random(i))) { all.push(r); if (verbose || r.bad) console.log(r.text); }
process.exit(summary(all) ? 0 : 1);
