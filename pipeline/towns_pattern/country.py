"""Country of a point, from the app's own grid (web/assets/countries.bin)"""
import gzip,os
import numpy as np
b=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../web/assets/countries.bin'),'rb').read();b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b
w,h=np.frombuffer(b[:4],'<u2');n=b[4];CODES=[b[5+i*3:8+i*3].decode() for i in range(n)];r=np.frombuffer(b,'u1',offset=5+n*3)
GRID=np.cumsum(r.reshape(h,w),0,dtype='u1')
def country(lat,lon): return GRID[np.clip(((90-np.asarray(lat))*h/180).astype(int),0,h-1),((np.asarray(lon)+180)*w/360).astype(int)%w]
