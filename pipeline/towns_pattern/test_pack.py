"""Test of the packer: (1) the reader in the browser (patterns.js) gives back exactly what pack.c chose, on 12 random tiles; (2) what it chose has the direction of the real streets. (2) once failed without anybody noticing: a loop variable in pack.c hid another one and every direction was stored as north."""
import json,subprocess
from write import *
JS="""import { readFileSync } from 'node:fs'; import { Patterns } from '%s/../../town_patterns/patterns.js'; const W = process.env.WORK, rd = f => new Uint8Array(readFileSync(W + '/' + f)), P = await Patterns.open(rd('t.bin')); let bad = 0, n = 0;
for (const t of JSON.parse(readFileSync(W + '/t.json'))) { const g = rd('t_g_' + t), a = rd('t_a_' + t), r = P.tile(t, g), c = (x, o) => { for (let i = 0; i < x.length; i++) { n++; if (x[i] !== a[o + i]) bad++; } }; c(r.t, 0); c(r.th, 262144); c(r.mode, 524288); c(r.b, 589824); } console.log(bad, n);"""%HERE
if __name__=='__main__':
    A=World(False,'cell_F2.npy','cell_w2.npy','cell_C2.npy');r=np.random.default_rng(3);QB=r.normal(size=(128,15)).astype('f4');real=A.tile
    def tile(t,nb):   # made-up building numbers
        F,w,C,B,bw=real(t,nb);r=np.random.default_rng(t);i=np.repeat(np.repeat(r.integers(0,128,(32,32)),8,0),8,1).ravel();return F,w,C,(QB[i]+r.normal(size=(65536,nb))*.5).astype('f4'),np.ones(65536,'f4')
    A.tile=tile;p,q,lev=streets(256);tl=sorted(r.choice(A.tiles,12,replace=False).tolist());p0,n0=start();O,st,cn,_=A.run(q,lev,QB,.05,.2,p0,n0,tiles=tl);p0,n0=start(cn);O,st,cn,R=A.run(q,lev,QB,.05,.2,p0,n0,tiles=tl,want=True);save(W+'/t.bin',p,lev,np.ones((128,10)),p0,n0,60,O);json.dump(tl,open(W+'/t.json','w'));e=[]
    for t in tl:
        g=G[(t>>6)*256:(t>>6)*256+256,(t&63)*256:(t&63)*256+256];np.concatenate([R[t][0],R[t][1],R[t][2],np.where(g.ravel()>=2,R[t][3],0)]).tofile(f'{W}/t_a_{t}');g.tofile(f'{W}/t_g_{t}');F,w,C,_,_=real(t,15);C=C/TURN;i=(w>.1)&(np.hypot(C[:,0],C[:,1])>.45);d=np.abs(np.arctan2(C[i,1],C[i,0])/4-R[t][1][i]*np.pi/32)%(np.pi/2);e.append(np.degrees(np.minimum(d,np.pi/2-d)))
    open(W+'/t.mjs','w').write(JS);bad,n=map(int,subprocess.check_output(['node',W+'/t.mjs']).split());e=np.concatenate(e);print(f'reader against packer: {bad} of {n} values differ; direction of {len(e)} strict cells: median error {np.median(e):.1f} degrees (chance 22.5)');assert bad==0 and np.median(e)<5;print('PASS')
