"""Step 14b. Countries that the test fifth does not touch at all (China, Japan ...). Their towns lie in the learning part, so this is weaker proof than test_world.py, and is reported apart.
python extra.py FILE.bin PER_COUNTRY CODE,CODE,... -> table"""
import sys,os,subprocess
if __name__=='__main__':
    path,n,codes=sys.argv[1],int(sys.argv[2]),sys.argv[3].split(',');W=os.environ['WORK'];name=os.path.basename(path).split('.')[0]
    if len(codes)>1:
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(4) as T: R=list(T.map(lambda c:subprocess.run([sys.executable,__file__,path,str(n),c],capture_output=True,text=True),codes))
        print('| country | towns | streets: packed | country average | settle.js | buildings: packed | country average | settle.js |\n|---|---|---|---|---|---|---|---|')
        for c,r in zip(codes,R): print(r.stdout.strip().split('\n')[-1] if r.returncode==0 else c+' failed: '+r.stderr[-300:])
        sys.exit()
    os.environ['ALSO']=c=codes[0];part=f'{W}/t_base_0_{c}.npz'
    subprocess.run([sys.executable,os.path.dirname(os.path.abspath(__file__))+'/test_world.py',path,'0','1',str(n)],env=dict(os.environ,WORK=W,TAG=c),check=True,stdout=subprocess.DEVNULL)
    from report import *
    A=dict(np.load(part))|dict(np.load(f'{W}/t_{name}_0_{c}.npz'));mu,sd=np.load(W+'/norm.npy');rs=A['rs'].sum(1);Fr,_,m=shape(rs);w=np.minimum(m,300)/300;hm=np.load(W+'/hnorm.npy');H=np.full(len(m),5.);rb=A['rb'].sum(1);Br=hshape(rb,rs[:,0],H)[:,USE[:14]];wb=np.minimum(rb[:,0],2000)/2000*(rb[:,0]>60);hw=HWU[:14];a=[];b=[]
    for q,_ in KIND: a.append(np.average((((shape(A[q+'_s'].sum(1))[0]-Fr)/sd)**2*W8**2).sum(1)/(W8**2).sum(),weights=w)**.5);b.append(np.average((((hshape(A[q+'_b'].sum(1),rs[:,0],H)[:,USE[:14]]-Br)/hm[1][:14])**2*hw**2).sum(1)/(hw**2).sum(),weights=wb)**.5)
    print(f'| {c} | {len(m)} | '+' | '.join(f'{x:.2f}' for x in a+b)+' |')
