"""Step 15c. The same test cell by cell (1.2 km), where the size of the file shows more than in whole towns. python cells.py PARTS NAME ..."""
from report import *
if __name__=='__main__':
    mu,sd=np.load(W+'/norm.npy');hm=np.load(W+'/hnorm.npy');print('| test towns cell by cell (1.2 km) | streets, error | right cell among the 9 of the town (chance 11 %) |\n|---|---|---|')
    def cell(x): s=x.sum(1);Fc=shape(s)[0];y=x.reshape(-1,x.shape[2]);F,t,m=shape(y);a=(m/(m+15))[:,None];return ((a*F+(1-a)*np.repeat(Fc,9,0))/sd).reshape(len(x),9,13),m.reshape(-1,9),t.reshape(-1,9)
    first=True
    for n in sys.argv[2:]:
        A=load(n,int(sys.argv[1]));R,m,_=cell(A['rs']);w=np.minimum(m,150)/150*(m>=4)
        for q,l in ([(a,b) for a,b in KIND if a!='own'] if first else [])+[('own',n)]:
            F,_,_=cell(A[q+'_s']);e=(((F-R)**2*W8**2).sum(2)*w).sum()/w.sum()/(W8**2).sum();o=(m>=15).all(1);D=((((F-F.mean(1,keepdims=True))[:,:,None]-(R-R.mean(1,keepdims=True))[:,None])*W8)**2).sum(3)[o];print(f'| {l} | {e**.5:.3f} | {100*(D.argmin(2)==np.arange(9)[None]).mean():.0f} % |',flush=True)
        first=False
