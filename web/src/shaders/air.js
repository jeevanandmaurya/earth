// Scattering, haze, sun light, soft shadows, sky. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
export const AIR = `
uniform sampler2D uTrans;uniform vec3 uRay;uniform vec3 uMieS;uniform vec3 uMieE;uniform float uMieG;uniform vec3 uOzone;uniform vec4 uAirH; // haze scatter and loss of this place, its forwardness; heights: rayleigh H, haze H, ozone centre, ozone half width
uniform vec3 uAmbT; // tint of sky light under this place's haze
const float RT=6471.0;
vec2 ray2(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 airDensity(float h){return vec3(exp(-h/uAirH.x),exp(-h/uAirH.y),max(0.,1.-abs(h-uAirH.z)/uAirH.w));}
vec3 extinct(vec3 k){return uRay*k.x+uMieE*k.y+uOzone*k.z;}
vec3 sunLight(float r,float mu){float h=sat((r-RE)/(RT-RE)),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r)));return texture(uTrans,vec2(sat((mu-hor)/(1.-hor)),sqrt(h))).rgb*smoothstep(-.012,.004,mu-hor);}
float phaseR(float c){return .0596831*(1.+c*c);} float phaseM(float c,float g){float k=1.-g*g;return .0795775*k*(1.+c*c)*1.5/((2.+g*g)*pow(max(1.+g*g-2.*g*c,1e-4),1.5));}
vec3 skyAmbient(float mu){float d=smoothstep(-.14,.35,mu);return (mix(vec3(.0009,.0013,.0022),vec3(.128,.160,.212),d*d)+vec3(.05,.022,.012)*smoothstep(-.12,.02,mu)*smoothstep(.3,.02,mu))*uAmbT;}
`;
export const TRANS_FS = COMMON + AIR + `in vec2 vUV;out vec4 o;void main(){float r=RE+vUV.y*vUV.y*(RT-RE),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r))),mu=mix(hor,1.,vUV.x);vec3 p=vec3(0,0,r),d=vec3(sqrt(max(0.,1.-mu*mu)),0,mu);float t=ray2(p,d,RT).y/40.;vec3 s=vec3(0);for(int i=0;i<40;i++)s+=extinct(airDensity(max(0.,length(p+d*(float(i)+.5)*t)-RE)))*t;o=vec4(exp(-s),1);}`;
export const SKYFN = `
uniform vec4 uFog;uniform vec3 uMoonC; // morning fog: loss per km, top and softness in km, radius of the ground below the camera
float gHaze=1.;vec3 gDust=vec3(1); // haze here compared with the camera's, set per pixel for far views
vec3 scatter(vec3 o,vec3 d,float t0,float t1,int N,float tc,float ct,out vec3 T){float cs=dot(d,uSun),pr=phaseR(cs),pm=mix(phaseM(cs,uMieG),phaseM(cs,uMieG*.35),.32),pl=phaseR(dot(d,uMoon))+.08;vec3 S=vec3(0);T=vec3(1);float ln=t1-t0;float prev=t0;
 for(int i=0;i<N;i++){float x=(float(i)+1.)/float(N);float t=t0+ln*x*x;float dt=t-prev,m=prev+dt*.5;prev=t;vec3 p=o+d*m;float r=length(p);vec3 k=airDensity(max(0.,r-RE));k.y*=gHaze;vec3 e=extinct(k);float mu=dot(p,uSun)/r;vec3 sl=sunLight(r,mu);
  float f=uFog.x>0.?uFog.x*smoothstep(uFog.y+uFog.z,uFog.y-uFog.z,r-uFog.w):0.;vec3 sm=uMieS*gDust*k.y;
  vec3 ms=skyAmbient(mu)*.62,mh=mix(ms,dot(ms,vec3(.3,.5,.2))*vec3(1.18,1.03,.82),.8);vec3 s=(uRay*k.x*pr+sm*pm+f*(pm*.35+.05))*sl+(uRay*k.x*.9*ms+(sm*1.8+f*2.4)*mh)*.4;s+=.28*uMoonC*max(dot(p,uMoon)/r+.1,0.)*smoothstep(.02,-.12,mu)*(uRay*k.x+sm+f)*pl;
  e+=f;vec3 a=exp(-e*dt);S+=mix(1.,ct,sat((t-tc)/max(dt,1e-4)))*T*s*(1.-a)/max(e,vec3(1e-7));T*=a;}return S*10.;}`;
