// Builds the ground, plants and streets of the app at real roads all over the world and looks for broken numbers and slow pieces: node check_ground.mjs spots.json SECONDS (spots from check_water.py: [[lon, lat, ...]])
import { readFileSync as R } from 'node:fs'; import { ground } from './roads/ground.mjs';
const P = JSON.parse(R(process.argv[2])), end = performance.now() + 1000 * process.argv[3], G = ground(), S = { places: 0, pieces: 0, broken: 0, slowest: 0, at: null, bridges: 0, tunnels: 0, streets: 0 };
for (let i = 0, step = 9973; performance.now() < end; i = (i + step) % P.length) { const r = await G(P[i][1], P[i][0]); S.places++; S.pieces += r.pieces; S.broken += r.broken; S.bridges += P[i][4] === 1; S.tunnels += P[i][4] === 2; S.streets += r.streets; if (r.slowest > S.slowest) { S.slowest = Math.round(r.slowest); S.at = [P[i][1], P[i][0]]; } }
console.log(JSON.stringify(S));
