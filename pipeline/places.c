/* Place codec: positions, kinds and names of one area of the world, and the grid of built-up land.
   Adaptive binary range coder; names are predicted by six contexts mixed with learned weights. Whole numbers only: the decoder,
   web/src/places.js, must do exactly the same steps, or everything after the first difference is noise.
   gcc -O3 -shared -fPIC -o places.so pipeline/places.c        Called from pipeline/build_places.py */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
typedef uint32_t u32; typedef int32_t i32; typedef uint16_t u16; typedef uint8_t u8;
#define NC 6  /* contexts */
#define TB 18
static const int AT[]={0,1<<(TB-1),3<<(TB-1),5<<(TB-1),7<<(TB-1),9<<(TB-1),(9<<(TB-1))+(1<<16)}; /* where each context's slots of 16 bits start, in groups of 8 */
#define NT ((9<<(TB-1))+(1<<16))
#define NA 131072
#define NV 256
/* ---- range coder: p = chance of a one, 1..4095 of 4096. The range stays under 2^31, so that the reader never leaves 32-bit whole numbers */
typedef struct { uint64_t low; u32 range; u8 cache; int64_t csz; u8*o; size_t n; } RC;
static void shl(RC*r){ if((u32)r->low<0xFF000000u||(r->low>>32)){ u8 c=r->cache; do{ r->o[r->n++]=(u8)(c+(u8)(r->low>>32)); c=0xFF; }while(--r->csz); r->cache=(u8)(r->low>>24); } r->csz++; r->low=(u32)((u32)r->low<<8); }
static inline void put(RC*r,int p,int y){ u32 m=(r->range>>12)*(u32)p; if(y)r->range=m; else{ r->low+=m; r->range-=m; } while(r->range<(1u<<23)){ r->range<<=8; shl(r); } }
/* ---- tables */
static i32 ST[4096], DT[64]; static int16_t X[65536]; static u16 NX[2][65536]; static const int SQ[34]={1,2,3,6,10,16,27,45,73,120,194,310,488,747,1101,1546,2047,2549,2994,3348,3607,3785,3901,3975,4022,4050,4068,4079,4085,4089,4092,4093,4094,4094};
static inline int squash(int d){ if(d>2047)return 4095; if(d<-2047)return 1; int w=d&127; d=(d>>7)+16; return (SQ[d]*(128-w)+SQ[d+1]*w+64)>>7; }
void setup(void){ int pi=0; for(int x=-2047;x<=2047;x++){ int v=squash(x); for(int i=pi;i<=v;i++)ST[i]=x; if(v>=pi)pi=v+1; } for(int i=pi;i<4096;i++)ST[i]=2047; for(int i=0;i<64;i++)DT[i]=327680/(10*i+12);
  for(int v=0;v<65536;v++){ int p=v>>4,n=v&15,m=n<15?n+1:15; X[v]=ST[p]*((512*10*n+10*n+1)/(2*(10*n+1)))>>8; for(int y=0;y<2;y++)NX[y][v]=(p+((((y?4095:0)-p)*DT[n]+16384)>>15))<<4|m; } }
