# search variables in a NADA catalogue
import sys,re,html,urllib.parse,subprocess
def get(u):
    return subprocess.run(['curl','-s','-m','50','--retry','2','-A','Mozilla/5.0 (X11; Linux x86_64)',u],capture_output=True).stdout.decode('utf8','replace')
def search(base,q,page=1,ps=100,extra=''):
    t=get(f'{base}/catalog/search?ps={ps}&page={page}&view=v&sk={urllib.parse.quote(q)}{extra}')
    m=re.search(r'Showing\s+([\d,-]+)\s+of\s+([\d,]+)',re.sub(r'<[^>]+>','',t)); 
    out=[]
    for a in re.finditer(r'href="([^"]*?/variable/[^"]*)"[^>]*>(.*?)</a>(.*?)(?=/variable/|$)',t,re.S):
        x=lambda s:re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',s))).strip()
        out.append((a[1],x(a[2]),x(a[3])[:200]))
    return (m and m[0]),out,t
if __name__=='__main__':
    n,o,t=search(sys.argv[1],sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else 1,ps=30)
    print(n,len(o)); 
    for r in o[:30]: print(r)
    if not o: 
        i=t.find('variable'); print(re.findall(r'<a[^>]*>',t)[:60])
