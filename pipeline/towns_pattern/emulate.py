"""Step 7. A quick stand-in for the generator: parameters -> numbers, learned from the samples; and the way back: numbers -> parameters."""
import glob
from features import *; from common import *; from sample import params
from sklearn.neural_network import MLPRegressor
import joblib
def enc(p):
    p=np.asarray(p,'f8');d=p[:,9:10];one=np.concatenate([(d>0)*1.5,np.where(d>0,np.log(np.maximum(d,1)/400),0)],1);return np.concatenate([np.log(p[:,:1])/1.,np.log(p[:,1:2]),np.log(p[:,:1]/p[:,1:2]),p[:,2:9]*[1.5,1,2,3,2,.05,.15],one,p[:,10:11]*2*(d>0),p[:,11:13]*1.5],1)
W8=np.array([1.2,1.2,1,1,.35,1,.5,.9,.5,.6,.5,.5,.5])      # weight of each number (in units of its spread over the world's cells)
def load(seeds):
    A=[np.load(f'{W}/gen_{s}.npz') for s in seeds];return np.concatenate([a['p'] for a in A]),np.concatenate([a['v'] for a in A]),np.concatenate([a['w'] for a in A]),np.concatenate([a['th'] for a in A])
def fit(seeds,out):
    p,v,w,th=load(seeds);F,_,n=shape(v);s=n>25;X=enc(p[s]);Y=F[s];mu,sd=np.load(W+'/norm.npy');Y=(Y-mu)/sd;xm,xs=X.mean(0),X.std(0);r=np.random.default_rng(0);te=r.random(len(X))<.1
    M=[MLPRegressor(hidden_layer_sizes=(96,96),alpha=1e-2,max_iter=250,early_stopping=True,n_iter_no_change=15,random_state=i).fit((X[~te]-xm)/xs,Y[~te]) for i in range(3)];q=np.mean([m.predict((X[te]-xm)/xs) for m in M],0);print('stand-in: share of spread explained',(1-((q-Y[te])**2).mean(0)/Y[te].var(0)).round(2));joblib.dump((M,xm,xs),out)
def predict(E,p): M,xm,xs=E;X=(enc(p)-xm)/xs;return np.mean([m.predict(X) for m in M],0)
