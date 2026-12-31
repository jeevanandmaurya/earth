// The last picture, kept for whatever mirrors: water, glass, paint, wet roads (shaders/mirror.js). Always of one size, so a change of sharpness costs nothing.
import { sub, dot } from './math.js'; import { target, texture } from './gl.js';
const W = 1024, H = 512;
export class Mirror {
  constructor(gl) { this.gl = gl; this.was = null; }
  /** what the shaders of this picture need */
  uniforms(cam, tm, rate) { const w = this.was, D = w && sub(cam.pos, w.pos), on = w && Math.hypot(...D) < Math.max(20, cam.height * .5) && dot(cam.fwd, w.fwd) > .8 && (rate > 60 || Math.abs(tm - w.tm) < 6e5); return on ? { uMirOn: 1, uMirC: this.to.colors[0], uMirVP: w.vp, uMirMove: D } : { uMirOn: 0 }; }
  keep(E, cam, tm) { if (!E.P.mircopy.ready() || cam.height > 40000) { this.was = null; return; } const gl = this.gl; this.to ||= target(gl, [texture(gl, { w: W, h: H, fmt: 'rgba16f', mip: true, levels: 6 })]); E.full(E.P.mircopy, this.to, { uColor: E.hdr.colors[0], uDepth: E.hdr.depth }); gl.bindTexture(gl.TEXTURE_2D, this.to.colors[0].tex); gl.generateMipmap(gl.TEXTURE_2D); this.was = { pos: cam.pos, fwd: cam.fwd, vp: cam.vp0, tm }; }
}
