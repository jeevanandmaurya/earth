"""Truth for tests/world.test.mjs: 12 city centres and 12 suburbs from the untouched 1 km cells of GHSL (raw_*.npy, made by world_stats.py), each averaged over the ground that world.js mixes at a point; cell_people is the one cell under the point.
usage: python pipeline/world_truth.py RAW tests/world.json      (needs numpy and pyproj)"""
import sys, json, numpy as np; from pyproj import Transformer
T=Transformer.from_crs('EPSG:4326','ESRI:54009',always_xy=True); S=sys.argv[1]+'/raw_'; R={k:np.load(S+k+'.npy',mmap_mode='r') for k in ('pop','land','s','v','vn','age')}
P=[('Paris','Sentier',48.8665,2.348,'Drancy',48.925,2.455),('Delhi','Karol Bagh',28.652,77.19,'Dwarka',28.592,77.046),('Mumbai','Dharavi',19.043,72.855,'Thane',19.218,72.978),('New York','Midtown',40.755,-73.98,'Levittown',40.726,-73.514),('Chicago','Loop',41.882,-87.63,'Naperville',41.75,-88.153),('Tokyo','Shinjuku',35.694,139.703,'Hachioji',35.656,139.324),('Lagos','Mushin',6.53,3.35,'Ikorodu',6.615,3.508),('Berlin','Mitte',52.53,13.40,'Mahlsdorf',52.51,13.613),('Sao Paulo','centre',-23.547,-46.64,'Cotia',-23.604,-46.919),('Cairo','Imbaba',30.076,31.207,'New Cairo',30.03,31.47),('Barcelona','Eixample',41.39,2.163,'Sant Cugat',41.472,2.085),('Moscow','Arbat',55.752,37.592,'Odintsovo',55.678,37.277)]
o=[]
for c,a,la,lo,b,la2,lo2 in P:
  for n,y,x in ((a,la,lo),(b,la2,lo2)):
    m=(np.arange(80)+.5)/40-1; E,N=np.meshgrid(m,m); w=((1-abs(E))*(1-abs(N))).ravel(); C=360/32768; X,Y=T.transform(x+E.ravel()*C,y+N.ravel()*C); j,i=((X+18041000)//1000).astype(int),((9e6-Y)//1000).astype(int)
    f=lambda k,i=i,j=j:np.asarray(R[k][i,j],float); g={k:f(k) for k in R}; land=np.maximum(np.maximum(g['land'],g['s'])/1e6,1/16); av=lambda v:(w*v).sum()
    X,Y=T.transform(x,y); q=f('pop',int((9e6-Y)//1000),int((X+18041000)//1000)); l=max(f('land',int((9e6-Y)//1000),int((X+18041000)//1000)),f('s',int((9e6-Y)//1000),int((X+18041000)//1000)))/1e6
    age=np.cumsum([av(g['s']*(g['age']==c)) for c in range(1,6)]); o.append(dict(city=c,place=n,lat=y,lon=x,people=round(av(g['pop'])/av(land)),cell_people=round(float(q/l)),height=round(av(g['v'])/av(g['s']),2),work=round(av(g['vn'])/av(g['v']),3),decade=1970+10*int((age<age[-1]/2).sum())))
open(sys.argv[2],'w').write('[\n'+',\n'.join(json.dumps(x) for x in o)+'\n]\n')
