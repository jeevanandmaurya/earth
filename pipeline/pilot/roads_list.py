"""PILOT. Step 1: lists the files of the Overture release (public, no key) -> work/ov.json"""
import os; os.chdir(os.environ['MAP_WORK'])
import urllib.request,urllib.parse,re,json,time
B='https://overturemaps-us-west-2.s3.amazonaws.com/'; out={}
for t in ['theme=transportation/type=segment/','theme=transportation/type=connector/','theme=divisions/type=division/','theme=divisions/type=division_area/','theme=base/type=water/']:
    p='release/2026-12-16.0/'+t; tok='';L=[]
    while 1:
        x=urllib.request.urlopen(f'{B}?list-type=2&prefix={p}'+(f'&continuation-token={urllib.parse.quote(tok)}' if tok else '')).read().decode()
        L+=[(k,int(s)) for k,s in re.findall(r'<Key>(.*?)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>(.*?)<',x)
        if not m:break
        tok=m[1]
    out[t]=L; print(t,len(L),sum(s for _,s in L)/1e9,'GB')
json.dump(out,open('work/ov.json','w'))
