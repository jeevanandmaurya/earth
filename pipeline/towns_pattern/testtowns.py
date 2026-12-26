"""The towns of the tests: settlements of 3,000 people and more (size class 5 and up of places.bin) in the fifth of the world that was not used for learning, in the order of a hash of their position.
Left out: badly mapped squares and towns with fewer than 40 street pieces on the real map, because there is nothing to compare with; and towns closer than 4 km to one already taken."""
import os
from arrays import *
from country import *
ALSO=os.environ.get('ALSO','')   # ALSO=CHN,JPN: instead towns of these countries out of the LEARNING part, for countries that have no town in the test fifth (weaker proof)
def pick(n,least=5):
    s=np.fromfile(W+'/settle.bin',np.dtype([('x','<i4'),('y','<i4'),('s','u1'),('k','u1'),('c','u1'),('z','u1')]));s=s[s['s']>=least];gx,gy=s['x']>>3,s['y']>>3;ok=fifth(gx,gy) if not ALSO else np.isin(country(90-s['y']*360/262144,s['x']*360/262144-180),[CODES.index(c) for c in ALSO.split(',')])&~fifth(gx,gy);s,gx,gy=s[ok],gx[ok].astype('i8'),gy[ok].astype('i8');h=(s['x'].astype('u8')*np.uint64(2654435761)+s['y'].astype('u8')*np.uint64(3266489917));h=((h^(h>>np.uint64(17)))*np.uint64(668265263))&np.uint64(0xffffffff);o=np.lexsort((s['y'],s['x'],h));k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');poor=np.load(W+'/poor.npy',mmap_mode='r');T=[];R=[];I=[];used=set();lost=[0,0,0]
    for i in o:
        x,y=int(gx[i]),int(gy[i]);r=(y//128)*256+x//128;a=min(max(x%128-1,0),125);b=min(max(y%128-1,0),125);key=(x//4,y//4)
        if any((key[0]+u,key[1]+w) in used for u in(-1,0,1) for w in(-1,0,1)): lost[0]+=1;continue
        q=np.array([r*16384+(b+j)*128+a+e for j in range(3) for e in range(3)]);j=np.minimum(np.searchsorted(k,q),len(k)-1);f=k[j]==q;S=v[j[f]].sum(0) if f.any() else np.zeros(112);used.add(key)
        if poor[y>>1,x>>1]: lost[1]+=1;continue
        if S[K]<40: lost[2]+=1;continue
        T.append((r,a,b,a+3,b+3));R.append(S);I.append(i)
        if len(T)==n: break
    I=np.array(I);return T,np.array(R),s[I],lost
if __name__=='__main__': T,R,s,l=pick(1000);print(len(T),'left out (near, badly mapped, too small)',l,'size classes',np.bincount(s['s']))
