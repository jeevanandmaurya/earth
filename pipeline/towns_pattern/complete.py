"""Step 9. How complete is the street map? Per country: share of well built ground (10 % and more under roofs) that has no small street within about 230 m."""
from features import *; from common import *; from country import *
k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');r=k//16384;c=k%16384;gx=(r%256)*128+c%128;gy=(r//256)*128+c//128;co=country(90-(gy+.5)*360/32768,(gx+.5)*360/32768-180);bare=np.array(v[:,108]);solid=np.array(v[:,109]);L=np.array(v[:,2:5].sum(1));B=np.array(v[:,104])
n=len(CODES);S=np.bincount(co,solid,n);X=np.bincount(co,bare,n);LL=np.bincount(co,L,n);BB=np.bincount(co,B,n);A=np.bincount(co,np.array(v[:,0]),n)
if __name__=='__main__':
    o=[(X[i]/S[i],CODES[i],S[i]/1e6,LL[i]/BB[i]*1000) for i in range(n) if S[i]>2e7];o.sort();print('world',X.sum()/S.sum());print('best',[(c,round(a,3),round(l)) for a,c,s,l in o[:25]]);print('worst',[(c,round(a,2),round(l),round(s)) for a,c,s,l in o[::-1][:60]])
