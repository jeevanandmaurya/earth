"""Pictures of streets: real ones out of the packed records, or grown ones"""
import numpy as np
from PIL import Image,ImageDraw
from common import *
D=1.40625;COL={0:(200,40,30),1:(220,130,30),2:(30,30,30),3:(40,90,190),4:(170,170,170),5:(150,190,150)}
def cat(c,k): return 0 if c<=3 else 1 if c==4 else 2 if c<=7 or c==16 else (9 if k in(3,4) else 4) if c==8 else 3 if c==9 else (9 if k in(1,2) else 5) if c==10 else 5 if c<=13 else 9
def lines(lat,lon,half,d=None):
    """real streets within half metres of a point: (category, metres east/north)"""
    o=[];cl=np.cos(np.radians(lat));e=half/111195;reg=int((90-lat)/D)*256+int((lon+180)/D);d=records(reg) if d is None else d;i=0;bx=half/111195/cl;n_=len(d);bu=d.tobytes()
    import struct
    while i<n_:
        c,k,n,x,y=struct.unpack_from('<BBHii',bu,i)
        if abs(x*1e-6-lon)<bx*3+.03 and abs(y*1e-6-lat)<e*3+.03:
            q=cat(c,k)
            if q<9:
                p=np.concatenate([[[0,0]],np.cumsum(np.frombuffer(bu,'<i2',2*(n-1),i+12).reshape(-1,2).astype('i8'),0)])+[x,y];p=(p*1e-6-[lon,lat])*[111195*cl,111195]
                if (np.abs(p)<half).all(1).any(): o.append((q,p))
        i+=12+5*n-4
    return o
def draw(ls,half,size=400,foot=True,houses=()):
    S=2;im=Image.new('RGB',(size*S,size*S),'white');g=ImageDraw.Draw(im);f=size*S/2/half
    for p in houses: g.polygon([((x+half)*f,(half-y)*f) for x,y in p],fill=(214,196,176),outline=(150,130,110))
    for z in (5,4,3,2,1,0):
        for q,p in ls:
            if q==z and (foot or z<5): g.line([((x+half)*f,(half-y)*f) for x,y in p],fill=COL[q],width={0:7,1:5,2:3,3:3,4:2,5:1}[q])
    return im.resize((size,size),Image.LANCZOS)
def sheet(ims,names,cols,path):
    s=ims[0].size[0];h=s+18;R=(len(ims)+cols-1)//cols;o=Image.new('RGB',(cols*(s+6),R*h),'white');g=ImageDraw.Draw(o)
    for i,(m,n) in enumerate(zip(ims,names)): o.paste(m,(i%cols*(s+6),i//cols*h+16));g.text((i%cols*(s+6)+4,i//cols*h+2),n,fill=(0,0,0))
    o.save(path,quality=85)