/* ---- everything that learns. t: chance (12 bits) and times seen (4); the first of each 8 is a check. X: what such a state says, NX: what it becomes. a: chance (16) and times seen (16) of the plain contexts */
typedef struct { u16 t[NT]; i32 w[64*(NC+1)]; u16 sse[4096*33]; u32 a[NA]; i32 v[NV*4]; } M;
int msize(void){ return sizeof(M); }
static void plain(M*m){ for(int i=0;i<NA;i++)m->a[i]=32768u<<16; for(int i=0;i<NV*4;i++)m->v[i]=26000; }
void start(M*m,const int16_t*w0){ memset(m,0,sizeof(M)); for(int i=0;i<64*(NC+1);i++)m->w[i]=w0[i]*16; for(int i=0;i<4096;i++)for(int j=0;j<33;j++)m->sse[i*33+j]=squash((j-16)*128)*16; plain(m); }
static inline void bit(M*m,RC*r,int c,int y){ u32 v=m->a[c]; int q=v>>16,n=v&65535,p=q>>4; put(r,p<1?1:p,y); q+=(((y?65535:0)-q)*DT[n])>>15; if(n<60)n++; m->a[c]=(u32)q<<16|n; }
static void tree(M*m,RC*r,int c,int bits,int v){ int nd=1; for(int b=bits-1;b>=0;b--){ int y=v>>b&1; bit(m,r,c+nd,y); nd=nd*2+y; } }
/* four contexts at once, their opinions weighed with weights v that learn too: for kinds, sizes and the grid */
static void mix(M*m,RC*r,const int*c,int v,int bits,int val){ int nd=1; for(int b=bits-1;b>=0;b--){ int y=val>>b&1,x[4]; u32 dot=0; i32*W=m->v+(v+nd)*4;
    for(int k=0;k<4;k++){ x[k]=ST[m->a[c[k]+nd]>>20]; dot+=(u32)x[k]*(u32)W[k]; } int d=(i32)dot>>16; if(d>2047)d=2047; if(d<-2047)d=-2047; int p=squash(d); put(r,p,y); int e=(y<<12)-p;
    for(int k=0;k<4;k++){ W[k]+=(x[k]*e+2048)>>12; u32 u=m->a[c[k]+nd]; int q=u>>16,n=u&65535; q+=(((y?65535:0)-q)*DT[n])>>15; if(n<60)n++; m->a[c[k]+nd]=(u32)q<<16|n; } nd=nd*2+y; } }
enum { K1=0, KN=512, CC=20480, CE=20736, KI=20800, PS=22000, SZ=24000, CO=56000 }; /* where each plain context starts in a[] */
static int lg(u32 v){ return 31-__builtin_clz(v|1); }
/* ---- positions: a box holds n places; halve its longer side and say how many are in the first half, down to one cell */
static void split(M*m,RC*r,const i32*x,const i32*y,int*ix,int n,int x0,int y0,int w,int h,int*out,int*no,int*tmp){
  if(!n)return;
  if(w==1&&h==1){ for(int i=0;i<n;i++)out[(*no)++]=ix[i]; return; }
  int s=lg(w)+lg(h),g=(s-lg(n))>>1,ax=w>=h,half=(ax?w:h)>>1,mid=(ax?x0:y0)+half,k=0,o=0; if(g<0)g=0; if(g>15)g=15;
  for(int i=0;i<n;i++)if((ax?x:y)[ix[i]]<mid)ix[k++]=ix[i]; else tmp[o++]=ix[i]; memcpy(ix+k,tmp,o*sizeof(int));
  if(n==1)bit(m,r,K1+s,k); else { int lo=0,hi=n,nd=1,c=KN+((n<16?n-2:10+lg(n))*16+g)*32; /* n 2..15, then by powers of two */
    while(lo<hi){ int q=(lo+hi)>>1,b=k>q; bit(m,r,c+nd,b); if(b)lo=q+1; else hi=q; nd=nd*2+b; if(nd>31)nd=(nd&15)|16; } }
  split(m,r,x,y,ix,k,x0,y0,ax?half:w,ax?h:half,out,no,tmp); split(m,r,x,y,ix+k,o,ax?mid:x0,ax?y0:mid,ax?w-half:w,ax?h:h-half,out,no,tmp); }
