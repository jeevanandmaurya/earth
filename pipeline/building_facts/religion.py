"""Shares of the main religions out of the text of the World Factbook (public domain, archive github.com/factbook/factbook.json).
Every country gives one line of free text; this turns it into eleven shares of 100."""
import json, glob, re, html, unicodedata

KEYS = ['cath', 'prot', 'orth', 'chri', 'musl', 'hind', 'budd', 'sikh', 'jewi', 'folk', 'none']  # what is left over is other or not said
WORDS = [('none', r'\bnone\b|no religion|atheis|agnostic|non-?believ|unaffiliated|non-?religious|not religious|no affiliation|secular|irreligi|undetermined, none'),
  ('chri', r'other christian|christian \(?other|non-catholic|unspecified christian'),
  ('orth', r'orthodox|apostolic(?! church\b)|oriental|coptic'),
  ('cath', r'catholic|maronite'),
  ('prot', r'protest|evangel|anglican|lutheran|method|baptist|presbyt|pentecost|adventist|reformed|church of|assembl|congregation|calvin|pastafar|moravian|mennonite|zion|apostolic|ekalesia|kirisom|united church|united and uniting|revival|awakening|harrist|ev\. |tewahedo|nazarene|celestial'),
  ('chri', r'christian|jehovah|mormon|latter|kimbang|salutis|full gospel|mennonite|kibangu|aglip|iglesia|brethren'),
  ('musl', r'muslim|islam|sunni|shia|ibadi|ahmad|druze'),
  ('hind', r'hind'), ('budd', r'buddh|lamaist|hoa hao'), ('sikh', r'sikh'), ('jewi', r'jew'),
  ('folk', r'folk|tradition|animis|taois|daois|shinto|confuc|vodo|voodoo|indigen|ethnic|shaman|spirit|spirt|badimo|umbanda|candombl|kirant|prakriti|sarna|modekngei|cao dai|chondo|santeria|yazidi|bon\b')]

def kind(name):
    n = unicodedata.normalize('NFD', name.lower()).encode('ascii', 'ignore').decode()
    if re.match(r'\s*(other|others|unspecified|undeclared|no answer|unknown|other and|other or|other/)', n) and not re.search(r'other (christian|protestant|tradition|muslim|orthodox|evangel|catholic|pentecost)', n): return None
    for k, r in WORDS:
        if re.search(r, n): return k

def top(s):
    """the parts of a list, brackets left whole"""
    out, d, cur = [], 0, ''
    for i, c in enumerate(s):
        d += c in '([' ; d -= c in ')]'
        if d <= 0 and (c == ';' or c == ',' and re.search(r'%', cur)): out.append(cur); cur = ''
        else: cur += c
    return out + [cur]

NUM = r'[<>~]?\s*(\d*[.,/]?\d+)\s*(?:-\s*(\d*\.?\d+))?\s*%'
def parse(text):
    t = html.unescape(re.sub(r'<[^>]+>', '', text)).replace('–', '-').replace('27.1% other', '27.1%, other').replace('93/1', '93.1')
    t = re.sub(r'\((official|majority)[^)]*\)', '', t); t = re.sub(r'\([^()]*\b(19|20)\d\d[^()]*\)\s*$', '', t)
    got = {}
    for p in top(t):
        m = re.search(NUM, p)
        if not m: continue
        head, v = p[:m.start()], float(m[1].replace(',', '.')); v = (v + float(m[2])) / 2 if m[2] else v / 2 if '<' in m[0] else v
        name = re.sub(r'\([^)]*\)', '', head); k = kind(name)
        rest, used = p[m.end():], 0
        if k == 'chri' or re.search(r'protestant and other|christian', name.lower()) and '(' in rest:   # Christian 93 % (Catholic 58, Protestant 35)
            for q in top(re.sub(r'^[^(]*\(|\)[^)]*$', '', rest)) if '(' in rest else []:
                n = re.search(NUM, q)
                if n and kind(q[:n.start()]) in ('cath', 'prot', 'orth', 'chri'):
                    w = float(n[1].replace(',', '.'))
                    if used + w <= v + 1: got[kind(q[:n.start()])] = got.get(kind(q[:n.start()]), 0) + w; used += w
        if k: got[k] = got.get(k, 0) + max(0, v - used)
    s = sum(got.values())
    if s > 100.5: got = {k: v * 100 / s for k, v in got.items()}
    return {k: round(v, 1) for k, v in got.items() if v >= .05}

def year(text):
    y = re.findall(r'(?:19|20)\d\d', text); return int(y[-1]) if y else None

def factbook(folder):
    out = {}
    for f in sorted(glob.glob(folder + '/*/*.json')):
        if '/meta/' in f or '/oceans/' in f: continue
        d = json.load(open(f)); r = (d.get('People and Society') or {}).get('Religions', {}).get('text'); n = (d.get('Government') or {}).get('Country name', {})
        name = n.get('conventional short form', {}).get('text'); long = n.get('conventional long form', {}).get('text')
        out[f.split('/')[-1][:-5]] = {'name': long if name in (None, 'none') else name, 'text': r, 'shares': parse(r) if r else {}, 'year': year(r) if r else None}
    return out

if __name__ == '__main__':
    import sys
    for k, v in factbook(sys.argv[1]).items(): print(k, v['name'], v['year'], v['shares'], '' if sum(v['shares'].values()) > 85 else '   <<< ' + str(v['text'])[:200])