export const SKYLUT_FS = COMMON + AIR + SKYFN + `in vec2 vUV;out vec4 o;uniform vec3 uCK;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;void main(){float el=vUV.y*vUV.y,az=vUV.x*PI,c=sqrt(1.-el*el);vec3 d=uCU*el+(uCS*cos(az)+uCR*sin(az))*c,T;o=vec4(scatter(uCK,d,0.,ray2(uCK,d,RT).y,16,1e9,1.,T),1.);}`;
export const LIGHT = AIR + `
uniform sampler2D uWeather;uniform highp sampler2DShadow uSh0;uniform highp sampler2DShadow uSh1;uniform highp sampler2DShadow uSh2;uniform mat4 uShM[3];uniform float uShOn;uniform float uCloudOn;uniform float uFrame;uniform float uSoft;
float shTap(int i,vec3 q){return i==0?texture(uSh0,q):i==1?texture(uSh1,q):texture(uSh2,q);}
// The sun is half a degree wide, so a shadow is sharp where it leaves the ground and soft far from what casts it.
// The maps only answer "is this in shadow", so the distance to the caster is found by asking again nearer the sun.
float shadow(vec3 P,vec3 n){if(uShOn<.5)return 1.;float rn=ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588);for(int i=0;i<3;i++){float sc=1./length(vec3(uShM[i][0][0],uShM[i][1][0],uShM[i][2][0]));vec3 q=(uShM[i]*vec4(P+n*sc*.0035,1.)).xyz*.5+.5;vec2 m=abs(q.xy-.5);float ed=max(m.x,m.y);if(ed<.485-.05*rn&&q.z<1.&&q.z>0.){q.z-=.0006;float tx=1./float(textureSize(uSh0,0).x),A=rn*6.2832;vec2 r=vec2(cos(A),sin(A));mat2 R=mat2(r.x,r.y,-r.y,r.x);
  float ws=max(.0047*sc*.35/(2.*sc),tx*1.3)*mix(.7,1.,uSoft),s=0.;s+=shTap(i,q+vec3(R*vec2(.7,.7)*ws,0));s+=shTap(i,q+vec3(R*vec2(-.7,.7)*ws,0));s+=shTap(i,q+vec3(R*vec2(-.7,-.7)*ws,0));s+=shTap(i,q+vec3(R*vec2(.7,-.7)*ws,0));s*=.25;
  if(uSoft>.5&&s<.999&&i<2){float zu=.5*length(vec3(uShM[i][0][2],uShM[i][1][2],uShM[i][2][2])),d=sc*.02;for(int k=0;k<3;k++){float far=d*3.2;if(shTap(i,vec3(q.xy,q.z-far*zu))<.5||shTap(i,vec3(q.xy+R*vec2(ws,0),q.z-far*zu))<.5)d=far;else break;}
   float w=max(.0047*d/(2.*sc)*1.6,tx*.7);s=0.;for(int k=0;k<6;k++){float a=float(k)*2.39996,l=sqrt((float(k)+.5)/6.);s+=shTap(i,q+vec3(R*vec2(cos(a),sin(a))*l*w,0));}s/=6.;}
  return i==2?mix(s,1.,smoothstep(.36,.45,ed)):s;}}return 1.;}
uniform float uCloudDim;float cloudShadeOf(float c){return mix(1.,uCloudDim,smoothstep(.15,.95,c));}
float cloudShade(vec3 up,float mu){if(uCloudOn<.5)return 1.;vec3 d=normalize(up+uSun*(.0003/max(mu,.12)));return cloudShadeOf(textureLod(uWeather,geoUV(d),0.).r);}
`;
