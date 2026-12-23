import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Stream, tone, mercX, mercY } from '../web/src/stream.js';
const src = JSON.parse(readFileSync(new URL('../web/assets/earth.json', import.meta.url))).sources, st = new Stream(src);
test('places find their national imagery, others use the global mosaic', () => {
  for (const [lon, lat, id] of [[7.44, 46.95, 'switzerland'], [4.89, 52.37, 'netherlands'], [2.35, 48.85, 'france'], [-3.7, 40.4, 'spain'], [139.7, 35.7, 'japan'], [-100, 40, 'united_states'], [151.2, -33.86, 'new_south_wales'], [11.57, 48.13, 'bavaria'], [13.4, 52.5, undefined], [77, 28, undefined], [-79.4, 43.7, undefined]]) assert.equal(st.area(lon, lat)?.id, id, `${lon},${lat}`);
});
test('zoom never exceeds what the source has', async () => {
  const s = new Stream(src); s.tile = async () => null; const z = async (w, lon, lat) => s.zooms(w, lon, lat, mercX(lon), mercY(lat));
  assert.equal((await z(20, 77, 28)).image, 14); assert.equal((await z(20, 7.44, 46.95)).image, 20); assert.equal((await z(20, 77, 28)).height, 14); assert.equal((await z(9, 7.44, 46.95)).area, null);
  s.tile = async () => new Float32Array(1); assert.equal((await z(20, 7.44, 46.95)).height, 17);
});
test('satellite correction brightens dark forest and leaves snow alone', () => {
  const d = tone(Uint8ClampedArray.from([18, 50, 40, 255, 250, 250, 250, 255]), src.imagery.tone);
  assert.ok(d[1] > 80 && d[1] > d[0] && d[1] > d[2]); assert.ok(d[4] >= 248 && d[6] >= 248); assert.equal(d[3], 255);
});
test('enlarging a tile keeps its values', async () => {
  const s = new Stream(src); const t = new Float32Array(65536).map((_, i) => i % 256); s.tile = async () => t; const o = await s.enlarge('terrain', 16, 5, 0, 14); assert.ok(Math.abs(o[0] - 63.625) < .01 && Math.abs(o[255] - 127.375) < .01, `${o[0]} ${o[255]}`);
});
