"""Step 11. Badly mapped squares get the numbers of similar towns: a small forest of trees (LightGBM) learns from the well mapped cells of the training part, how the 13 street numbers follow from
country, place on the globe, share of built-up ground in and around the cell, height class, relief, climate, size of the town, length of main roads and (if there) the numbers of the buildings, which are mapped nearly everywhere from the air.
python fill.py test : error on the test fifth against 'mean of the country'.   python fill.py : writes cell_F2.npy, cell_w2.npy, cell_C2.npy = the same as step 10, badly mapped cells filled."""
import sys,time
import lightgbm as lgb
from scipy.ndimage import uniform_filter
from arrays import *; from country import *; from hfeatures import *; from emulate import W8
OWN=[0,1,8,9,10,12,13,14]   # numbers of the buildings that do not need any street: the others are worthless where streets are missing
J=int(os.environ.get('JOBS','4'))
class Know:
    def __init__(s,houses=True):
        G=np.fromfile(W+'/share.bin','u1').reshape(8192,16384);g=np.array([0,.01,.02,.035,.05,.075,.1,.14,.19,.25,.32,.4,.5,.62,.75,.9],'f4')[np.minimum(G,15)];s.g=[G]+[uniform_filter(g,n,mode='wrap') for n in (3,9,31)];s.high=np.fromfile(W+'/high.bin','u1').reshape(8192,16384);s.k=np.load(W+'/street_k.npy');s.v=np.load(W+'/street_v.npy',mmap_mode='r');s.land=np.load(W+'/land.npz');s.b=np.load(W+'/bld_v.npy',mmap_mode='r') if houses else None
    def names(s): return ['country','lat','lon','class','near3','near9','near31','high','relief','height','climate','built','town','main']+([HN[j] for j in OWN]+['order of the buildings'] if s.b is not None else [])
    def __call__(s,i):
        gx,gy=gxy(s.k[i]);v=np.array(s.v[i][:,[0,1,104]]);lat=90-(gy+.5)*360/32768;lon=(gx+.5)*360/32768-180;h,r,c=(s.land[q] for q in 'hrc');ly=np.minimum((gy*h.shape[0]//16384),h.shape[0]-1);lx=gx*h.shape[1]//32768;sy,sx=gy>>1,gx>>1
        X=[country(lat,lon),lat,lon]+[a[sy,sx] for a in s.g]+[s.high[sy,sx],r[ly,lx],h[ly,lx],c[ly,lx],v[:,2]/(v[:,0]+1),v[:,0]/1e6,v[:,1]/1e3]
        if s.b is not None: b=np.array(s.b[i]);B=np.column_stack([hshape(b,v[:,0],np.full(len(i),5.))[:,OWN],np.hypot(b[:,31],b[:,32])/(b[:,0]+3)]);B[b[:,0]<5]=np.nan;X+=list(B.T)
        return np.column_stack(X).astype('f4')
P_=dict(objective='l2',num_leaves=95,learning_rate=.08,min_data_in_leaf=60,feature_fraction=.7,bagging_fraction=.7,bagging_freq=1,verbose=-1,num_threads=1,cat_smooth=30,max_cat_threshold=64)
def train(X,Y,w,rounds=220):
    from concurrent.futures import ThreadPoolExecutor
    def f(j): return lgb.train(P_,lgb.Dataset(X,Y[:,j],weight=w,categorical_feature=[0,10]),rounds)
    with ThreadPoolExecutor(J) as p: return list(p.map(f,range(Y.shape[1])))
def predict_(M,X): return np.stack([m.predict(X,num_threads=J) for m in M],1)
if __name__=='__main__':
    test=sys.argv[1:2]==['test'];t0=time.time();K=Know('nohouses' not in sys.argv);F=np.load(W+'/cell_F.npy',mmap_mode='r');w=np.load(W+'/cell_w.npy');gx,gy=gxy(K.k);te=fifth(gx,gy);poor=np.load(W+'/poor.npy')[gy>>1,gx>>1]>0;r=np.random.default_rng(0);good=(w>.08)&~poor;a=np.sort(r.permutation(np.flatnonzero(good&~te))[:300000]);X=K(a);Y=np.array(F[a]);ww=w[a];print('learn from',len(a),round(time.time()-t0),flush=True);M=train(X,Y,ww);print('learned',round(time.time()-t0),flush=True)
    b=np.sort(r.permutation(np.flatnonzero(good&te))[:80000]);Xb=K(b);Yb=np.array(F[b]);wb=w[b];p=predict_(M,Xb);W2=W8**2;e=lambda q:(wb[:,None]*(q-Yb)**2*W2).sum()/wb.sum()
    n=len(CODES);cw=np.bincount(X[:,0].astype(int),ww,n);cm=np.stack([(np.bincount(X[:,0].astype(int),ww*Y[:,j],n)+20*np.average(Y[:,j],weights=ww))/(cw+20) for j in range(13)],1);cb=cm[Xb[:,0].astype(int)];gm=np.average(Y,axis=0,weights=ww)
    print('test fifth, squared error (weights of the packer): world mean',e(gm).round(3),' mean of the country',e(cb).round(3),' filled',e(p).round(3));print('share explained by filling',dict(zip(NAMES,(1-(wb[:,None]*(p-Yb)**2).sum(0)/(wb[:,None]*(Yb-gm)**2).sum(0)).round(2))))
    im=np.mean([m.feature_importance('gain')/m.feature_importance('gain').sum() for m in M],0);print('what it uses',sorted(zip(im.round(3),K.names()))[::-1][:14])
    if not test:
        F2=np.array(F);w2=w.copy();C2=np.load(W+'/cell_C.npy');i=np.flatnonzero(poor)
        for q in range(0,len(i),300000): z=i[q:q+300000];F2[z]=predict_(M,K(z));w2[z]=.3*np.minimum(1,np.array(K.v[z][:,0])/1e6)
        # direction: of the buildings, where they are many and agree
        for q in range(0,len(i),300000): z=i[q:q+300000];b=np.array(K.b[z][:,[0,30,31,32]]);R=np.hypot(b[:,2],b[:,3])/(b[:,0]+20);a=np.arctan2(b[:,3],b[:,2]);C2[z]=np.stack([R*np.cos(a),R*np.sin(a),0*R,0*R],1)
        np.save(W+'/cell_F2.npy',F2);np.save(W+'/cell_w2.npy',w2);np.save(W+'/cell_C2.npy',C2);print('filled',len(i),'cells',round(time.time()-t0))
