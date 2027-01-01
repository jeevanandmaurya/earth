from near import *; from concurrent.futures import ThreadPoolExecutor
def one(e):
    o=[]
    for k,(y,x) in enumerate(((300,300),(420,200),(150,500))): 
        h,r=near(y,x,'n3.f32',**e); b=[bl(h,2**q*.7) for q in range(-1,6)]; o.append([(b[q]-b[q+1])[40:-40,40:-40].std() for q in range(6)])
    return np.mean(o,0)
# the trend of the real heights around the same places
E0=np.fromfile('e0.f32',np.float32).reshape(768,768); t=[]
for y,x in ((300,300),(420,200),(150,500)): b=[bl(E0,2**q*.7) for q in range(-1,4)]; t.append([(b[q]-b[q+1])[y:y+56,x:x+56].std() for q in range(3)])
t=np.mean(t,0); print('real here, 40 80 160 m',t.round(2),'so 20 m about %.2f, 10 m %.2f, 5 m %.2f'%(t[0]/2.1,t[0]/4.3,t[0]/9))
for e in (dict(cut=20),dict(cut=6),dict(cut=6,rough=.1,slack=2),dict(cut=12,rough=.1,slack=3,soft=.1),dict(cut=25,rough=.08,slack=3,soft=.15),dict(cut=12,rough=.1,slack=3,soft=.1,fine=1.,stand=1.2)): print(e,'3 5 10 20 40 80 m:',one(e).round(2))
