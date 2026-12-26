"""Step 13b. Packs the world. python write.py K KB LAMBDA LAMBDA_B OUT.bin: K street types, KB building types, LAMBDA: error (squared, in spreads) one bit has to save. (sizes.py: table of size against error)"""
import sys,struct,gzip,time
from emulate import *
from concurrent.futures import ThreadPoolExecutor
G=np.fromfile(W+'/share.bin','u1').reshape(8192,16384);TURN=np.array([3,3,1.5,1.5],'f4')
def ordered(Q):
    """puts types in an order in which neighbours are alike: halves along the direction of greatest spread, again and again"""
    def f(i):
        if len(i)==1: return list(i)
        x=Q[i]-Q[i].mean(0);u=np.linalg.svd(x,full_matrices=False)[2][0];o=i[np.argsort(x@u,kind='stable')];h=len(o)//2;return f(o[:h])+f(o[h:])
    return np.array(f(np.arange(len(Q))))
class World:
    def __init__(s,houses=True,F='cell_F.npy',w='cell_w.npy',C='cell_C.npy'):
        s.k=np.load(W+'/street_k.npy');s.F=np.load(W+'/'+F,mmap_mode='r');s.w=np.load(W+'/'+w);s.C=np.load(W+'/'+C,mmap_mode='r');s.poor=np.load(W+'/poor.npy',mmap_mode='r');s.L=so('pack',['-ffast-math']);s.L.encode.restype=I64
        s.B=None
        if houses: s.bi=np.load(W+'/sq_i.npy');s.B=np.load(W+'/sq_B.npy',mmap_mode='r');s.bw=np.load(W+'/sq_w.npy')
        s.tiles=[t for t in range(2048) if (G[(t>>6)*256:(t>>6)*256+256,(t&63)*256:(t&63)*256+256]>=2).any()]
    def tile(s,t,nb):
        X=t&63;Y=t>>6;F=np.zeros((512*512,13),'f4');w=np.zeros(512*512,'f4');C=np.zeros((512*512,4),'f4')
        for ry in range(4):
            for rx in range(4):
                r=(Y*4+ry)*256+X*4+rx;a,b=np.searchsorted(s.k,[r*16384,(r+1)*16384])
                if a==b: continue
                c=s.k[a:b]-r*16384;i=(ry*128+c//128)*512+rx*128+c%128;F[i]=s.F[a:b]*W8;w[i]=s.w[a:b];C[i]=s.C[a:b]*TURN
        B=np.zeros((65536,nb),'f4');bw=np.zeros(65536,'f4')
        if s.B is not None: a,b=np.searchsorted(s.bi,[t*65536,(t+1)*65536]);c=s.bi[a:b]-t*65536;B[c]=s.B[a:b];bw[c]=s.bw[a:b]
        return F,w,C,B,bw
    def run(s,Q,lev,QB,lam,lamb,p0,n0,lim=60,count=False,want=False,tiles=None,jobs=3):
        kb=int(np.log2(len(Q)));kbb=int(np.log2(len(QB)));Q=np.ascontiguousarray(Q,'f4');QB=np.ascontiguousarray(QB,'f4');nb=QB.shape[1];nc=s.L.nctx()
        def one(t):
            F,w,C,B,bw=s.tile(t,nb);X=t&63;Y=t>>6;g=np.ascontiguousarray(G[Y*256:Y*256+256,X*256:X*256+256]);po=np.ascontiguousarray(s.poor[Y*256:Y*256+256,X*256:X*256+256]);out=np.zeros(1<<20,'u1');T=np.zeros(262144,'u1');H=T.copy();m=np.zeros(65536,'u1');BT=m.copy();st=np.zeros(12);cn=np.zeros(nc*2,'i8')
            n=s.L.encode(P(g),P(F),P(w),P(C),13,P(Q),kb,P(lev),P(po),P(B),P(bw),nb,P(QB),kbb,ctypes.c_double(lam),ctypes.c_double(lamb),P(p0),P(n0),lim,P(cn),P(out),P(T),P(H),P(m),P(BT),P(st));return t,out[:n].tobytes(),st,cn,(T,H,m,BT) if want else None
        st=0;cn=0;O={};R={}
        with ThreadPoolExecutor(jobs) as p:
            for t,b,x,c,r in p.map(one,tiles or s.tiles): O[t]=b;st=st+x;cn=cn+c;R[t]=r
        return O,st,cn.reshape(-1,2),R
def start(cn=None,n=3200):
    if cn is None: return np.full(n,32768,'u2'),np.full(n,2,'u1')
    p=(cn[:,1]+.4)/(cn.sum(1)+.8);return (np.clip(np.round(p*255),1,254).astype('u2')*257).astype('u2'),np.clip(cn.sum(1)//60,1,30).astype('u1')
def streets(K):
    p=np.load(f'{W}/types_{K}.npy');q=np.load(f'{W}/typesF_{K}.npy');o=ordered(q*W8);p,q=p[o],q[o];mu,sd=np.load(W+'/norm.npy');R=q[:,5]*sd[5]+mu[5];lev=np.where(R>.7,32,np.where(R>.45,16,np.where(R>.25,8,0))).astype('u1');return p,q*W8,lev
def header(p,lev,hp,p0,n0,lim,O):
    def table(X): lo,hi=X.min(0),X.max(0);hi=np.where(hi>lo,hi,lo+1);q=np.round((X-lo)/(hi-lo)*255).astype('u1');return lo.astype('<f4').tobytes()+hi.astype('<f4').tobytes()+q.T.tobytes()
    x=np.column_stack([p,lev]);x[:,:2]=np.log(x[:,:2]);y=hp.copy();y[:,-1]=np.log(y[:,-1]);n=[len(O.get(t,b'')) for t in range(2048)];assert max(n)<65536
    h=bytes([int(np.log2(len(p))),int(np.log2(len(hp))),lim,2])+table(x)+table(y)+(p0//257).astype('u1').tobytes()+n0.tobytes()+np.array(n,'<u2').tobytes();return gzip.compress(h,9,mtime=0)
def quantised(X,log):
    """the table as the reader will see it"""
    X=X.copy();X[:,log]=np.log(X[:,log]);lo,hi=X.min(0),X.max(0);hi=np.where(hi>lo,hi,lo+1);X=lo+np.round((X-lo)/(hi-lo)*255)*(hi-lo)/255;X[:,log]=np.exp(X[:,log]);return X
def save(path,p,lev,hp,p0,n0,lim,O):
    h=header(p,lev,hp,p0,n0,lim,O);b=b'TWP1'+struct.pack('<I',len(h))+h+b''.join(O[t] for t in sorted(O));open(path,'wb').write(b);return len(b)
def cells(A,R):
    """what the packer chose, in the order of street_k.npy and sq_i.npy"""
    T=np.zeros(len(A.k),'u1');B=np.zeros(len(A.bi),'u1')
    for t in R:
        X=t&63;Y=t>>6;a,b=np.searchsorted(A.bi,[t*65536,(t+1)*65536]);B[a:b]=R[t][3][A.bi[a:b]-t*65536]
        for ry in range(4):
            for rx in range(4): r=(Y*4+ry)*256+X*4+rx;a,b=np.searchsorted(A.k,[r*16384,(r+1)*16384]);c=A.k[a:b]-r*16384;T[a:b]=R[t][0][(ry*128+c//128)*512+rx*128+c%128]
    return T,B
if __name__=='__main__':
    K,KB,lam,lamb,out=int(sys.argv[1]),int(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4]),sys.argv[5];A=World(True,'cell_F2.npy','cell_w2.npy','cell_C2.npy');p,q,lev=streets(K);QB=np.load(f'{W}/htypesF_{KB}.npy');hp=np.load(f'{W}/htypes_{KB}.npy');p0,n0=start()
    f=f'{W}/seen_{K}_{KB}.npz'   # calibrate.py: what the types really give
    if os.path.exists(f): z=np.load(f);q=z['q'];QB=z['qb']
    for it in range(4): O,st,cn,R=A.run(q,lev,QB,lam,lamb,p0,n0,jobs=int(os.environ.get('JOBS','3')),want=it==3) ; a=(p0,n0);p0,n0=start(cn)
    T,B=cells(A,R);np.savez(out.replace('.bin','_types.npz'),T=T,B=B)
    n=save(out,p,lev,hp,*a,60,O);print(f'{out}: {n} bytes; header {n-sum(map(len,O.values()))}, streets {st[6]/8:.0f}, buildings {st[7]/8:.0f}; error streets {st[0]/st[1]:.3f} buildings {st[8]/st[9]:.3f}; squares guessed {st[2]:.0f} one pattern {st[3]:.0f} four {st[4]:.0f} filled {st[5]:.0f}; largest tile {max(map(len,O.values()))}')
