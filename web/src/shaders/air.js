// Scattering, sun light, shadows, sky. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
export const AIR = `
uniform sampler2D uTrans;uniform vec3 uRay;uniform vec2 uMie;uniform vec3 uOzone;uniform vec4 uAirH; // rayleigh H, mie H, ozone centre, ozone half width
const float RT=6471.0;
vec2 ray2(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 airDensity(float h){return vec3(exp(-h/uAirH.x),exp(-h/uAirH.y),max(0.,1.-abs(h-uAirH.z)/uAirH.w));}
vec3 extinct(vec3 k){return uRay*k.x+vec3(uMie.x+uMie.y)*k.y+uOzone*k.z;}
vec3 sunLight(float r,float mu){float h=sat((r-RE)/(RT-RE)),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r)));return texture(uTrans,vec2(sat((mu-hor)/(1.-hor)),sqrt(h))).rgb*smoothstep(-.012,.004,mu-hor);}
float phaseR(float c){return .0596831*(1.+c*c);} float phaseM(float c,float g){float k=1.-g*g;return .0795775*k*(1.+c*c)*1.5/((2.+g*g)*pow(max(1.+g*g-2.*g*c,1e-4),1.5));}
vec3 skyAmbient(float mu){float d=smoothstep(-.14,.35,mu);return mix(vec3(.0009,.0013,.0022),vec3(.128,.160,.212),d*d)+vec3(.05,.022,.012)*smoothstep(-.12,.02,mu)*smoothstep(.3,.02,mu);}
`;
export const TRANS_FS = COMMON + AIR + `in vec2 vUV;out vec4 o;void main(){float r=RE+vUV.y*vUV.y*(RT-RE),hor=-sqrt(max(0.,1.-(RE*RE)/(r*r))),mu=mix(hor,1.,vUV.x);vec3 p=vec3(0,0,r),d=vec3(sqrt(max(0.,1.-mu*mu)),0,mu);float t=ray2(p,d,RT).y/40.;vec3 s=vec3(0);for(int i=0;i<40;i++)s+=extinct(airDensity(max(0.,length(p+d*(float(i)+.5)*t)-RE)))*t;o=vec4(exp(-s),1);}`;
export const SKYFN = `
vec3 scatter(vec3 o,vec3 d,float t0,float t1,int N,float tc,float ct,out vec3 T){float cs=dot(d,uSun),pr=phaseR(cs),pm=phaseM(cs,.8);vec3 S=vec3(0);T=vec3(1);float ln=t1-t0;float prev=t0;
 for(int i=0;i<N;i++){float x=(float(i)+1.)/float(N);float t=t0+ln*x*x;float dt=t-prev,m=prev+dt*.5;prev=t;vec3 p=o+d*m;float r=length(p);vec3 k=airDensity(max(0.,r-RE)),e=extinct(k);float mu=dot(p,uSun)/r;vec3 sl=sunLight(r,mu);
  vec3 ms=skyAmbient(mu)*.62;vec3 s=(uRay*k.x*pr+uMie.x*k.y*pm)*sl*1.0+(uRay*k.x+uMie.x*k.y)*ms*.4;vec3 a=exp(-e*dt);S+=mix(1.,ct,sat((t-tc)/max(dt,1e-4)))*T*s*(1.-a)/max(e,vec3(1e-7));T*=a;}return S*10.;}`;
export const SKYLUT_FS = COMMON + AIR + SKYFN + `in vec2 vUV;out vec4 o;uniform vec3 uCK;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;void main(){float el=vUV.y*vUV.y,az=vUV.x*PI,c=sqrt(1.-el*el);vec3 d=uCU*el+(uCS*cos(az)+uCR*sin(az))*c,T;o=vec4(scatter(uCK,d,0.,ray2(uCK,d,RT).y,16,1e9,1.,T),1.);}`;
export const LIGHT = AIR + `
uniform sampler2D uWeather;uniform highp sampler2DShadow uSh0;uniform highp sampler2DShadow uSh1;uniform highp sampler2DShadow uSh2;uniform mat4 uShM[3];uniform float uShOn;uniform float uCloudOn;
float sh1(highp sampler2DShadow s,vec3 q){float t=1./float(textureSize(s,0).x),a=0.;a+=texture(s,q+vec3(-.6,-.6,0)*t);a+=texture(s,q+vec3(.6,-.6,0)*t);a+=texture(s,q+vec3(-.6,.6,0)*t);a+=texture(s,q+vec3(.6,.6,0)*t);return a*.25;}
float shadow(vec3 P,vec3 n){if(uShOn<.5)return 1.;for(int i=0;i<3;i++){float sc=1./length(vec3(uShM[i][0][0],uShM[i][1][0],uShM[i][2][0]));vec3 q=(uShM[i]*vec4(P+n*sc*.0035,1.)).xyz*.5+.5;vec2 m=abs(q.xy-.5);if(max(m.x,m.y)<.485&&q.z<1.&&q.z>0.){q.z-=.0006;float s=i==0?sh1(uSh0,q):i==1?sh1(uSh1,q):sh1(uSh2,q);return i==2?mix(s,1.,smoothstep(.4,.485,max(m.x,m.y))):s;}}return 1.;}
float cloudShade(vec3 up,float mu){if(uCloudOn<.5)return 1.;vec3 d=normalize(up+uSun*(.0005/max(mu,.12)));vec4 w=textureLod(uWeather,geoUV(d),0.);return mix(1.,.35,smoothstep(.25,.85,w.r));}
`;
