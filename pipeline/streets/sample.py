"""The sample in the repository. STREETS=folder python sample.py out-folder sample/streets: copies the 3 x 3 cells around eight places and writes truth.json, points of the source lines (before any cleaning) that the test looks for"""
# over 6 MB the biggest outer cells are left out
import json, os, sys, shutil, subprocess, numpy as np
S = os.environ['STREETS']; out, to = sys.argv[1:3]; os.makedirs(to, exist_ok=True)
PLACES = {'Cologne': (6.96, 50.94), 'Lucknow': (80.95, 26.85), 'Lagos': (3.38, 6.52), 'Tokyo': (139.75, 35.68), 'Lima': (-77.04, -12.05), 'Cairo': (31.24, 30.04), 'Phoenix': (-112.07, 33.45), 'villages in eastern Uttar Pradesh': (82.6, 26.2)}
C = 4687500; REC = np.dtype([('cell', '<u4'), ('n', '<u4'), ('at', '<u8')]); idx = [np.fromfile(f'{S}/cut/{i:03}.idx', REC) for i in range(128)]; rng = np.random.default_rng(5); truth = {}
def lines(x, y):
    for i, r in enumerate(idx):
        for q in r[r['cell'] == y * 768 + x]:
            a = np.fromfile(f'{S}/cut/{i:03}.bin', np.int32, int(q['n']), offset=int(q['at']) * 4); p = 0
            while p < len(a): n = a[p]; yield a[p + 1:p + 1 + 3 * n].reshape(-1, 3); p += 1 + 3 * n
have = set()
for name, (lon, lat) in PLACES.items():
    X, Y = int((lon + 180) / .46875), int((90 - lat) / .46875); L = list(lines(X, Y)); T = []
    for k in rng.choice(len(L), 150, p=(w := np.array([np.abs(np.diff(l[:, :2], axis=0)).sum() for l in L], float)) / w.sum()):
        l = L[k]; d = np.abs(np.diff(l[:, :2], axis=0)).sum(1); i = rng.choice(len(d), p=d / d.sum()); t = rng.random(); p = l[i, :2] + (l[i + 1, :2] - l[i, :2]) * t; T.append([round(-180 + X * .46875 + p[0] / 1e7, 7), round(90 - Y * .46875 - p[1] / 1e7, 7), int(l[i, 2] & 15)])
    around = [(x, y) for y in (Y - 1, Y, Y + 1) for x in (X - 1, X, X + 1) if os.path.exists(f'{out}/{x}_{y}.bin')]; have |= set(around); truth[name] = {'cell': [X, Y], 'around': around, 'points': T}
size = lambda c: os.path.getsize(f'{out}/{c[0]}_{c[1]}.bin'); core = {tuple(t['cell']) for t in truth.values()}
while sum(map(size, have)) > 5_850_000: have.remove(max(have - core, key=size))
for t in truth.values(): t['around'] = [c for c in t['around'] if c in have]
for f in os.listdir(to):
    if f.endswith('.bin'): os.remove(f'{to}/{f}')
for x, y in have: shutil.copy(f'{out}/{x}_{y}.bin', f'{to}/{x}_{y}.bin')
subprocess.run([S + '/bin/pack', S, '15', S + '/chances15.bin', to, 'index'], check=True)
SUM = '''import{open}from"%s";import{readFileSync as r}from"fs";const[d,...L]=process.argv.slice(1),S=open(r(d+"/index.bin")),o={};for(const c of L){const[x,y]=c.split("_").map(Number),q=S.decode(r(d+"/"+c+".bin"),x,y);let h=2166136261;for(const a of[q.points,q.first,q.class,q.flags])for(const b of new Uint8Array(a.buffer,a.byteOffset,a.byteLength))h=Math.imul(h^b,16777619);o[c]=h>>>0}console.log(JSON.stringify(o))''' % os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../web_reader/streets.js')
truth['sums'] = json.loads(subprocess.run(['node', '--input-type=module', '-e', SUM, os.path.abspath(to), *(f'{x}_{y}' for x, y in sorted(core))], check=True, capture_output=True, text=True).stdout); json.dump(truth, open(to + '/truth.json', 'w'), separators=(',', ':')); print(len(have), 'cells', sum(os.path.getsize(f'{to}/{f}') for f in os.listdir(to)) / 1e6, 'MB')
