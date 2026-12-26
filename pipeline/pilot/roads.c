/* PILOT. Road codec: a network of junctions and lines, each line regenerated from a few steps so that it never leaves the error limit.
   A step is a length class and a sideways number. The encoder searches (best first by bits) for the cheapest chain of steps that stays within the limit of the real line;
   the decoder (roads.mjs) only follows them. Whole numbers only. Range coder as in pipeline/places.c.
   mode 3: like 1, but secondary and smaller roads (class 3 and up) may be twice as far off
   mode 0: simplified points (Douglas-Peucker) and their differences   1: straight steps, cheapest chain   2: smooth curves (each step an arc, headings run on)
   gcc -O3 -march=native -shared -fPIC -o roads.so roads.c -lm */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdio.h>
typedef uint32_t u32; typedef int32_t i32; typedef uint8_t u8;
typedef struct { uint64_t low; u32 range; u8 cache; int64_t csz; u8*o; size_t n; } RC;
static void shl(RC*r){ if((u32)r->low<0xFF000000u||(r->low>>32)){ u8 c=r->cache; do{ r->o[r->n++]=(u8)(c+(u8)(r->low>>32)); c=0xFF; }while(--r->csz); r->cache=(u8)(r->low>>24); } r->csz++; r->low=(u32)((u32)r->low<<8); }
static void put(RC*r,int p,int y){ u32 m=(r->range>>12)*(u32)p; if(y)r->range=m; else{ r->low+=m; r->range-=m; } while(r->range<(1u<<23)){ r->range<<=8; shl(r); } }
/* ---- models. START holds the chances the decoder starts from (part of the file's head), SEEN the counts for making them */
enum { NA=8192, LEN=0, SIDE=640, DEG=3400, CLS=3520, REF=3600, GAP=3700, RANK=3800, SEC=3840, ROOT=5000, XY=5100, MORE=6500 };
#define NL 16
typedef struct { u32 a[NA]; } M; static i32 DT[64]; float COST[NA][2]; double SEEN[NA][2]; u32 START[NA]; double SPENT[8]; int WHAT;
void prime(int warm){ for(int i=0;i<64;i++)DT[i]=327680/(10*i+12); for(int i=0;i<NA;i++){ double a=SEEN[i][0]+.4,b=SEEN[i][1]+.4,p=b/(a+b),n=a+b-.8; if(p<.002)p=.002; if(p>.998)p=.998; int k=n>400?warm:n>40?warm/2:n>4?2:0; START[i]=(u32)(p*65535)<<16|(u32)k; p=(START[i]>>16)/65536.; COST[i][1]=-log2(p); COST[i][0]=-log2(1-p); } }
void clear(void){ memset(SEEN,0,sizeof SEEN); memset(SPENT,0,sizeof SPENT); }
static void bit(M*m,RC*r,int c,int y){ u32 v=m->a[c]; int q=v>>16,n=v&65535,p=q>>4; if(p<1)p=1; put(r,p,y); SPENT[WHAT]-=log2(y?p/4096.:1-p/4096.); SEEN[c][y]++; q+=(((y?65535:0)-q)*DT[n])>>15; if(n<60)n++; m->a[c]=(u32)q<<16|(u32)n; }
static void raw(RC*r,int bits,u32 v){ for(int b=bits-1;b>=0;b--){ put(r,2048,v>>b&1); SPENT[WHAT]++; } }
static void tree(M*m,RC*r,int c,int bits,int v){ int nd=1; for(int b=bits-1;b>=0;b--){ int y=v>>b&1; bit(m,r,c+nd,y); nd=nd*2+y; } }
static float ctree(int c,int bits,int v){ float s=0; int nd=1; for(int b=bits-1;b>=0;b--){ int y=v>>b&1; s+=COST[c+nd][y]; nd=nd*2+y; } return s; }
/* a signed number: zero?, sign, how many bits, then the bits (the first of them learned). 28 slots */
static void num(M*m,RC*r,int c,int v,int sg){ bit(m,r,c,v!=0); if(!v)return; bit(m,r,c+1+sg,v<0); u32 u=v<0?-v:v; int k=31-__builtin_clz(u); for(int i=0;i<k;i++)bit(m,r,c+4+i,1); if(k<11)bit(m,r,c+4+k,0); for(int b=k-1;b>=0;b--){ int y=u>>b&1; if(b==k-1)bit(m,r,c+16+k,y); else raw(r,1,y); } }
static float cnum(int c,int v,int sg){ if(!v)return COST[c][0]; float s=COST[c][1]+COST[c+1+sg][v<0]; u32 u=v<0?-v:v; int k=31-__builtin_clz(u); for(int i=0;i<k;i++)s+=COST[c+4+i][1]; if(k<11)s+=COST[c+4+k][0]; if(k)s+=COST[c+16+k][u>>(k-1)&1]+k-1; return s; }
/* ---- geometry in whole units; one unit is lim/16 metres. Directions: 4096 a turn */
#define TURN 4096
#define UN 16
static i32 CO[TURN],SI[TURN]; static int LL[NL],ST[NL];
/* made with + and * only, so that every browser gets the same numbers: the decoder repeats it */
void tables(int side){ double c=1,s=0; const double a=2*3.14159265358979323846/TURN,a2=a*a,cd=1-a2/2+a2*a2/24-a2*a2*a2/720,sd=a*(1-a2/6+a2*a2/120); for(int i=0;i<TURN;i++){ CO[i]=(i32)floor(c*65536+.5); SI[i]=(i32)floor(s*65536+.5); double x=c*cd-s*sd; s=s*cd+c*sd; c=x; }
  static const int L[NL]={9,16,24,34,48,68,96,136,192,272,384,543,768,1086,1536,3072}; for(int i=0;i<NL;i++){ LL[i]=L[i]; ST[i]=(int)((double)side*TURN/(6.283185307179586*L[i])+.5); if(ST[i]<1)ST[i]=1; } }
