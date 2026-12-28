// Global weather map and clouds. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { AIR } from './air.js';
// weather map, two layers. A: cover, top/16 km, rain, high ice cloud. B: base/8 km, layered, streets, morning fog.
export const WEATHER_FS = COMMON + `
in vec2 vUV;out uvec4 oo;uniform float uDay;uniform vec3 uWind;uniform vec4 uCyc[18];uniform vec4 uCyc2[18];uniform float uTwist;uniform float uCycTop;uniform int uNone;/* 0: a loop to n+uNone is not written out n times by the compiler. Written out, this shader took it many seconds, and the picture stood still for as long */uniform sampler2D uDry;uniform sampler2D uLocA;uniform sampler2D uLocB;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int n){float a=.5,s=0.,t=0.;for(int i=0;i<n+uNone;i++){s+=a*vn(p);t+=a;p=p.yzx*2.07+7.3;a*=.55;}return s/t;}
vec3 rot(vec3 d,float a){float c=cos(a),s=sin(a);return vec3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);}
vec3 rotAx(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
vec2 field(vec3 d,float seed){ // x cover, y streaks. Zonally stretched and warped twice, with thin ridges: weather lies in bands and filaments, not in round blobs
 vec3 q=d*vec3(2.6,2.6,4.2)+seed*3.7;vec3 w=vec3(fbm(q+vec3(0,3,1),4),fbm(q+vec3(5,1,2),4),fbm(q+vec3(2,7,4),4))-.5;
 vec3 r=d*vec3(4.2,4.2,9.5)+w*3.4+seed*11.;float a=fbm(r,5);vec3 w2=vec3(a,fbm(r*2.3+4.,3),w.x+.5)-.5;float b=fbm(r*3.+w*4.5+w2*4.,6),k=1.-abs(fbm(r*1.7+w2*5.+11.,5)-.5)*2.;
 float x=a*.46+b*.32+k*k*k*.22; /* brought back to the spread coverOf() was fitted to */ return vec2((x-.524)*.946+.497,fbm(d*vec3(3.5,3.5,17.)+w*4.5+w2*2.+seed*5.,5));}
void main(){
 float lon=(vUV.x-.5)*2.*PI,colat=vUV.y*PI,lat=90.-degrees(colat);vec3 d=vec3(sin(colat)*cos(lon),sin(colat)*sin(lon),cos(colat));
 float al=abs(lat),u=mix(uWind.x,uWind.y,smoothstep(22.,42.,al));u=mix(u,uWind.z,smoothstep(62.,74.,al)); // m/s, eastward
 vec4 A=texture(uLocA,vUV),B=texture(uLocB,vUV);float cover=A.x*2.-1.,lay=A.y,base=A.z*8.,top=A.w*16.;
 vec3 e=d;float storm=0.,arms=0.,dry=0.;
 for(int i=0;i<18+uNone;i++){vec4 c=uCyc[i];float x=acos(clamp(dot(d,c.xyz),-1.,1.))/c.w;if(x<1.5){float s=uCyc2[i].x,k=max(0.,1.-x*x*.6);k*=k;e=rotAx(e,c.xyz,-uCyc2[i].y*uTwist*1.5*k*s*smoothstep(1.5,.8,x));
   vec3 t=normalize(cross(vec3(0,0,1),c.xyz)),b=cross(c.xyz,t);float an=atan(dot(d,b),dot(d,t))*uCyc2[i].y,wob=fbm(d*23.+float(i),3)-.5,sp=an+log(x+.06)*2.6+uCyc2[i].z+wob*1.3;
   float cs=.5+.5*cos(sp),env=smoothstep(1.5,.7,x)*smoothstep(.03,.2,x);float arm=(pow(cs,6.)+pow(.5+.5*cos(sp*2.+an+2.1),5.)*.45*smoothstep(.8,.3,x))*env;arms=max(arms,arm*s);/* the cold front: one long tail sweeping toward the equator */ arms=max(arms,pow(.5+.5*cos(an+log(x+.06)*1.15+uCyc2[i].z+wob),22.)*smoothstep(1.5,1.,x)*smoothstep(.15,.4,x)*s*.9);dry=max(dry,pow(.5+.5*cos(sp+1.25),4.)*smoothstep(1.2,.5,x)*smoothstep(.08,.2,x)*s);
   storm=max(storm,s*smoothstep(.26,.02,x+wob*.25)*.85);}}
 float per=5.,ph=uDay/per,ang=u*86400.*per/(6.371e6*max(.28,cos(radians(lat))));
 float f0=fract(ph),f1=fract(ph+.5),k0=floor(ph),k1=floor(ph+.5);vec2 a=field(rot(e,-ang*(f0-.5)),mod(k0,97.)),b=field(rot(e,-ang*(f1-.5)),mod(k1,97.)+41.);
 float w=abs(f0*2.-1.);vec2 f=mix(a,b,w);f.x=(f.x-.5)/sqrt(w*w+(1.-w)*(1.-w))+.5; // keep contrast while cross-fading
 vec2 dr=texture(uDry,vUV).rg;float heat=smoothstep(-.25,.55,dot(d,rot(uSun,.45)));cover+=dr.g*(1.-lay)*mix(-.20,.10,heat); // land grows its heaps in the afternoon and loses them at night
 float sy=sat(max(arms,storm));dry*=1.-.65*smoothstep(.75,.95,lay); /* the decks off western coasts are not cleared by passing fronts */ cover=mix(cover,max(cover,.1),sy)+arms*.62+storm*.45-dry*.40;lay=mix(lay,.75,sat(sy*1.3));lay=mix(lay,.1,dry*.7);top=mix(top,max(top,uCycTop),sat(sy*1.4-.15));
 float g=(f.x-.5)*2.3+.42+cover*.95;float cov=mix(smoothstep(.12,1.05,g),smoothstep(.30,.62,g),lay);
 top=base+(top-base)*mix(.55,1.1,sat(f.x*1.7-.35));
 float cir=smoothstep(.40,.82,f.y+(B.x*2.-1.)*.45+arms*.26)*.8;
 float rain=smoothstep(.62,.95,cov)*smoothstep(3.,8.,top-base)*smoothstep(.55,.95,g*.8);
 uvec4 o=uvec4(clamp(vec4(cov,top/16.,rain,cir),0.,1.)*255.+.5),o2=uvec4(clamp(vec4(base/8.,lay,B.y,B.z),0.,1.)*255.+.5);oo=uvec4(o.x|(o.y<<8)|(o.z<<16)|(o.w<<24),o2.x|(o2.y<<8)|(o2.z<<16)|(o2.w<<24),0u,0u);}`;
