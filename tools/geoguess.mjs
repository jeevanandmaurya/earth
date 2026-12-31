// Can a place be recognised? Drops a camera at random places, takes pictures without coordinates, and scores guesses.
//   node tools/geoguess.mjs make [--rounds 10] [--seed 1] [--out shots/geoguess/seed_1] [--quality medium] [--signs]
//   node tools/geoguess.mjs score shots/geoguess/seed_1 guesses.json     guesses: { "01": { "lat": 0, "lon": 0, "why": "..." } }
// Whoever guesses may look only at the pictures (round_NN*.jpg). The answers are in answers.json; nothing prints them until `score`.
// Town names on direction signs are blanked unless --signs is given: the question is whether the landscape gives the place away.
// Drives an installed Edge or Chrome (or set CHROME). No dependencies.
import { spawn, spawnSync } from 'node:child_process'; import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { gunzipSync } from 'node:zlib';
import { Kits } from '../web/src/kit.js';
const sleep = ms => new Promise(r => setTimeout(r, ms)), [mode, ...rest] = process.argv.slice(2), arg = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]; }, A = f => fileURLToPath(new URL('../web/assets/' + f, import.meta.url));
const tree = JSON.parse(readFileSync(A('../../build/earth.json'))), kits = new Kits(tree.spheres.anthroposphere, new Uint8Array(gunzipSync(readFileSync(A('countries.bin'))))), RAD = Math.PI / 180;
export const km = (a, b) => { const s = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(s))); };
/** the usual world-map score: 5000 for a hit, about 1800 at 1,500 km */
export const points = d => Math.round(5000 * Math.exp(-d / 1492.7));

if (mode === 'make') await make(); else if (mode === 'score') score(); else { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 6).join('\n')); process.exit(1); }

