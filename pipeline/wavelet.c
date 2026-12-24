/* Elevation codec: reversible CDF 5/3 integer wavelet, dead-zone quantiser per scale, adaptive binary
   range coder with neighbour-magnitude contexts. Integer only, so every browser decodes identical bits.
   gcc -O3 -march=native -shared -fPIC -o /tmp/wavelet.so pipeline/wavelet.c        Decoder: web/src/wavelet.js */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#define LV 5
static const int STEP[LV][3] = {{7,7,11},{5,5,7},{3,3,4},{2,2,3},{1,1,2}}; /* finest first: HL, LH, HH */
static int ctx(int g){ return g==0?0:g<2?1:g<3?2:g<4?3:g<6?4:g<9?5:g<13?6:g<20?7:g<32?8:g<56?9:g<120?10:11; }
static void fwd1(int*x,int n,int st,int*t){ if(n<2)return; int i; 
  #define X(i) x[(size_t)(i)*st]
  for(i=1;i<n;i+=2){int r=i+1<n?X(i+1):X(i-1); X(i)-=(X(i-1)+r)>>1;}
  for(i=0;i<n;i+=2){int l=i>0?X(i-1):X(1),r=i+1<n?X(i+1):l; X(i)+=(l+r+2)>>2;}
  int h=(n+1)/2; for(i=0;i<n;i++)t[(i&1)?h+i/2:i/2]=X(i); for(i=0;i<n;i++)X(i)=t[i]; }
typedef struct{uint64_t low;uint32_t range;uint8_t cache;int64_t csz;uint8_t*o;size_t n;}RC;
static void shl(RC*r){ if((uint32_t)r->low<0xFF000000u||(r->low>>32)){uint8_t c=r->cache;do{r->o[r->n++]=(uint8_t)(c+(uint8_t)(r->low>>32));c=0xFF;}while(--r->csz);r->cache=(uint8_t)(r->low>>24);} r->csz++; r->low=(uint32_t)((uint32_t)r->low<<8); }
static void bit(RC*r,uint16_t*p,int b){uint32_t m=(r->range>>12)*(*p); if(!b){r->range=m;*p+=(4096-*p)>>5;}else{r->low+=m;r->range-=m;*p-=*p>>5;} while(r->range<(1u<<24)){r->range<<=8;shl(r);} }
static void put(RC*r,uint16_t*m,int v){ /* m: [0]=zero? [1]=sign [2..17]=unary magnitude, [18..] exp-golomb tail */
  int a=abs(v); bit(r,m,a!=0); if(!a)return; bit(r,m+1,v<0); int i; for(i=1;i<15;i++){bit(r,m+1+i,a>i); if(a<=i)return;} a-=15; a++; int k=0; while((a>>k)>1)k++; for(i=0;i<k;i++)bit(r,m+18+(i<13?i:13),1); bit(r,m+18+(k<13?k:13),0); for(i=k-1;i>=0;i--)bit(r,m+32,(a>>i)&1); }
/* st: LV rows of 3 steps, finest first */
size_t encode_steps(const int16_t*in,int n,const int(*st)[3],uint8_t*out){ int*x=malloc(sizeof(int)*n*n),*t=malloc(sizeof(int)*n); for(int i=0;i<n*n;i++)x[i]=in[i];
  int s=n; for(int l=0;l<LV;l++){for(int y=0;y<s;y++)fwd1(x+(size_t)y*n,s,1,t);for(int c=0;c<s;c++)fwd1(x+c,s,n,t);s=(s+1)/2;}
  RC r={0,0xFFFFFFFFu,0,1,out,0}; uint16_t m[(LV+1)*3*12*33]; for(size_t i=0;i<sizeof m/2;i++)m[i]=2048; int sz[LV+1]; sz[0]=n; for(int l=1;l<=LV;l++)sz[l]=(sz[l-1]+1)/2;
  for(int l=LV;l>=0;l--){ for(int b=0;b<3;b++){ int q,x0,y0,w,h; if(l==LV){ if(b)break; q=1;x0=y0=0;w=h=sz[LV]; } else { q=st[l][b]; int a=sz[l+1],d=sz[l]-a; x0=b!=1?a:0; y0=b!=0?a:0; w=b!=1?d:a; h=b!=0?d:a; }
      for(int y=0;y<h;y++)for(int c=0;c<w;c++){ int*p=x+(size_t)(y0+y)*n+x0+c; int pred=0; if(l==LV)pred=(c&&y)?p[-1]+p[-n]-p[-n-1]:c?p[-1]:y?p[-n]:0;
          int v=l==LV?*p-pred:(*p<0?-((-*p+q/3)/q):(*p+q/3)/q); int L=c?abs(l==LV?0:p[-1]):0,U=y?abs(l==LV?0:p[-n]):0,D=(c&&y)?abs(l==LV?0:p[-n-1]):0,R=(y&&c+1<w)?abs(l==LV?0:p[1-n]):0; int g=2*L+2*U+D+R,k=ctx(g);
          put(&r,m+(((l*3+b)*12+k)*33),v); if(l<LV)*p=v; } } }
  for(int i=0;i<5;i++)shl(&r); free(x);free(t); return r.n; }
