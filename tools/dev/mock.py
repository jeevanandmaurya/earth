import numpy as np,cv2,math,functools,random
import mapbox_vector_tile as mvt
H=np.load('/tmp/h.npy').astype(np.float32); S=cv2.imread('/root/raw/bm_Summer.jpg',cv2.IMREAD_REDUCED_COLOR_4)
rng=np.random.RandomState(1); NZ=cv2.GaussianBlur(rng.rand(1024,1024).astype(np.float32),(0,0),3); NZ=(NZ-NZ.mean())/NZ.std()
def grid(z,x,y):
    n=2**z; X=(x+(np.arange(256)+.5)/256)/n; Y=(y+(np.arange(256)+.5)/256)/n
    lon=X*360-180; lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*Y)))); return X,Y,np.meshgrid(lon,lat)
def samp(im,lo,la): 
    h,w=im.shape[:2]; return cv2.remap(im,((lo+180)/360*w-.5).astype(np.float32),((90-la)/180*h-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def noise(X,Y,p): 
    a=((X*p)%1*1024).astype(np.float32); b=((Y*p)%1*1024).astype(np.float32); return cv2.remap(NZ,a,b,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def terr(z,x,y):
    X,Y,(lo,la)=grid(z,x,y); h=samp(H,lo,la); XX,YY=np.meshgrid(X,Y); g=np.clip(h/30,0,1)
    if z>=7:
        r=np.clip(np.abs(h)*.08,3,260); h=h+g*(noise(XX,YY,1500)*r+noise(XX,YY,5200)*r*.35)
    v=np.clip(h+32768,0,65535.99); R=(v//256).astype(np.uint8);G=(v%256).astype(np.uint8);B=((v%1)*256).astype(np.uint8); return cv2.imencode('.png',np.dstack([B,G,R]))[1].tobytes()
G=2**26
def img(z,x,y):
    X,Y,(lo,la)=grid(z,x,y); c=samp(S,lo,la).astype(np.float32); XX,YY=np.meshgrid(X,Y); c=np.clip(c*1.6+12,0,255)
    if z>=9: c*=(1+.12*noise(XX,YY,9000))[...,None]; c*=(1+.10*noise(XX,YY,60000))[...,None]
    if z>=12:
        gx=(XX*G)%1024;gy=(YY*G)%1024; rd=(np.minimum(gx,1024-gx)<9)|(np.minimum(gy,1024-gy)<9); c[rd]=[150,155,160]
        bx=((XX*G)//1024).astype(int);by=((YY*G)//1024).astype(int); wood=((bx*7+by*13)%11==0); c[wood&~rd]=[28,46,34]
    return cv2.imencode('.jpg',np.clip(c,0,255).astype(np.uint8),[1,88])[1].tobytes()
def vec(z,x,y):
    n=2**z; k=2**(14-z); L=[]; e=4096; sc=lambda v,o: (v/k-o*4096)
    x0=x*4096*k;y0=y*4096*k; roads=[];b=[];w=[]
    if k<=8:
        for gx in range((x0)//1024,(x0+4096*k)//1024+1): roads.append({'geometry':f'LINESTRING({sc(gx*1024,x)} -60,{sc(gx*1024,x)} 4156)','properties':{'class':'primary' if gx%4==0 else 'minor'}})
        for gy in range((y0)//1024,(y0+4096*k)//1024+1): roads.append({'geometry':f'LINESTRING(-60 {sc(gy*1024,y)},4156 {sc(gy*1024,y)})','properties':{'class':'secondary' if gy%3==0 else 'minor'}})
    if z==14:
        for gx in range(x0//1024,(x0+4096)//1024):
            for gy in range(y0//1024,(y0+4096)//1024):
                if (gx*7+gy*13)%11==0: w.append((gx,gy)); continue
                r=random.Random(gx*7919+gy)
                for i in range(12):
                    for j in (0,1,10,11) if gx%2 else range(0,12,3):
                        px=gx*1024-x0+40+i*80;py=gy*1024-y0+40+j*80; a,c=r.randint(26,60),r.randint(24,52)
                        if r.random()<.2: continue
                        p={'render_height': r.choice([5,5,5,8,12,18]) if gx%5 else r.randint(20,140),'render_min_height':0}
                        if r.random()<.25: g=f'POLYGON(({px} {py},{px+a} {py},{px+a} {py+c//2},{px+a//2} {py+c//2},{px+a//2} {py+c},{px} {py+c},{px} {py}))'
                        else: g=f'POLYGON(({px} {py},{px+a} {py},{px+a} {py+c},{px} {py+c},{px} {py}))'
                        b.append({'geometry':g,'properties':p})
    # one river
    ry=lambda X: (y0+0)*0
    lay=[{'name':'transportation','features':roads},{'name':'building','features':b},{'name':'landcover','features':[{'geometry':f'POLYGON(({gx*1024-x0} {gy*1024-y0},{gx*1024-x0+1024} {gy*1024-y0},{gx*1024-x0+1024} {gy*1024-y0+1024},{gx*1024-x0} {gy*1024-y0+1024},{gx*1024-x0} {gy*1024-y0}))','properties':{'class':'wood'}} for gx,gy in w]}]
    c=2**26*.351+2048; rv=[(c-x0)/k-0]; 
    cy=int(G*.34397); yy=(cy-y0)/k
    if -200<yy<4300: lay.append({'name':'water','features':[{'geometry':f'POLYGON((-64 {yy-90/k},4160 {yy-90/k},4160 {yy+90/k},-64 {yy+90/k},-64 {yy-90/k}))','properties':{'class':'river'}}]})
    return mvt.encode(lay,default_options={'y_coord_down':True,'extents':4096})
@functools.lru_cache(4000)
def get(kind,z,x,y): return {'t':terr,'i':img,'v':vec}[kind](z,x,y)
@functools.lru_cache(2000)
def fine_img(z,x,y):
    # a different exposure from the global mosaic, plus detail that only exists at this scale
    a=cv2.imdecode(np.frombuffer(img(z,x,y),np.uint8),1).astype(np.float32); X,Y,_=grid(z,x,y); XX,YY=np.meshgrid(X,Y); a*=(1+.18*noise(XX,YY,2.**17))[...,None]; a=a*.8+[4,10,16]
    gx=(XX*G)%1024;gy=(YY*G)%1024; line=((np.abs(gx)<.4)&(gy%12<6))|((np.abs(gy)<.4)&(gx%12<6)); a[line]=245
    return cv2.imencode('.jpg',np.clip(a,0,255).astype(np.uint8),[1,88])[1].tobytes()
@functools.lru_cache(800)
def fine_terr(z,x,y):
    q=[cv2.imdecode(np.frombuffer(terr(z+1,x*2+i,y*2+j),np.uint8),1) for j in (0,1) for i in (0,1)]
    return cv2.imencode('.webp',np.vstack([np.hstack(q[:2]),np.hstack(q[2:])]),[cv2.IMWRITE_WEBP_QUALITY,101])[1].tobytes()
def route(r):
    u=r.request.url; h={'access-control-allow-origin':'*'}
    try:
        p=u.split('?')[0].rsplit('/',3)
        if 'tiles.openfreemap.org/planet' in u and u.endswith('planet'): return r.fulfill(status=200,headers=h,content_type='application/json',body='{"tiles":["https://tiles.openfreemap.org/planet/x/{z}/{x}/{y}.pbf"]}')
        if 'geo.admin.ch' in u or 'pdok.nl' in u: z,x,y=int(p[1]),int(p[2]),int(p[3].split('.')[0]); return r.fulfill(status=200,headers=h,content_type='image/jpeg',body=fine_img(z,x,y))
        if 'mapterhorn' in u: z,x,y=int(p[1]),int(p[2]),int(p[3].split('.')[0]); return r.fulfill(status=200,headers=h,content_type='image/webp',body=fine_terr(z,x,y))
        if 'terrarium' in u: z,x,y=int(p[1]),int(p[2]),int(p[3].split('.')[0]); return r.fulfill(status=200,headers=h,content_type='image/png',body=get('t',z,x,y))
        if 'eox.at' in u: z,y,x=int(p[1]),int(p[2]),int(p[3].split('.')[0]); return r.fulfill(status=200,headers=h,content_type='image/jpeg',body=get('i',z,x,y))
        if 'openfreemap' in u: z,x,y=int(p[1]),int(p[2]),int(p[3].split('.')[0]); return r.fulfill(status=200,headers=h,content_type='application/x-protobuf',body=get('v',z,x,y))
    except Exception as e: print('mock',u,repr(e)[:200]); return r.fulfill(status=500,headers=h,body='')
    r.continue_()
