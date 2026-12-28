// Draws once with every program that is not needed yet. A driver finishes a shader only at its first draw, for that kind of corners and of picture, and all else waits
// meanwhile: that belongs into the start, not into a flight. The corners are the ones that plants.js, props.js, homes.js, far.js and grow.js use; nothing can be seen.
import { bindTarget, buffer, linked, deep } from './gl.js';
const F = 0x1406, B = 0x1400, U = 0x1401, S = 0x1402, US = 0x1403, UI = 0x1405, I4 = [4, F, 0, 1]; // [numbers, type, brought to 0..1, one for each instance, whole numbers]
const PLANT = { 0: [3, F], 1: [3, B, 1], 2: [2, F], 5: [4, S, 1], 6: [4, U, 1], 3: I4, 4: I4 }, CROP = { 0: [3, F], 1: [3, F], 6: [3, F], 3: I4, 4: I4 }, CARD = { 0: [2, F], 3: I4, 4: I4 }, PROP = { 0: [3, F], 1: [3, B, 1], 2: [4, U, 1], 3: [2, F] }, ROAD = { 0: [3, F], 1: [2, F], 2: [4, U], 3: [4, U] }, WIRE = { 0: [2, F], 1: I4, 2: I4 }, HOUSE = { 0: [2, UI, 0, 1, 1] }, FAR = { 0: [4, US, 0, 1, 1] };
export async function warm(e) {
  const { gl, P } = e, l = e.plants, h = l.homes, L = l.P, list = [[P.plant, PLANT], [L.pre, PLANT], [L.afar, PLANT], [L.grass, PLANT], [P.plant, CROP], [P.imp, CARD], [P.prop, PROP], [P.road, ROAD], [P.bld, HOUSE], [h.leaf, HOUSE], [h.cast, HOUSE, e.hdr, true /* depth only, as homes.js does */], [P.far, FAR], [e.far.board, FAR], [P.wire, WIRE, e.out], [L.bake, PLANT, l], [L.deep, PLANT, e.sh[0]], [L.impd, CARD, e.sh[0]], [l.street.cast, PROP, e.sh[0]], [h.cast, HOUSE, e.sh[0]], [h.crown, HOUSE, e.sh[0]], [e.far.cast, FAR, e.sh[0]]];
  await linked(list.map(x => x[0])); const b = buffer(gl, new Uint8Array(4096)), ib = buffer(gl, new Uint16Array(3), gl.ELEMENT_ARRAY_BUFFER);
  for (const [p, at, to = e.hdr, dark] of list) {
    const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); for (const k in at) { const [n, t, z, one, whole] = at[k]; gl.enableVertexAttribArray(k); whole ? gl.vertexAttribIPointer(k, n, t, 0, 0) : gl.vertexAttribPointer(k, n, t, !!z, 0, 0); if (one) gl.vertexAttribDivisor(k, 1); }
    to === l ? l.onto(0) : bindTarget(gl, to); deep(gl, to === e.hdr); p.use({}); gl.bindVertexArray(va); if (dark) gl.colorMask(false, false, false, false); gl.drawElementsInstanced(gl.TRIANGLES, 3, gl.UNSIGNED_SHORT, 0, 1); if (dark) gl.colorMask(true, true, true, true); gl.bindVertexArray(null); gl.deleteVertexArray(va); gl.flush(); await new Promise(r => setTimeout(r));
  }
  gl.deleteBuffer(b); gl.deleteBuffer(ib);
}
