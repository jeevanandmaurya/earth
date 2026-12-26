"""The facts of data/facts as numbers per land cell, on the 0.1 degree grid."""
import sys,numpy as np,csv; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); import facts,generate
from scipy.ndimage import distance_transform_edt as edt
F=lambda n:np.load(f'facts/{n}.npz')
def near(a,bad): i=edt(bad,return_distances=False,return_indices=True); return a[tuple(i)]
def build():
    w=generate.World(); la=facts.lat(); c=F('cover'); sh=c['share']; land=w.land&(la[:,None]>-60)&(sh[0]!=255); J=np.nonzero(land); n=len(J[0]); names=[str(x) for x in c['classes']]
    D=dict(row=J[0].astype(np.int16),col=J[1].astype(np.int16)); s=sh[:,J[0],J[1]].astype(np.float32)/250; s[7]+=np.clip(1-s.sum(0),0,1); D['share']=s/s.sum(0)
    X={}; so=F('soil')
    for k,f in dict(carbon=lambda v:np.log1p((v/10.)**2),clay=lambda v:v/2.,sand=lambda v:v/2.,stones=lambda v:v/2.,ph=lambda v:v/25.,hematite_clay=lambda v:v/20.,goethite_clay=lambda v:v/5.).items():
        a=so[k]; X[k]=f(near(a,a==255)[J].astype(np.float32))
    wr=so['wrb']; wr=near(wr,wr==255)[J]; wn=[str(x) for x in so['wrb_classes']]
    for k in ('Arenosols','Vertisols','Ferralsols','Andosols','Calcisols','Gypsisols','Leptosols','Chernozems','Histosols','Luvisols','Lixisols','Acrisols'): X['is_'+k]=(wr==wn.index(k)).astype(np.float32)
    r=F('rock'); rn=[str(x) for x in r['classes']]; q=r['share']; mp=np.where(q[:,J[0],J[1]]==255,0,q[:,J[0],J[1]]).astype(np.float32)/250
    for k in ('siliciclastic','carbonate','evaporite','acid_volcanic','intermediate_volcanic','basic_volcanic','acid_plutonic','metamorphic','unconsolidated'): X['rock_'+k]=mp[rn.index(k)]
    z=F('salt_sand'); zn=[str(x) for x in z['classes']]; q=z['share'][:,J[0],J[1]].astype(np.float32); q[q==255]=0; q/=250
    X['blown_sand']=q[0]+q[1]; X['salt']=q[3]+q[4]; X['alluvial']=q[6]; X['loess']=q[2]; X['glacial']=q[7]
    ra=(F('rain')['rain'][:,J[0],J[1]].astype(np.float32)/4)**2; X['rain_year']=np.log1p(ra.sum(0)); X['relief']=np.log1p(w.f['relief'][J]); X['height']=np.maximum(w.f['height'][J],0)/1000
    fo=F('forest')['canopy'][:,J[0],J[1]].astype(np.float32); fo[fo==255]=0; fo/=250; t=np.maximum(fo.sum(0),.05); X['needle']=(fo[0]+fo[2])/t; X['evergreen']=(fo[0]+fo[1])/t; X['deciduous']=(fo[2]+fo[3])/t; X['canopy']=fo.sum(0)
    g=F('green')['ndvi'][:,J[0],J[1]].astype(np.float32); g[g==255]=np.nan; g=g/200-.2; lo=np.nanmin(g,0) if True else 0; lo=np.where(np.isnan(lo),.15,lo); sn=F('snow')['snow'][:,J[0],J[1]].astype(np.float32); sn[sn==255]=0; sn/=250
    X['ndvi_year']=np.nanmean(g,0); X['ndvi_year'][np.isnan(X['ndvi_year'])]=.15; g=np.where(np.isnan(g),lo,g); T=np.stack([w.temp(m)[J] for m in range(12)]); X['temp_year']=T.mean(0)
    D.update(X=np.stack(list(X.values())).astype(np.float32),names=np.array(list(X)),ndvi=g.astype(np.float32),rain=np.sqrt(ra).astype(np.float32),temp=T.astype(np.float32),snow=sn,ever=(fo[0]+fo[1]).astype(np.float32),canopy=fo.sum(0),kg=w.f['climate'][J],cover=np.array(names),glacier=np.maximum(w.f['glacier'][J],0))
    B=np.zeros((18,36),bool)
    for x in csv.DictReader(open('col/test_blocks.csv')): B[int(x['row']),int(x['col'])]=x['part']=='test'
    D['test']=B[J[0]//100,J[1]//100]
    for m in (1,4,7,10):
        z=np.load(f'col/target_{m:02d}.npz'); v=z['rgb'][J]; D[f't{m}']=np.where((v==65535).any(-1)[:,None],np.nan,v.astype(np.float32)/z['scale']).astype(np.float32); D[f's{m}']=z['snow'][J]
    return D
if __name__=='__main__':
    import warnings; warnings.simplefilter('ignore'); D=build(); [print(k,v.shape,np.isnan(v).sum() if v.dtype.kind=='f' else '') for k,v in D.items()]; np.savez('world.npz',**D); print('test share',D['test'].mean())
