/* Cover codec: shares of K classes on an n x n grid that always sum to ONE, coded from coarse to fine.
   gcc -O3 -march=native -ffp-contract=off -shared -fPIC -o codec.so codec.c -lm        Decoder: cover_fine/reader.js

   A pyramid: one node is the mean of 2 x 2 nodes of the next finer level. For every node the three differences between its children
   (left-right, up-down, diagonal) are sent. What the differences look like follows from the shares themselves: they sum to 0, a class
   with share p varies like p (1 - p), and if tree goes up the others go down in proportion to their shares. So classes that are not in a
   node cost nothing and even ground costs next to nothing. Integers only: the browser gets exactly what the encoder saw.
   Everything the encoder may choose (which small differences to drop) is in choose(); the format does not depend on it. */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define K 11
#define ONE 16384
#define ALPHA 5                                /* how far the slope between the neighbours is followed: 8 = fully */
#define TINY 32                                /* a share below this (0.2 %) is given to the largest class: keeps the reader fast */
#define FL 4                                   /* contexts look at the 4 finest levels apart, all coarser ones together with the 4th */
#define NF (FL*14*9)
#define NZ (FL*14*3)
#define NM (14*8)
#define NC (NF+NZ+NM+32)
#define ZC (NF)
#define MC (NF+NZ)
#define EC (NF+NZ+NM)
typedef struct{uint64_t low;uint32_t range;uint8_t cache;int64_t csz;uint8_t*o;size_t n;}RC;
typedef struct{uint32_t code,range;const uint8_t*s;size_t p,n;}RD;
typedef struct{int dec; RC w; RD r; uint16_t a[NC],b[NC]; uint32_t*cnt; double lam; const float*wt; } S;
static float COST[4097]; 
static void init_cost(void){ if(COST[1]==0) for(int i=1;i<4097;i++)COST[i]=-log2(i/4096.); COST[0]=12; }
static void shl(RC*r){ if((uint32_t)r->low<0xFF000000u||(r->low>>32)){uint8_t c=r->cache;do{r->o[r->n++]=(uint8_t)(c+(uint8_t)(r->low>>32));c=0xFF;}while(--r->csz);r->cache=(uint8_t)(r->low>>24);} r->csz++; r->low=(uint32_t)((uint32_t)r->low<<8); }
/* chance that the bit is 0, of 4096: mean of a quick and a slow learner */
static inline int P0(const S*s,int c){ int p=((int)s->a[c]+s->b[c])>>5; return p<1?1:p>4095?4095:p; }
static inline float bc(const S*s,int c,int b){ int p=P0(s,c); return COST[b?4096-p:p]; }
static inline int bit(S*s,int c,int b){ uint32_t p=P0(s,c);
  if(s->dec){ RD*r=&s->r; uint32_t m=(r->range>>12)*p; if(r->code<m){r->range=m;b=0;}else{r->code-=m;r->range-=m;b=1;} while(r->range<(1u<<24)){r->range<<=8;r->code=r->code<<8|(r->p<r->n?r->s[r->p]:0);r->p++;} }
  else { RC*r=&s->w; uint32_t m=(r->range>>12)*p; if(!b)r->range=m; else{r->low+=m;r->range-=m;} while(r->range<(1u<<24)){r->range<<=8;shl(r);} if(s->cnt)s->cnt[c*2+b]++; }
  if(b){s->a[c]-=s->a[c]>>4;s->b[c]-=s->b[c]>>7;}else{s->a[c]+=(65535-s->a[c])>>4;s->b[c]+=(65535-s->b[c])>>7;} return b; }
static inline int lg(uint32_t v){ return v?32-__builtin_clz(v):0; }
static int num(S*s,int z,int mc,int q){ int a=abs(q); if(!bit(s,z,a!=0))return 0; int neg=bit(s,EC,q<0),i=1; while(i<9&&bit(s,mc+(i<8?i-1:7),a>i))i++;
  if(i==9){ int v=a-8,k=0; if(!s->dec){while((v>>k)>1)k++;} int j=0; while(bit(s,EC+1+(j<12?j:12),j<k))j++; int x=1; for(int t=j-1;t>=0;t--)x=x<<1|bit(s,EC+14,(v>>t)&1); i=x+8; } return neg?-i:i; }