async function make() {
  const N = +arg('rounds', 10), seed = +arg('seed', 1), out = arg('out', `shots/geoguess/seed_${seed}`), quality = arg('quality', 'medium'), signs = rest.includes('--signs'), port = 8131, cdp = 9341; mkdirSync(out, { recursive: true });
  let s = seed >>> 0; const rnd = () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // mulberry32: the same seed gives the same places
  const exe = [process.env.CHROME, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p)), dir = mkdtempSync(join(tmpdir(), 'earth-geo-'));
  const server = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url))], { env: { ...process.env, PORT: port }, stdio: 'ignore' }), br = spawn(exe, ['--headless=new', '--disable-features=msWindowTabManagerPublic', `--remote-debugging-port=${cdp}`, `--user-data-dir=${dir}`, '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let ws, S0, id = 0; const wait = new Map(), errors = [], outside = new Set(), own = { page: 0, workers: 0 }, call = (method, params = {}, sessionId) => new Promise((ok, no) => { const i = ++id; wait.set(i, [ok, no]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  try {
    for (let i = 0; i < 60 && !ws; i++) { await sleep(300); try { const v = await (await fetch(`http://127.0.0.1:${cdp}/json/version`)).json(), w = new WebSocket(v.webSocketDebuggerUrl); await new Promise((r, n) => { w.onopen = r; w.onerror = n; }); ws = w; } catch { /* not up yet */ } }
    if (!ws) throw Error('the browser did not start');
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](Error(m.error.message)) : w[0](m.result); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) || m.params.exceptionDetails.text);
      else if (m.method === 'Target.attachedToTarget' && m.params.targetInfo.type === 'worker') { const w = m.params.sessionId; call('Network.enable', {}, w).catch(() => {}); call('Runtime.runIfWaitingForDebugger', {}, w).catch(() => {}); }
      else if (m.method === 'Network.requestWillBeSent') { const u = m.params.request.url; if (u.startsWith(`http://localhost:${port}/`)) own[m.sessionId === S0 ? 'page' : 'workers']++; else if (/^(https?|wss?):/.test(u)) outside.add(u); } };
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' }), { sessionId: S } = await call('Target.attachToTarget', { targetId, flatten: true }); S0 = S;
    const ev = async (expression, t = 120000) => { let h; const r = await Promise.race([call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, S), new Promise((_, n) => { h = setTimeout(() => n(Error('timeout')), t); })]).finally(() => clearTimeout(h)); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await call('Runtime.enable', {}, S); await call('Network.enable', {}, S); await call('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, S); await call('Page.enable', {}, S); await call('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false }, S);
    if (!signs) { const names = JSON.parse(readFileSync(A('../../data/index.json'))).places.map(p => p[0]); await call('Page.addScriptToEvaluateOnNewDocument', { source: `{const N=new Set(${JSON.stringify(names)});for(const C of [CanvasRenderingContext2D,OffscreenCanvasRenderingContext2D]){const f=C.prototype.fillText;C.prototype.fillText=function(t,...a){return f.call(this,N.has(t)?'\\u2013\\u2013\\u2013':t,...a);};}}` }, S); }
    await call('Page.navigate', { url: `http://localhost:${port}/?still=1&scale=1&rate=0&q=${quality}` }, S);
    let up = false; for (let i = 0; i < 200 && !up; i++) { await sleep(300); up = await ev("!!(window.earth&&earth.epoch&&earth.planet&&earth.planet.workers.length&&document.getElementById('load').style.opacity==='0')").catch(() => false); } if (!up) throw Error('the app did not start: ' + errors.join(' | '));
    await ev(`(()=>{window.zz=ms=>new Promise(r=>setTimeout(r,ms));
      window.settle=async(max=25000)=>{const e=earth,t0=performance.now();let idle=0,n=0;while(performance.now()-t0<max&&idle<12){e.render(performance.now());n++;await zz(12);idle=n>6&&e.planet.stats.waiting===0&&!e.planet.pending.length&&!e.plants.queue.length&&!e.plants.street.waits?idle+1:0;}const done=idle>=12;for(let i=0;i<24;i++){e.render(performance.now());await zz(8);}return done;};
      window.shot=()=>{earth.render(performance.now());const c=document.createElement('canvas');c.width=960;c.height=540;c.getContext('2d').drawImage(earth.canvas,0,0,960,540);return c;};})()`);
    const answers = {}, used = {}; let k = 0, tries = 0;
    while (k < N && tries++ < N * 400) {
      const lat = Math.asin(rnd() * 2 - 1) / RAD, lon = rnd() * 360 - 180, turn = rnd() * 90; if (lat < -60 || lat > 75) continue; const c0 = kits.country(lat, lon); if (c0 === 'world' || c0 === 'antarctica' || used[c0] >= 1) continue;
      const r = await ev(`earth.road(${lat},${lon}).catch(()=>null)`); if (!r || r.km > 25) continue; const c = kits.country(r.lat, r.lon); if (c === 'world' || used[c] >= 1) continue; // one round per country, always beside a mapped road
      const q = await ev(`earth.query(${r.lat},${r.lon}).then(q=>({water:q.water,height_m:Math.round(q.height_m),climate:q.climate,biome:q.biome,province:q.province}),()=>null)`); if (!q || q.water) continue;
      used[c] = 1; const name = String(++k).padStart(2, '0'), t = Date.UTC(2026, 3, 15, 10) - r.lon / 15 * 36e5, t0 = Date.now(), views = [['N', 0], ['E', 90], ['S', 180], ['W', 270]], at = `lat:${r.lat},lon:${r.lon}`;
      const res = await ev(`(async()=>{const e=earth,v=e.view,pics=[],ok=[];e.setTime(${t});e.rate=0;e.show.clouds=true;const f0=e.fov;e.fov=${58 * RAD};
        for(const [n,h] of ${JSON.stringify(views)}){Object.assign(v,{${at},walk:true,eye:2.6,pitch:1,heading:h});ok.push(await settle());pics.push([n,shot()]);}
        e.fov=f0;Object.assign(v,{${at},walk:false,range:900,tilt:62,heading:${Math.round(turn)}});ok.push(await settle());pics.push(['900 m',shot()]);
        e.show.clouds=false;Object.assign(v,{range:9000,tilt:35,heading:0});ok.push(await settle());pics.push(['9 km',shot()]);
        const S=document.createElement('canvas');S.width=1600;S.height=1350;const g=S.getContext('2d');pics.forEach(([n,c],i)=>{const x=i%2*800,y=(i>>1)*450;g.drawImage(c,x,y,800,450);g.fillStyle='rgba(0,0,0,.6)';g.fillRect(x,y,74,30);g.fillStyle='#fff';g.font='600 18px sans-serif';g.fillText(n,x+10,y+21);});
        return{ok,err:e.planet.errors,sheet:S.toDataURL('image/jpeg',.9),pics:pics.map(([n,c])=>[n.replace(' ',''),c.toDataURL('image/jpeg',.9)])};})()`, 240000);
      const save = (f, u) => writeFileSync(join(out, f), Buffer.from(u.split(',')[1], 'base64')); save(`round_${name}.jpg`, res.sheet); for (const [n, u] of res.pics) save(`round_${name}_${n}.jpg`, u);
      answers[name] = { lat: +r.lat.toFixed(4), lon: +r.lon.toFixed(4), country: c, ...q }; console.log(`round ${name}: ${((Date.now() - t0) / 1000).toFixed(0)} s${res.ok.every(Boolean) ? '' : ', some views were not finished'}${res.err ? `, ${res.err} chunk errors` : ''}`);
    }
    writeFileSync(join(out, 'answers.json'), JSON.stringify({ seed, quality, signs, build: JSON.parse(readFileSync(A('../version.json'))).id, date: '15 April, 10:00 local solar time', answers }, null, 1));
    console.log(`${k} rounds in ${out}. Requests seen: ${own.page} from the page and ${own.workers} from its workers to this app, ${outside.size} to other sites${outside.size ? ' ' + [...outside].slice(0, 5).join(' ') : ''}. Page errors: ${errors.length}${errors.length ? ' ' + errors[0] : ''}`);
    console.log('Graphics:', await ev("(()=>{const g=earth.gl,x=g.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'?'})()"));
  } catch (e) { console.error('FAILED', e.message, errors.slice(0, 3).join(' | ')); process.exitCode = 1; }
  finally { try { await Promise.race([call('Browser.close'), sleep(3000)]); } catch { /* never came up */ } server.kill(); await sleep(1500); if (br.exitCode === null) process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(br.pid), '/T', '/F'], { stdio: 'ignore' }) : br.kill('SIGKILL'); ws?.close(); for (let i = 0; i < 10 && existsSync(dir); i++) { try { rmSync(dir, { recursive: true, force: true }); } catch { await sleep(500); } } }
  process.exit();
}

