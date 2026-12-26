"""Sample of 135,000 land cells and all pure readings, so that a fit takes seconds. Run in the data folder; first unzip world.npz into raw/."""
import numpy as np,gzip,csv,sys; import bands
L=lambda k:np.load(f'raw/{k}.npy',mmap_mode='r')
row=np.array(L('row'));col=np.array(L('col'));te=np.array(L('test'));n=len(row);area=np.cos(np.radians(89.95-row*.1)); rng=np.random.default_rng(5)
idx=np.full((1800,3600),-1,np.int32); idx[row,col]=np.arange(n); R=[]
for x in csv.DictReader(gzip.open('col/samples.csv.gz','rt')):
    j=idx[min(1799,int((90-float(x['lat']))*10)),int((float(x['lon'])+180)*10)%3600]
    if j>=0: R.append((j,int(x['month'][5:7])-1,x['cover'],x['part']=='train',float(x['B04']),float(x['B03']),float(x['B02'])))
sj=np.array([r[0] for r in R])
def pick(q,k): p=area[q]/area[q].sum(); return np.sort(rng.choice(q,k,replace=False,p=p))
tr=pick(np.nonzero(~te)[0],90000); ts=pick(np.nonzero(te)[0],45000)
print('test cells',te.sum(),'readings',len(R))
cells,inv=np.unique(np.concatenate([tr,ts,sj]),return_inverse=True); print(len(cells))
O=dict(cells=cells,tr=inv[:len(tr)],ts=inv[len(tr):len(tr)+len(ts)],rj=inv[len(tr)+len(ts):],rm=np.array([r[1] for r in R]),rc=np.array([r[2] for r in R]),rt=np.array([r[3] for r in R]),ry=np.array([r[4:] for r in R],'f4'))
for k in ('row','col','kg','ever','canopy','glacier','test'): O[k]=np.array(L(k))[cells]
for k in ('share','X','ndvi','rain','temp','snow'):
    a=L(k); O[k]=np.stack([np.array(a[i])[cells] for i in range(a.shape[0])])
for m in (1,4,7,10): O[f's{m}']=np.array(L(f's{m}'))[cells]; O[f't{m}']=bands.modis(np.array(L(f't{m}'))[cells])
np.savez('sample.npz',**O)
