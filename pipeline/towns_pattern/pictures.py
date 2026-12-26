"""Step 16. Real (left) and grown (right), 1.4 km wide. python pictures.py FILE.bin OUT_FOLDER [first last]
random_1..4.jpg: the first 32 towns of the fixed random order; best.jpg, worst.jpg: the 8 best and 8 worst of all test towns by the 13 numbers (report.py). Red: main roads (motorway to secondary, real in both), orange: tertiary roads (only on the real side; the app does not hold them and the grown towns have ordinary streets instead), black: streets, blue: living streets, grey: service, green: tracks and paths (not grown)"""
import sys,json,io
from multiprocessing import Pool
from testtowns import *; from grown import *; from draw import *; from country import *; import grown
import pyarrow.parquet as pq,pyarrow.fs as pf,pyarrow.compute as pc,glob,shapely
HALF=700
def footprints(a):
    """real footprints around a place, straight from the source"""
    lat,lon,reg,cells=a;f=f'{W}/foot/{lat:.5f}_{lon:.5f}.npz';os.makedirs(W+'/foot',exist_ok=True)
    if os.path.exists(f): z=np.load(f);return np.split(z['p'],z['o'][1:-1]) if len(z['o'])>1 else []
    from streets_fetch import files
    K=files('theme=buildings/type=building');e=HALF/111195;w=e/np.cos(np.radians(lat));O=[]
    for q in sorted(glob.glob(W+'/bld/[0-9][0-9][0-9].npz')):
        if not np.isin(cells,np.load(q)['k']).any(): continue
        P=pq.ParquetFile('overturemaps-us-west-2/'+K[int(os.path.basename(q)[:3])],filesystem=pf.S3FileSystem(anonymous=True,region='us-west-2'),pre_buffer=True);md=P.metadata;ci={md.row_group(0).column(i).path_in_schema:i for i in range(md.num_columns)};g=[]
        for i in range(md.num_row_groups):
            r=md.row_group(i);S=lambda c:r.column(ci['bbox.'+c]).statistics
            if S('xmin').min<=lon+w and S('xmax').max>=lon-w and S('ymin').min<=lat+e and S('ymax').max>=lat-e: g.append(i)
        for i in g:
            T=P.read_row_groups([i],columns=['geometry','bbox']);b=T['bbox'].combine_chunks();x=pc.struct_field(b,'xmin').to_numpy();X=pc.struct_field(b,'xmax').to_numpy();y=pc.struct_field(b,'ymin').to_numpy();Y=pc.struct_field(b,'ymax').to_numpy();o=np.flatnonzero((x<lon+w)&(X>lon-w)&(y<lat+e)&(Y>lat-e))
            for z in T['geometry'].take(o).to_pylist():
                h=shapely.from_wkb(z)
                for u in (h.geoms if h.geom_type=='MultiPolygon' else [h]): O.append((np.array(u.exterior.coords)[:,:2]-[lon,lat])*[111195*np.cos(np.radians(lat)),111195])
    np.savez(f,p=np.concatenate(O).astype('f4') if O else np.zeros((0,2),'f4'),o=np.cumsum([0]+[len(o) for o in O]));return O
def beside(t,lat,lon):
    """windows of the neighbouring blocks (1.40625 degrees) that the picture also shows"""
    r=int(t[0]);O=[];x=(lon+180)/1.40625-(r&255);y=(90-lat)/1.40625-(r>>8);e=HALF/111195/1.40625;f=e/np.cos(np.radians(lat));X=[0]+([-1] if x<f else [])+([1] if x>1-f else []);Y=[0]+([-1] if y<e else [])+([1] if y>1-e else [])
    for j in Y:
        for i in X:
            if i or j: q=lambda d,a,b:(int(a),int(b)) if d==0 else (125,128) if d<0 else (0,3); (x0,x1),(y0,y1)=q(i,t[1],t[3]),q(j,t[2],t[4]);O.append((r+i+256*j,x0,y0,x1,y1))
    return O
def make(path,T,s,I,names,out,cols=4,houses=True):
    w=[T[i] for i in I];more=[beside(t,90-s['y'][i]*360/262144,s['x'][i]*360/262144-180) for i,t in zip(I,w)];A=w+[q for m in more for q in m];(O,K),B,_,_=grow(A,[],[],houses=[],file=path,keep=True,jobs=3);PL=[grown.PLOTS[(int(t[0]),int(t[1]),int(t[2]))] for t in A];z=len(w)
    for i,m in enumerate(more): K[i]=np.concatenate([K[i]]+K[z:z+len(m)]);PL[i]=np.concatenate([PL[i]]+PL[z:z+len(m)]);z+=len(m)
    ll=[(90-s['y'][i]*360/262144,s['x'][i]*360/262144-180) for i in I];cells=[np.array([t[0]*16384+y*128+x for y in range(t[2],t[4]) for x in range(t[1],t[3])]) for t in w];ims=[]
    with Pool(6) as p: F=p.map(footprints,[(a,b,t[0],c) for (a,b),t,c in zip(ll,w,cells)],1) if houses else [()]*len(I)
    for (a,b),t,q,f,wk in zip(ll,w,K,F,PL):
        wk=wk.reshape(-1,93)[:,13:].copy().view('<f8').reshape(-1,5,2);wk=(wk-[b,a])*[111195*np.cos(np.radians(a)),111195];wk=[p for p in wk if (np.abs(p)<HALF).all(1).any()];x=draw(lines(a,b,HALF),HALF,300,houses=f);y=draw(lines(a,b,HALF,q),HALF,300,houses=wk);z=Image.new('RGB',(604,300),(120,120,120));z.paste(x,(0,0));z.paste(y,(304,0));ims.append(z)
    h=ims[0].size;R=-(-len(ims)//cols);o=Image.new('RGB',(cols*(h[0]+10),R*(h[1]+20)),'white');g=ImageDraw.Draw(o)
    for i,(m,n) in enumerate(zip(ims,names)): o.paste(m,(i%cols*(h[0]+10),i//cols*(h[1]+20)+16));g.text((i%cols*(h[0]+10)+4,i//cols*(h[1]+20)+2),n,fill=(0,0,0))
    o.save(out,quality=80)
if __name__=='__main__':
    path,out=sys.argv[1:3];T,R,s,_=pick(1000);os.makedirs(out,exist_ok=True);name=os.path.basename(path).split('.')[0];lat=90-s['y']*360/262144;lon=s['x']*360/262144-180;co=country(lat,lon);j=f'{W}/report_{name}.json';e=np.array(json.load(open(j))['towns']) if os.path.exists(j) else np.zeros(len(T));nm=lambda i:f'{CODES[co[i]]} {lat[i]:.3f} {lon[i]:.3f}  size {s["s"][i]}  error {e[i]**.5:.2f}';ok=np.flatnonzero(R[:,10]>150);o=ok[np.argsort(e[ok])]
    for n,I in [(f'random_{q+1}.jpg',np.arange(q*8,q*8+8)) for q in range(4)]+[('best.jpg',o[:8]),('worst.jpg',o[-8:])]:
        if len(sys.argv)>3 and n.split('.')[0] not in sys.argv[3:]: continue
        make(path,T,s,I,[nm(i) for i in I],f'{out}/{n}',2);print(n,flush=True)