// the two layers out of one packed picture: long shaders have one output only, see terrain.js
export const SPLIT_FS = `layout(location=0)out vec4 o;layout(location=1)out vec4 o2;uniform highp usampler2D uRaw;vec4 un(uint u){return vec4(u&255u,(u>>8)&255u,(u>>16)&255u,u>>24)/255.;}void main(){uvec4 u=texelFetch(uRaw,ivec2(gl_FragCoord.xy),0);o=un(u.x);o2=un(u.y);}`;
// density of cloud at a point: shared by the picture of the clouds and by their shadows on the ground
export const CLOUDFN = `
uniform sampler2D uWeather;uniform sampler2D uWeather2;uniform sampler3D uN3;uniform vec4 uLayer;uniform float uDay;vec4 gW,gV;float gFoot;
vec4 wtex(sampler2D s,vec2 g){vec2 n=vec2(textureSize(s,0)),x=g*n-.5,f=fract(x);return textureLod(s,(floor(x)+f*f*(3.-2.*f)+.5)/n,0.);}
void wx(vec3 dir){vec2 g=geoUV(dir);gW=wtex(uWeather,g);gV=wtex(uWeather2,g);}
float n3r(vec3 m,float per){return textureLod(uN3,m/per,max(0.,log2(gFoot*64./per))).r;}
vec3 drift(vec3 p){return p+vec3(uDay*160.,uDay*70.,0.);}
// h: km above sea level. Threshold rises with height, so heaps get a flat base and a domed top; sheets stay full.
float cloudAt(vec3 p,float h,float det,out float x){float base=gV.x*8.,th=max(gW.y*16.-base,.2);x=(h-base)/th;if(x<0.||x>1.||gW.x<.015)return 0.;
 vec3 m=drift(p);float a=n3r(m,8.3),b=n3r(m,53.),t=smoothstep(2.5,8.,th),lay=gV.y;float n=mix(mix(a*.68+b*.32,b*.62+a*.38,t),b*.52+a*.34+.06,lay);
 float st=gV.z*smoothstep(4.,1.2,gFoot);if(st>.02)n+=st*.13*sin(asin(clamp(p.z/length(p),-1.,1.))*6371.*.97+b*5.);
 float soft=mix(.035,.42,smoothstep(.15,7.,gFoot)),anv=smoothstep(6.,11.,th),rise=mix(.30,.36,lay)*pow(x,1.5)*(1.-.45*anv*smoothstep(.7,.9,x))-t*.16*smoothstep(.74,.95,x)-anv*.20*smoothstep(.76,.86,x);float thr=mix(.86,mix(.40,.29,lay),pow(gW.x,.8))+rise-soft*.35;
 if(lay>.3&&gFoot<1.){float c=textureLod(uN3,m/11.,max(0.,log2(gFoot*64./11.))).g;n+=(c-.5)*.22*smoothstep(.3,.9,lay)*smoothstep(1.,.2,gFoot)*smoothstep(.15,.7,x);} /* a deck is a floor of small cells, lumpy on top */
 if(n<=thr-.06)return 0.;
 if(det>0.){float e=textureLod(uN3,m/2.7,max(0.,log2(gFoot*64./2.7))).g,e2=textureLod(uN3,m.yzx/.62,max(0.,log2(gFoot*64./.62))).g;if(gFoot<.09){float k=smoothstep(.09,.02,gFoot);e2=mix(e2,e2*.62+textureLod(uN3,m.zxy/.147,max(0.,log2(gFoot*64./.147))).g*.38,k);}n-=(1.-mix(e,e2,.42))*.42*det*mix(1.,.55,lay)*mix(.55,1.,x)*(1.-smoothstep(.26,.52,n-thr));}
 float d=smoothstep(thr,thr+soft,n)*smoothstep(0.,.05,x)*smoothstep(1.,.93,x);
 return d;}`;
