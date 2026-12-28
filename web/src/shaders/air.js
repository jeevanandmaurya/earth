// Scattering, haze, sun light, soft shadows, sky. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
export const AIR = `
uniform sampler2D uTrans;uniform vec3 uRay;uniform vec3 uMieS;uniform vec3 uMieE;uniform float uMieG;uniform vec3 uOzone;uniform vec4 uAirH; // haze scatter and loss of this place, its forwardness; heights: rayleigh H, haze H, ozone centre, ozone half width
uniform vec3 uAmbT; // tint of sky light under this place's haze
const float RT=6471.0;
vec2 ray2(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 airDensity(float h){return vec3(exp(-h/uAirH.x),exp(-h/uAirH.y),max(0.,1.-abs(h-uAirH.z)/uAirH.w));}
vec3 extinct(vec3 k){return uRay*k.x+uMieE*k.y+uOzone*k.z;}
vec3 sunLight(float r,float mu){float h=sat((r-RE)/(RT-RE)),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r)));return textureLod(uTrans,vec2(sat((mu-hor)/(1.-hor)),sqrt(h)),0.).rgb*smoothstep(-.012,.004,mu-hor);}
float phaseR(float c){return .0596831*(1.+c*c);} float phaseM(float c,float g){float k=1.-g*g;return .0795775*k*(1.+c*c)*1.5/((2.+g*g)*pow(max(1.+g*g-2.*g*c,1e-4),1.5));}
vec3 skyAmbient(float mu){float d=smoothstep(-.14,.35,mu);return (mix(vec3(.0009,.0013,.0022),vec3(.128,.160,.212),d*d)+vec3(.05,.022,.012)*smoothstep(-.12,.02,mu)*smoothstep(.3,.02,mu))*uAmbT;}
`;
// Light from the sky and from the ground, by direction: PROBE_FS adds up the very sky that is drawn, with today's clouds, and the ground below it, as six numbers a colour.
// (Spherical harmonics up to the second order; the other three are nought, for the sky is the same on both sides of the sun.) uSH: they; uSky0: a rough mean at the same place, used only to carry them to other places, and whether they are there.
export const PROBE = `
uniform vec3 uSH[6];uniform vec4 uSky0;
vec3 probe(vec3 n,vec3 up,float mu,vec3 A){vec3 k=skyAmbient(mu);if(uSky0.a<.5)return k*A.x/PI*(.8+.2*dot(n,up));vec3 h=uSun-mu*up;float hl=length(h),a=dot(n,up),b=hl>.02?dot(n,h)/hl:0.,c=max(0.,1.-a*a-b*b);
 vec3 s=.282095*uSH[0]*A.x+.488603*(uSH[1]*a+uSH[2]*b)*A.y+(.315392*uSH[3]*(3.*a*a-1.)+1.092548*uSH[4]*a*b+.546274*uSH[5]*(b*b-c))*A.z;return max(s,uSH[0]*.03)*k/uSky0.rgb;} // elsewhere on the globe: as much brighter or darker as the mean is there
vec3 skyE(vec3 n,vec3 up,float mu){return probe(n,up,mu,vec3(1.,.6667,.25)*PI);}      // what falls on a surface that looks along n, in units of the sun above the air
vec3 skyR(vec3 d,vec3 up,float mu){return probe(d,up,mu,vec3(1.,.9,.7))*10.;} // what a blurred mirror shows in direction d, as bright as things are drawn
`;
export const TRANS_FS = COMMON + AIR + `in vec2 vUV;out vec4 o;void main(){float r=RE+vUV.y*vUV.y*(RT-RE),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r))),mu=mix(hor,1.,vUV.x);vec3 p=vec3(0,0,r),d=vec3(sqrt(max(0.,1.-mu*mu)),0,mu);float t=ray2(p,d,RT).y/40.;vec3 s=vec3(0);for(int i=0;i<40;i++)s+=extinct(airDensity(max(0.,length(p+d*(float(i)+.5)*t)-RE)))*t;o=vec4(exp(-s),1);}`;
export const SKYFN = `
uniform vec4 uFog;uniform float uFogB;uniform vec3 uMoonC; // morning fog: loss per km, top and softness in km, radius of the low ground around the camera; height of its base
#ifndef FOGN
#define FOGN(p) 0.
#endif
float gFogD=0.;float gHaze=1.;vec3 gDust=vec3(1); // haze here compared with the camera's, set per pixel for far views
vec3 scatter(vec3 o,vec3 d,float t0,float t1,int N,float tc,float ct,out vec3 T){float cs=dot(d,uSun),pr=phaseR(cs),pm=mix(phaseM(cs,uMieG),phaseM(cs,uMieG*.35),.32),pl=phaseR(dot(d,uMoon))+.08;vec3 S=vec3(0);T=vec3(1);float prev=t0,tb=t0;float aloft=mix(1.,.2,smoothstep(0.,.32,dot(d,o)/length(o))); /* dust and haze lie low: blue overhead, pale and warm toward the horizon */int nb=0;gFogD=0.; /* half the steps go to the fog: a layer 100 m deep is easily stepped over */ if(uFog.x>0.){float R=uFog.w+uFog.y+uFog.z*3.;vec2 b=ray2(o,d,R);tb=length(o)<R?b.y:b.x>0.&&b.x<1e8?b.x:t0;tb=clamp(tb,t0,t1);if(tb>t0+1e-5)nb=N/2;}
 for(int i=0;i<N;i++){float x=i<nb?float(i+1)/float(nb):float(i+1-nb)/float(N-nb);float t=i<nb?mix(t0,tb,x*x):mix(tb,t1,x*x);float dt=t-prev,m=prev+dt*.5;prev=t;vec3 p=o+d*m;float r=length(p);vec3 k=airDensity(max(0.,r-RE));k.y*=gHaze*aloft;vec3 e=extinct(k);float mu=dot(p,uSun)/r;vec3 sl=sunLight(r,mu);
  float f=0.,fl=1.;if(uFog.x>0.){float fn=FOGN(p);float y=r-uFog.w;f=uFog.x*max(.2,1.+fn*.9)*smoothstep(uFog.y+uFog.z,uFog.y-uFog.z,y-fn*uFog.y*.45);if(f>0.)fl=clamp(1.+(fn-FOGN(p+uSun*.22))*2.2,.45,1.5)*mix(.62,1.,smoothstep(-.7,.1,(y-uFog.y)/uFog.y-fn*.45)); /* rolls lit from the sun's side, hollows and depths darker */if(uFogB>0.)f*=smoothstep(uFogB-.03,uFogB+.05,y);gFogD+=f*dt*sat((tc-prev+dt)/max(dt,1e-5));} /* its top rolls, and it lies in banks *//* a haze that eats blue is mineral dust: it glows pale and warm */ vec3 sm=uMieS*gDust*k.y*mix(vec3(1),vec3(1.20,1.02,.76),sat((1.-uMieS.z*uMieE.x/max(uMieE.z*uMieS.x,1e-12))*14.));
  vec3 ms=skyAmbient(mu)*.62,mh=mix(ms,dot(ms,vec3(.3,.5,.2))*vec3(1.12,1.02,.88)*mix(vec3(1),uAmbT/uAmbT.g,.7),.6);vec3 s=(uRay*k.x*pr+sm*pm+f*fl*(pm*.35+.10))*sl+(uRay*k.x*.9*ms+(sm*1.25+f*2.4*mix(1.,fl,.5))*mh)*.4;s+=.28*uMoonC*max(dot(p,uMoon)/r+.1,0.)*smoothstep(.02,-.12,mu)*(uRay*k.x+sm+f)*pl;
  e+=f;vec3 a=exp(-e*dt);S+=mix(1.,ct,sat((t-tc)/max(dt,1e-4)))*T*s*(1.-a)/max(e,vec3(1e-7));T*=a;}return S*10.;}`;
