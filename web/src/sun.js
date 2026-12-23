// Where the sun, moon and stars are at a given instant (low-precision almanac, good to ~0.02 deg for the sun).
// All vectors are in the Earth-fixed frame used everywhere else. Works for any date, not only 2026.
import { RAD, norm } from './math.js';
const J2000 = Date.UTC(2000, 0, 1, 12);
export const days = ms => (ms - J2000) / 864e5;
export const gmst = ms => ((280.46061837 + 360.98564736629 * days(ms)) % 360 + 360) % 360;
const fixed = (ra, dec, ms) => { const a = ra - gmst(ms) * RAD; return [Math.cos(dec) * Math.cos(a), Math.cos(dec) * Math.sin(a), Math.sin(dec)]; };
export function sun(ms) { const d = days(ms), g = (357.529 + .98560028 * d) * RAD, L = (280.459 + .98564736 * d) * RAD + (1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 36e-8 * d) * RAD;
  return { dir: fixed(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), Math.asin(Math.sin(e) * Math.sin(L)), ms), au: 1.00014 - .01671 * Math.cos(g) - .00014 * Math.cos(2 * g), dec: Math.asin(Math.sin(e) * Math.sin(L)) / RAD }; }
export function moon(ms) { const d = days(ms), L = (218.316 + 13.176396 * d) * RAD, M = (134.963 + 13.064993 * d) * RAD, F = (93.272 + 13.22935 * d) * RAD, D = (297.85 + 12.190749 * d) * RAD, Ms = (357.529 + .98560028 * d) * RAD, e = 23.439 * RAD;
  const l = L + RAD * (6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + .658 * Math.sin(2 * D) - .186 * Math.sin(Ms)), b = 5.128 * RAD * Math.sin(F), r = 385001 - 20905 * Math.cos(M) - 3699 * Math.cos(2 * D - M);
  const x = Math.cos(b) * Math.cos(l), y = Math.cos(e) * Math.cos(b) * Math.sin(l) - Math.sin(e) * Math.sin(b), z = Math.sin(e) * Math.cos(b) * Math.sin(l) + Math.cos(e) * Math.sin(b); return { dir: norm(fixed(Math.atan2(y, x), Math.asin(z), ms)), km: r }; }
/** month as a continuous 0..12 number */
export function month(ms) { const d = new Date(ms), m = d.getUTCMonth(), a = Date.UTC(d.getUTCFullYear(), m, 1), b = Date.UTC(d.getUTCFullYear(), m + 1, 1); return m + (ms - a) / (b - a); }
