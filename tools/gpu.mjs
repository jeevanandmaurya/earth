// Gentle on the machine: the page's own draw loop is off and frames are spaced out.
// Pictures and frame times on a real graphics card with real map tiles. No dependencies: drives an installed Chrome.
//   node tools/gpu.mjs jobs.json [outDir]     jobs: [{ out: "name", q: "lat=..&lon=..&range=..", size: [w, h], max: ms to load, js: "extra", frames: n }]
import { spawn } from 'node:child_process'; import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, rmSync, appendFileSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8')), out = process.argv[3] || 'shots', port = 8123, cdp = 9333, sleep = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true });
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p)), dir = mkdtempSync(join(tmpdir(), 'earth-gpu-'));
const server = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url))], { env: { ...process.env, PORT: port } });
const br = spawn(chrome, ['--headless=new', `--remote-debugging-port=${cdp}`, `--user-data-dir=${dir}`, '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', 'about:blank']);
let ws, id = 0; const wait = new Map(), logs = [];
const call = (method, params = {}, sessionId) => new Promise((ok, no) => { const i = ++id; wait.set(i, [ok, no]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
try {
  for (let i = 0; i < 60 && !ws; i++) { await sleep(300); try { const v = await (await fetch(`http://127.0.0.1:${cdp}/json/version`)).json(); ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise((r, n) => { ws.onopen = r; ws.onerror = n; }); } catch { ws = null; } }
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](Error(m.error.message)) : w[0](m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description?.slice(0, 400) || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map(a => a.value || a.description).join(' ').slice(0, 400)); };
  for (const j of jobs) {
    logs.length = 0; const [w, h] = j.size || [1280, 720], { targetId } = await call('Target.createTarget', { url: 'about:blank' }), { sessionId: s } = await call('Target.attachToTarget', { targetId, flatten: true });
    const ev = async (expression, t = 180000) => { const r = await Promise.race([call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s), sleep(t).then(() => { throw Error('timeout'); })]); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await call('Runtime.enable', {}, s); await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!j.mobile }, s); await call('Page.navigate', { url: (j.site || `http://localhost:${port}/`) + '?still=1&' + j.q }, s);
    try {
      for (let i = 0; i < 200; i++) { await sleep(200); if (await ev("!!(window.earth&&earth.planet&&earth.planet.workers.length)")) break; }
      if (j.js) await ev(`(async()=>{${j.js}})()`);
      const r = await ev(`(async()=>{const e=earth,t0=performance.now(),z=ms=>new Promise(r=>setTimeout(r,ms));let idle=0;while(performance.now()-t0<${j.max || 40000}&&idle<6){e.render(performance.now());await z(150);idle=e.planet.stats.waiting===0&&!e.planet.pending.length?idle+1:0;}const load=performance.now()-t0;await z(1500);
        const g=e.gl,px=new Uint8Array(4),fr=[];for(let i=0;i<20;i++){const a=performance.now();e.render(performance.now());g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);fr.push(performance.now()-a);await z(60);}fr.sort((a,b)=>a-b);const x=g.getExtension('WEBGL_debug_renderer_info');
        e.render(performance.now());const img=e.canvas.toDataURL('image/jpeg',.9);return{load:Math.round(load),idle,ms:+fr[10].toFixed(1),p95:+fr[18].toFixed(1),tris:Math.round(e.stats.tris),chunks:e.stats.chunks,plants:e.stats.plants,made:e.planet.stats.made,live:(e.planet.list||[]).filter(q=>q[0].live).length,src:[...new Set((e.planet.list||[]).flatMap(q=>q[0].src||[]))],err:e.planet.errors+' '+(e.planet.lastError||''),gl:g.getError(),gpu:x&&g.getParameter(x.UNMASKED_RENDERER_WEBGL),img}})()`);
      if (j.ui) { const c = await call('Page.captureScreenshot', { format: 'jpeg', quality: 85 }, s); r.img = ',' + c.data; } writeFileSync(join(out, j.out + '.jpg'), Buffer.from(r.img.split(',')[1], 'base64')); delete r.img; const say = (...a) => { console.log(...a); appendFileSync(join(out, 'log.txt'), a.join(' ') + '\n'); }; say(j.out, JSON.stringify(r), logs.slice(0, 3).join(' | '));
    } catch (e) { console.log(j.out, 'FAILED', String(e.message).slice(0, 600), logs.slice(0, 3).join(' | ')); }
    await call('Target.closeTarget', { targetId });
  }
} finally { try { await call('Browser.close'); } catch { br.kill(); } server.kill(); await sleep(800); try { rmSync(dir, { recursive: true, force: true }); } catch { /* still locked */ } process.exit(0); }
