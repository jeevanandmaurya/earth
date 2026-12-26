// The whole Earth in four seasons, worked out on this device at the first start (land.js) and kept for the next ones. Several helpers share the rows of tiles; every row goes to the graphics card as soon as it is there.
import { texture } from './gl.js';
export const MONTHS = [0, 3, 6, 9];
const names = (root, version, build) => MONTHS.map((_, i) => `${root}season_${i}_${version}.webp?v=${build}`);
/** page side. get(i): texture of a season; the four are made together, because reading the plant map is most of the work */
export class Globe {
  constructor(gl, o) { Object.assign(this, o, { gl, making: null }); this.names = names(this.root, this.version, this.build); this.box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open('earth-maps-1').catch(() => null); }
  /** a season as soon as there is one: kept from an earlier start, or a rough one now; better(list of four) is called when the fine ones are ready */
  async get(i) {
    if (this.making) return this.pick(i); const c = await this.box, r = c && await c.match(this.names[i]).catch(() => null); if (r) { const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), t = texture(this.gl, { w: b.width, h: b.height, fmt: 'srgb8', data: b, mip: true, wrap: 'repeat', wrapT: 'clamp' }); b.close?.(); return t; }
    this.making ||= this.make(); return this.pick(i);
  }
  async pick(i) { const t = (await this.making)[i]; return t.tex && this.gl.isTexture(t.tex) ? t : this.paint(this.rough, i); }
  paint({ w, h, rows }, i) { return texture(this.gl, { w, h, fmt: 'srgb8', data: rows[i], mip: true, wrap: 'repeat', wrapT: 'clamp' }); }
  async make() {
    const W = this.W = [...Array(this.hands)].map(() => new Worker(new URL('./globe.js', import.meta.url), { type: 'module', name: 'globe' })), init = { init: 1, w: this.w, h: this.w / 2, root: this.root, build: this.build, tiles: this.tiles };
    this.rough = await new Promise((ok, no) => { W[0].onerror = e => no(Error(e.message || 'globe')); W[0].onmessage = ({ data: d }) => d.error ? no(Error(d.error)) : d.rough && ok(d.rough); W[0].postMessage({ ...init, first: 1 }); });
    setTimeout(() => this.fine(init).catch(e => { console.warn('the globe stays rough:', e); W.forEach(k => k.terminate()); }), this.wait || 0); return MONTHS.map((_, i) => this.paint(this.rough, i));
  }
  async fine(init) {
    const { gl, w, W } = this, h = w / 2, n = W.length, T = MONTHS.map(() => texture(gl, { w, h, fmt: 'srgb8', wrap: 'repeat', wrapT: 'clamp', mip: true })), rows = [...Array(24).keys()].sort((a, b) => Math.abs(a - 9) - Math.abs(b - 9)); let left = 24; const late = performance.now() + 40000; /* the ground someone is waiting for comes first */
    await new Promise((ok, no) => W.forEach((k, j) => { const more = async () => { while (this.busy?.() && performance.now() < late) await new Promise(r => setTimeout(r, 150)); const ty = rows.shift(); if (ty !== undefined) k.postMessage({ ty }); }; k.onerror = e => no(Error(e.message || 'globe')); k.onmessage = ({ data: d }) => { if (d.error) return no(Error(d.error));
      if (d.rows) { d.rows.forEach((a, i) => { gl.bindTexture(gl.TEXTURE_2D, T[i].tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, d.y, w, a.length / w / 4, gl.RGBA, gl.UNSIGNED_BYTE, a); W[i % n].postMessage({ save: i, a, y: d.y }, [a.buffer]); }); if (!--left) return ok(); }
      more(); }; if (j) k.postMessage(init); else more(); }));
    for (const t of T) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); } W.forEach(k => { k.onmessage = () => k.terminate(); k.postMessage({ end: this.names }); }); this.better(T); this.fined = true;
  }
}
/** the three files behind the colour of land */
export const files = async (store, root, build) => { const f = async n => new Uint8Array(await (await store.get(`${root}${n}?v=${build}`, 120000)).arrayBuffer()); return Promise.all([f('facts.bin'), f('rules.json'), f('cover.bin')]); };
if (typeof WorkerGlobalScope !== 'undefined' && self.name === 'globe') {
  let L, o; const C = {};
  self.onmessage = async ({ data: d }) => { try {
    if (d.init) { o = d; const [{ Land }, { Store }] = await Promise.all([import('./land.js'), import('./store.js')]); L = new Land(...await files(new Store(), o.root, o.build)); if (!o.first) return postMessage({ ready: 1 });
      const w = 1024, h = 512, rows = MONTHS.map(() => new Uint8Array(w * h * 4)); for (let ty = 0; ty < 24; ty++) { const r = L.row(ty, MONTHS, w, h, o.tiles, 4, 5); r.rows.forEach((a, i) => rows[i].set(a, r.y * w * 4)); } return postMessage({ rough: { w, h, rows } }, rows.map(a => a.buffer)); }
    if (d.save >= 0) { try { (C[d.save] ||= new OffscreenCanvas(o.w, o.h).getContext('2d')).putImageData(new ImageData(new Uint8ClampedArray(d.a.buffer), o.w), 0, d.y); } catch { /* no canvas here: not kept */ } return; }
    if (d.end) { try { const c = await caches.open('earth-maps-1'); for (const i in C) await c.put(d.end[i], new Response(await C[i].canvas.convertToBlob({ type: 'image/webp', quality: .92 }))); } catch { /* full or private mode: worked out again next time */ } postMessage({ done: 1 }); return; }
    const { y, rows } = L.row(d.ty, MONTHS, o.w, o.h, o.tiles); postMessage({ rows, y }, rows.map(a => a.buffer));
  } catch (e) { postMessage({ error: String(e.message || e) }); } };
}