static float ncost(const S*s,int z,int mc,int q){ int a=abs(q); if(!a)return bc(s,z,0); float c=bc(s,z,1)+1; int i=1; for(;i<9&&i<a;i++)c+=bc(s,mc+(i<8?i-1:7),1); if(i<9)return c+bc(s,mc+(i<8?i-1:7),0); return c+2*lg(a-8); }
static inline int clampi(int v,int a,int b){return v<a?a:v>b?b:v;}
/* L: parents (m x m x K), T: true children or NULL, O: children (2m x 2m x K). lev 0 = finest. nn: how many children rows/columns exist */
static void level(S*s,int m,int nn,const int*L,const int*T,int*O,int lev,int st){
  int f=lev<FL?lev:FL-1; uint8_t*E=calloc((m+2)*(m+2),1); const int M2=2*m; int need=(nn+1)/2;
  for(int y=0;y<need;y++)for(int x=0;x<need;x++){ const int*p=L+((size_t)y*m+x)*K; int act[K],na=0; int*o[4]={O+((size_t)2*y*M2+2*x)*K,O+((size_t)2*y*M2+2*x+1)*K,O+((size_t)(2*y+1)*M2+2*x)*K,O+((size_t)(2*y+1)*M2+2*x+1)*K};
    for(int k=0;k<K;k++)if(p[k])act[na++]=k;
    if(na==1){ for(int c=0;c<4;c++)o[c][act[0]]=ONE; continue; }
    for(int i=1;i<na;i++){int a=act[i],j=i;while(j&&p[act[j-1]]<p[a]){act[j]=act[j-1];j--;}act[j]=a;}      /* largest share first */
    const int*w=x?p-K:p,*e=x+1<need?p+K:p,*u=y?p-m*K:p,*d=y+1<need?p+m*K:p; int g[2][K],r[3][K]; uint32_t gini=0;
    for(int i=0;i<na;i++){int k=act[i]; g[0][k]=(w[k]-e[k])*ALPHA/64; g[1][k]=(u[k]-d[k])*ALPHA/64; if(2*x+1>=nn)g[0][k]=0; if(2*y+1>=nn)g[1][k]=0; r[0][k]=r[1][k]=r[2][k]=0; gini+=((uint32_t)p[k]*(uint32_t)(ONE-p[k]))>>14;}
    int e1=E[(y+1)*(m+2)+x],e2=E[y*(m+2)+x+1],e3=E[y*(m+2)+x+2]; int nb=e1+e2+(e3+1)/2; uint32_t rel=(gini*64)/st*4; int gb=clampi(lg(rel),0,13); int nq=nb>7?8:nb>5?7:nb>4?6:nb; int fc=(f*14+gb)*9+nq;
    int q[3][K]; int any=0; memset(q,0,sizeof q); int act2=nb>5?2:nb>1?1:0; int zc[K]; int rem=ONE,mc[K];
    for(int i=0;i<na;i++){int k=act[i]; uint32_t v=(uint32_t)((double)p[k]*(rem-p[k])/rem); int b=clampi(lg(v*64/st*4),0,13); zc[k]=ZC+(f*14+b)*3+act2; mc[k]=MC+b*8; rem-=p[k];}
    if(!s->dec){ /* choose */ double J1=bc(s,fc,1),J0=bc(s,fc,0); const int*t[4]; for(int c=0;c<4;c++){int cy=2*y+(c>>1),cx=2*x+(c&1); if(cy>=nn)cy--; if(cx>=nn)cx--; t[c]=T+((size_t)cy*M2+cx)*K;}   /* a child outside the grid counts like its neighbour */
      int H[3][K]; for(int i=0;i<na;i++){int k=act[i],a[4]; for(int c=0;c<4;c++)a[c]=t[c][k]; H[0][k]=a[0]+a[2]-a[1]-a[3]; H[1][k]=a[0]+a[1]-a[2]-a[3]; H[2][k]=a[0]+a[3]-a[1]-a[2];}
      for(int j=0;j<3;j++){ long sum=0; int rm=ONE; for(int i=0;i<na;i++){int k=act[i]; double tr=H[j][k]/4.-(j<2?g[j][k]:0); J0+=s->wt[k]*tr*tr/((double)st*st)/s->lam; int mean=rm?(int)(-(double)p[k]*sum/rm):0; rm-=p[k];
          if(i==na-1){ double er=(-sum-tr)/st; J1+=s->wt[k]*er*er/s->lam; r[j][k]=-sum; break; }
          double z=(tr-mean)/st; int q1=(int)floor(fabs(z)+.5); double bj=1e30; int bq=0; for(int c=q1;c>=0&&c>=q1-1;c--){int qq=z<0?-c:c; double er=(mean+qq*st-tr)/st; double jj=s->wt[k]*er*er/s->lam*(1.+(double)p[k]/ONE)+ncost(s,zc[k],mc[k],qq); if(jj<bj){bj=jj;bq=qq;}}
          { double er=(mean+bq*st-tr)/st; J1+=s->wt[k]*er*er/s->lam+ncost(s,zc[k],mc[k],bq);} q[j][k]=bq; if(bq)any=1; r[j][k]=mean+bq*st; sum+=r[j][k]; } }
      if(J0<=J1)any=0;
      if(!any)for(int j=0;j<3;j++)for(int i=0;i<na;i++)r[j][act[i]]=q[j][act[i]]=0; }
    any=bit(s,fc,any); 
    if(any){ int tot=0; for(int j=0;j<3;j++){ int sum=0,rm=ONE; for(int i=0;i<na-1;i++){int k=act[i]; q[j][k]=num(s,zc[k],mc[k],q[j][k]); tot+=abs(q[j][k]); int mean=(int)(-(double)p[k]*sum/rm); rm-=p[k]; r[j][k]=mean+q[j][k]*st; sum+=r[j][k];} r[j][act[na-1]]=-sum; } E[(y+1)*(m+2)+x+1]=tot>3?4:tot+1>4?4:tot+1; }
    int sum[4]={0,0,0,0}; for(int i=0;i<na;i++){int k=act[i],h=g[0][k]+r[0][k],v=g[1][k]+r[1][k],dd=r[2][k]; int c[4]={p[k]+h+v+dd,p[k]-h+v-dd,p[k]+h-v-dd,p[k]-h-v+dd}; for(int j=0;j<4;j++){if(c[j]<TINY)c[j]=0; o[j][k]=c[j]; sum[j]+=c[j];}}
    for(int j=0;j<4;j++)if(abs(sum[j]-ONE)<=256&&o[j][act[0]]>=256)o[j][act[0]]+=ONE-sum[j]; else { int left=ONE; for(int i=1;i<na;i++){int k=act[i]; o[j][k]=(int)((double)o[j][k]*ONE/sum[j]); left-=o[j][k];} o[j][act[0]]=left; } }
  free(E); }