export const CLOUD_FS = COMMON + AIR + CLOUDFN + `
in vec2 vUV;out uvec4 oo;uniform sampler2D uDepth;uniform mat4 uInv;uniform vec3 uCK;uniform float uSteps;uniform float uFrame;uniform vec3 uViewZ;uniform vec2 uSlab;uniform float uFar;uniform vec3 uMoonC;uniform float uRainOn;uniform vec2 uSee; // map views: nothing may hide what the camera looks at. Distance to it (km), strength
float see(float t){return 1.-uSee.y*(1.-smoothstep(uSee.x*.9,uSee.x*2.2,t));}
vec3 lightOf(vec3 sl,float od,float cs){ // three orders of scattering, each softer and less directional than the last
 vec3 S=vec3(0);float a=1.,b=1.,g=1.;for(int i=0;i<3;i++){float ph=mix(phaseM(cs,-.22*g),phaseM(cs,.80*g),.62);S+=b*exp(-od*a)*(ph+(i==2?.055:.01));a*=.30;b*=.62;g*=.45;}return sl*(S*9.+1.*exp(-od*.10));} // the last term: light that has bounced so often that it comes from everywhere. A thick cloud sends back over 80 % of the sun, as snow does
// seen from orbit a cloud field is a relief map: shade its slope and let high parts shade low ones
// The pattern is carried round in eddies and drawn out along the wind; layered decks break into closed and open cells, heaps over cold water line up in streets.
vec2 relief(vec3 q,float foot,float fine){wx(q);gFoot=foot;vec3 m=drift(q*RE);
 vec3 w=vec3(n3r(m.zxy,2900.),n3r(m.yzx+700.,2900.),n3r(m+1900.,2900.))-.5;vec3 v=vec3(n3r(m.yxz,610.),n3r(m.xzy+210.,610.),n3r(m.zyx+400.,610.))-.5;m+=w*900.+v*210.; /* two sizes of eddy */
 vec3 st=m*vec3(1.,1.,2.6);float a=n3r(st.zxy,1900.),b=n3r(st,520.),c=mix(n3r(st.yzx,140.),.5,smoothstep(14.,60.,foot)*.7),e=mix(n3r(st,37.),.5,smoothstep(4.,14.,foot)), /* detail finer than a pixel is its own average, or it turns to square grain */ h=n3r(m.yxz*vec3(1.,1.,7.),900.); /* h: long thin fibres */
 float lay=max(gV.y,smoothstep(.45,1.,gW.x)*.6);float solid=smoothstep(.55,1.,gW.x),n=a*.22+b*.30+mix(c*.20+e*.14+.0,c*.27+e*.06+.008,solid)+h*.14;
 float open=smoothstep(.42,.60,n3r(m.zyx,1500.)),cell=textureLod(uN3,m/230.,max(0.,log2(foot*64./230.))).g,cf=smoothstep(9.,3.,foot)*lay;cell=mix(cell,1.-cell,open);n+=(cell-.48)*.30*cf;
 if(gV.z>.05){float l=sin(asin(clamp(q.z,-1.,1.))*RE*.30+v.x*40.+w.y*25.);n+=l*.07*gV.z*smoothstep(9.,3.,foot);}
 float cv=gW.x,thr=mix(.86,mix(.45,.35,lay),cv),x=n+(n-.5)*.9,d=smoothstep(thr-.05,thr+mix(.46,.30,lay),x);d=max(d,.30*smoothstep(thr-.30,thr+.14,x)*smoothstep(.1,.5,cv)); /* a thin veil joins the lumps into one mass */
 float base=gV.x*8.,th=gW.y*16.-base;return vec2(d*(.35+.65*d)*mix(mix(5.,14.,lay),44.,smoothstep(2.,10.,th)),base+th*d);}
vec4 sheet(vec3 d,float t,out float tt){tt=1e9;vec2 a=ray2(uCK,d,RE+3.);if(a.x<=0.||a.x>1e8)return vec4(0,0,0,1);vec3 p=uCK+d*a.x,q=normalize(p);float foot=max(1.,a.x*uPix*1.1/max(.25,-dot(d,q)*.8+.2));vec2 r=relief(q,foot,1.);tt=a.x;float mu=dot(q,uSun);if(r.x<.02)return vec4(0,0,0,1);
 vec3 E=normalize(cross(vec3(0,0,1),q)),N=cross(q,E);float s=max(foot*1.2,5.);float hx=relief(normalize(q+E*s/RE),foot,0.).y,hy=relief(normalize(q+N*s/RE),foot,0.).y;vec2 g=clamp(vec2(hx-r.y,hy-r.y)/s,-1.2,1.2)*mix(1.5,.9,smoothstep(8.,30.,foot));vec3 n=normalize(q-E*g.x-N*g.y);
 float sh=1.;if(mu>-.05){vec3 T=uSun-q*mu;float el=max(mu,.03)/max(length(T),.05);T=normalize(T);for(int i=0;i<2;i++){float l=(i==0?1.6:4.5)*s;float h=relief(normalize(q+T*l/RE),foot,0.).y;sh*=1.-.6*smoothstep(0.,2.2,h-r.y-l*el);}}
 float refl=r.x*.16/(1.5+r.x*.16),al=1.-exp(-r.x*.26*(1.+.6*(1.-abs(dot(d,q)))));vec3 sl=sunLight(RE+r.y,mu),am=skyAmbient(mu);float nl=sat(dot(n,uSun)*.88+.12*smoothstep(-.05,.2,mu));
 vec3 C=(sl*(nl*sh*2.5+.12*sat(mu))+am*.9)*(.30+.90*refl)+uMoonC*max(dot(n,uMoon),0.)*smoothstep(.02,-.12,mu)*1.9*(.4+refl);return vec4(C*al,1.-al);}
void main(){vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(textureLod(uDepth,vUV,0.).r),tg=z>5e8?1e9:z*.001/max(.05,dot(d,uViewZ));
 float r0=length(uCK);if(r0>RE+90.)tg=1e9;float cs=dot(d,uSun),rn=fract(ign(gl_FragCoord.xy)+mod(uFrame,32.)*.61803);vec3 C=vec3(0);float T=1.,tc=0.,ts=0.;vec2 a=ray2(uCK,d,RE+uSlab.x),b=ray2(uCK,d,RE+uSlab.y);
 if(uFar<1.&&b.y>0.&&b.x<1e8){float t0,t1;if(r0>RE+uSlab.y){t0=b.x;t1=a.x<1e8?a.x:b.y;}else if(r0<RE+uSlab.x){t0=a.y;t1=b.y;}else{t0=0.;t1=a.x>0.&&a.x<1e8?a.x:b.y;}
  t0=max(t0,0.);t1=min(min(t1,tg),t0+420.);
  // tighten to the clouds that are really along this ray, so few steps land inside them
  if(t1>t0){float lo=99.,hi=0.,k=clamp(log((t1+2.)/(t0+2.)),.02,5.),ek=exp(k)-1.;for(int i=0;i<5;i++){vec3 p=uCK+d*(t0+(t1-t0)*(exp(k*float(i)*.25)-1.)/ek);wx(normalize(p));if(gW.x>.015){float bs=gV.x*8.;lo=min(lo,bs);hi=max(hi,gW.y*16.);}}if(hi<=lo)t1=t0;else{lo-=.03;hi+=.05;vec2 A=ray2(uCK,d,RE+lo),B=ray2(uCK,d,RE+hi);float s0,s1;if(r0>RE+hi){s0=B.x;s1=A.x<1e8?A.x:B.y;if(B.x>1e8)s1=-1.;}else if(r0<RE+lo){s0=A.y;s1=B.y;}else{s0=0.;s1=A.x>0.&&A.x<1e8?A.x:B.y;}t0=max(t0,s0);t1=min(t1,s1);}}
  if(t1>t0&&!(t0>9000.&&r0<RE+80.)){float ln=t1-t0,k=clamp(log((t1+2.)/(t0+2.)),.02,5.),ek=exp(k)-1.,pt=t0,x;vec3 um=normalize(uCK+d*(t0+ln*.3));float mu=dot(um,uSun);vec3 sl=sunLight(RE+(uSlab.x+min(uSlab.y,6.))*.5,mu),am=skyAmbient(mu)+uMoonC*max(dot(um,uMoon),0.)*smoothstep(.02,-.12,mu)*.7;
   for(float i=0.;i<uSteps;i++){float t2=t0+ln*(exp(k*(i+1.)/uSteps)-1.)/ek,dt=t2-pt,t=pt+dt*rn;pt=t2;vec3 p=uCK+d*t;float r=length(p),h=r-RE;gFoot=max(t*uPix*1.4,min(dt*.06,1.6));wx(p/r);float dn=cloudAt(p,h,smoothstep(110.,20.,t),x)*see(t);
    if(dn>.004){float th=max(gW.y*16.-gV.x*8.,.3),s=min(th*.16,.5),od=0.,y;vec3 q=p+uSun*s;od+=cloudAt(q,length(q)-RE,0.,y)*s*1.6;q=p+uSun*s*3.2;od+=cloudAt(q,length(q)-RE,0.,y)*s*3.2;q=p+uSun*s*8.;od+=cloudAt(q,length(q)-RE,0.,y)*s*5.;od*=uLayer.x*.8;/* the billows themselves: a side turned to the sun is bright, the crease behind a bulge is in shade */ float face=1.;if(t<60.){q=p+uSun*.09;face=mix(.68,1.35,sat(.5+(dn-cloudAt(q,length(q)-RE,1.,y))*1.5));face=mix(face,1.,smoothstep(25.,60.,t));}
     float ext=dn*uLayer.x*dt,st=1.-exp(-ext);float low=smoothstep(0.,.55,x),thick=smoothstep(.25,1.6,th*gW.x);vec3 S=lightOf(sl,od+dn*.35,cs)*face*mix(1.,mix(.66,1.,low),thick)+sl*.30*mix(.35,1.,x)*face*sat(mu*3.) /* however deep, a sunlit cloud is never slate: light finds its way round */+(am*mix(1.05,2.5,smoothstep(0.,.9,x))+sl*max(mu,0.)*.09*(1.-x))*mix(1.,.76,smoothstep(.8,6.,th)); /* a thick cloud keeps the sun from its own underside */ /* sky from above, sunlit ground from below */C+=T*st*S;ts+=T*st*t;tc+=T*st;T*=1.-st;if(T<.015){T=0.;break;}}}}
  if(uRainOn>.5&&uSee.y<.5&&T>.02&&r0<RE+uSlab.x+2.){float e=min(min(a.y>0.?a.y:1e9,tg),70.);float od=0.,tm=0.;for(int i=0;i<4;i++){float t=e*(float(i)+rn)/4.;vec3 p=uCK+d*t;wx(normalize(p));gFoot=.5;float h=length(p)-RE;if(h<gV.x*8.+.1&&h>-.5){float s=textureLod(uN3,vec3(drift(p).xy/9.,p.z/9.),1.).r;od+=gW.z*smoothstep(.35,.75,s)*uLayer.z*e/4.;tm+=t*.25;}}
   float k=1.-exp(-od);vec3 up=normalize(uCK);float mu=dot(up,uSun);vec3 rc=skyAmbient(mu)*1.7+sunLight(RE+1.,mu)*max(mu,0.)*.20;C=C*(1.-k)+rc*k;ts=ts*(1.-k)+tm*k;tc=tc*(1.-k)+k;T*=1.-k;}}
 // high ice cloud, one thin sheet of fibres
 {vec2 c=ray2(uCK,d,RE+uLayer.y);bool over=r0>RE+uLayer.y;float tt=over?c.x:c.y;if(tt>0.&&tt<1e8&&tt<tg&&uFar<1.){vec3 p=uCK+d*tt;vec3 q=normalize(p);float mu=dot(q,uSun);vec4 w=wtex(uWeather,geoUV(q));vec3 m=p+vec3(uDay*300.,0,0);gFoot=tt*uPix*2.;m+=(vec3(n3r(m.zxy,700.),n3r(m.yzx+90.,700.),n3r(m+340.,700.))-.5)*400.+(vec3(n3r(m.yxz,130.),n3r(m.xzy+50.,130.),n3r(m.zyx+70.,130.))-.5)*28.;/* fibres drawn out along the high westerlies, their ends curled */ float s=n3r(m*vec3(1.,1.,2.2),210.),s1=n3r(m*vec3(1.,1.,3.)+s*40.,64.),s2=n3r(m.yxz*vec3(1.,1.,3.5)+s1*12.,19.),patchy=smoothstep(.36,.66,n3r(m.zxy,380.));float k=w.a*smoothstep(.42,.86,s*.40+s1*.36+s2*.30)*patchy*.75/max(.24,abs(dot(d,q))+.12);k=sat(k)*.72*see(tt);float qk=over?1.:T;vec3 ic=lightOf(sunLight(RE+uLayer.y,mu),.25,cs)*.55+skyAmbient(mu)*.8;C=C*(over?1.-k:1.)+qk*k*ic;T*=1.-k;ts+=k*tt*qk;tc+=k*qk;}}
 if(uFar>0.){float tt;vec4 s=sheet(d,0.,tt);vec2 c=ray2(uCK,d,RE+uLayer.y);if(c.x>0.&&c.x<1e8){vec3 q=normalize(uCK+d*c.x);float mu=dot(q,uSun);vec4 w=wtex(uWeather,geoUV(q));gFoot=c.x*uPix*1.5;vec3 m=q*RE;m+=(vec3(n3r(m.zxy,2100.),n3r(m.yzx+90.,2100.),n3r(m+340.,2100.))-.5)*800.;float fi=n3r(m*vec3(1.,1.,3.4),1100.)*.55+n3r(m.yxz*vec3(1.,1.,5.),330.)*.45,k=w.a*smoothstep(.36,.80,fi)*.72;s=vec4(s.rgb*(1.-k)+(sunLight(RE+uLayer.y,mu)*sat(mu*1.2+.1)*1.25+skyAmbient(mu))*k,s.a*(1.-k));}
  C=mix(C,s.rgb,uFar);T=mix(T,s.a,uFar);if(tt<1e8){ts=mix(ts,tt*(1.-s.a),uFar);tc=mix(tc,1.-s.a,uFar);}}
 oo=uvec4(packHalf2x16(C.rg),packHalf2x16(vec2(C.b,T)),floatBitsToUint(tc>.0005?ts/tc:65000.),0u);}`;