function score() {
  const [dir, file] = rest, { answers, ...run } = JSON.parse(readFileSync(join(dir, 'answers.json'))), guesses = JSON.parse(readFileSync(file)), rows = [];
  for (const [k, a] of Object.entries(answers).sort((a, b) => a[0] - b[0])) { const g = guesses[k], ok = g && Number.isFinite(g.lat) && Number.isFinite(g.lon), d = ok ? km(a, g) : 20015; rows.push({ round: k, truth: a.country, guess: ok ? kits.country(g.lat, g.lon) : 'none', km: Math.round(d), points: ok ? points(d) : 0, biome: a.biome }); }
  console.table(rows); const n = rows.length, mean = f => rows.reduce((s, r) => s + f(r), 0) / n, ds = rows.map(r => r.km).sort((a, b) => a - b), sum = { rounds: n, points: Math.round(mean(r => r.points)), median_km: n % 2 ? ds[n >> 1] : Math.round((ds[n / 2 - 1] + ds[n / 2]) / 2), right_country: rows.filter(r => r.truth === r.guess).length, within_1000_km: ds.filter(d => d < 1000).length, within_2500_km: ds.filter(d => d < 2500).length };
  console.log(sum); writeFileSync(join(dir, 'score.json'), JSON.stringify({ ...run, ...sum, rows, guesses }, null, 1));
}
