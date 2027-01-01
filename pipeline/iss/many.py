from reg import *; import re
from concurrent.futures import ProcessPoolExecutor
def sensor(k):
    t=re.sub(r'\s+',' ',re.sub(r'<[^>]*>',' ',open(f'page/{k}.html',encoding='utf8',errors='ignore').read())); c=(re.search(r'Camera: (.{0,40})',t) or ['',''])[1]
    return 23.7 if 'D2X' in c else 27.6 if 'DCS760' in c else 27.6 if 'DCS' in c else 55. if 'Hassel' in c else 36.
def one(o):
    cv2.setNumThreads(1)
    try:
        k=o['id']; im=cv2.imread(f'small/{k}.jpg'); im=im[:int(im.shape[0]*.955)]; s=Shot(o,sensor(k)/float(o['f']),im); r,md=solve(s); return k,r[0][0],r[1][0] if len(r)>1 else 0,list(map(float,r[0][1])),sensor(k)
    except Exception as e: return o['id'],-1,0,repr(e)[:80],0
if __name__=='__main__':
    M=[o for o in json.load(open('meta.json')) if o['nad'] and (o['cen'] or o['ml']) and float(o['f'] or 0)>=24 and o['sun']]; 
    done=json.load(open('placed.json')) if os.path.exists('placed.json') else {}; M=[o for o in M if o['id'] not in done][int(sys.argv[1]):int(sys.argv[2])]; t0=time.time()
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(one,M):
            done[r[0]]=r[1:]; print(r[0],'%.3f %.3f'%(r[1],r[2]),r[3] if r[1]<0 else np.round(r[3],2),flush=True)
    json.dump(done,open('placed.json','w')); print('%.0fs'%(time.time()-t0))