// keep last frames' clouds: each frame marches at a different offset, the average is smooth
export const CLOUDACC_FS = COMMON + `
in vec2 vUV;layout(location=0)out vec4 o;layout(location=1)out vec4 o2;uniform highp usampler2D uRaw;uniform sampler2D uHist;uniform sampler2D uHistT;vec4 un(uvec4 u){return vec4(unpackHalf2x16(u.x),unpackHalf2x16(u.y));}
uniform mat4 uInv;uniform mat4 uPrev;uniform vec3 uMove;uniform float uKeep;uniform vec2 uJit;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),n=textureSize(uRaw,0)-1;vec4 c=un(texelFetch(uRaw,p,0)),m=vec4(0),m2=m;float t;float ta=0.,tw=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 q=clamp(p+ivec2(i,j),ivec2(0),n);uvec4 X=texelFetch(uRaw,q,0);vec4 x=un(X);x.rgb=x.rgb/(1.+x.rgb);m+=x;m2+=x*x;float tt=uintBitsToFloat(X.z);if(tt<6e4){ta+=tt*(1.001-x.a);tw+=1.001-x.a;}}m/=9.;m2=sqrt(max(m2/9.-m*m,0.));t=tw>0.?ta/tw:65000.;
 vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);vec4 h=uPrev*vec4(d*(t<6e4?t*1000.:1e8)+uMove,1.);vec2 u=(h.xy/h.w+uJit)*.5+.5;float k=1.;c.rgb=c.rgb/(1.+c.rgb);vec4 r=c;
 if(uKeep>.5&&h.w>0.&&all(greaterThan(u,vec2(0)))&&all(lessThan(u,vec2(1)))){vec4 H=texture(uHist,u);H.rgb=H.rgb/(1.+H.rgb);float N=texture(uHistT,u).g;vec4 lo=m-m2*1.5-.012,hi=m+m2*1.5+.012,K=clamp(H,lo,hi);float off=sat(length(K-H)*4.);N=min(N*(1.-off*.7)+1.,uKeep);k=1./N;r=mix(K,c,k);o2.g=N;}else o2.g=1.;
 r.rgb=r.rgb/max(1.-r.rgb,.004);o=max(r,0.);o2.r=t;o2.ba=vec2(0);}`;
