// The terrain function of terrain.js, landform.js and noise.js once more, for the graphics card. The numbers must agree with the
// processor's: tests/gpuground.test.mjs and tools/check-gpu.mjs compare them. Names are kept, so the two can be read side by side.
// DEFS (gpukit.js tables()) go in front: layout of the piece table T_*, noise lattices S_*, rows of the form table R_*, constants.
/** one instance per piece, side by side in a wide target */
export const KIT_VS = `uniform vec4 uBox;flat out int slot;flat out int left;void main(){slot=gl_InstanceID;left=slot*int(uBox.x);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(vec2((float(slot)+c.x)*uBox.x/uBox.z,c.y*uBox.y/uBox.w)*2.-1.,0,1);}`;
const BASE = `
uniform sampler2D uTab,uForms,uBeds,uFarm,uFloats;uniform sampler2DArray uBytes;flat in int slot;flat in int left;
#define PI 3.14159265358979
#define DRY (-32000.)
#define NONE 1e9
vec4 T(int i){return texelFetch(uTab,ivec2(i%TABW,slot*TABH+i/TABW),0);}
vec4 F(int r,int t){return texelFetch(uForms,ivec2(t,r),0);}
float sat(float x){return clamp(x,0.,1.);}
float sm(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
int flags;bool on(int b){return (flags>>b&1)==1;}
#define HASFORM on(0)
#define TILED on(1)
#define FINE on(2)
#define SHARP on(3)
#define NEAR on(4)
#define HASBU on(5)
#define HASRIV on(6)
#define HASWAY on(7)
#define HASTOWN on(8)
// ---- the point: everything as a difference from the middle of the piece, so nothing is lost in 32 bits
struct Pt{vec3 n,d;float lat,lon,dlat,dlon;}; // direction, metres from the middle on the sphere, degrees
vec4 mid,mp,shp,trn;float cell;
void start(){mid=T(T_MID);mp=T(T_MAP);shp=T(T_SHAPE);trn=T(T_TURN);flags=int(T(T_FLAGS).x);cell=shp.y;}
float tanS(float x){float q=x*x;return x*(1.+q*(1./3.+q*(2./15.+q*(17./315.+q*62./2835.))));}
float asinS(float x){float q=x*x;return x*(1.+q*(1./6.+q*(3./40.+q*(15./336.+q*105./3456.))));}
// the card's own sin, cos and atan may be off by a thousandth, so angles that matter are worked out with series
float atanS(float t){float k=1.;for(int i=0;i<3;i++)if(abs(t)>.12){t/=1.+sqrt(1.+t*t);k*=2.;}float q=t*t;return k*t*(1.-q*(1./3.-q*(.2-q*(1./7.-q/9.))));}
vec2 sinCos(float x){x-=6.2831853*floor(x/6.2831853+.5);x*=.25;float q=x*x,s=x*(1.-q/6.*(1.-q/20.*(1.-q/42.*(1.-q/72.)))),c=1.-q*.5*(1.-q/12.*(1.-q/30.*(1.-q/56.)));for(int i=0;i<2;i++){float t=2.*s*c;c=1.-2.*s*s;s=t;}return vec2(s,c);}
const mat3 FACE[6]=mat3[6](mat3(1,0,0,0,1,0,0,0,1),mat3(0,1,0,-1,0,0,0,0,1),mat3(-1,0,0,0,-1,0,0,0,1),mat3(0,-1,0,1,0,0,0,0,1),mat3(0,0,1,0,1,0,-1,0,0),mat3(0,0,-1,0,1,0,1,0,0));
void turned(inout Pt p){vec3 e=p.d/EARTH;float rc=trn.x,r=length(p.n.xy),dc=dot(e.xy,p.n.xy+mid.xy)/(r+rc);p.dlat=degrees(asinS(e.z*rc-dc*trn.y));p.dlon=degrees(atanS((mid.x*e.y-mid.y*e.x)/dot(mid.xy,p.n.xy)));p.lat=trn.z+p.dlat;p.lon=trn.w+p.dlon;}
vec3 off(vec2 c){vec2 t=vec2(tanS(c.x*mp.w),tanS(c.y*mp.w)),dt=(1.+mp.xy*mp.xy)*t/(1.-mp.xy*t),ab=mp.xy+dt;float q=1.+dot(ab,ab),q0=1.+dot(mp.xy,mp.xy),l=1./sqrt(q),dl=-(dot(dt,mp.xy+ab)/(q*q0))/(l+mp.z);return FACE[int(shp.x)]*vec3(dl,dt*l+mp.xy*dl);}
/** c: cells from the middle */
Pt point(vec2 c){Pt p;vec3 e=off(c);p.n=mid.xyz+e;p.d=e*EARTH;turned(p);return p;}
/** the same point moved by degrees north and east */
Pt moved(Pt p,float la,float lo){float c=length(p.n.xy);vec2 u=p.n.xy/c;Pt q=p;if(la!=0.){float a=radians(la),s=a*(1.-a*a/6.);q.d+=(p.n*(-a*a*.5)+vec3(-p.n.z*u,c)*s)*EARTH;q.dlat+=la;q.lat+=la;}if(lo!=0.){float a=radians(lo),s=a*(1.-a*a/6.);q.d.xy+=(p.n.xy*(-a*a*.5)+vec2(-p.n.y,p.n.x)*s)*EARTH;q.dlon+=lo;q.lon+=lo;}q.n=mid.xyz+q.d/EARTH;return q;}
// ---- the maps
/** where a map is sampled: whole texel and rest */
void spot(int t,float s,Pt p,out ivec2 i,out vec2 f){vec4 m=T(t);vec2 v=vec2(m.y+p.dlon*s,m.w-p.dlat*s),a=floor(v);i=ivec2(m.xz)+ivec2(a);f=v-a;}
float fl(ivec2 i){return texelFetch(uFloats,ivec2(i.x,i.y+slot*FROWS),0).r;}
vec4 by(ivec2 i){return floor(texelFetch(uBytes,ivec3(i,slot),0)*255.+.5);}
vec4 cr(float t){return vec4(t*(-.5+t*(1.-.5*t)),1.+t*t*(1.5*t-2.5),t*(.5+t*(2.-1.5*t)),t*t*(.5*t-.5));}
float cubic(int t,float s,Pt p){ivec2 i;vec2 f;spot(t,s,p,i,f);vec4 a=cr(f.x),b=cr(f.y),r;for(int j=0;j<4;j++)r[j]=dot(a,vec4(fl(i+ivec2(-1,j-1)),fl(i+ivec2(0,j-1)),fl(i+ivec2(1,j-1)),fl(i+ivec2(2,j-1))));return dot(r,b);}
vec4 bil(int t,float s,Pt p){ivec2 i;vec2 f;spot(t,s,p,i,f);return mix(mix(by(i),by(i+ivec2(1,0)),f.x),mix(by(i+ivec2(0,1)),by(i+1),f.x),f.y);}
vec4 hg;/* samples a degree, height counted from, step for the slope, sea level */
/** map height above hg.y */
float mapH(Pt p){return cubic(T_HGT,hg.x,p);}
float reliefAt(Pt p){float x=bil(T_ATLAS,10.,p).x/6.;return x*x;}
float warmest(Pt p,float h){return (bil(T_WARM,1.,p).x-128.)*.5-.0062*max(0.,h);}
/** the tile a point lies in, counted from the middle's, and where in it, 0..1 */
void tileOf(Pt p,out ivec2 rt,out vec2 f){vec2 v=T(T_TILE).xy+vec2(p.dlon,-p.dlat)/7.5,a=floor(v);rt=ivec2(a);f=v-a;}
float lev(vec4 b){float v=b.y+b.z*256.;return v>=32768.?v-65536.:v;}
/** climate code and water level at the nearest sample */
vec2 sampleAt(Pt p){if(TILED){ivec2 r;vec2 f;tileOf(p,r,f);vec4 t=T(T_TILE),b=by(ivec2(t.zw)+r*227+ivec2(clamp(f*225.+1.,0.,226.)));return vec2(b.x,lev(b));}ivec2 i;vec2 f;spot(T_KBIL,10.,p,i,f);vec4 b=by(i+ivec2(step(.5,f)));return vec2(b.x,lev(b));}
// ---- noise. A lattice cell is a whole number, exact in a float up to 16 million; the hashes are those of noise.js and math.js
uint gh(uvec3 v){uint h=v.x^v.y^v.z;return ((h^(h>>13u))*1274126177u)>>28u;}
const vec3 GRAD[16]=vec3[16](vec3(1,1,0),vec3(-1,1,0),vec3(1,-1,0),vec3(-1,-1,0),vec3(1,0,1),vec3(-1,0,1),vec3(1,0,-1),vec3(-1,0,-1),vec3(0,1,1),vec3(0,-1,1),vec3(0,1,-1),vec3(0,-1,-1),vec3(1,1,0),vec3(-1,1,0),vec3(0,-1,1),vec3(0,-1,-1));
void lattice(int s,vec3 d,out ivec3 i,out vec3 f){vec4 a=T(T_SLOTS+s*2),b=T(T_SLOTS+s*2+1);vec3 v=b.xyz+d*a.w,c=floor(v);i=ivec3(a.xyz)+ivec3(c);f=v-c;}
void corners(ivec3 i,out vec3 g[8]){uvec3 a=uvec3(i)*uvec3(73856093u,19349663u,83492791u),b=a+uvec3(73856093u,19349663u,83492791u);for(int o=0;o<8;o++)g[o]=GRAD[gh(uvec3((o&1)==1?b.x:a.x,(o&2)==2?b.y:a.y,(o&4)==4?b.z:a.z))];}
/** value and slope */
vec4 grad3(int s,vec3 d){ivec3 i;vec3 f,g[8];lattice(s,d,i,f);corners(i,g);vec3 h=f-1.,u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
float a=dot(g[0],f),b=dot(g[1],vec3(h.x,f.yz)),c=dot(g[2],vec3(f.x,h.y,f.z)),e=dot(g[3],vec3(h.xy,f.z)),a1=dot(g[4],vec3(f.xy,h.z)),b1=dot(g[5],vec3(h.x,f.y,h.z)),c1=dot(g[6],vec3(f.x,h.yz)),e1=dot(g[7],h);
vec3 G=mix(mix(mix(g[0],g[1],u.x),mix(g[2],g[3],u.x),u.y),mix(mix(g[4],g[5],u.x),mix(g[6],g[7],u.x),u.y),u.z);
G.x+=du.x*mix(mix(b-a,e-c,u.y),mix(b1-a1,e1-c1,u.y),u.z);G.y+=du.y*mix(mix(c-a,e-b,u.x),mix(c1-a1,e1-b1,u.x),u.z);G.z+=du.z*mix(mix(a1-a,b1-b,u.x),mix(c1-c,e1-e,u.x),u.y);
return vec4(mix(mix(mix(a,b,u.x),mix(c,e,u.x),u.y),mix(mix(a1,b1,u.x),mix(c1,e1,u.x),u.y),u.z),G);}
float val3(ivec3 i,vec3 f){vec3 g[8],h=f-1.,u=f*f*f*(f*(f*6.-15.)+10.);corners(i,g);return mix(mix(mix(dot(g[0],f),dot(g[1],vec3(h.x,f.yz)),u.x),mix(dot(g[2],vec3(f.x,h.y,f.z)),dot(g[3],vec3(h.xy,f.z)),u.x),u.y),mix(mix(dot(g[4],vec3(f.xy,h.z)),dot(g[5],vec3(h.x,f.y,h.z)),u.x),mix(dot(g[6],vec3(f.x,h.yz)),dot(g[7],h),u.x),u.y),u.z);}
float value(int s,vec3 d){ivec3 i;vec3 f;lattice(s,d,i,f);return val3(i,f);}
uint hash4(ivec3 p,uint q){uint h=uint(p.x)*73856093u^uint(p.y)*19349663u^uint(p.z)*83492791u^q*1640531513u;h=(h^(h>>15))*0x2c1b3c6du;h=(h^(h>>12))*0x297a2d39u;return h^(h>>15);}
// ---- summits and volcanoes
float vol,vk,peak,cap;
float under(float h,float c){return h>c?c+(h-c)/6.:h;}
float sharpen(float h,Pt p,ivec2 rt){vol=0.;vk=0.;peak=0.;cap=1e9;if(!NEAR)return h;vec4 fg=T(T_FLAGS);int nS=int(fg.z),nV=int(fg.w);float cp=-1e9,dn=1e9;
if(SHARP)for(int i=0;i<nS;i++){int o=T_LISTS+i*SUMMIT;vec4 a=T(o),b=T(o+1),e=T(o+2),t=T(o+3);if(ivec2(t.xy)!=rt)continue;vec3 v=p.d-a.xyz;float d=length(v),rc=e.w,ee=d-rc;if(ee>=(rc>0.?700.:1015.))continue;
if(rc>0.){float rim=a.w+12.*value(S_M260,p.d)*min(1.,rc/200.)-12.,q=d/rc;h=ee>0.?mix(rim,h,sm(0.,700.,ee)):rim-.6*rc*min(1.,1.35*(1.-q*q));peak=max(peak,sm(360.,60.,abs(ee)));continue;}
float x=dot(v.xy,e.xy),y=v.z*b.w-dot(v.xy,b.xy)*b.z/b.w,g=(((x==0.&&y==0.)?0.:atan(x,y))/6.283185307+1.)*16.,fi=floor(g),f=g-fi;int i0=int(fi)&15,i1=i0+1&15;float r=mix(T(o+4+i0/4)[i0&3],T(o+4+i1/4)[i1&3],f),q=d/r;
if(q<1.)h+=e.z*pow(1.-q,1.5);peak=max(peak,1.-d/200.);cp=max(cp,a.w-.3*d-600.*sm(700.,1015.,d));dn=min(dn,d);}
if(dn<1e9){cap=cp+900.*sm(400.,1015.,dn);h=under(h,cap);}
for(int i=0;i<nV;i++){int o=T_LISTS+nS*SUMMIT+i*VOLCANO;vec4 a=T(o),b=T(o+1),e=T(o+2);float d=length(p.d-a.xyz),q=d/a.w;if(q>=1.)continue;if(SHARP){float w=sm(1.,.35,q);if(w>vol){vol=w;vk=e.z;}continue;}
float w=1.-sm(.35,1.,q),rc=b.w,c=b.y+b.z*pow(1.-q,e.x),y=min(c,b.x+20.);if(d<rc*1.25){float rim=b.x+12.*value(S_M260,p.d)*min(1.,rc/200.),s=d/rc;y=min(rim,c);if(d<rc)y=rim-e.y*rc*min(1.,1.35*(1.-s*s));}
h=mix(h,y,w);if(w>vol){vol=w;vk=e.z;}}return h;}
float baseH(Pt p,ivec2 rt){return sharpen(mapH(p)+hg.y,p,rt);}
float damp(float rel){return rel<0.?SEA_DAMP*clamp(-rel/60.,.06,1.):clamp(rel/45.,.08,1.);}
float above(float h,float l){return l==DRY||l==NONE?(abs(h)<45.?abs(h):1e4):h-l;}
`;
// ---- the blended numbers of a landform node, and the ladder of wavelengths
const LADDER = `
struct Num{float amp,floor_,hurst,ridged,hetero,limit,carve,spacing,soil,soilm,trough,flat_,sand,wiggle,cliff,beach,csand,rough;vec3 t;float ice,relief;vec3 g;};
struct St{float h;vec3 s;float w,v,big;};
Num nums(vec4 a[6],float relief,vec3 g){Num o;o.amp=a[0].x;o.floor_=a[0].y;o.hurst=a[0].z;o.ridged=a[0].w;o.hetero=a[1].x;o.limit=a[1].y;o.carve=a[1].z;o.spacing=a[1].w;o.soil=a[2].x;o.soilm=a[2].y;o.trough=a[2].z;o.flat_=a[2].w;o.sand=a[3].x;o.wiggle=a[3].y;o.cliff=a[3].z;o.beach=a[3].w;o.csand=a[4].x;o.rough=a[4].y;o.t=vec3(a[4].zw,a[5].x);o.ice=a[5].y;o.relief=relief;o.g=g;return o;}
float sinT(float t){t-=floor(t+.5);float y=t*(8.-16.*abs(t));return y*(.775+.225*abs(y));}
float sC,sS;
float stripesAt(int s,vec3 d,vec3 c,float q,uint seed){ivec3 i;vec3 f;lattice(s,d,i,f);vec3 u=f*f*(3.-2.*f);float C=0.,S=0.;for(int o=0;o<8;o++){ivec3 k=ivec3(o&1,o>>1&1,o>>2);vec3 e=mix(1.-u,u,vec3(k));float wt=e.x*e.y*e.z;if(wt<.004)continue;uint h=hash4(i+k,seed);float t=dot(f-vec3(k)-vec3(h&255u,h>>8u&255u,h>>16u&255u)/320.+.4,c)*q+float(h>>24u&1u)*.5;S+=wt*sinT(t);C+=wt*sinT(t+.25);}float m=sqrt(C*C+S*S),g=m>1e-6?1./m:0.;sC=C*g;sS=S*g;return m;}
void octaves(inout St S,Num o,vec3 d,vec3 n,int i0,int i1,float lam0,float dmp,float grid){float limit=o.limit*1.6,U=max(0.,o.trough),V=max(0.,-o.trough),amp0=(o.amp*o.relief+o.floor_)*dmp;if(amp0<=0.)return;float typ=min(.5,o.relief/1500.),LN=log(2.03);
for(int i=i0;i<i1;i++){float lam=LAM[i];if(lam<=cell*2.)break;bool rib=lam0==L1&&i==2;if(lam>lam0&&!rib)continue;float ll=LLAM[i],k=1./lam,fade=min(1.,lam/(cell*2.)-1.),s2=dot(S.s,S.s),sl=sqrt(s2),a=amp0*exp(-o.hurst*float(i)*LN)*fade;
if(rib)a*=.75*sm(.38,.8,sl);if(ll<o.soilm)a*=exp((ll-o.soilm)*o.soil*(1.-.8*sm(.6,.95,sl)));if(a<.004)continue;
float e=1./(1.+limit*s2),r=max(typ,i>0&&LAM[max(i-1,0)]<lam0?min(.8,amp0*exp(-o.hurst*float(i-1)*LN)*4.5/LAM[max(i-1,0)]):0.),c=o.carve>0.?o.carve*sm(.35,-.35,ll-o.spacing)*sm(.01+.06*r,.06+.4*r,sl):0.;
if(c>.02){vec3 cc=cross(n,S.s)/sl;float m=stripesAt(S_RIB0+i,d,cc,1.05,uint(i*31+5)),C=sC,co=sm(.03,.4,m),E=1.01+14.*(grid*k)*(grid*k),p1=sqrt((E-C)*.5),p2=sqrt((E+C)*.5),y=C*(1.-U-V)+U*(1.3-2.*p1)+V*(2.*p2-1.3),b=a*c*co*1.7*min(1.,exp((ll-o.spacing)*.28))*e*(1.-.55*abs(S.v)*(i>i0||i0>0?1.:0.));S.h+=b*y;S.s+=-b*sS*6.2832*k*.55*cc;S.v=mix(S.v,y,.6*c*co);}
float nz=1.-c;if(nz>.06){vec4 N=grad3(S_OCT0+i,d);float v=N.x,s=1.;vec3 g=N.yzw;float rn=dot(g,n);if(o.ridged>0.&&i<9){float r=sqrt(v*v+(grid*k)*(grid*k));s=mix(1.,-2.*v/sqrt(v*v+.03),o.ridged);v=mix(v,.45-2.*r,o.ridged);}float b=a*nz*S.w*e*2.4;S.h+=b*v;S.s+=(g-rn*n)*(b*s*k*.55);S.w=clamp(S.w*mix(1.,.86+1.15*v,o.hetero),.3,1.5);}
if(lam>900.)S.big=S.h;}}
`;
/** where a node of the coarse grid lies, in cells from the middle */
const NODE_AT = `ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(left,0);int stp=int(shp.z),ns=128/stp+5;if(!HASFORM||at.x>=ns||at.y>=ns)discard;Pt p=point(vec2((at-2)*stp-64));`;
/** 1. what the map says at each node: height, slope, relief, warmth ... */
export const FACTS_FS = BASE + `layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;
void main(){start();hg=T(T_HGT2);${NODE_AT}ivec2 rt=ivec2(0);vec2 f;if(TILED)tileOf(p,rt,f);
vec2 s=sampleAt(p);vec4 B1=F(R_BIOMES+(int(s.x)-1)/16,(int(s.x)-1)%16*2),B2=F(R_BIOMES+(int(s.x)-1)/16,(int(s.x)-1)%16*2+1);float level=s.y==DRY?NONE:s.y==0.?hg.w:s.y;
float h0=mapH(p)+hg.y,h=sharpen(h0,p,rt),vo=vol,vv=vk,c=max(.15,length(p.n.xy)),dd=hg.z,e=dd/c,m=2.*dd*radians(1.)*EARTH;
float hn,hs,he,hw;{Pt q=moved(p,dd,0.);hn=mapH(q);if(NEAR)hn=sharpen(hn+hg.y,q,rt);q=moved(p,-dd,0.);hs=mapH(q);if(NEAR)hs=sharpen(hs+hg.y,q,rt);q=moved(p,0.,e);he=mapH(q);if(NEAR)he=sharpen(he+hg.y,q,rt);q=moved(p,0.,-e);hw=mapH(q);if(NEAR)hw=sharpen(hw+hg.y,q,rt);}
float gn=(hn-hs)/m,ge=(he-hw)/m,so=p.n.y/c,co=p.n.x/c;vec3 g=vec3(-so*ge-p.n.z*co*gn,co*ge-p.n.z*so*gn,c*gn);
float D=.0117,E=D/c,mx=0.;for(int i=0;i<4;i++){Pt q=p;if(i==0)q.dlat+=D;else if(i==1)q.dlat-=D;else if(i==2)q.dlon+=E;else q.dlon-=E;mx=max(mx,abs(mapH(q)+hg.y-h));}
float r0=reliefAt(p),warm=warmest(p,h)+T(T_FARM).w,gl=max(B1.z,bil(T_ATLAS,10.,p).w/248.);
o0=vec4(h,min(r0*1.15,mx*1.6+r0*.10),r0,vo);o1=vec4(g,level);o2=vec4(warm,B2.x,gl,vv);}`;
const WEIGH = `uniform sampler2DArray uA;float raw[FORMS];float sum;vec4 rwt;ivec4 rcl;float iced;
float rocks(int mask){float r=0.;for(int c=0;c<4;c++)if((mask>>(rcl[c]&15)&1)==1)r+=rwt[c];return r;}
float insideLog(float x,vec4 r){return r.w<.5?1.:(r.y<=0.?1.:sm(r.y/1.35,r.y*1.35,x))*sm(r.z*1.35,r.z/1.35,x);}
float inside(float x,vec4 r,float s){return r.z<.5?1.:sm(r.x-s,r.x+s,x)*sm(r.y+s,r.y-s,x);}
int formAt(int i){return int(T(T_FORMS+i/4)[i&3]);}
void weigh(Pt p,vec4 a,vec4 b,vec4 q,int nf){float n2=value(S_N900,p.d)*1.6,w1=value(S_N230,p.d)*5.5+n2,w2=value(S_N230B,p.d)*5.5+value(S_N900B,p.d)*1.6;vec4 zi=vec4(0),zw=vec4(0);iced=0.;vec4 m=T(T_ATLAS);
for(int ps=0;ps<2;ps++){float s=ps==1?.16:1.;vec2 v=vec2(m.y+p.dlon*10.+w1*s,m.w-p.dlat*10.+w2*s),fl0=floor(v),f=v-fl0;ivec2 i=ivec2(m.xz)+ivec2(fl0);for(int c=0;c<4;c++){float wt=((c&1)==1?f.x:1.-f.x)*(c>1?f.y:1.-f.y);vec4 k=by(i+ivec2(c&1,c>>1));if(ps==1){zi[c]=k.z;zw[c]=wt;}else{int r=int(k.y);rcl[c]=r&15;rwt[c]=wt;if((r&16)!=0)iced+=wt;}}}
float slope=length(b.xyz);sum=0.;for(int i=0;i<nf;i++){int r=formAt(i);vec4 h=F(r,3);float v=0.,wgt=h.y,zone=h.z;if(zone>=0.){for(int c=0;c<4;c++)if(zi[c]==zone)v+=zw[c];if(v>0.){v=sm(.05,.75,v)*wgt;if(F(r,5).w>.5)v*=sm(.19,.06,slope);}}
else if(h.w>=0.)v=a.w>0.&&q.w==h.w?sm(0.,.5,a.w)*wgt:0.;
else{vec4 k=F(r,4),wr=F(r,6);v=wgt;if(k.x>=0.){float z=rocks(int(k.x));v*=z*z;}if(v>0.)v*=insideLog(a.z,k)*inside(q.y,F(r,5),.12)*inside(q.x,wr,1.5)*(wr.w>.5?sm(.2,.8,iced):1.);}
raw[i]=v;sum+=v;}if(!(sum>0.)){raw[0]=1.;sum=1.;}}
`, READ = `ivec2 tx=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(uA,ivec3(tx,0),0),b=texelFetch(uA,ivec3(tx,1),0),q=texelFetch(uA,ivec3(tx,2),0);int nf=int(T(T_FLAGS).y);`;
/** 2. the numbers of all forms, blended */
export const NUMBERS_FS = BASE + WEIGH + `layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;layout(location=3)out vec4 o3;layout(location=4)out vec4 o4;layout(location=5)out vec4 o5;
void main(){start();hg=T(T_HGT2);${NODE_AT}${READ}weigh(p,a,b,q,nf);vec4 v[4];for(int j=0;j<4;j++)v[j]=vec4(0);for(int i=0;i<nf;i++){float w=raw[i]/sum;if(w>0.){int r=formAt(i);for(int j=0;j<4;j++)v[j]+=w*F(r,j);}}
o0=v[0];o1=v[1];o2=v[2];float s=1e-6;vec4 c=vec4(0);for(int i=0;i<NCOAST;i++){int r=R_COASTS+i;vec4 k=F(r,4);float x=F(r,3).y;if(k.x>=0.)x*=rocks(int(k.x));x*=insideLog(a.z,k);if(F(r,6).w>.5)x*=sm(.2,.8,iced);if(x<=0.)continue;s+=x;c+=x*F(r,8);}c/=s;
vec4 t=vec4(0);for(int i=0;i<4;i++)t+=rwt[i]*F(R_ROCKS,rcl[i]&15);
float g=q.z,h0=cubic(T_LOW,10.,p),z=(a.x-h0)/max(40.,a.z),ice=g<=0.?-1.:g>.97?1.:g*1.2-clamp(.56-z*.42+value(S_N5000,p.d)*.3,0.,1.)-.18-.5*sm(8.,13.,q.x);
o3=vec4(v[3].x,c.xyz);o4=vec4(c.w,t.w,t.xy);o5=vec4(t.z,ice,0,0);}`;
/** 3. the weight of each form */
export const WEIGHTS_FS = BASE + WEIGH + `layout(location=0)out vec4 o[6];
void main(){start();${NODE_AT}${READ}weigh(p,a,b,q,nf);vec4 v[6];for(int j=0;j<6;j++)v[j]=vec4(0);for(int i=0;i<nf;i++)v[i/4][i&3]=raw[i]/sum;o[0]=v[0];o[1]=v[1];o[2]=v[2];o[3]=v[3];o[4]=v[4];o[5]=v[5];}`;
/** 4. the longest waves, on the nodes */
export const WAVES_FS = BASE + LADDER + `uniform sampler2DArray uA,uN;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){start();${NODE_AT}ivec2 tx=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(uA,ivec3(tx,0),0),b=texelFetch(uA,ivec3(tx,1),0),n[6];for(int i=0;i<6;i++)n[i]=texelFetch(uN,ivec3(tx,i),0);
St S;S.h=0.;S.s=b.xyz;S.w=1.;S.v=0.;S.big=0.;int split=int(shp.w);if(split>0)octaves(S,nums(n,a.y,b.xyz),p.d,p.n,0,split,FINE?L1:L0,damp(above(a.x,b.w)),shp.z*cell);o0=vec4(S.h,S.s);o1=vec4(S.w,S.v,S.big,0);}`;
// ---- the forms with sharp edges, and the shore
const FINISH = `
struct Out{float h,sand,lake,ice,paint;vec3 t,c;};Out ot;
struct Feat{float d,d2,r;vec3 o;uint id;};
Feat feature(int s,vec3 d,vec3 n,float lam,uint seed,float rad,float share,float vary){Feat q;q.d=9.;q.d2=9.;q.r=1.;q.o=vec3(0);q.id=0u;vec4 a=T(T_SLOTS+s*2),b=T(T_SLOTS+s*2+1);vec3 v=b.xyz+d*a.w-.5,fl0=floor(v),f=v-fl0+.5;ivec3 i=ivec3(a.xyz)+ivec3(fl0);float lim=share*256.;
for(int o=0;o<8;o++){ivec3 k=ivec3(o&1,o>>1&1,o>>2);uint h=hash4(i+k,seed);if(float(h&255u)>=lim)continue;vec3 x=f-vec3(k)-.25-vec3(h>>8u&255u,h>>16u&255u,h>>24u)/510.;float up=dot(x,n);if(abs(up)>.5)continue;x-=n*up;float r=rad*(1.-vary*float(h>>12u&255u)/255.),e=length(x)/r;
if(e<q.d){q.d2=q.d;q.d=e;q.r=r*lam;q.o=x*lam;q.id=h;}else if(e<q.d2)q.d2=e;}return q;}
float R1(uint id,uint k){return float(hash4(ivec3(int(id),int(k),0),0u)&65535u)/65536.;}
vec3 mt(vec3 t,vec3 k,float m){return t*mix(vec3(1),k,m);}
/** offset of a feature along and across the wind */
vec2 wind(Feat q,vec3 n,vec2 sc){float c=length(n.xy),E=(-n.y*q.o.x+n.x*q.o.y)/c,N=q.o.z*c-dot(n.xy,q.o.xy)*n.z/c;return vec2(E*sc.x+N*sc.y,E*sc.y-N*sc.x);}
float dune(int r,int sl,vec3 d,vec3 n,uint seed){vec4 A0=F(r,18),B0=F(r,19),C0=F(r,20);float L=A0.x,s=C0.x,k=C0.y,c=length(n.xy),big=value(sl,d);bool along=A0.w>.5;vec3 x=vec3(-n.y/c*s-n.x*n.z/c*k,n.x/c*s-n.y*n.z/c*k,c*k);
float wob=value(sl+1,d)*L*(along?.10:.30),m=stripesAt(sl+2,d+x*wob,x,A0.z,seed),e=atan(sS,sC)/6.28318*L,H=A0.y*(.72+.8*big)*sm(.02,.45,m)*sm(-.5+B0.z,-.2+B0.z,value(sl+3,d)+.1);if(H<=0.)return 0.;
float u=max(0.,H-abs(e)*(e>0.?B0.y:B0.x)),f=u/H,h=H*f*mix(f*(2.-f),1.,.55),l2=L/7.3;if(B0.w>0.&&cell<l2/4.){vec3 y=x;if(along)y=vec3(x.z*n.y-x.y*n.z,x.x*n.z-x.z*n.x,x.y*n.x-x.x*n.y);float m2=stripesAt(sl+4,d,y,1.6,seed+9u),q=.5+.5*sC;h+=B0.w*H*q*q*m2*(.3+.7*f)*sm(1.,.8,f);}return h;}
vec4 beds(int row,float Z,float h){float v=h/Z,f=floor(v),t=(v-f)*512.;int k=min(int(t),511);vec4 a=texelFetch(uBeds,ivec2(k,row),0),b=texelFetch(uBeds,ivec2(k+1,row),0);return vec4(f*Z+mix(a.x,b.x,t-float(k)),a.yzw);}
void coast(Num o,vec3 d,float base,float level,float sway){float near=sm(26.,6.,abs(base-level));if(near<=0.)return;float f=value(S_M3100,d)*1.6;if(cell<400.)f+=value(S_M900,d)*.8;if(cell<120.)f+=value(S_M260,d)*.32;if(cell<30.)f+=value(S_M70,d)*.11;
float x0=ot.h-level,g0=length(o.g),x=x0+f*2.4*o.wiggle*near*sway,cp=sm(6.,45.,o.relief);if(x>0.){float cl=min(8.+450.*g0,o.cliff*cp*(.55+1.3*max(0.,.35+value(S_M1700,d)))),rise=.06+.5*max(0.,value(S_M420,d)),top=cl*sm(0.,rise,x),y=o.beach*sm(0.,.5,x)+.25*x,b=min(1.,x/2.5),z=mix(y,x+o.beach*.5,b),h2=max(z,top>x?mix(top,z,sm(cl*.5,cl*1.3,x)):z);
ot.sand=max(ot.sand,o.csand*sm(1.,.45,x)*near*(top>6.?0.:1.));if(top>4.)ot.t=vec3(1);x=h2;}ot.h=level+mix(x0,x,near);}
float bigL(float L){return FINE_MAP?sm(1840.,920.,L):1.;}
void finish(St S,Num o,vec3 d,vec3 n,float base,float level,float own,vec4 W[6],int nf){float sl0=length(S.s),h=base+S.h,rel0=level==DRY?1e4:base-level;bool wet=rel0<-1.;ot.paint=0.;ot.c=vec3(0);ot.sand=o.sand;ot.lake=NONE;ot.ice=0.;vec3 t3=mix(vec3(1),o.t,sm(.15,.5,sl0));own*=sm(-1.,7.,rel0);if(o.flat_>0.)h=mix(h,base,sm(.2,.8,o.flat_));
if(!wet&&own>0.)for(int i=0;i<nf;i++){float w=W[i/4][i&3]*own;if(w<.02)continue;int r=int(T(T_FORMS+i/4)[i&3]);vec4 hd=F(r,7);int fb=int(hd.y);if(fb==0)continue;uint seed=uint(hd.x);int s0=S_OWN+i*OWN;vec4 a1=F(r,29),a2=F(r,30);
if((fb&F_CIRQUES)!=0){vec4 k=F(r,8);if(cell<k.x/5.){Feat q=feature(s0+int(a1.x),d,n,k.x,seed,k.y,k.z,.45);if(q.d<1.){float up=sl0>.01?dot(q.o,S.s)/(sl0*q.r*max(q.d,.15)):0.;h-=w*bigL(k.x)*k.w*sm(.12,.4,sl0)*mix(sm(1.,0.,q.d),sm(1.,.62,q.d),sat(up*.7+.4));}}}
if((fb&F_BUMPS)!=0){vec4 k=F(r,9);if(cell<k.x*k.y){vec4 e=F(r,10),g=F(r,11);int s=s0+int(a1.y);float clump=g.w>0.?sm(-.22,.10,value(s+1,d)):1.;if(clump>0.){Feat q=feature(s,d,n,k.x,seed,k.y,k.z,.45);float x=q.d;if(x<1.2){if(e.w>0.)x+=(value(s+2,d)*.32+value(s+3,d)*.10)*e.w;if(x<1.){float u=1.-x,wall=min(1.,u/e.x),y=(e.z>0.?wall*e.z+(1.-e.z)*sm(.62,.85,wall):wall*wall*(3.-2.*wall))*(1.-e.y)+e.y*u*(1.35-.35*u);h+=w*sqrt(clump)*k.w*(.45+.55*R1(q.id,3u))*bigL(2.*q.r)*y;t3=mt(t3,g.xyz,w*sm(0.,.12,u));}}}}}
if((fb&F_PITS)!=0){vec4 k=F(r,12);if(cell<k.x/6.&&sl0<.35){Feat q=feature(s0+int(a1.z),d,n,k.x,seed+1u,k.y,k.z,.45);if(q.d<1.){float u=1.-q.d*q.d;h-=w*k.w*(.4+.6*R1(q.id,4u))*u*u*sm(.35,.15,sl0);}}}
if((fb&F_LAVA)!=0&&cell<60.){vec4 k=F(r,13);float m=w*sm(-.25,.05,value(S_M7000,d)+k.x-.5);if(m>.01){float v=value(S_M1400,d)*5.+value(S_M240,d)*.55,l=floor(v);h+=m*k.y*(l*.25+sm(0.,.05,v-l));if(cell<12.)h+=m*k.z*(.6-1.7*abs(value(S_M31,d)));float z=1.-.62*m;t3*=vec3(z,z,z*1.02);}}
if((fb&F_CONES)!=0){vec4 k=F(r,14);if(cell<k.y/4.){Feat q=feature(s0+int(a1.w),d,n,k.x,seed+2u,k.y/k.x*.5,k.z,.45);if(q.d<1.){float H=.36*q.r,z=q.d/.42;h+=w*bigL(2.*q.r)*(q.d>.42?H*(1.-q.d)/.58:H*(.62+.38*z*z));t3=mt(t3,F(r,15).xyz,w*sm(1.,.85,q.d));}}}
if((fb&F_DRUMLIN)!=0){vec4 k=F(r,16);if(cell<k.w/4.){Feat q=feature(s0+int(a2.x),d,n,k.x,seed+3u,.54,k.y,0.);if(q.d<1.){float az=3.4+value(S_N14,d)*2.6;vec2 v=wind(q,n,sinCos(az));float a=v.x/k.z*2.,b=v.y/k.w*2.,z=1.-(a>0.?a*a:a*a*1.3)-b*b*(1.+.4*a);if(z>0.)h+=w*F(r,17).x*(.5+.5*R1(q.id,5u))*z*z;}}}
if((fb&F_RIDGES)!=0&&cell<F(r,18).x/5.)h+=w*dune(r,s0+int(a2.y),d,n,seed);
if((fb&F_BARCHAN)!=0){vec4 k=F(r,21);if(cell<k.x/8.){Feat q=feature(s0+int(a2.z),d,n,k.x,seed+4u,.55,k.z*sm(-.4,.15,value(S_M9000,d)+.1),.45);if(q.d<1.){vec2 v=wind(q,n,F(r,22).xy);float s=q.r*.62,x=v.x/s,y=v.y/s,H=k.y*q.r/(.55*k.x)*max(0.,1.-y*y*1.25),xc=k.w<.5?.02+.85*y*y:.55-1.25*y*y,u=(xc-x)/1.05,z=x<xc?H*(1.-u*u):H-(x-xc)*s*.62;if(z>0.)h+=w*z;}}}
if((fb&F_STARS)!=0){vec4 k=F(r,23);if(cell<k.x/8.){Feat q=feature(s0+int(a2.w),d,n,k.x,seed+5u,.55,k.z,.4);if(q.d<1.){vec2 v=wind(q,n,vec2(0,1));float arms=3.+floor(R1(q.id,6u)*3.),th=atan(v.y,v.x)/6.28318*arms+R1(q.id,7u)+.22*q.d+.12*value(S_M300,d),rr=1.-2.*abs(th-floor(th+.5)),e=1.-q.d;h+=w*k.y*(.5+.5*R1(q.id,8u))*max(0.,min(e*(1.+.4*e)*(.12+.88*pow(max(rr,0.),1.+1.4*q.d)),1.));}if(cell<25.)h+=w*.06*k.y*(1.-2.*abs(value(S_M170,d)));}}
if((fb&F_POLYGONS)!=0){vec4 k=F(r,24);if(cell<k.x/3.5){Feat q=feature(s0+int(F(r,31).x),d,n,k.x,seed+6u,1.,1.,0.);float m=w*sm(2.2,.3,(q.d2-q.d)*k.x)*sm(.06,.02,sl0*.3);h-=m*k.y;t3*=mix(1.,k.z,m);}}
if((fb&F_PAINT)!=0){ot.c=F(r,25).xyz;ot.paint=max(ot.paint,w*sm(.4,.7,w));if(cell<1500.)ot.c*=.92+.3*value(S_M900,d);}
if((fb&F_STRATA)!=0&&cell<300.){vec4 k=F(r,26);float m=w*sm(k.x,k.y,sl0)*(.8+.5*value(S_M2300,d));if(m>.01){float sh=value(S_M38000,d)*k.z*.45+value(S_M1100,d)*9.+value(S_M190,d)*3.;vec4 y=beds(int(k.w),k.z,h+sh);h+=(y.x-sh-h)*min(1.,m);t3=mt(t3,y.yzw,min(1.,m*1.2)*sm(400.,60.,cell));}}
if((fb&F_TERRACES)!=0){vec4 k=F(r,27);if(cell<k.x*.8){float m=w*sm(k.y,k.y+.06,sl0)*sm(k.z,k.z-.15,sl0)*sm(-.05,.1,value(S_M700,d));if(m>.01){float v=h/k.x,l=floor(v);h+=(l+sm(.55,1.,v-l)-v)*k.x*m*.85;}}}
if((fb&F_LAKES)!=0&&cell<900.&&w>.4&&rel0>3.){vec4 k=F(r,28);float q=sm(.4,.6,w),sg=(o.amp*o.relief+o.floor_)*.62,thr=-sg*(1.55-2.6*k.x)-sg*6.*sm(k.y*.5,k.y,length(o.g))-sg*4.*(1.-q);if(h-base<thr+3.)ot.lake=base+thr;}
}
float ice=o.ice;if(ice>-.6&&!wet){ice=sm(-.04,.10,ice-G_TONGUE*.5*S.v*(ice<.8?1.:0.)*sm(80.,320.,o.relief)-.10*(sl0>.7?1.:0.))*sm(1.,.62,sl0);if(FINE_MAP&&ice>0.)ice*=mix(sm(.58,.30,length(o.g)),1.,sm(260.,60.,o.relief));
if(ice>.01){float fl2=sm(260.,60.,o.relief),y=base+S.big*.8+(S.h-S.big)*G_ROUGH;if(fl2>.5)y=base+S.h*G_DAMP;h=mix(h,y,ice);ot.ice=ice;float dirt=0.,c=1.,g=length(o.g);
if(g>.01&&fl2<.6){vec3 a=o.g/g,x=cross(n,a);if(cell<160.){float m=stripesAt(S_MORAINE,d,x,5.,901u),v=sm(1.-G_MORS*.7,1.,sC)*sm(.1,.5,m)*sm(.16,.06,g*.5)*sm(-.3,.2,value(S_M5000,d)+.1);h+=ice*G_MORH*v;dirt=v;}
if(cell<G_CREV/4.){float b=value(S_M420,d)*.12,m=stripesAt(S_CREVASSE,d,a,2.6,902u),op=sm(G_CREV0,G_CREV1,g+b)*sm(-.02,.16,b*3.+value(S_M1900,d)),v=sm(.80-.25*op,1.,sC)*op*m;h-=ice*G_CREVD*v;c=1.-.35*v;}}
else if(cell<40.){ivec3 i=ivec3(T(T_SLOTS+S_SASTRUGI*2).xyz);vec3 v=T(T_SLOTS+S_SASTRUGI*2+1).xyz+d/vec3(60,14,30),f=floor(v);h+=val3(i+ivec3(f),v-f)*G_SAST*ice;}
if(ice>.3&&fl2<.8){ot.paint=sm(.3,.7,ice);ot.c=mix(G_ALB,G_MORA,dirt*.85)*c;}}}
ot.t=t3;ot.h=h;if(level!=DRY&&rel0<60.&&rel0>-60.&&own>0.)coast(o,d,base,level,FINE_MAP?.3:1.);}
`;
/** 5. every point of the grid: height, height above water, and what the colours are made of */
export const POINTS_FS = '#define FINE_MAP FINE\n' + BASE + LADDER + FINISH + `uniform sampler2DArray uA,uN,uW,uS,uG;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;layout(location=3)out vec4 o3;
#define LERP(t,k) mix(mix(texelFetch(t,ivec3(q0,k),0),texelFetch(t,ivec3(q1.x,q0.y,k),0),e.x),mix(texelFetch(t,ivec3(q0.x,q1.y,k),0),texelFetch(t,ivec3(q1,k),0),e.x),e.y)
float roadWidth(float w){return w>13.?11.5:min(w,7.6);}
/** farm system of a township: index + 1, or 0 */
uint h4(int a,int b,int c,int d){return hash4(ivec3(a,b,c),uint(d));}
int farmAt(Pt p){vec4 q=T(T_FARM);float y=q.x+p.dlat*q.z,k=floor(y/TRACT);y-=k*TRACT;int b=int(q.y)+int(k);vec4 r=T(T_ROWS+clamp(int(k)+6,0,12));float L=r.w+p.dlon*q.z,da=floor(L/r.y),x=(L-da*r.y)*r.x;int a=int(r.z)+int(da),tx=min(3,int(x/9656.)),ty=min(3,int(y/9656.));
uint h=h4(a,b,tx*4+ty,501);vec4 m=T(T_LOT);// the township's middle, counted from the piece's: near a map line half a metre would pick the neighbour
float e=(da*r.y-r.w+(float(tx)+.5)*9656./r.x)/q.z+(float(h4(int(h),1,0,0)&65535u)/65536.-.5)*.5,g=(k*TRACT-q.x+(float(ty)+.5)*9656.)/q.z+(float(h4(int(h),2,0,0)&65535u)/65536.-.5)*.5;
int fx=int(m.x)+int(floor(m.y+e*2.)),fy=int(m.z)+int(floor(m.w-g*2.));fx=((fx%720)+720)%720;return int(texelFetch(uFarm,ivec2(fx,clamp(fy,0,315)),0).r*255.+.5);}
void main(){start();hg=T(T_HGT2);ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(left,0);Pt p=point(vec2(at-65));vec3 d=p.d,n=p.n;vec4 fg=T(T_FLAGS),cinfo=T(T_COLOR);float people=cinfo.w;ivec2 rt=ivec2(0);vec2 tf;if(TILED)tileOf(p,rt,tf);
float base=baseH(p,rt),pk=peak,cp=cap,level=sampleAt(p).y,cov=0.,sand=0.,ice=0.,dry=0.,urb=0.;vec4 g0=HASBU||HASRIV?texelFetch(uG,ivec3(at,slot*4),0):vec4(1e9,0,0,0);
{ivec2 i0;vec2 f;if(TILED){vec2 v=clamp(tf*225.+.5,0.,225.999),a=floor(v);f=v-a;i0=ivec2(T(T_TILE).zw)+rt*227+ivec2(a);}else spot(T_KBIL,10.,p,i0,f);
for(int q=0;q<4;q++){float wt=((q&1)==1?f.x:1.-f.x)*(q>1?f.y:1.-f.y);if(wt<=0.)continue;vec4 k=by(i0+ivec2(q&1,q>>1));int c=int(k.x)-1;vec4 B=F(R_BIOMES+c/16,c%16*2);cov+=wt*B.x;sand+=wt*B.y;ice+=wt*B.z;dry+=wt*B.w;urb+=wt*k.w;}urb=(HASBU?g0.w:TILED?urb/255.:0.)*people;}
if(level==0.)level=hg.w;float rel0=level==DRY?1e4:base-level,h=base,paint=0.,relief=reliefAt(p),s=clamp(sand+value(S_N90,d)*.9-.12,0.,1.);s=(sand<=0.?0.:s)*.55;bool form=HASFORM;ot.paint=0.;ot.t=vec3(1);ot.c=vec3(0);
vec4 w1=HASWAY?texelFetch(uG,ivec3(at,slot*4+1),0):vec4(1e9,0,0,0);float rail=w1.y<0.?1.:0.;w1.y=abs(w1.y);
if(form){int stp=int(shp.z),ns=128/stp+5;ivec2 v=at-1+2*stp,a=v/stp;vec2 e=vec2(v-a*stp)/float(stp);ivec2 q0=a+ivec2(slot*NODES,0),q1=min(a+1,ivec2(ns-1))+ivec2(slot*NODES,0);
vec4 fa=LERP(uA,0),fb=LERP(uA,1),nn[6],W[6],s0=LERP(uS,0),s1=LERP(uS,1);for(int i=0;i<6;i++){nn[i]=LERP(uN,i);W[i]=i*4<int(fg.y)?LERP(uW,i):vec4(0);}
St S;S.s=s0.yzw;S.w=s1.x;S.v=s1.y;{vec4 cx=cr(e.x),cy=cr(e.y);vec2 z=vec2(0);for(int j=0;j<4;j++)for(int i=0;i<4;i++){float w=cx[i]*cy[j];if(w!=0.){ivec2 k=ivec2(slot*NODES,0)+clamp(a+ivec2(i-1,j-1),ivec2(0),ivec2(ns-1));z+=w*vec2(texelFetch(uS,ivec3(k,0),0).x,texelFetch(uS,ivec3(k,1),0).z);}}S.h=z.x;S.big=z.y;}
Num o=nums(nn,fa.y,fb.xyz);relief=o.relief;float own=(1.-.8*urb)*(HASWAY?1.-.92*sm(170.,14.,w1.x):1.);octaves(S,o,d,n,int(shp.w),OCT,FINE?L1:L0,damp(above(base,level))*own,cell);
finish(S,o,d,n,base,level,own,W,int(fg.y));h=ot.h;if(pk>0.)h=mix(h,base,pk);if(cp<1e8)h=under(h,cp);s=max(s,ot.sand);if(ot.lake!=NONE)level=ot.lake;}
if(rel0<0.&&rel0>-40.&&!NEAR)h=min(h,level+3.);
if(HASRIV&&g0.y>0.){float w=g0.y,e=g0.x,hf=w/2.;paint=sat((max(hf,cell*.45)+cell*.5-e)/cell)*clamp(w/cell*1.8,.3,1.);if(cell<w*.45&&rel0>1.){float surf=g0.z>-1e8?g0.z:base-1.2,q=e/hf,bed=surf-(1.5+w*RIVER)*(1.-q*q),t2=sm(hf*1.02,hf*1.02+w*1.2+60.+min(260.,relief),e);if(e<hf*1.25)level=surf;h=e<hf?bed:mix(min(surf+.5+(e-hf)*.02,max(h,surf+.5)),h,t2);}}
bool wet=false;if(HASWAY&&w1.y>0.&&rail<.5&&level!=DRY&&h<level+1.5){wet=h<level;float e=roadWidth(w1.y)/2.+cell*.5+1.;h=max(h,mix(h,level+1.5,1.-sm(e,e+6.+cell*.5,w1.x)));}
float pn=cell<2500.?value(S_N9000,d)+.5*value(S_N41000,d):0.,crop=0.,steep=STEEP;vec4 pp=bil(T_PEOPLE,4.,p);
if(cell<6000.){int k=farmAt(p);if(k>0){k--;vec4 q=F(R_FARMS+k/16,k%16*2),e=F(R_FARMS+k/16,k%16*2+1);float w=sat((pp.x/25.5-q.y)/q.z);w=w*w*(3.-2.*w)*(q.w>.5?1.:pp.y/255.);steep=e.z;crop=q.x*w*sm(70.*e.x,12.*e.x,relief)*sm(-.62,-.10,pn*.8+value(S_N700,d)+(q.x-.6)*2.2)*(1.-urb)*(e.y>.5||sand<.5?1.:.2)*people;}}
cov*=sm(8.5,11.5,warmest(p,h)+T(T_FARM).w)*pp.z/255.;float cc=cov*(1.-urb*.8);if(form)cc*=1.-ot.paint;cc=sat(cc+(cell<2500.?pn*1.6*sqrt(max(cov*(1.-cov),0.)):0.));cc*=1.-sm(.20,.34,crop);
vec3 pc=vec3(0);float pm=0.;if(form&&ot.paint>.05){pc=ot.c;pm=ot.paint*.92;cc*=1.-ot.paint;}
if(cell<30.&&TILED&&pm<.3&&h>level+.5&&(urb>.06||(HASWAY&&w1.y>0.))){vec3 R=vec3(.13,.125,.12);if(HASTOWN){vec4 t=texelFetch(uG,ivec3(at,slot*4+3),0);if(t.w>=0.){R=t.xyz;pm=1.;cc*=t.w;}}
if(HASWAY&&w1.y>0.){float e=cell<5.&&rail<.5?roadWidth(w1.y):w1.y,c=sat((e/2.-w1.x)/cell+.5)*clamp(e/cell,.25,1.);if(c>0.){float v=rail>.5?.15:.075;R=mix(R,v*(rail>.5?vec3(1,.85,.72):vec3(1,1,1.05)),pm>0.?c:1.);pm=max(pm,c);cc*=1.-c;}if(w1.x<e/2.+9.)cc=0.;}if(pm>0.)pc=R;}
float verge=HASWAY&&w1.z>0.?w1.x-(cell<5.?roadWidth(w1.z):w1.z)/2.:1e9;if(verge<9.)cc=0.;
o0=vec4(h,level==DRY?1000.:wet?min(h-level,.25):h-level,paint,pm);o1=vec4(cc,sat(dry+pn*.15),s,verge<2.4+cell*.5?0.:crop);o2=vec4(form?sqrt(ot.t):vec3(1),steep);o3=vec4(pc,urb);}`;
/** 6. roads take their own height, eased into the ground beside them */
export const ROADS_FS = BASE + `uniform sampler2DArray uP,uG;out vec4 o;float roadWidth(float w){return w>13.?11.5:min(w,7.6);}
float H(ivec2 q){return texelFetch(uP,ivec3(q+ivec2(left,0),0),0).x;}
void main(){start();ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(left,0);vec4 a=texelFetch(uP,ivec3(at+ivec2(left,0),0),0);o=vec4(a.xy,0,0);if(!HASWAY)return;vec4 w=texelFetch(uG,ivec3(at,slot*4+1),0),q=texelFetch(uG,ivec3(at,slot*4+2),0);if(!(w.z>0.)||a.y<.5)return;float e=roadWidth(w.z)/2.+1.6,d=w.x,g=w.w;if(d>e+(g>0.?165.:40.))return;
if(g<1.&&(q.x<-24.||q.y<-24.||q.x>float(GB)+23.||q.y>float(GB)+23.))return;float t=q.z;if(g<1.){vec2 i=clamp(floor(q.xy),0.,float(GB)-2.),f=q.xy-i;ivec2 k=ivec2(i);t=mix(mix(mix(H(k),H(k+ivec2(1,0)),f.x),mix(H(k+ivec2(0,1)),H(k+1),f.x),f.y),q.z,g);}
float dh=a.x-t,k=sm(e,e+3.+min(g>0.?158.:36.,abs(dh)*2.2),d),h=mix(t,a.x,k);if(a.y<1000.&&a.y+h-a.x<.3)return;if(a.y<1000.)o.y+=h-a.x;o.x=h;}`;
/** 7. the 65 x 65 corners the mesh stands on, counted from the middle of the piece; above them, for the processor, lowest and highest ground and lowest water, 8 x 8 blocks */
export const MESH_FS = BASE + `uniform sampler2D uH;out vec4 o;
void main(){start();ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(left,0);if(at.y==65){if(at.x>63){o=vec4(0);return;}ivec2 b=ivec2(at.x&7,at.x>>3)*16+1;vec3 m=vec3(1e9,-1e9,1e9);for(int j=0;j<17;j++)for(int i=0;i<17;i++){vec2 q=texelFetch(uH,b+ivec2(i+slot*GB,j),0).xy;m=vec3(min(m.x,q.x),max(m.y,q.x),min(m.z,q.y));}o=vec4(m,0);return;}
Pt p=point(vec2(at*2-64));vec2 q=texelFetch(uH,at*2+1+ivec2(slot*GB,0),0).xy;float s=1.-ECC*p.n.z*p.n.z,sc=1.-ECC*mid.z*mid.z,rs=sqrt(s),rc=sqrt(sc),N=EARTH/rs,dN=EARTH*(ECC*p.d.z/EARTH*(p.n.z+mid.z))/(rs*rc*(rs+rc)),dh=q.x-mid.w;
o=vec4(p.d.xy*((N+q.x)/EARTH)+mid.xy*(dN+dh),p.d.z*((FLAT*N+q.x)/EARTH)+mid.z*(FLAT*dN+dh),q.y);}`;
/** 8. the textures: normal, hollows and fields | plants, dryness, sand, town | colour of the ground and what is painted on it. Bytes are cut, not rounded, as a Uint8Array does */
export const SKIN_FS = BASE + `uniform sampler2D uH;uniform sampler2DArray uP;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;
vec4 cut(vec4 v){return floor(clamp(v,0.,255.)+1e-3)/255.;}
void main(){start();ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(left,0);Pt p=point(vec2(at-64));ivec2 q=at+1+ivec2(slot*GB,0);
#define H(i,j) texelFetch(uH,q+ivec2(i,j),0).x
float h=H(0,0),hr=H(1,0),hl=H(-1,0),hu=H(0,1),hd=H(0,-1);vec2 c=vec2(at-64);vec3 du=(off(c+vec2(1,0))-off(c-vec2(1,0)))*EARTH,dv=(off(c+vec2(0,1))-off(c-vec2(0,1)))*EARTH;float a=hr-hl,e=hu-hd,uu=dot(du,du),vv=dot(dv,dv),uv=dot(du,dv),det=uu*vv-uv*uv;
vec3 n=normalize(p.n-du*((a*vv-e*uv)/det)-dv*((e*uu-a*uv)/det));float s=1./(abs(n.x)+abs(n.y)+abs(n.z));vec2 o=n.xy*s;if(n.z<0.)o=(1.-abs(o.yx))*vec2(o.x<0.?-1.:1.,o.y<0.?-1.:1.);
float lap=((hr-h)+(hl-h)+(hu-h)+(hd-h))/cell,slope=dot(n-p.n,n-p.n)*.5;vec4 a0=texelFetch(uP,ivec3(q,0),0),a1=texelFetch(uP,ivec3(q,1),0),a2=texelFetch(uP,ivec3(q,2),0),a3=texelFetch(uP,ivec3(q,3),0);float g=a2.w;
o0=cut(vec4(o*127.5+128.,128.+lap*110.,a1.w*sm(g*1.25,g*.6,slope)*255.));o1=cut(vec4(a1.x*sm(.42,.24,slope),a1.yz,a3.w)*255.);
vec4 t=vec4(0);vec4 ci=T(T_COLOR);if(ci.z>.5){ivec2 r;vec2 f;tileOf(p,r,f);vec2 v=clamp(f*450.+.5,0.,450.99),i=floor(v);f=v-i;ivec2 k=ivec2(ci.xy)+r*452+ivec2(i);t.xyz=mix(mix(by(k),by(k+ivec2(1,0)),f.x),mix(by(k+ivec2(0,1)),by(k+1),f.x),f.y).xyz*a2.xyz;t.w=max(85.+85.*a0.w,85.+170.*a0.z);}
if(any(greaterThan(a3.xyz,vec3(0))))t.xyz=pow(a3.xyz,vec3(1./2.2))*255.;o2=cut(t);}`;
/** 9. the colour once more at twice the grid */
export const COLOR_FS = `uniform sampler2D uC;flat in int slot;flat in int left;out vec4 o;void main(){ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(left,0),a=(at>>1)+ivec2(slot*129,0),b=at&1;
#define C(x) floor(texelFetch(uC,x,0)*255.+.5)
o=floor((C(a)+C(a+ivec2(b.x,0))+C(a+ivec2(0,b.y))+C(a+b))*.25)/255.;}`;