/* ---- names */
#define HH(x,k) ((u32)((x)+(k))*2654435761u)
typedef struct { const u16*fold; const u32*code; const u8*len,*gap; } AL;
static void name(M*m,RC*r,const AL*al,const u16*s,int64_t*wn,double*ws){ u32 h=0,w=0,pw=0; int pos=0,gap=1;
  for(;;){ int c=*s++,up=0,sy=c; if(gap&&c&&al->fold[c]!=c){ up=1; sy=al->fold[c]; }
    u32 H[NC]={ HH(h&0xffff,2000), HH(h,99777), HH(w,123456), HH(w*31+pw,3334567), HH(h&0xffff00,771177), HH((h&0xff)|(pos<7?pos:7)<<8,1213) };
    int nd=1,L=al->len[sy],os=!pos?0:gap?1:pos<4?2:3,at=1,cf=0; u32 cd=al->code[sy]; u16*sl[NC];
    for(int b=gap?L:L-1,g3=0;b>=0;b--){ int y=b==L?up:cd>>b&1,N=b==L?0:nd,x[NC+1];
      if(!g3){ g3=N?3:1; at=1; cf=0;   /* a new group: 7 nodes, three levels of the tree (the question "capital?" has its own) */
        for(int k=0;k<NC;k++){ u32 g=H[k]+(u32)N*0x9E3779B1u; g^=g>>15; g*=0x2c1b3c6du; g^=g>>13; u16*p=m->t+AT[k]+((g&((AT[k+1]-AT[k]>>3)-1))<<3),ck=g>>16; if(p[0]!=ck){ u16*o=m->t+((p-m->t)^8); /* not here: in the other group of the pair? Else the one seen less often makes room */
            if(o[0]==ck)p=o; else{ if((o[1]&15)<(p[1]&15))p=o; p[0]=ck; for(int i=1;i<8;i++)p[i]=2048<<4; sl[k]=p; continue; } }
          if(k>0&&k<5)cf|=1<<(k-1); sl[k]=p; } }
      for(int k=0;k<NC;k++)x[k]=X[sl[k][at]];
      x[NC]=256; i32*W=m->w+(cf*4+os)*(NC+1); u32 dot=0; for(int k=0;k<=NC;k++)dot+=(u32)x[k]*(u32)W[k]; int d=(i32)dot>>16; if(d>2047)d=2047; if(d<-2047)d=-2047; int p=squash(d);
      if(wn){ wn[cf*4+os]++; for(int k=0;k<=NC;k++)ws[(cf*4+os)*(NC+1)+k]+=W[k]; }
      int j=(d+2048)>>7,wt=(d+2048)&127; u16*sp=m->sse+(N<64?(h&63)*64+N:N&4095)*33+j; int pf=(p+((sp[0]*(128-wt)+sp[1]*wt)>>11)+1)>>1; if(wt>=64)sp++; if(pf<1)pf=1; if(pf>4095)pf=4095; put(r,pf,y);
      int e=(y<<12)-p; if(e>60||e<-60)for(int k=0;k<=NC;k++)W[k]+=(x[k]*e+2048)>>12; *sp+=((y?65535:0)-*sp)>>6;
      for(int k=0;k<NC;k++)sl[k][at]=NX[y][sl[k][at]]; at=at*2+y; g3--; if(b<L)nd=nd*2+y; }
    if(!c)return; int f=al->fold[c]; h=h<<8|(f&255); pos++; gap=al->gap[c]; if(gap){ pw=w; w=0; } else w=(w+f+1)*0x3D4D51CBu+(w>>19); } }