// half resolution: how much sky each point sees (x) and the shadow of single clouds on the ground (y)
export const SHADE_FS = COMMON + CLOUDFN + `
in vec2 vUV;layout(location=0) out vec4 o;layout(location=1) out vec4 oB;uniform sampler2D uDepth;uniform sampler2D uColor;uniform mat4 uInv;uniform vec3 uViewZ;uniform vec3 uCK;uniform float uFrame;uniform vec2 uRes;uniform float uCloudK;uniform float uCloudOn;uniform float uAO;uniform float uExpo;
float zAt(vec2 u){return unlogz(textureLod(uDepth,u,0.).r);} vec3 ray(vec2 u){return (uInv*vec4(u*2.-1.,-1.,1.)).xyz;}
void main(){float z=zAt(vUV);oB=vec4(0);o=vec4(1.,1.,min(z,6e4),1.);if(z>5e8)return;vec3 rv=ray(vUV),P=rv*z;vec2 px=1./uRes;
 if(uAO>.5&&z<3e4){vec2 e=px*1.5;vec3 xr=ray(vUV+vec2(e.x,0))*zAt(vUV+vec2(e.x,0))-P,xl=P-ray(vUV-vec2(e.x,0))*zAt(vUV-vec2(e.x,0)),yu=ray(vUV+vec2(0,e.y))*zAt(vUV+vec2(0,e.y))-P,yd=P-ray(vUV-vec2(0,e.y))*zAt(vUV-vec2(0,e.y));vec3 dx=dot(xr,xr)<dot(xl,xl)?xr:xl,dy=dot(yu,yu)<dot(yd,yd)?yu:yd,n=normalize(cross(dx,dy));if(dot(n,rv)>0.)n=-n;
  float R=clamp(z*.05,.35,60.),rp=min(R/(z*uPix)*px.y,.12),a0=ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588)*6.2832,oc=0.;for(int i=0;i<8;i++){float l=(float(i)+.5)/8.,a=a0+float(i)*2.39996;vec2 u=vUV+vec2(cos(a)*px.x/px.y,sin(a))*l*rp;vec3 q=ray(u)*zAt(u)-P;float dd=dot(q,q);oc+=max(0.,dot(q,n)/sqrt(dd+1e-6)-.12)*sat(1.5-dd/(R*R)*1.0);}
  o.x=mix(pow(sat(1.-oc/8.*2.0),1.25),1.,smoothstep(1.2e4,3e4,z));
  // light that comes back from what stands around: a wall in the sun lights the shaded one across the street and the ground before it, in its own colour
  if(z<1500.){float Q=clamp(z*.35,1.5,45.),qp=min(Q/(z*uPix)*px.y,.3);vec3 B=vec3(0);for(int i=0;i<10;i++){float l=(float(i)+.5)/10.,a=a0*1.7+float(i)*2.39996;vec2 u=vUV+vec2(cos(a)*px.x/px.y,sin(a))*l*l*qp;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;float zq=zAt(u);if(zq>5e8)continue;vec3 q=ray(u)*zq-P;float dd=dot(q,q),w=max(0.,dot(q,n)/sqrt(dd+1e-4)-.08)*sat(1.6-dd/(Q*Q));if(w>0.)B+=min(textureLod(uColor,u,0.).rgb,vec3(6./max(uExpo,1e-4)))*w;}oB.rgb=B*.2*smoothstep(1500.,700.,z);}}
 if(uCloudOn>.5&&uCloudK>0.){vec3 p=uCK+P*.001;float r=length(p),mu=dot(p,uSun)/r;if(mu>.03){wx(p/r);vec4 W=gW;float base=gV.x*8.,th=gW.y*16.-base,s=max(0.,(base+min(th*.3,.8)-(r-RE))/max(mu,.08)),x;gFoot=max(z*uPix*.0015,.06);vec3 q=p+uSun*s;float rq=length(q);wx(q/rq);float od=cloudAt(q,rq-RE,.8,x);q+=uSun*min(th*.3,1.2)/max(mu,.2);rq=length(q);od=max(od,cloudAt(q,rq-RE,.8,x)*.9);float coarse=mix(1.,.34,smoothstep(.15,.95,W.x)),f=mix(1.,.24,smoothstep(.02,.6,od));o.y=mix(1.,clamp(f/coarse,.2,1.9),uCloudK*smoothstep(.03,.12,mu)*smoothstep(1.6e5,6e4,z));}}}`;