export const SKYLUT_FS = COMMON + AIR + SKYFN + `in vec2 vUV;out vec4 o;uniform vec3 uCK;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;void main(){float el=vUV.y*vUV.y,az=vUV.x*PI,c=sqrt(1.-el*el);vec3 d=uCU*el+(uCS*cos(az)+uCR*sin(az))*c,T;o=vec4(scatter(uCK,d,0.,ray2(uCK,d,RT).y,16,1e9,1.,T),1.);}`;
/** the six sums, one a pixel, and in the seventh the mean of the old curve. uSkyG: the sky as seen from the ground here; uGround: colour of the land; uLit: share of it that the sun reaches */
export const PROBE_FS = COMMON + AIR + `out vec4 o;uniform sampler2D uSkyG;uniform sampler2D uWeather;uniform vec3 uGround;uniform float uOpen;uniform float uCloudOn;uniform float uCloudDim;uniform vec3 uHere;uniform float uRim; // uRim: houses hide the sky up to this height (sine) and are seen instead
const vec3 HOUSE=vec3(.40,.35,.29); // mean colour of walls: estimated
void main(){int k=int(gl_FragCoord.x);float mu=dot(uHere,uSun);if(k==6){o=vec4(skyAmbient(mu),1.);return;}
 float c=uCloudOn>.5?textureLod(uWeather,geoUV(uHere),1.).r:0.,cover=smoothstep(.15,.95,c),lost=1.-mix(1.,uCloudDim,cover);vec3 L0=sunLight(RE+.05,mu)*(1.-lost),L=sunLight(RE+.05,mu)*max(mu,0.);
 vec3 S=vec3(0),E=vec3(0),W=vec3(0);const int NE=10,NA=20;for(int t=0;t<2;t++){if(t==1){W=HOUSE/PI*(L0*sqrt(max(0.,1.-mu*mu))*.16+uGround*L*(1.-lost)*.35+E*.55);E=vec3(0);} /* a wall: a quarter of the sides face the sun and part of that is shaded; then the ground and half the sky */
  for(int j=0;j<NE;j++)for(int i=0;i<NA;i++){float a=(float(j)+.5)/float(NE),ph=(float(i)+.5)/float(NA)*PI,r=sqrt(1.-a*a),b=r*cos(ph),d=r*sin(ph); // equal parts of the half sphere of sky
  vec3 sky=textureLod(uSkyG,vec2(ph/PI,sqrt(a)),0.).rgb*.1;sky=mix(sky,vec3(dot(sky,vec3(.3,.59,.11))),.35); /* reckoned in three pure colours the sky comes out bluer than the eye, whose colours are broad, sees it: brought to that of light of 12000 K */ sky=mix(sky,dot(sky,vec3(.3,.5,.2))*vec3(1.),cover*.8)*(1.-.45*cover)+L*lost*.62*3./(7.*PI)*(1.+2.*a); /* an overcast sky is three times as bright above as at its rim (CIE) */
  if(t==1)sky=mix(W,sky,smoothstep(uRim-.12,uRim+.12,a+.12*step(uRim,.01)));float w=2.*PI/float(NE*NA);E+=sky*a*w;if(t==0)continue;float y=k==0?.282095:k==1?.488603*a:k==2?.488603*b:k==3?.315392*(3.*a*a-1.):k==4?1.092548*a*b:.546274*(b*b-d*d);S+=sky*y*w;}}
 if(k==7){o=vec4(L*(1.-lost)+E,1.);return;} // all that falls on level ground: what a camera sets its white by
 vec3 G=uGround*(L*(1.-lost)*uOpen+E)/PI;if(k==0)S+=G*1.772454;if(k==1)S-=G*1.534990;o=vec4(S,1.);}`;
