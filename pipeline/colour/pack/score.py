"""python score.py prepare | node score.mjs | python score.py: the final table at all tested land cells (area weighted medians)."""
import sys,os,numpy as np; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); import examine as e,bands
L=lambda k:np.load(f'raw/{k}.npy',mmap_mode='r'); q=np.nonzero(L('test'))[0]; r,c=L('row')[q].astype('f4'),L('col')[q].astype('f4'); sh=np.stack([L('share')[k][q] for k in range(11)],1).astype('f4')
if len(sys.argv)>1: np.stack([r,c],1).tofile('work/ev_rc.f32'); sh.tofile('work/ev_share.f32'); sys.exit()
ar=np.cos(np.radians(89.95-r*.1)); kg=L('kg')[q].astype(int); codes=__import__('json').load(open(os.path.join(e.facts.ROOT,'web/assets/earth.json'),encoding='utf8'))['climate_index']['codes']; grp=np.array([codes[min(max(k-1,0),len(codes)-1)][0] for k in kg]); TB={}
for m in (1,4,7,10):
    t=bands.modis(np.array(L(f't{m}')[q])); g=np.fromfile(f'work/made_{m}.f32','<f4').reshape(-1,3); ok=~np.isnan(t[:,0]); d=np.full(len(q),np.nan); d[ok]=np.sqrt(((e.lab(np.clip(g[ok],0,1))-e.lab(np.clip(t[ok],0,1)))**2).sum(1)); sn=np.array(L('snow')[m-1][q])>.05; W=lambda s:'%.2f'%e.wmed(d[s&ok],ar[s&ok]) if (s&ok).sum()>200 else '-'
    TB[m]=[W(ok),W(~sn&(L(f's{m}')[q]<5)),W(sn)]+[W(grp==x) for x in 'ABCDE']+['%.0f %%'%(100*ar[ok&(d>10)].sum()/ar[ok].sum())]
    for k,n in ((0,'tree'),(3,'crop'),(2,'grass')):
        s=ok&~sn&(sh[:,k]>.5); a=g[s,0]/g[s,1]; b=t[s,0]/t[s,1]
        if m==7: print(f'July, {n}: red/green made {np.median(a):.3f} true {np.median(b):.3f}, middle of made - true {e.wmed(a-b,ar[s]):+.3f}, one in ten below {np.percentile(a-b,10):+.3f}, above {np.percentile(a-b,90):+.3f} ({s.sum()} cells)')
for i,n in enumerate(['all land','snow-free','snowy','A tropical','B dry','C mild','D cold','E polar','worse than 10']): print(f'{n:14s}',*[f'{TB[m][i]:>6s}' for m in TB])
