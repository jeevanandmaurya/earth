"""Step 12. Buildings of every square (2.4 km): 15 numbers (the 16 of hfeatures.py without 'square corners') and what the generator makes of its house numbers.
python houses.py fit : stand-in for the generator (hgen_*.npz -> hem.pkl)     python houses.py squares : sq_i, sq_B, sq_w, sq_ok.npy      python houses.py table KB ... : types of buildings, htypes_KB.npy (9 numbers + height), htypesF_KB.npy"""
import sys,time
from emulate import *; from arrays import *; from hfeatures import *; from country import *
from fill import train,predict_
from scipy.spatial import cKDTree
USE=[i for i in range(16) if i!=12];HWU=HW[USE].astype('f4');STREET=[2,3,4,5,6,7,11]    # numbers that need the streets to be mapped
def henc(p): p=np.asarray(p,'f8');return np.concatenate([np.log(p[:,:1]),np.log(p[:,1:2]),np.log(p[:,2:3]),np.log(p[:,3:4]),p[:,4:6]*2,p[:,6:7]/2,(p[:,6:7]>0)*1.,p[:,7:9]*3,np.log(p[:,:1]+p[:,3:4]),(p[:,4:5]>.5)*1.],1)
def sfit():
    import glob
    A=[np.load(f) for f in sorted(glob.glob(W+'/hgen_*.npz'))];p,st,v,b=(np.concatenate([a[q] for a in A]) for q in ('p','st','v','b'));Y=hshape(b,v[:,0],np.full(len(b),5.))[:,USE[:-1]];q=np.load(W+'/typesF_256.npy');s=(v[:,10]>15);X=np.concatenate([henc(p),q[st]*.6],1)[s];Y=Y[s];sd=Y.std(0);xm,xs=X.mean(0),X.std(0);te=np.random.default_rng(0).random(len(X))<.1
    M=[MLPRegressor(hidden_layer_sizes=(96,64),alpha=3e-2,max_iter=300,early_stopping=True,n_iter_no_change=20,random_state=i).fit(((X-xm)/xs)[~te],(Y/sd)[~te]) for i in range(3)];z=np.mean([m.predict(((X-xm)/xs)[te]) for m in M],0)*sd;print(len(X),'samples, share explained',dict(zip([HN[i] for i in USE],(1-((z-Y[te])**2).mean(0)/Y[te].var(0)).round(2))));joblib.dump((M,xm,xs,sd),W+'/hem.pkl')
def hpredict(p,ns=16):
    """numbers of house parameters, averaged over ns common street types"""
    M,xm,xs,sd=joblib.load(W+'/hem.pkl');q=np.load(W+'/typesF_16.npy') if os.path.exists(W+'/typesF_16.npy') else np.load(W+'/typesF_256.npy')[::16];h=henc(p);o=0
    for s in q[:ns]: X=(np.concatenate([h,np.repeat(s[None]*.6,len(h),0)],1)-xm)/xs;o=o+np.mean([m.predict(X) for m in M],0)*sd
    return o/len(q[:ns])