size_t encode(const int16_t*in,int n,uint8_t*out){ return encode_steps(in,n,STEP,out); }
/* The same as web/src/wavelet.js, for the pipeline: it has to see what the app will see. */
typedef struct{uint32_t code,range;const uint8_t*s;size_t p,n;}RD;
static int rbit(RD*r,uint16_t*p){uint32_t b=(r->range>>12)*(*p); int v; if(r->code<b){r->range=b;*p+=(4096-*p)>>5;v=0;}else{r->code-=b;r->range-=b;*p-=*p>>5;v=1;} while(r->range<(1u<<24)){r->range<<=8;r->code=r->code<<8|(r->p<r->n?r->s[r->p]:0);r->p++;} return v; }
static int get(RD*r,uint16_t*m){ if(!rbit(r,m))return 0; int neg=rbit(r,m+1),a=1; while(a<15&&rbit(r,m+1+a))a++; if(a==15){int k=0;while(rbit(r,m+18+(k<13?k:13)))k++;int v=1;for(int i=0;i<k;i++)v=v<<1|rbit(r,m+32);a=14+v;} return neg?-a:a; }
static void inv1(int*x,int n,int st,int*t){ if(n<2)return; int h=(n+1)/2,i; for(i=0;i<n;i++)t[i]=X((i&1)?h+i/2:i/2); for(i=0;i<n;i+=2){int l=i>0?t[i-1]:t[1],r=i+1<n?t[i+1]:l;t[i]-=(l+r+2)>>2;} for(i=1;i<n;i+=2)t[i]+=(t[i-1]+(i+1<n?t[i+1]:t[i-1]))>>1; for(i=0;i<n;i++)X(i)=t[i]; }
void decode_steps(const uint8_t*src,size_t len,int n,const int(*st)[3],int16_t*out){ int*x=calloc((size_t)n*n,sizeof(int)),*t=malloc(sizeof(int)*n); uint16_t m[(LV+1)*3*12*33]; for(size_t i=0;i<sizeof m/2;i++)m[i]=2048;
  int sz[LV+1]; sz[0]=n; for(int l=1;l<=LV;l++)sz[l]=(sz[l-1]+1)/2; RD r={0,0xFFFFFFFFu,src,1,len}; for(int i=0;i<4;i++)r.code=r.code<<8|src[r.p++];
  for(int l=LV;l>=0;l--)for(int b=0;b<3;b++){ int x0=0,y0=0,w=sz[LV],h=w; if(l==LV){if(b)break;}else{int a=sz[l+1],d=sz[l]-a;x0=b!=1?a:0;y0=b!=0?a:0;w=b!=1?d:a;h=b!=0?d:a;}
      for(int y=0;y<h;y++)for(int c=0;c<w;c++){ int*p=x+(size_t)(y0+y)*n+x0+c; if(l==LV){*p=get(&r,m+(l*3+b)*396)+((c&&y)?p[-1]+p[-n]-p[-n-1]:c?p[-1]:y?p[-n]:0);continue;}
        int g=2*((c?abs(p[-1]):0)+(y?abs(p[-n]):0))+((c&&y)?abs(p[-n-1]):0)+((y&&c+1<w)?abs(p[1-n]):0); *p=get(&r,m+((l*3+b)*12+ctx(g))*33); } }
  for(int l=0;l<LV;l++){int a=sz[l+1],s=sz[l];for(int y=0;y<s;y++)for(int c=y<a?a:0;c<s;c++)x[(size_t)y*n+c]*=st[l][y<a?0:c<a?1:2];}
  for(int l=LV-1;l>=0;l--){int s=sz[l];for(int c=0;c<s;c++)inv1(x+c,s,n,t);for(int y=0;y<s;y++)inv1(x+(size_t)y*n,s,1,t);}
  for(int i=0;i<n*n;i++)out[i]=x[i]; free(x);free(t); }
void decode(const uint8_t*src,size_t len,int n,int16_t*out){ decode_steps(src,len,n,STEP,out); }