static inline void go(int x,int y,int h,int L,int*X,int*Y){ h&=TURN-1; *X=x+((L*CO[h]+32768)>>16); *Y=y+((L*SI[h]+32768)>>16); }
static inline int bucket(int v){ return v==0?0:v==1?1:v==-1?2:v>0?3:4; }
#define FIRST NL
static inline int cside(int j,int ps){ return SIDE+(j*6+ps)*28; } /* ps 0..4: the step before, 5: first of a line */
/* ---- the search. A state: where the drawn line is, its heading, the step before */
#define BMAX 64
static int B=4; /* states kept at each point of the line; more only for the few lines that need it */
typedef struct { i32 x,y,from; float c; int16_t h,sec,n; u8 j,ps; } S;
typedef struct { S*s; int *cnt; int n; } Q;
static void add(S*b,int*cnt,S v){ int n=*cnt,w=-1; for(int i=0;i<n;i++){ if(b[i].x==v.x&&b[i].y==v.y&&b[i].h==v.h){ if(v.c<b[i].c)b[i]=v; return; } if(w<0||b[i].c>b[w].c)w=i; } if(n<B)b[(*cnt)++]=v; else if(v.c<b[w].c)b[w]=v; }
static double seg2(double px,double py,double ax,double ay,double bx,double by){ double ex=bx-ax,ey=by-ay,l=ex*ex+ey*ey,t=l>0?((px-ax)*ex+(py-ay)*ey)/l:0; if(t<0)t=0; if(t>1)t=1; ex=px-ax-ex*t; ey=py-ay-ey*t; return ex*ex+ey*ey; }
typedef struct { int j,n,sec; } STEP;
static double wrap(double a){ while(a>TURN/2)a-=TURN; while(a<-TURN/2)a+=TURN; return a; }
/* T: K+1 points of the real line, close together. (x0,y0): where the line starts, base: heading there. ok2(x,y): may the junction be here? near: nx points it must be near.
   (gx,gy) the junction it must join, or have=0. Returns the number of steps, writes them, says how it ends. curve: steps are arcs */