/* one area. Places with coarse[i] stand on whole arc minutes (x, y = minute * 2^18 / 21600, rounded down) and are written on that grid, after the others. order[] receives the place numbers in the order they are written. sym/off: names as symbols, each closed by a 0. Returns bytes */
size_t area(M*m,const i32*x,const i32*y,const u8*kind,const u8*cc,const u8*st,const u8*sz,const u8*coarse,const u16*sym,const i32*off,int n,const i32*box,const u16*fold,const u32*code,const u8*len,const u8*gap,u8*out,i32*order,size_t*part,int64_t*wn,double*ws){
  AL al={fold,code,len,gap}; RC r={0,0x7FFFFFFFu,0,1,out,0}; int*ix=malloc(sizeof(int)*(n+1)),*tmp=malloc(sizeof(int)*(n+1)),no=0,nf=0,nc=0; for(int i=0;i<n;i++)if(!coarse[i])ix[nf++]=i; for(int i=0;i<n;i++)if(coarse[i])ix[nf+nc++]=i;
  tree(m,&r,CO,8,nc>>8); tree(m,&r,CO+256,8,nc&255); split(m,&r,x,y,ix,nf,box[0],box[1],box[2],box[3],order,&no,tmp);
  if(nc){ i32*ax=malloc(sizeof(i32)*n*2),*ay=ax+n; for(int i=0;i<n;i++){ ax[i]=((int64_t)x[i]*21600+262143)>>18; ay[i]=((int64_t)y[i]*21600+262143)>>18; }
    int x0=((int64_t)box[0]*21600)>>18,y0=((int64_t)box[1]*21600)>>18,x1=(((int64_t)(box[0]+box[2])*21600)>>18)+1,y1=(((int64_t)(box[1]+box[3])*21600)>>18)+1; split(m,&r,ax,ay,ix+nf,nc,x0,y0,x1-x0+1,y1-y0+1,order,&no,tmp); free(ax); }
  part[0]=r.n; int k1=0,k2=0,c1=box[4],s1=0,s2=0,s3=0,s4=0,p1=0,p2=0;
  for(int i=0;i<n;i++){ int j=order[i]; tree(m,&r,KI+(k1*4+(k2==k1)*1+(k2==15)*2)*16,4,kind[j]); k2=k1; k1=kind[j];
    int same=cc[j]==c1; bit(m,&r,CE,same); if(!same){ tree(m,&r,CC,8,cc[j]); c1=cc[j]; }
    if(!coarse[j]){ tree(m,&r,PS+(p1*4+p2)*4+(k1==15)*64,2,st[j]); p2=p1; p1=st[j]; }
    int g=k1==15?0:k1>3&&k1<10?1:2,c[4]={SZ+((s1+s2)*3+g)*16,SZ+(100+(s1*16+s2)*3+g)*16,SZ+(900+c1*3+g)*16,SZ+(1700+(s1+s2+s3+s4)*3+g)*16}; mix(m,&r,c,g*16,4,sz[j]); s4=s3; s3=s2; s2=s1; s1=sz[j]; }
  part[1]=r.n; for(int i=0;i<n;i++)if(kind[order[i]]!=15)name(m,&r,&al,sym+off[order[i]],wn,ws);
  for(int i=0;i<5;i++)shl(&r); part[2]=r.n; free(ix); free(tmp); return r.n; }
/* ---- built-up land: a tile of n x n cells, share class 0..15 (0 none) and height class 0..3 */
size_t grid(const u8*g,const u8*h,int n,u8*out){ static M*m; if(!m)m=malloc(sizeof(M)); plain(m); RC r={0,0x7FFFFFFFu,0,1,out,0};
  #define G(a,X,Y) ((X)<0||(Y)<0||(X)>=n?0:a[(Y)*n+(X)])
  for(int y=0;y<n;y++)for(int x=0;x<n;x++){ int A=G(g,x-1,y),B=G(g,x,y-1),C=G(g,x+1,y-1),D=G(g,x-1,y-1),E=G(g,x-2,y),F=G(g,x,y-2),I=G(g,x+2,y-1),v=g[y*n+x];
      int u=3*A+3*B+C+D+E+F,c[4]={u*16,2048+(A*16+B)*16,8192+((A+B)*32+C+D)*16,24576+((C*2+I)*32+E+F)*16}; if(u==0&&I==0){ bit(m,&r,65535,v!=0); if(!v)continue; } mix(m,&r,c,(u>15?3:u>>2)*16,4,v);
      if(v)tree(m,&r,100000+((G(h,x-1,y)*4+G(h,x,y-1))*16+v)*4,2,h[y*n+x]); }
  for(int i=0;i<5;i++)shl(&r); return r.n; }