def squares():
    t0=time.time();k=np.load(W+'/street_k.npy');gx,gy=gxy(k);gx=gx>>1;gy=gy>>1;key=((gy>>8)*64+(gx>>8))*65536+(gy&255)*256+(gx&255);u,j=np.unique(key,return_inverse=True);n=len(u);b=np.zeros((n,48),'f4');A=np.zeros(n);v=np.load(W+'/street_v.npy',mmap_mode='r');bv=np.load(W+'/bld_v.npy',mmap_mode='r')
    for a in range(0,len(k),500000): q=j[a:a+500000];A+=np.bincount(q,v[a:a+500000][:,0],n);lo=q.min();hi=q.max()+1;np.add.at(b,q,np.array(bv[a:a+500000]))
    t=u>>16;x=(t&63)*256+(u&255);y=(t>>6)*256+((u>>8)&255);S,V=(np.load(f'{W}/built/grid_{c}.npy',mmap_mode='r') for c in 'SV');s4=np.zeros(n,'f4');v4=np.zeros(n,'f4')
    Q=lambda M:np.array(M[0::2]).reshape(8192,16384,2).sum(2,dtype='f4')+np.array(M[1::2]).reshape(8192,16384,2).sum(2,dtype='f4')
    s4=Q(S)[y,x];v4=Q(V)[y,x];h=np.where(s4>200,v4/np.maximum(s4,1),4.);B=hshape(b,A,h)[:,USE].astype('f4');nb=b[:,0];poor=np.load(W+'/poor.npy')[y,x]>0;co=country(90-(y+.5)*360/16384,(x+.5)*360/16384-180);q=b[:,1]/(s4+1)
    # enough footprints? The satellite sees too much roof where houses are small and scattered (Uganda: all houses mapped, a third of its roof), so the measure is what is usual in the country
    usual=np.array([np.median(q[i]) if len(i)>20 else .6 for i in (np.flatnonzero((co==c)&(s4>2e4)&(q>.08)) for c in range(len(CODES)))]);low=np.minimum(.35,.45*usual);ok=(q>low[co])&(nb>=12);print('lowest share of the satellite roof that counts as mapped',{c:round(float(low[CODES.index(c)]),2) for c in ('UGA','ZAF','KOR','CHN','IND','USA','DEU','BRA')})
    print('squares',n,'buildings enough',ok.sum(),'badly mapped streets',poor.sum(),'both bad',(poor&~ok).sum(),round(time.time()-t0),flush=True)
    G=np.fromfile(W+'/share.bin','u1').reshape(8192,16384);H=np.fromfile(W+'/high.bin','u1').reshape(8192,16384);from scipy.ndimage import uniform_filter as uf;g=np.minimum(G,15).astype('f4')/15;lat=90-(y+.5)*360/16384;lon=(x+.5)*360/16384-180;X=np.column_stack([country(lat,lon),lat,lon,G[y,x],uf(g,3)[y,x],uf(g,9)[y,x],uf(g,31)[y,x],H[y,x],h,s4/(A+1),np.zeros(n)]).astype('f4');te=fifth(x*2,y*2);w=np.minimum(nb,300)/300;good=ok&~poor&(w>.15);r=np.random.default_rng(1);a=np.sort(r.permutation(np.flatnonzero(good&~te))[:200000]);m,sd=np.average(B[a],axis=0),B[a].std(0);M=train(X[a],((B[a]-m)/sd)[:,:14],w[a],150)
    c=np.sort(r.permutation(np.flatnonzero(good&te))[:60000]);p=predict_(M,X[c]);z=((B[c]-m)/sd)[:,:14];print('filled buildings, test fifth, share explained',dict(zip([HN[i] for i in USE],(1-((p-z)**2).mean(0)/z.var(0)).round(2))),round(time.time()-t0),flush=True)
    f=np.flatnonzero(poor|~ok|(nb<100));P=np.empty((len(f),14),'f4')
    for q in range(0,len(f),200000): P[q:q+200000]=predict_(M,X[f[q:q+200000]])
    P=P*sd[:14]+m[:14];o=np.zeros(n,bool);o[~ok]=True;of=o[f][:,None];pf=poor[f][:,None];street=np.isin(USE[:14],STREET)[None];mix=np.minimum(nb[f]/(nb[f]+20),1)[:,None];mix=np.where(of|(pf&street),0,mix);B[f,:14]=mix*B[f,:14]+(1-mix)*P;w=np.where(ok,np.maximum(w,.03),.08).astype('f4')
    np.save(W+'/sq_i.npy',u);np.save(W+'/sq_B.npy',(B*HWU/np.append(sd[:14],sd[14])).astype('f4'));np.save(W+'/sq_w.npy',w);np.save(W+'/sq_ok.npy',(ok*1+poor*2).astype('u1'));np.save(W+'/hnorm.npy',np.stack([m,sd]));print('done',round(time.time()-t0))
def htable(Ks,n=200000,it=14):
    from sample_houses import hparams
    u=np.load(W+'/sq_i.npy');B=np.load(W+'/sq_B.npy',mmap_mode='r');w=np.load(W+'/sq_w.npy');ok=np.load(W+'/sq_ok.npy');t=u>>16;x=(t&63)*256+(u&255);y=(t>>6)*256+((u>>8)&255);r=np.random.default_rng(2);a=np.sort(r.permutation(np.flatnonzero((ok==1)&(w>.1)&~fifth(x*2,y*2)))[:200000]);A=np.array(B[a]);ww=w[a].astype(float);m,sd=np.load(W+'/hnorm.npy');sc=(HWU/sd);pp=hparams(r,n);pq=hpredict(pp)*sc[:14];T=cKDTree(pq);base=(ww[:,None]*(A-np.average(A,axis=0,weights=ww))**2).sum()/ww.sum();d=T.query(A[:20000,:14],workers=3)[0];print('one type 1.000; free choice',round(np.average(d**2,weights=ww[:20000])/base,3))
    for K in Ks:
        c=A[r.choice(len(A),K,p=ww/ww.sum(),replace=False)].copy()
        for q in range(it):
            i=T.query(c[:,:14])[1];C=np.column_stack([pq[i],c[:,14]]);d,j=cKDTree(C).query(A,workers=3);cw=np.bincount(j,ww,K);c=np.stack([np.bincount(j,ww*A[:,e],K) for e in range(15)],1)/np.maximum(cw,1e-9)[:,None];dead=cw<ww.sum()/K/20
            if dead.any(): c[dead]=A[r.choice(len(A),dead.sum(),p=ww*d**2/(ww*d**2).sum())]
        i=T.query(c[:,:14])[1];C=np.column_stack([pq[i],c[:,14]]);d,j=cKDTree(C).query(A,workers=3);h=np.bincount(j,ww,K);h=h[h>0]/h.sum();print(K,'building types: squared error left',round(np.average(d**2,weights=ww)/base,3),'plain bits',round(-(h*np.log2(h)).sum(),2),'by number',dict(zip([HN[e] for e in USE],(np.average((C[j]-A)**2,axis=0,weights=ww)/np.average((A-np.average(A,axis=0,weights=ww))**2,axis=0,weights=ww)).round(2))),flush=True)
        o=ordered(C);np.save(f'{W}/htypes_{K}.npy',np.column_stack([pp[i],np.exp(c[:,14]/sc[14])])[o]);np.save(f'{W}/htypesF_{K}.npy',C[o].astype('f4'))
if __name__=='__main__':
    c=sys.argv[1]
    if c=='fit': sfit()
    elif c=='squares': squares()
    else: from write import ordered; htable(list(map(int,sys.argv[2:])))
