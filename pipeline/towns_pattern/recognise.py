"""Step 15b. Recognition by picture. A program that has seen only REAL maps of the training part learns what makes two neighbouring pieces of the same town alike: every picture of the small streets (2.4 km, 12.5 m a point, no main roads)
is described by the strength of lines at 6 widths and 12 directions and how that varies (Gabor filters), and the learning only finds which mixtures of these stay the same inside a town and differ between towns.
python recognise.py learn ; python recognise.py NAME PARTS"""
import sys
from test_world import *; from report import load,recognise,land,KIND
NS,NT=6,12
def bank():
    fy=np.fft.fftfreq(S_)[:,None];fx=np.fft.rfftfreq(S_)[None];r=np.hypot(fx,fy)+1e-9;a=np.arctan2(fy,fx);G=[]
    for s in range(NS):
        f0=.42/1.55**s
        for t in range(NT): d=np.angle(np.exp(2j*(a-t*np.pi/NT)))/2;G.append(np.exp(-np.log(r/f0)**2/(2*.32**2)-d**2/(2*.2**2)))
    return np.array(G,'f4')
BK=bank()
def describe(I):
    f=np.fft.rfft2(I.astype('f4'));E=np.empty((NS*NT,3))
    for i,g in enumerate(BK): e=np.abs(np.fft.irfft2(f*g,s=(S_,S_)));E[i]=e.mean(),(e**2).mean()**.5,(e**4).mean()**.25   # real parts are enough: strengths are averaged over the picture
    L=np.log(E+1e-4);A=(E[:,1]**2).reshape(NS,NT);P=np.abs(np.fft.rfft(A/(A.sum(1,keepdims=True)+1e-9),axis=1))[:,1:]   # strength of 2, 4, 6-fold order, whatever the direction
    return np.concatenate([L.ravel(),P.ravel()*3,[np.log(I.mean()+.002)]])
def learn(n=3500):
    from sample import windows; from multiprocessing import Pool
    k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');J=np.array(v[:,7]);area=np.where(J>12,np.array(v[:,0])/1e6,0);w=windows(np.random.default_rng(21),n,k,area,False);P=[]
    for r,x0,y0,_,_ in w: a=min(max(x0-1,0),122);b=min(max(y0,0),125);P.append(((r,a,b,a+3,b+3),(r,a+2,b,a+5,b+3)))
    with Pool(4) as p: X=np.array(p.map(pair,P,20))
    ink=X[:,:,-1].min(1)>np.log(.012);X=X[ink];print(len(X),'pairs of neighbouring real pieces');m=X.reshape(-1,X.shape[2]).mean(0);X=X-m;D=(X[:,0]-X[:,1])/2**.5;Sw=D.T@D/len(D);St=(X.reshape(-1,X.shape[2]).T@X.reshape(-1,X.shape[2]))/(2*len(X));import scipy.linalg as sl
    l,V=sl.eigh(St,Sw+np.eye(len(Sw))*np.trace(Sw)/len(Sw)*.05);V=V[:,::-1][:,:40];l=l[::-1][:40];V=V*np.sqrt(np.maximum(l-1,0)/l);np.savez(W+'/recog.npz',m=m,V=V)
def pair(p): return [describe(image(records(w[0]),*w)) for w in p]
def dist(a,b): a=a/np.linalg.norm(a,axis=1,keepdims=True);b=b/np.linalg.norm(b,axis=1,keepdims=True);return -(a@b.T)
def one_(I): return describe(I)
if __name__=='__main__':
    if sys.argv[1]=='learn': learn();sys.exit()
    from multiprocessing import Pool
    name,parts=sys.argv[1],int(sys.argv[2]);A=load(name,parts);z=np.load(W+'/recog.npz');co=A['co'];rng=np.random.default_rng(12)
    with Pool(4) as p:
        S={q:(np.array(p.map(one_,A['ri' if q=='r' else q+'_i'],20))-z['m'])@z['V'] for q in ['r']+[k for k,_ in KIND]};N=[]
        for t in A['T']: r,a,b,_,_=map(int,t);a=a-2 if a>=62 else a+2;a=min(max(a,0),125);N.append((r,a,b,a+3,b+3))
        nb=(np.array([x[0] for x in p.map(pair,[(w,) for w in N],20)])-z['m'])@z['V']
    R=S['r'];ok=np.exp(A['ri'].mean((1,2)))>0;print('| recognition by picture | '+' | '.join(b for _,b in KIND)+' | a REAL neighbouring piece of the town (best possible) |\n|---|---|---|---|---|');T=[]
    for q in [k for k,_ in KIND]+['nb']: D=dist(nb if q=='nb' else S[q],R);T.append(recognise(D,0,0,co,rng)+recognise(D,0,0,co,rng,same=True)+(land(D,co,rng),))
    for j,l in [(0,'right town of ten'),(1,'a town of the right country'),(2,'right town, all ten from its own country'),(4,'right country, ten other towns of ten countries')]: print(f'| {l} | '+' | '.join(f'{100*t[j]:.0f} %' for t in T)+' |')
