// The whole Earth in four seasons, worked out on this device at the first start (land.js) and kept for the next ones. Several helpers share the rows of tiles; every row goes to the graphics card as soon as it is there.
import { texture } from './gl.js';
export const MONTHS = [0, 3, 6, 9];
const names = (root, version, build) => MONTHS.map((_, i) => `${root}season_${i}_${version}.webp?v=${build}`);
/** page side. get(i): texture of a season; the four are made together, because reading the plant map is most of the work */
export class Globe {
  constructor(gl, o) { Object.assign(this, o, { gl, making: null }); this.names = names(this.root, this.version, this.build); this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open('earth-maps-1').catch(() => null); }
  async get(i) {
    if (this.making) return (await this.making)[i]; const c = await this.box, r = c && await c.match(this.names[i]).catch(() => null); if (r) { const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), t = texture(this.gl, { w: b.width, h: b.height, fmt: 'srgb8', data: b, mip: true, wrap: 'repeat', wrapT: 'clamp' }); b.close?.(); return t; }
    return (await (this.making ||= this.make().finally(() => setTimeout(() => { this.making = null; }, 0))))[i];
  }
  async make() {
    const { gl, w } = this, h = w / 2, T = MONTHS.map(() => texture(gl, { w, h, fmt: 'srgb8', wrap: 'repeat', wrapT: 'clamp', mip: true })), rows = [...Array(24).keys()].sort((a, b) => Math.abs(a - 9) - Math.abs(b - 9)), W = [...Array(this.hands)].map(() => new Worker(new URL('./globe.js', import.meta.url), { type: 'module', name: 'globe' }));
    let left = 24; try {
      await new Promise((ok, no) => W.forEach((k, j) => { k.onerror = e => no(Error(e.message || 'globe')); k.onmessage = ({ data: d }) => { if (d.error) return no(Error(d.error));
        if (d.rows) { d.rows.forEach((a, i) => { gl.bindTexture(gl.TEXTURE_2D, T[i].tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, d.y, w, a.length / w / 4, gl.RGBA, gl.UNSIGNED_BYTE, a); }); W[0].postMessage({ save: d.rows, y: d.y }, d.rows.map(a => a.buffer)); if (!--left) return ok(); }
        const ty = rows.shift(); if (ty !== undefined) k.postMessage({ ty }); }; k.postMessage({ init: 1, w, h, root: this.root, build: this.build, tiles: this.tiles }); }));
    } catch (e) { W.forEach(k => k.terminate()); throw e; }
    for (const t of T) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); } W.slice(1).forEach(k => k.terminate()); W[0].onmessage = () => W[0].terminate(); W[0].postMessage({ end: this.names }); return T;
  }
}
/** the three files behind the colour of land */
export const files = async (store, root, build) => { const f = async n => new Uint8Array(await (await store.get(`${root}${n}?v=${build}`, 120000)).arrayBuffer()); return Promise.all([f('facts.bin'), f('rules.json'), f('cover.bin')]); };
if (typeof WorkerGlobalScope !== 'undefined' && self.name === 'globe') {
  let L, o, C; const paint = () => C ||= MONTHS.map(() => new OffscreenCanvas(o.w, o.h).getContext('2d'));
  self.onmessage = async ({ data: d }) => { try {
    if (d.init) { o = d; const [{ Land }, { Store }] = await Promise.all([import('./land.js'), import('./store.js')]); L = new Land(...await files(new Store(), o.root, o.build)); postMessage({ ready: 1 }); return; }
    if (d.save) { try { d.save.forEach((a, i) => paint()[i].putImageData(new ImageData(new Uint8ClampedArray(a.buffer), o.w), 0, d.y)); } catch { C = null; } return; }
    if (d.end) { try { const c = await caches.open('earth-maps-1'); await Promise.all(d.end.map(async (n, i) => c.put(n, new Response(await C[i].canvas.convertToBlob({ type: 'image/webp', quality: .97 }))))); } catch { /* full or private mode: worked out again next time */ } postMessage({ done: 1 }); return; }
    const { y, rows } = L.row(d.ty, MONTHS, o.w, o.h, o.tiles); postMessage({ rows, y }, rows.map(a => a.buffer));
  } catch (e) { postMessage({ error: String(e.message || e) }); } };
}
