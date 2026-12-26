"""Step 9b. Per country: share of built-up squares (2.4 km) where the streets are badly mapped (filled or guessed) and where the footprints are missing"""
from arrays import *; from country import *
if __name__=='__main__':
    u=np.load(W+'/sq_i.npy');ok=np.load(W+'/sq_ok.npy');t=u>>16;x=(t&63)*256+(u&255);y=(t>>6)*256+((u>>8)&255);G=np.fromfile(W+'/share.bin','u1').reshape(8192,16384)[y,x];f=G>=3;co=country(90-(y+.5)*360/16384,(x+.5)*360/16384-180)[f];w=np.array([0,0,0,.035,.05,.075,.1,.14,.19,.25,.32,.4,.5,.62,.75,.9])[G[f]];n=len(CODES);A=np.bincount(co,w,n);P=np.bincount(co,w*(ok[f]>=2),n);B=np.bincount(co,w*((ok[f]&1)==0),n);big=np.flatnonzero(A>np.sort(A)[-120])
    print('world: streets badly mapped',round(P.sum()/A.sum(),3),'footprints missing',round(B.sum()/A.sum(),3));print('streets',[(CODES[i],round(P[i]/A[i],2)) for i in big[np.argsort(-P[big]/A[big])][:40]]);print('footprints',[(CODES[i],round(B[i]/A[i],2)) for i in big[np.argsort(-B[big]/A[big])][:25]])
