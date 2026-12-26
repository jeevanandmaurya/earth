"""Step 15. Tables of the test. python report.py NAME PARTS -> prints them (markdown) and writes report_NAME.json"""
import sys,json
from testtowns import *; from country import *; from hfeatures import *; from emulate import W8; from test_world import spectrum
from houses import USE,HWU
KIND=[('own','from the packed file'),('country','one pattern per country'),('settle','settle.js today')]
def load(name,parts):
    A=[dict(np.load(f'{W}/t_base_{p}_{parts}.npz'))|dict(np.load(f'{W}/t_{name}_{p}_{parts}.npz')) for p in range(parts)];return {k:np.concatenate([a[k] for a in A]) for k in A[0] if not k.endswith('_ms')}
def ring(a,b,q): d=np.abs(a-b)%q;return np.minimum(d,q-d)
def recognise(D,own,real,co,rng,n=10,same=False,rounds=20):
    """for each grown town: n real maps, one of them its own; how often is it the nearest? D: distances grown x real"""
    N=len(D);hit=0;c=0;tot=0
    for q in range(rounds):
        for i in range(N):
            if same:
                p=np.flatnonzero((co==co[i])&(np.arange(N)!=i))
                if len(p)<n-1: continue
            else: p=np.delete(np.arange(N),i)
            o=np.append(rng.choice(p,n-1,replace=False),i);b=o[np.argmin(D[i,o])];hit+=b==i;c+=co[b]==co[i];tot+=1
    return hit/tot,c/tot
def land(D,co,rng,rounds=20):
    """ten real maps of OTHER towns out of ten countries, one of them the right country"""
    N=len(D);cs,cn=np.unique(co,return_counts=True);big=set(cs[cn>=2]);hit=tot=0;by={c:np.flatnonzero(co==c) for c in cs}
    for q in range(rounds):
        for i in range(N):
            if co[i] not in big: continue
            p=by[co[i]];o=[rng.choice(p[p!=i])]+[rng.choice(by[c]) for c in rng.choice(cs[cs!=co[i]],9,replace=False)];hit+=np.argmin(D[i,o])==0;tot+=1
    return hit/tot
