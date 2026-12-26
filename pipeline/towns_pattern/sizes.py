"""Step 13. Size against error. python sizes.py K KB LAMBDA:LAMBDA_B[,...] [all] -> error of the packed numbers (squared, weights of the packer) on 150 random tiles (or the whole world), size scaled to the world"""
from write import *
if __name__=='__main__':
    K,KB=int(sys.argv[1]),int(sys.argv[2]);A=World(True,'cell_F2.npy','cell_w2.npy','cell_C2.npy');r=np.random.default_rng(0);tl=A.tiles if 'all' in sys.argv else sorted(r.choice(A.tiles,int(os.environ.get('TILES','150')),replace=False).tolist());act=lambda t:int((G[(t>>6)*256:(t>>6)*256+256,(t&63)*256:(t&63)*256+256]>=2).sum());f=sum(map(act,A.tiles))/sum(map(act,tl))
    p,q,lev=streets(K);QB=np.load(f'{W}/htypesF_{KB}.npy');p0,n0=start()
    for x in sys.argv[3].split(','):
        lam,lamb=map(float,x.split(':'))
        for it in range(3): t=time.time();O,st,cn,_=A.run(q,lev,QB,lam,lamb,p0,n0,tiles=tl);p0,n0=start(cn)
        print(f'K {K} KB {KB} lambda {lam} {lamb}: MB {sum(map(len,O.values()))*f/1e6:.2f} (streets {st[6]/8*f/1e6:.2f} buildings {st[7]/8*f/1e6:.2f} rest {(st[10]-st[6]-st[7])/8*f/1e6:.2f}) error streets {st[0]/st[1]:.3f} buildings {st[8]/st[9]:.3f} modes {(st[2:6]*f/1e3).round()} {time.time()-t:.0f} s',flush=True)