static int search(const double*T,int K,int x0,int y0,int base,int have,int gx,int gy,const double*near,int nn,double lim,int curve,int LC,STEP*out,int*last){
  static S*A=0; static int*C=0,cap=0; if(K+1>cap){ cap=K*2+64; free(A); free(C); A=malloc(sizeof(S)*(size_t)cap*BMAX); C=malloc(sizeof(int)*cap); } memset(C,0,sizeof(int)*(K+1));
  S z={x0,y0,-1,0,(int16_t)base,0,0,0,5}; A[0]=z; C[0]=1; double L2=lim*lim; float best=1e30; int bi=-1; const double RA=TURN/6.283185307179586;
  for(int k0=0;k0<=K;k0++)for(int q=0;q<C[k0];q++){ S s=A[k0*B+q]; int first=s.from<0; if(s.c>=best)continue; int cl=LC+(first?FIRST:s.j)*32;
    if(have){ double d=0; int k; for(k=k0;k<=K;k++){ d=seg2(T[2*k],T[2*k+1],s.x,s.y,gx,gy); if(d>L2)break; } if(k>K){ double g=hypot(gx-s.x,gy-s.y); float c=s.c+ctree(cl,5,NL+1)+1+2*log2(1+g/256); if(c<best){ best=c; bi=k0*B+q; } } }
    else if(!first){ int k,ok=1; for(k=k0;k<=K&&ok;k++){ double a=T[2*k]-s.x,b=T[2*k+1]-s.y; ok=a*a+b*b<=L2; } for(k=0;k<nn&&ok;k++){ double a=near[3*k]-s.x,b=near[3*k+1]-s.y; ok=a*a+b*b<=near[3*k+2]; } if(ok){ float c=s.c+ctree(cl,5,NL); if(c<best){ best=c; bi=k0*B+q; } } }
    if(k0==K&&!first&&!have)continue;
    /* walk along the real line; w0..w1: the directions that still pass within the limit of everything so far, around th0 */
    double w0=-1e9,w1=1e9,th0=0,pd=0; int set=0,jj=0; while(jj<NL&&0)jj++;
    int kmax=0; char done[NL]={0};
    for(int k=k0+1;k<=K+1;k++){ int end=k>K; double a=0,b=0,d=0,th=0; if(!end){ a=T[2*k]-s.x; b=T[2*k+1]-s.y; d=sqrt(a*a+b*b); th=atan2(b,a)*RA; if(!set&&d>1){ th0=th; set=1; } th=set?wrap(th-th0):0; }
      int kk=end?K:k; double D=end?pd:d; 
      if(!end&&(d<=pd||d<LL[0]))goto wedge; int ja=0; while(ja<NL&&LL[ja]<(end?pd-lim:pd))ja++;
      for(int j=ja;j<NL&&LL[j]<=(end?pd+lim:d);j++){ if(done[j])continue; if(!end)done[j]=1; if(!set)continue;
        double tk=end?wrap(atan2(T[2*K+1]-s.y,T[2*K]-s.x)*RA-th0):th, r=lim/LL[j]*RA*1.03, lo=tk-r,hi=tk+r; if(!curve){ if(lo<w0)lo=w0; if(hi>w1)hi=w1; } if(lo>hi)continue; int step=ST[j];
        for(int ss=0;ss<(first?2:1);ss++){ int h0=s.h,sec=0; if(first){ double m=wrap(th0+(lo+hi)/2-s.h); if(!curve){ int e=(int)floor(m/256+.5); if(ss){ e+=m>e*256?1:-1; } sec=e&15; h0=s.h+sec*256; } else { int e=(int)floor(m/32+.5)+(ss?(m>floor(m/32+.5)*32?1:-1):0); sec=e&127; h0=s.h+sec*32; } }
          double o=wrap(th0-h0); int n0=(int)ceil((o+lo)/step),n1=(int)floor((o+hi)/step);
          for(int n=n0;n<=n1;n++){ int h=(h0+n*step)&(TURN-1),X,Y; if(curve&&abs(2*n*step)>900)continue; go(s.x,s.y,h,LL[j],&X,&Y); double ex=X-T[2*kk],ey=Y-T[2*kk+1]; if(ex*ex+ey*ey>L2)continue; int to=kk; 
            if(curve){ double cx=X-s.x,cy=Y-s.y,cl2=sqrt(cx*cx+cy*cy),t=2.*n*step/RA,sag=-cl2*tan(t/2)/4; int ok=1; cx/=cl2; cy/=cl2; for(int m=k0+1;m<kk&&ok;m++){ double a=T[2*m]-s.x,b=T[2*m+1]-s.y,u=(a*cx+b*cy)/cl2,v=-a*cy+b*cx; if(u<0)u=0; if(u>1)u=1; double e=v-4*sag*u*(1-u),sl=4*sag*(1-2*u)/cl2; ok=e*e/(1+sl*sl)<=L2; } if(!ok)continue; }
            while(to<K){ double a=T[2*to+2]-X,b=T[2*to+3]-Y; if(a*a+b*b>L2*.25)break; to++; }
            if(to<=k0)to=k0+1; S v={X,Y,k0*B+q,0,(int16_t)(curve?(h0+2*n*step)&(TURN-1):h),(int16_t)sec,(int16_t)n,(u8)j,(u8)bucket(n)}; int pv=first?5:s.ps;
            v.c=s.c+ctree(cl,5,j)+cnum(cside(j,pv),n,pv==1||pv==3?1:pv==2||pv==4?2:0)+(first?(curve?ctree(SEC+64,7,sec):ctree(SEC,4,sec)):0); if(v.c<best)add(A+to*B,C+to,v); } } }
      wedge: if(end)break; if(!curve){ if(d>lim){ double r=asin(lim/d)*RA; if(th-r>w0)w0=th-r; if(th+r<w1)w1=th+r; if(w0>w1)break; } } else if(d>lim){ double r=asin(lim/d)*RA; if(d>LL[NL-1]+lim)break; (void)r; }
      pd=d; if(d>LL[NL-1]+lim)break; kmax=k; } 
    if(curve&&!first&&s.sec<1000){ /* a sharp corner: turn on the spot, once */ if(k0<K){ double th=atan2(T[2*k0+3]-s.y,T[2*k0+2]-s.x)*RA; int m=k0+1; while(m<K&&hypot(T[2*m]-s.x,T[2*m+1]-s.y)<2*lim)m++; th=atan2(T[2*m+1]-s.y,T[2*m]-s.x)*RA; int e=(int)floor(wrap(th-s.h)/32+.5)&127; if(e){ S v=s; v.from=k0*B+q; v.h=(s.h+e*32)&(TURN-1); v.sec=1000+e; v.j=s.j; v.ps=0; v.c=s.c+ctree(cl,5,NL+2)+ctree(SEC+256,7,e); if(C[k0]<B)add(A+k0*B,C+k0,v); } } }
  }
  if(bi<0)return -1; int n=0; for(int i=bi;A[i].from>=0;i=A[i].from){ STEP t={A[i].j,A[i].n,A[i].sec}; if(A[i].sec>=1000)t.j=NL+2,t.sec-=1000; out[n++]=t; } for(int i=0;i<n/2;i++){ STEP t=out[i]; out[i]=out[n-1-i]; out[n-1-i]=t; } *last=bi; return n; }