if __name__=='__main__':
    name,parts=sys.argv[1],int(sys.argv[2]);A=load(name,parts);N=len(A['I']);mu,sd=np.load(W+'/norm.npy');rng=np.random.default_rng(11);OUT={};co=A['co'];rs=A['rs'].sum(1);Fr,tr,m=shape(rs);w=np.minimum(m,300)/300;Rr=Fr[:,5];hm=np.load(W+'/hnorm.npy');S={}
    area=rs[:,0];H=np.full(N,5.);Br=hshape(A['rb'].sum(1),area,H)[:,USE[:14]];nb=A['rb'].sum(1)[:,0];okb=nb>60
    print(f'{N} test towns; {len(set(co))} countries\n\n| number (error in units of its spread over the world, mean of the absolute) | '+' | '.join(b for _,b in KIND)+' |\n|---|---|---|---|');E={}
    for q,_ in KIND: F,t,_m=shape(A[q+'_s'].sum(1));E[q]=(F-Fr)/sd;S[q]=(F,t)
    for j,n in enumerate(NAMES): print(f'| {n} | '+' | '.join(f'{np.average(np.abs(E[q][:,j]),weights=w):.2f}' for q,_ in KIND)+' |')
    tot={q:float(np.average((E[q]**2*W8**2).sum(1)/(W8**2).sum(),weights=w)**.5) for q,_ in KIND};print('| **all together** (root mean square, weights of the packer) | '+' | '.join(f'**{tot[q]:.2f}**' for q,_ in KIND)+' |');OUT['streets']=tot
    st=Rr>.5;d={q:float(np.degrees(np.median(ring(S[q][1],tr,np.pi/2)[st]))) for q,_ in KIND};print(f'| direction of the streets, median error in degrees ({st.sum()} towns with order above .5; chance 22.5) | '+' | '.join(f'{d[q]:.1f}' for q,_ in KIND)+' |');OUT['direction']=d
    plain=[('street km per km2',lambda v:v[:,2:5].sum(1)/v[:,0]*1e3),('junctions per km2',lambda v:v[:,7:10].sum(1)/v[:,0]*1e6)];print('\n| median factor between grown and real | '+' | '.join(b for _,b in KIND)+' |\n|---|---|---|---|')
    for n,f in plain: r=f(rs);print(f'| {n} | '+' | '.join(f"{np.exp(np.median(np.abs(np.log((f(A[q+'_s'].sum(1))+.3)/(r+.3))))):.2f}" for q,_ in KIND)+' |')
    print(f'\n| buildings ({okb.sum()} towns with more than 60) | '+' | '.join(b for _,b in KIND)+' |\n|---|---|---|---|');EB={}
    for q,_ in KIND: EB[q]=(hshape(A[q+'_b'].sum(1),area,H)[:,USE[:14]]-Br)/hm[1][:14]
    wb=np.minimum(nb,2000)/2000*okb
    for j in range(14): print(f'| {HN[USE[j]]} | '+' | '.join(f'{np.average(np.abs(EB[q][:,j]),weights=wb):.2f}' for q,_ in KIND)+' |')
    hw=HWU[:14];tb={q:float(np.average((EB[q]**2*hw**2).sum(1)/(hw**2).sum(),weights=wb)**.5) for q,_ in KIND};print('| **all together** | '+' | '.join(f'**{tb[q]:.2f}**' for q,_ in KIND)+' |');OUT['buildings']=tb
    # recognition
    Zr=Fr/sd*W8;SPr=np.stack([spectrum(x) for x in A['ri']]).reshape(N,-1);SPr-=SPr.mean(1,keepdims=True);M=SPr.mean(0);nr=lambda X:(X-M)/np.linalg.norm(X-M,axis=1,keepdims=True)
    print('\n| recognition: a grown town and ten real maps, chance 10 % | '+' | '.join(b for _,b in KIND)+' | the real town itself, other half |\n|---|---|---|---|---|');rec={}
    half=lambda v,z:v[:,z].sum(1);h1,h2=[0,2,4,6,8],[1,3,5,7];Fa,ta,_a=shape(half(A['rs'],h1));Fb,tb_,_b=shape(half(A['rs'],h2));al=(_b/(_b+15))[:,None];Fb=al*Fb+(1-al)*Fr.mean(0);ds=lambda F,t,F0,t0,turn:(((F/sd*W8)[:,None]-(F0/sd*W8)[None])**2).sum(2)+turn*4*(np.minimum(F[:,5][:,None],F0[:,5][None])*(1-np.cos(4*(t[:,None]-t0[None]))))
    rows={}
    for q,_ in KIND:
        F,t=S[q];SP=np.stack([spectrum(x) for x in A[q+'_i']]).reshape(N,-1);SP-=SP.mean(1,keepdims=True);D=ds(F,t,Fr,tr,1);D0=ds(F,t,Fr,tr,0);DI=-(nr(SP)@nr(SPr).T);DZ=D/np.median(D)+(1+DI);rows[q]=[recognise(D,0,0,co,rng)+recognise(D,0,0,co,rng,same=True)+(land(D,co,rng),),recognise(D0,0,0,co,rng)+recognise(D0,0,0,co,rng,same=True)+(land(D0,co,rng),),recognise(DI,0,0,co,rng)+recognise(DI,0,0,co,rng,same=True)+(land(DI,co,rng),)]
    D=ds(Fa,ta,Fb,tb_,1);D0=ds(Fa,ta,Fb,tb_,0);self=[recognise(x,0,0,co,rng)+recognise(x,0,0,co,rng,same=True)+(land(x,co,rng),) for x in (D,D0)]+[None]
    for i,n in enumerate(['by the 13 numbers and the direction','by the 13 numbers alone','by the picture (spectrum of the small streets, main roads left out)']):
        for j,l in [(0,'right town'),(1,'a town of the right country'),(2,'right town, all ten maps from its own country'),(4,'right country, ten other towns of ten countries')]: print(f'| {n}: {l} | '+' | '.join(f'{100*rows[q][i][j]:.0f} %' for q,_ in KIND)+f" | {'' if self[i] is None else format(100*self[i][j],'.0f')+' %'} |")
    OUT['recognition']=rows
    # by country
    e=(E['own']**2*W8**2).sum(1)/(W8**2).sum();ec=(E['country']**2*W8**2).sum(1)/(W8**2).sum();es=(E['settle']**2*W8**2).sum(1)/(W8**2).sum();L=[]
    for c in np.unique(co):
        i=co==c
        if i.sum()>=8: L.append((float(np.average(e[i],weights=w[i])**.5),CODES[c],int(i.sum()),float(np.average(ec[i],weights=w[i])**.5),float(np.average(es[i],weights=w[i])**.5)))
    L.sort();print('\n| country | test towns | packed file | country average | settle.js |\n|---|---|---|---|---|')
    for a,c,n,b,s in L: print(f'| {c} | {n} | {a:.2f} | {b:.2f} | {s:.2f} |')
    print('\nbetter than the country average in',f'{100*(e<ec).mean():.0f} % of the towns, better than settle.js in {100*(e<es).mean():.0f} %');sz=A['size'];print('by size class',{int(s):round(float(np.average(e[sz==s],weights=w[sz==s])**.5),2) for s in np.unique(sz)});OUT['towns']=e.tolist();json.dump(OUT,open(f'{W}/report_{name}.json','w'))