static int levels(int n){int l=0;while((1<<l)<n)l++;return l;}
static void setup(S*s,const uint16_t*init){ for(int i=0;i<NC;i++)s->a[i]=s->b[i]=init?init[i]:32768; }
/* step of a level: finer where the nodes are larger, so that an error costs the same everywhere */
static int stepof(int st,int lev){ int v=st>>lev; return v<8?8:v; }
/* X: n x n x K shares, sum ONE in each cell. OUT: what the decoder will give */
size_t encode(const int16_t*X,int n,int st,double lam,const float*wt,const uint16_t*init,uint32_t*cnt,uint8_t*out,int16_t*OUT){
  init_cost(); S*s=calloc(1,sizeof(S)); setup(s,init); s->cnt=cnt; s->lam=lam; s->wt=wt; s->w=(RC){0,0xFFFFFFFFu,0,1,out,0}; int l=levels(n); int*T[16]; int nn[16];
  T[0]=calloc((size_t)K<<(2*l),4); nn[0]=n; for(int y=0;y<n;y++)for(int x=0;x<n;x++)for(int k=0;k<K;k++)T[0][(((size_t)y<<l)+x)*K+k]=X[((size_t)y*n+x)*K+k];
  float*W=calloc((size_t)1<<(2*l),4); for(int y=0;y<n;y++)for(int x=0;x<n;x++)W[((size_t)y<<l)+x]=1;
  for(int i=1;i<=l;i++){int m=1<<(l-i); T[i]=calloc((size_t)m*m*K,4); nn[i]=(nn[i-1]+1)/2; for(int y=0;y<m;y++)for(int x=0;x<m;x++){ int a=2*y*2*m+2*x,ii[4]={a,a+1,a+2*m,a+2*m+1}; float w=0; for(int c=0;c<4;c++)w+=W[ii[c]]; if(w){ int left=ONE,big=0; int*t=T[i]+((size_t)y*m+x)*K; for(int k=0;k<K;k++){double v=0;for(int c=0;c<4;c++)v+=(double)W[ii[c]]*T[i-1][(size_t)ii[c]*K+k]; t[k]=(int)(v/w+.5); left-=t[k]; if(t[k]>t[big])big=k;} t[big]+=left; } W[(size_t)y*m+x]=w>0; }        /* the mean of the children that exist, each counted once: so the decoder's sums fit */ }
  int*C=calloc(K,4); for(int k=0;k<K;k++){for(int i=14;i>=0;i--)bit(s,EC+16,(T[l][k]>>i)&1); C[k]=T[l][k];}
  for(int i=l-1;i>=0;i--){int m=1<<(l-1-i); int*O=calloc((size_t)4*m*m*K,4); level(s,m,nn[i],C,T[i],O,i,stepof(st,i)); free(C); C=O;}
  s->w.low=(s->w.low+0xFFFFFF)&~(uint64_t)0xFFFFFF; for(int i=0;i<5;i++)shl(&s->w);      /* a number inside the last interval that ends in zeros, which are not stored */
  if(OUT)for(int y=0;y<n;y++)for(int x=0;x<n;x++)for(int k=0;k<K;k++)OUT[((size_t)y*n+x)*K+k]=C[(((size_t)y<<l)+x)*K+k];
  size_t z=s->w.n; while(z>1&&!out[z-1])z--; for(int i=0;i<=l;i++)free(T[i]); free(W); free(C); free(s); return z; }
void decode(const uint8_t*src,size_t len,int n,int st,const uint16_t*init,int16_t*OUT){
  S*s=calloc(1,sizeof(S)); setup(s,init); s->dec=1; s->r=(RD){0,0xFFFFFFFFu,src,1,len}; for(int i=0;i<4;i++){s->r.code=s->r.code<<8|(s->r.p<len?src[s->r.p]:0);s->r.p++;} int l=levels(n); int nn[16]; nn[0]=n; for(int i=1;i<=l;i++)nn[i]=(nn[i-1]+1)/2;
  int*C=calloc(K,4); for(int k=0;k<K;k++){int v=0;for(int i=14;i>=0;i--)v=v<<1|bit(s,EC+16,0);C[k]=v;}
  for(int i=l-1;i>=0;i--){int m=1<<(l-1-i); int*O=calloc((size_t)4*m*m*K,4); level(s,m,nn[i],C,0,O,i,stepof(st,i)); free(C); C=O;}
  for(int y=0;y<n;y++)for(int x=0;x<n;x++)for(int k=0;k<K;k++)OUT[((size_t)y*n+x)*K+k]=C[(((size_t)y<<l)+x)*K+k];
  free(C); free(s); }
int contexts(void){return NC;}
