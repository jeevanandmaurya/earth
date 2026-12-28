"""Step 1. Lists the road files of the newest Overture release (public bucket, no key) -> $STREETS/files.json. STREETS=folder python list.py [release]"""
import urllib.request, urllib.parse, re, json, os, sys
B = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
def get(q): return urllib.request.urlopen(B + '?list-type=2&' + q).read().decode()
rel = sys.argv[1] if len(sys.argv) > 1 else sorted(re.findall(r'<Prefix>release/([^/<]+)/</Prefix>', get('prefix=release/&delimiter=/')))[-1]
p = f'release/{rel}/theme=transportation/type=segment/'; tok = ''; L = []
while 1:
    x = get('prefix=' + p + (f'&continuation-token={urllib.parse.quote(tok)}' if tok else '')); L += [(k, int(s)) for k, s in re.findall(r'<Key>(.*?)</Key>.*?<Size>(\d+)</Size>', x)]; m = re.search(r'<NextContinuationToken>(.*?)<', x)
    if not m: break
    tok = m[1]
os.makedirs(os.environ['STREETS'], exist_ok=True); json.dump({'release': rel, 'files': L}, open(os.environ['STREETS'] + '/files.json', 'w')); print(rel, len(L), 'files', sum(s for _, s in L) / 1e9, 'GB')
