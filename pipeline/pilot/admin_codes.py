"""PILOT. How many places have a state, district and lower code that GeoNames itself lists -> work/rows.pkl"""
import os; os.chdir(os.environ['MAP_WORK'])
import collections as C, numpy as np, json
GONE={'PPLQ','PPLW','PPLH','PPLCH'}
A1={l.split('\t')[0]:l.split('\t')[1] for l in open('geonames/admin1CodesASCII.txt',encoding='utf8')}
A2={l.split('\t')[0]:l.split('\t')[1] for l in open('geonames/admin2Codes.txt',encoding='utf8')}
adm=C.defaultdict(dict); rows=[]
for l in open('work/pa.tsv',encoding='utf8'):
    f=l.rstrip('\n').split('\t')
    if f[6]=='A' and f[7] in('ADM1','ADM2','ADM3','ADM4'): adm[f[7]]['.'.join([f[8]]+f[10:10+int(f[7][3])])]=(int(f[0]),f[1])
    elif f[6]=='P' and f[7] not in GONE: rows.append((int(f[0]),f[1],float(f[4]),float(f[5]),f[7],f[8],f[10],f[11],f[12],f[13],int(f[14] or 0)))
print({k:len(v) for k,v in adm.items()},len(A1),len(A2),len(rows))
T=C.defaultdict(lambda:[0]*9)
for r in rows:
    c,a,b,d,e=r[5:10]
    k1=f'{c}.{a}'; k2=f'{k1}.{b}'; k3=f'{k2}.{d}'; k4=f'{k3}.{e}'
    s1=bool(a) and a!='00' and k1 in A1; s2=bool(b) and k2 in A2; s3=bool(d) and k3 in adm['ADM3']; s4=bool(e) and k4 in adm['ADM4']
    for q in (c,'*'):
        t=T[q]; t[0]+=1; t[1]+=s1; t[2]+=s2; t[3]+=s3; t[4]+=s4; t[5]+=bool(b) and not s2; t[6]+=(bool(a) and a!='00' and not s1); t[7]+=a=='00'; t[8]+=not a
H=C.Counter(k.split('.')[0] for k in A2)
print('cc n state% district% adm3% adm4% codeA2unknown codeA1unknown 00 empty | a2 units')
for c,t in sorted(T.items(),key=lambda x:-x[1][0])[:45]: print(c,t[0],*[f'{t[i]/t[0]:.1%}' for i in range(1,5)],t[5:],H[c])
nod=[(c,t[0]) for c,t in T.items() if t[2]==0]; print('no district at all:',len(nod),sum(n for _,n in nod),sorted(nod,key=lambda x:-x[1])[:25])
print('of which GeoNames lists no admin2:',[(c,n) for c,n in nod if H[c]==0].__len__())
print('missing district by country',[(c,t[0]-t[2]) for c,t in sorted(T.items(),key=lambda x:x[1][2]-x[1][0])][:26])
json.dump({c:t for c,t in T.items()},open('work/adm.json','w'))
# India by state
S=C.defaultdict(lambda:[0,0,0])
for r in rows:
    if r[5]=='IN': s=S[A1.get('IN.'+r[6],'?'+r[6])]; s[0]+=1; s[1]+=f'IN.{r[6]}.{r[7]}' in A2; s[2]+=f'IN.{r[6]}.{r[7]}.{r[8]}' in adm['ADM3']
for k,v in sorted(S.items(),key=lambda x:-x[1][0]): print(k,v[0],f'{v[1]/v[0]:.1%} {v[2]/v[0]:.1%}',end='; ')
print()
print('IN ADM2 list',H['IN'],'ADM3',sum(k.startswith('IN.') for k in adm['ADM3']))
import pickle; pickle.dump((rows,A1,A2,dict(adm)),open('work/rows.pkl','wb'))
print([r for r in rows if r[1]=='Rampur' and r[5]=='IN' and r[6]=='36'][:6], sum(r[1]=='Rampur' and r[5]=='IN' for r in rows))
