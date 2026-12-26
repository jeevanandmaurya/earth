"""Kept facts as whole numbers on coarse grids -> work/layers.bin + work/layers.json for encode.mjs. Run in the data folder."""
import numpy as np,json; import grids as L
D=np.load('sample.npz'); tr=D['tr']; X=np.load('raw/X.npy',mmap_mode='r'); NM=[str(x) for x in np.load('raw/names.npy')]; R=lambda k:np.load(f'raw/{k}.npy',mmap_mode='r')
LAPSE=__import__('json').load(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'../../../web/assets/earth.json'),encoding='utf8'))['spheres']['cryosphere']['ice']['lapse_c_per_km']
out=open('work/layers.bin','wb'); H=dict(step=.2,rows=900,cols=1800,lapse=LAPSE,basis={},layers=[]); off=0
def put(name,v,k,step):
    global off
    a=L.coarse(v,k); lo=float(a.min()); q=np.round((a-lo)/step).astype('<u2'); assert q.max()<4000; out.write(q.tobytes()); H['layers'].append(dict(name=name,k=k,lo=float('%.6g'%lo),step=float('%.6g'%step),est=int(L.ent(q,L.grid(k)[6])))); print(H['layers'][-1],'most',q.max(),flush=True)
def modes(key,n,k,step,get,sam):
    mu=sam.mean(1); d=(sam-mu[:,None])[:,tr]; u=np.linalg.svd(d@d.T)[0][:,:n]; mu=mu.round(5); u=u.round(5); H['basis'][key]=dict(mean=[float(x) for x in mu],modes=[[float(x) for x in u[:,i]] for i in range(n)]); P=np.linalg.pinv(u)
    for i in range(n):
        v=np.zeros(len(L.row),'f4')
        for m in range(12): v+=P[i,m]*(get(m)-mu[m])
        put(f'{key}#{i}',v.astype('f4'),k,step)
x=lambda n:np.array(X[NM.index(n)]); h=x('height'); hs=D['X'][NM.index('height')]
nd,ra,sn,te=R('ndvi'),R('rain'),R('snow'),R('temp')
modes('ndvi',5,2,.04,lambda m:nd[m],D['ndvi']); modes('rain',3,4,.3,lambda m:ra[m],D['rain']); modes('snow',6,2,.05,lambda m:sn[m],D['snow']); modes('temp',4,10,.5,lambda m:te[m]+LAPSE*h,D['temp']+LAPSE*hs)
for n,k,s in [('height',2,.05),('relief',2,.12),('canopy',2,.2),('evergreen',2,.25),('blown_sand',2,.3)]+[(n,4,.4) for n in ['carbon','clay','sand','hematite_clay','goethite_clay','is_Arenosols','is_Vertisols','is_Ferralsols','is_Andosols','is_Calcisols','is_Gypsisols','is_Leptosols','is_Chernozems','rock_siliciclastic','rock_carbonate','rock_basic_volcanic','rock_unconsolidated']]: v=x(n); put(n,v,k,s*float(v.std()))
out.write(L.grid(2)[4].astype(np.uint8).tobytes()); json.dump(H,open('work/layers.json','w')); print('estimate MB',sum(l['est'] for l in H['layers'])/1e6)
np.stack([D['row'],D['col']],1).astype('<i4').tofile('work/cells.i32')