export const LIGHT = AIR + PROBE + `
uniform sampler2D uWeather;uniform highp sampler2DShadow uSh0;uniform highp sampler2DShadow uSh1;uniform highp sampler2DShadow uSh2;uniform mat4 uShM[3];uniform float uShOn;uniform float uCloudOn;uniform float uFrame;uniform float uSoft;
float shTap(int i,vec3 q){return i==0?texture(uSh0,q):i==1?texture(uSh1,q):texture(uSh2,q);}
// The sun is half a degree wide, so a shadow is sharp where it leaves the ground and soft far from what casts it.
// The maps only answer "is this in shadow", so the distance to the caster is found by asking again nearer the sun.
float shadow(vec3 P,vec3 n){if(uShOn<.5)return 1.;float rn=ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588);for(int i=0;i<3;i++){float sc=1./length(vec3(uShM[i][0][0],uShM[i][1][0],uShM[i][2][0]));vec3 q=(uShM[i]*vec4(P+n*sc*.0035,1.)).xyz*.5+.5;vec2 m=abs(q.xy-.5);float ed=max(m.x,m.y);if(ed<.485-.05*rn&&q.z<1.&&q.z>0.){q.z-=.0006;float tx=1./float(textureSize(uSh0,0).x),A=rn*6.2832;vec2 r=vec2(cos(A),sin(A));mat2 R=mat2(r.x,r.y,-r.y,r.x);
  float ws=max(.0047*sc*.35/(2.*sc),tx*1.3)*mix(.7,1.,uSoft),s=0.;s+=shTap(i,q+vec3(R*vec2(.7,.7)*ws,0));s+=shTap(i,q+vec3(R*vec2(-.7,.7)*ws,0));s+=shTap(i,q+vec3(R*vec2(-.7,-.7)*ws,0));s+=shTap(i,q+vec3(R*vec2(.7,-.7)*ws,0));s*=.25;
  if(uSoft>.5&&s<.999&&i<2){float zu=.5*length(vec3(uShM[i][0][2],uShM[i][1][2],uShM[i][2][2])),d=sc*.02;for(int k=0;k<3;k++){float far=d*3.2;if(shTap(i,vec3(q.xy,q.z-far*zu))<.5||shTap(i,vec3(q.xy+R*vec2(ws,0),q.z-far*zu))<.5)d=far;else break;}
   float w=max(.0047*d/(2.*sc)*1.6,tx*.7);s=0.;for(int k=0;k<6;k++){float a=float(k)*2.39996,l=sqrt((float(k)+.5)/6.);s+=shTap(i,q+vec3(R*vec2(cos(a),sin(a))*l*w,0));}s/=6.;}
  return i==2?mix(s,1.,smoothstep(.36,.45,ed)):s;}}return 1.;}
uniform float uFogSun;uniform float uCloudDim;float cloudShadeOf(float c){return mix(1.,uCloudDim,smoothstep(.15,.95,c));}
float cloudShade(vec3 up,float mu){if(uCloudOn<.5)return 1.-uFogSun;vec3 d=normalize(up+uSun*(.0003/max(mu,.12)));return cloudShadeOf(textureLod(uWeather,geoUV(d),0.).r)*(1.-uFogSun);}
`;
