import sys,time,json,asyncio
import sys;sys.path.insert(0,__import__("os").path.dirname(__import__("os").path.abspath(__file__)))
import mock
from playwright.sync_api import sync_playwright
# usage: shot.py out WxH "query" [frames] [js]
# usage: PORT=8081 python3 shot.py jobs.json   each job: {q: url query, out: file.jpg, size: [w,h], max: ms to stream, js: extra script, frames: n}
def main():
    jobs=json.load(open(sys.argv[1]))
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for j in jobs:
            w,h=j.get('size',[960,600]); ctx=b.new_context(viewport={"width":w,"height":h}); ctx.route("**/*",lambda r: (time.sleep(float(__import__('os').environ.get('LAG','0'))),mock.route(r))[1] if any(k in r.request.url for k in ("amazonaws","eox.at","openfreemap","mapterhorn","geo.admin.ch","pdok.nl")) else r.continue_()); pg=ctx.new_page(); errs=[]
            pg.on('console',lambda m: errs.append(m.text) if m.type in('error','warning') else None); pg.on('pageerror',lambda e: errs.append('PAGE '+str(e)))
            t=time.time(); pg.goto('http://localhost:'+(__import__('os').environ.get('PORT','8080'))+'/?still=1&'+j['q'])
            try: pg.wait_for_function("window.earth&&earth.planet&&earth.planet.workers.length>0&&document.getElementById('load').style.opacity==='0'||document.getElementById('msg').textContent.startsWith('Earth could')",timeout=120000)
            except Exception as e: print(j['out'],'timeout',errs[:4],pg.inner_text('#msg')); continue
            t1=time.time()-t
            r=pg.evaluate("""async(o)=>{const e=earth,sz=[e.canvas.style.width];const slp=ms=>new Promise(r=>setTimeout(r,ms));const t0=performance.now();let n=0,idle=0;try{
              // settle: only stream, do not shade
              while(performance.now()-t0<o.max&&idle<4){e.resize();e.frame++;const cam=e.camera();e.planet.update(cam,{uploads:40,detail:e.q.detail,shadow:cam.height<60000?Math.min(cam.height*8+2500,60000):0,trees:cam.height<3500?e.q.trees:0});n++;await slp(30);idle=e.planet.stats.waiting===0&&!e.planet.pending.length?idle+1:0;}
              if(o.js)await (0,eval)('(async()=>{'+o.js+'})()');
              await e.season(0);await e.season(1);await e.season(3);await slp(300);for(const k of e.planet.ready)k.born=0;const t1=performance.now();for(let i=0;i<(o.frames||2);i++){e.render(performance.now());}
              const px=new Uint8Array(4);e.gl.readPixels(0,0,1,1,e.gl.RGBA,e.gl.UNSIGNED_BYTE,px);return {settle:Math.round(t1-t0),render:Math.round(performance.now()-t1),chunks:e.stats.chunks,tris:Math.round(e.stats.tris),plants:e.stats.plants,made:e.planet.stats.made,ms:Math.round(e.planet.stats.ms),h:Math.round(e.cam.height),err:e.planet.errors+' '+(e.planet.lastError||''),gl:e.gl.getError(),data:e.canvas.toDataURL('image/jpeg',.9)}}catch(x){return {fail:String(x.stack||x).slice(0,1500)}}}""",{'max':j.get('max',60000),'js':j.get('js'),'frames':j.get('frames',2)})
            d=r.pop('data',None)
            if d: import base64; open(j['out'],'wb').write(base64.b64decode(d.split(',')[1]))
            print(j['out'],'load %.1fs'%t1,r,[e[:400] for e in errs if not e.startswith('WX')][:5]);[open('/tmp/wx.jpg','wb').write(__import__('base64').b64decode(e.split(',')[1])) for e in errs if e.startswith('WX')]; pg.close()
        b.close()
main()
