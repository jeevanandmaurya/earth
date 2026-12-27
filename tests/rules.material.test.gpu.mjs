// Run on demand (needs a browser):  node --test tests/rules.material.test.gpu.mjs
// Compiles the building shader with the switch off and on, and runs the GLSL formulas on the graphics card (or its software stand-in) against the JavaScript.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import http from 'node:http'; import { extname } from 'node:path'; import yaml from 'js-yaml';
import * as R from '../web/src/rules/material.js';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../web/', import.meta.url);
const D = yaml.load(readFileSync(new URL('../data/anthroposphere/building_materials.yaml', import.meta.url), 'utf8')), M = R.library(D.materials);
test('both variants of the building shader compile, and GLSL equals JavaScript', { timeout: 120000 }, async () => {
  const srv = http.createServer((q, s) => { if (q.url === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end('<canvas></canvas>'); try { s.writeHead(200, { 'content-type': extname(q.url) === '.js' ? 'text/javascript' : 'text/plain' }).end(readFileSync(new URL('.' + q.url, root))); } catch { s.writeHead(404).end(); } }); await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage(); await page.goto(`http://localhost:${srv.address().port}/`);
    const ids = ['brick_red', 'stone_limestone', 'metal_galv', 'slate', 'render_white'], N = 256, E = { soot: .3, moss: .25, streak: .3, fade: .5, rust: .2, dust: .1, splash_m: .6, wet: .5 }, soil = [.3, .2, .1], seed = 41, a = .004;
    const cases = ids.map(id => ({ id, M: R.pack(M[id]) }));
    const out = await page.evaluate(async ({ cases, N, E, soil, seed, a }) => {
      const S = await import('/src/shaders/buildings.js'), G = await import('/src/shaders/material.js'), { program } = await import('/src/gl.js'), gl = document.querySelector('canvas').getContext('webgl2'); gl.getExtension('EXT_color_buffer_float');
      for (const defs of ['', '#define MATERIALS\n']) { program(gl, S.BLD_VS, S.BLD_FS, defs).done(); program(gl, S.BLD_VS, S.BLD_FS, '#define LEAF\n' + defs).done(); }
      const P = program(gl, 'void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}', 'precision highp float;\nconst float PI=3.14159265;\n' + G.MATERIAL_GLSL + `uniform vec4 uM[7];uniform vec4 uEnv[2];uniform vec3 uSoil;uniform float uSeed,uA;uniform int uOld;out vec4 o;
        void main(){float i=floor(gl_FragCoord.x),j=floor(gl_FragCoord.y),u=i*.0137+j*1.913+.0031,v=j*.0093+i*.0021+.0017;Mat m=Mat(uM[0],uM[1],uM[2],uM[3],uM[4],uM[5],uM[6]);Surf s=mPattern(m,u,v,uA,uA,uSeed);if(uOld==1)s=mWeather(m,s,Env(uEnv[0],uEnv[1]),uSoil,u,v,uA,uA,uSeed);o=vec4(s.c,s.r);}`);
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, 1); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, N, 1);
      return cases.map(c => [0, 1].map(old => { P.use({ uM: new Float32Array(c.M), uEnv: new Float32Array([E.soot, E.moss, E.streak, E.fade, E.rust, E.dust, E.splash_m, E.wet]), uSoil: soil, uSeed: seed, uA: a, uOld: old }); gl.drawArrays(gl.TRIANGLES, 0, 3); const px = new Float32Array(N * 4); gl.readPixels(0, 0, N, 1, gl.RGBA, gl.FLOAT, px); return [...px]; }));
    }, { cases, N, E, soil, seed, a });
    cases.forEach((c, k) => [0, 1].forEach(old => { let bad = 0, sum = 0; for (let i = 0; i < N; i++) { const u = i * .0137 + .0031, v = i * .0021 + .0017; let s = R.pattern(c.M, u, v, a, a, seed); if (old) s = R.weather(c.M, s, E, soil, u, v, a, a, seed); const want = [...s.c, s.rough], d = Math.max(...want.map((w, q) => Math.abs(w - out[k][old][i * 4 + q]))); sum += d; if (d > .02) bad++; }
      console.log(`${c.id}${old ? ' aged' : ''}: mean difference ${(sum / N).toFixed(5)}, ${bad} of ${N} places differ by more than .02`); assert.ok(bad <= N * .02 && sum / N < .004, c.id); }));
  } finally { await browser.close(); srv.close(); }
});