/* ---- simplified points for mode 0, on a grid of G units */
#define G0 8
static void dp(const double*T,int a,int b,double e2,u8*k){ if(b-a<2)return; double m=0; int w=a; for(int i=a+1;i<b;i++){ double d=seg2(T[2*i],T[2*i+1],T[2*a],T[2*a+1],T[2*b],T[2*b+1]); if(d>m){ m=d; w=i; } } if(m>e2){ k[w]=1; dp(T,a,w,e2,k); dp(T,w,b,e2,k); } }
static int lg(u32 v){ return v?32-__builtin_clz(v):0; }
/* ---- one cell. nodes: xy in units (doubles), nn. lines: ends[2], attr[class, ref, gap], first point; pts in units. W,H: size of the cell in units, corner at 0,0 */
typedef struct { int line,flip; } HALF;
static int cmpd(const void*a,const void*b){ double x=*(const double*)a,y=*(const double*)b; return x<y?-1:x>y; }
int encode(int mode,int nn,const double*nxy,int nl,const i32*ends,const i32*attr,const i32*st,const double*pts,int W,int H,double lim,int nref,u8*out,i32*newref,i32*stat){
  M*m=malloc(sizeof(M)); memcpy(m->a,START,sizeof START); RC rc={0,0x7FFFFFFF,0,1,out,0},*r=&rc; int*deg=calloc(nn+1,sizeof(int)),*off=calloc(nn+2,sizeof(int)); HALF*hv=malloc(sizeof(HALF)*(nl*2+1)); u8*used=calloc(nl+1,1),*seen=calloc(nn+1,1);
  int*X=malloc(sizeof(int)*(nn+1)),*Y=malloc(sizeof(int)*(nn+1)),*HD=calloc(nn+1,sizeof(int)),*open=calloc(nn+1,sizeof(int)),*in=malloc(sizeof(int)*(nn+1)),*stack=malloc(sizeof(int)*(nn+nl+2)),*ord=malloc(sizeof(int)*(nn+1)); int bx=lg(W/8+1),by=lg(H/8+1),fail=0,nnew=0,no=0,steps=0;
  for(int i=0;i<nl;i++){ off[ends[2*i]+1]++; off[ends[2*i+1]+1]++; } for(int i=0;i<nn;i++)off[i+1]+=off[i]; for(int i=0;i<nl;i++)for(int f=0;f<2;f++){ int v=ends[2*i+f]; hv[off[v]+deg[v]++]=(HALF){i,f}; }
  int maxp=0; for(int i=0;i<nl;i++)if(st[i+1]-st[i]>maxp)maxp=st[i+1]-st[i]; int cap=1<<16; double*T=malloc(sizeof(double)*2*cap); u8*kp=0; STEP*sp=malloc(sizeof(STEP)*cap); double near[384]; int*mtf=malloc(sizeof(int)*(nref+1)),nm=0; double*dd=malloc(sizeof(double)*(nn+1));
  for(int q=0;q<nn;q++){ int root=q; if(seen[root]||!deg[root])continue; WHAT=0; bit(m,r,ROOT,1); X[root]=(int)floor(nxy[2*root]/8+.5); Y[root]=(int)floor(nxy[2*root+1]/8+.5); if(X[root]<0)X[root]=0; if(Y[root]<0)Y[root]=0; raw(r,bx,X[root]); raw(r,by,Y[root]); X[root]*=8; Y[root]*=8; seen[root]=1; WHAT=1; tree(m,r,DEG,3,deg[root]<7?deg[root]:7); if(deg[root]>=7)raw(r,5,deg[root]-7); open[root]=deg[root]; in[root]=-1; HD[root]=0; int sn=0; stack[sn++]=root; ord[no++]=root;
    while(sn){ int v=stack[sn-1]; if(!open[v]){ sn--; continue; } int ic=in[v]>=0?attr[3*in[v]]:5,ir=in[v]>=0?attr[3*in[v]+1]:0,ig=in[v]>=0?attr[3*in[v]+2]:0; /* the next line: same class and straight on first */
      int bl=-1,bf=0; double bs=1e18; for(int i=off[v];i<off[v+1];i++){ HALF h=hv[i]; if(used[h.line])continue; int a=st[h.line],b=st[h.line+1]-1; double dx,dy; int z=h.flip?b:a,s=h.flip?-1:1,e=z; double g=0; while((h.flip?e>a:e<b)&&g<4*lim){ g+=hypot(pts[2*(e+s)]-pts[2*e],pts[2*(e+s)+1]-pts[2*e+1]); e+=s; } dx=pts[2*e]-X[v]; dy=pts[2*e+1]-Y[v]; double t=fabs(wrap(atan2(dy,dx)*TURN/6.283185307-HD[v])); t+=abs(attr[3*h.line]-ic)*600+(attr[3*h.line+1]!=ir)*300; if(t<bs){ bs=t; bl=h.line; bf=h.flip; } }
      int l=bl; used[l]=1; open[v]--; WHAT=2; int cl=attr[3*l],rf=attr[3*l+1],gp=attr[3*l+2]; tree(m,r,CLS+ic*8,3,cl); int sc=(ir==0)*2+(ic!=cl); bit(m,r,REF+sc,rf==ir); if(rf!=ir){ if(ir)bit(m,r,REF+4,rf==0); if(rf){ int k=0; while(k<nm&&mtf[k]!=rf)k++; if(k==nm){ newref[nnew++]=rf; bit(m,r,REF+5,1); nm++; } else { bit(m,r,REF+5,0); num(m,r,REF+8,k,0); } memmove(mtf+1,mtf,sizeof(int)*k); mtf[0]=rf; } } tree(m,r,GAP+(ig*5+cl)*8,3,gp);
      int u=ends[2*l+!bf],have=seen[u]; /* the real line from here, points no further apart than the limit */
      int a=st[l],b=st[l+1]-1,K=0; double px,py; { int z=bf?b:a; px=pts[2*z]; py=pts[2*z+1]; T[0]=px; T[1]=py; for(int i=a;i<b;i++){ int e=bf?b-1-(i-a):i+1; double x=pts[2*e],y=pts[2*e+1],g=hypot(x-px,y-py); int c=(int)ceil(g/lim); if(c<1)c=1; if(mode==0)c=1; for(int k=1;k<=c;k++){ if(K+2>=cap){ cap*=2; T=realloc(T,sizeof(double)*2*cap); sp=realloc(sp,sizeof(STEP)*cap); } K++; T[2*K]=px+(x-px)*k/c; T[2*K+1]=py+(y-py)*k/c; } px=x; py=y; } }
      int k=0; for(int i=off[u];i<off[u+1]&&k<120;i++){ HALF h=hv[i]; int e=h.flip?st[h.line+1]-1:st[h.line]; double q=lim*.985*(mode==3&&attr[3*h.line]>=3?2:1); near[3*k]=pts[2*e]; near[3*k+1]=pts[2*e+1]; near[3*k+2]=q*q; k++; }
      int cx=X[v],cy=Y[v],hd=HD[v],pv=5,pj=FIRST,ex=have; WHAT=3; int big=mode==3&&cl>=3,LC=big?7000:LEN; double lm=lim*(big?2:1),li=lm*.985;
      int ns=-1,last,way=mode?0:1; if(mode){ for(B=4;ns<0&&B<=BMAX;B*=4)ns=search(T,K,cx,cy,hd,have,have?X[u]:0,have?Y[u]:0,near,k,B>4?lm*.999:li,mode==2,LC,sp,&last); if(ns<0){ way=1; fail++; } /* no chain of steps found: plain points instead */ bit(m,r,MORE+8,way); }
      if(way){ kp=realloc(kp,K+1); memset(kp,0,K+1); kp[K]=1; dp(T,0,K,lim*lim*.36,kp); int gx=(cx+G0/2)>>3,gy=(cy+G0/2)>>3,p1=0,p2=0,cn=0; for(int i=1;i<=K;i++)if(kp[i]){ if(i==K&&have)break; int nx=(int)floor(T[2*i]/G0+.5),ny=(int)floor(T[2*i+1]/G0+.5); if(i==K){ nx=(int)floor(nxy[2*u]/G0+.5); ny=(int)floor(nxy[2*u+1]/G0+.5); } int dx=nx-gx,dy=ny-gy; if(!dx&&!dy&&i<K)continue; bit(m,r,MORE+(cn++>0),1); int c1=lg(abs(p1)),c2=lg(abs(p2)); if(c1>7)c1=7; if(c2>7)c2=7; num(m,r,XY+c1*28,dx,p1>0?1:p1<0?2:0); int c3=lg(abs(dx)); if(c3>7)c3=7; num(m,r,XY+256+((c2>4?4:c2)*8+c3)*28,dy,p2>0?1:p2<0?2:0); p1=dx; p2=dy; gx=nx; gy=ny; steps++; } bit(m,r,MORE+(cn>0),0); bit(m,r,MORE+2,have); cx=gx*G0; cy=gy*G0; }
      else {
        for(int i=0;i<ns;i++){ STEP t=sp[i]; WHAT=3; tree(m,r,LC+pj*32,5,t.j); if(t.j==NL+2){ WHAT=4; tree(m,r,SEC+256,7,t.sec); hd=(hd+t.sec*32)&(TURN-1); pv=0; continue; } if(i==0){ WHAT=4; if(mode==2){ tree(m,r,SEC+64,7,t.sec); hd+=t.sec*32; } else { tree(m,r,SEC,4,t.sec); hd+=t.sec*256; } } WHAT=5; num(m,r,cside(t.j,pv),t.n,pv==1||pv==3?1:pv==2||pv==4?2:0); int h=hd+t.n*ST[t.j]; go(cx,cy,h,LL[t.j],&cx,&cy); hd=(mode==2?hd+2*t.n*ST[t.j]:h)&(TURN-1); pv=bucket(t.n); pj=t.j; steps++; }
        WHAT=3; tree(m,r,LC+pj*32,5,NL+ex); }
      if(have){ WHAT=6; int rk=0; double d=(double)(X[u]-cx)*(X[u]-cx)+(double)(Y[u]-cy)*(Y[u]-cy); for(int i=0;i<no;i++){ int w=ord[i]; if(!open[w]||w==u)continue; double e=(double)(X[w]-cx)*(X[w]-cx)+(double)(Y[w]-cy)*(Y[w]-cy); if(e<d||(e==d&&w!=u&&0))rk++; else if(e==d){ for(int t=0;t<i;t++)if(ord[t]==u)goto later; rk++; later:; } } num(m,r,RANK,rk,0); open[u]--; }
      else { seen[u]=1; X[u]=cx; Y[u]=cy; HD[u]=hd&(TURN-1); in[u]=l; open[u]=deg[u]-1; WHAT=1; tree(m,r,DEG+8+(cl*8),3,open[u]<7?open[u]:7); if(open[u]>=7)raw(r,5,open[u]-7); stack[sn++]=u; ord[no++]=u; } } }
  bit(m,r,ROOT,0); for(int i=0;i<5;i++)shl(r); stat[0]=fail; stat[1]=nnew; stat[2]=steps; stat[3]=no; int n=(int)rc.n; free(m); free(deg); free(off); free(hv); free(used); free(seen); free(X); free(Y); free(HD); free(open); free(in); free(stack); free(ord); free(T); free(kp); free(sp); free(mtf); free(dd); return n; }
