"""km of streets by country, and where the map is thin. STREETS=folder python countries.py countries.geojson (Natural Earth 1:10m, public domain) -> countries.tsv"""
import json, os, sys, subprocess, numpy as np, cv2; from scipy import ndimage as nd
S = os.environ['STREETS']; F = json.load(open(sys.argv[1]))['features']; W, H = 18000, 9000; g = np.zeros((H, W), np.uint8); P = [f['properties'] for f in F]; order = sorted(range(len(F)), key=lambda i: -F[i]['properties']['POP_EST']); assert len(F) < 255 + 60; names = {}; codes = {}
n = 0
for i in order:                                                              # tiny places without people beyond the 255th share number 255
    n = min(n + 1, 255); names.setdefault(n, P[i]['ADMIN']); codes[n] = P[i]; G = F[i]['geometry']
    for p in [G['coordinates']] if G['type'] == 'Polygon' else G['coordinates']:
        for k, r in enumerate(p): q = np.round((np.array(r)[:, :2] * [1, -1] + [180, 90]) * 50 * 16 - 8).astype(np.int32); cv2.fillPoly(g, [q], n, shift=4) if k == 0 else None
near = nd.distance_transform_edt(g == 0, return_distances=False, return_indices=True) if W * H < 1 else None
for _ in range(25): m = cv2.dilate(g, np.ones((3, 3), np.uint8)); g = np.where(g == 0, m, g)      # streets on piers and coasts just outside the outline: the country next to them
g.tofile(S + '/grid.bin'); T = [l.split() for l in subprocess.run([S + '/bin/countries', S, S + '/grid.bin'], capture_output=True, text=True, check=True).stdout.splitlines()]
with open(S + '/countries.tsv', 'w') as f:
    f.write('country\tpeople\tkm2\tmotorway\ttrunk\tprimary\tsecondary\ttertiary\tunclassified\tresidential\tliving_street\tpedestrian\tunpaved\n')
    for t in T:
        k = int(t[0]); v = [float(x) for x in t[1:]]
        if sum(v[:9]) > 0: p = codes.get(k, {}); f.write('\t'.join([names.get(k, 'no country'), str(int(p.get('POP_EST', 0))), '0', *(f'{x:.0f}' for x in v)]) + '\n')
