// Houses: invented boxes and real footprints. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { LIGHT } from './air.js';
export const BOX_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec2 aUV;layout(location=3)in vec4 iP;layout(location=4)in vec4 iR; // pos+height, yaw+width+rnd+depth
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;out vec3 vP;out vec3 vN;out vec3 vUV;flat out vec4 vR;out float vH;
void main(){float c=cos(iR.x),s=sin(iR.x);vec3 e=vec3(iR.y,iR.w,iP.w);vec3 q=aPos*e;if(aPos.z<.01)q.z=-6.;vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z);vec3 n=vec3(aNor.x*c-aNor.y*s,aNor.x*s+aNor.y*c,aNor.z);
 vP=uBase+iP.xyz+uEast*p.x+uNorth*p.y+uUp*p.z;vN=uEast*n.x+uNorth*n.y+uUp*n.z;vUV=vec3(abs(aNor.z)>.5?q.xy:vec2((abs(aNor.x)>.5?q.y:q.x)+40.,q.z),0.);vR=vec4(iR.x,fract(iR.z*7.7),iR.z,0.);vH=aPos.z;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const BOX_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec3 vUV;flat in vec4 vR;in float vH;out vec4 o;uniform vec3 uWall[5];uniform vec3 uRoof[3];uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform vec2 uRange;uniform float uStorey;
void main(){if(uDepthOnly>.5){o=vec4(1);return;}if(uRange.y<length(vP))discard;vec3 n=normalize(vN);float top=dot(n,uUp),px=length(vP)*uPix;vec3 c;float glow=0.;float mu=dot(uUp,uSun);
 if(top>.3){c=uRoof[int(vR.z*2.99)]*(.8+.4*hash1(floor(vUV.xy)));c=mix(c,vec3(.8,.84,.9),uSnowT);}
 else{c=uWall[int(vR.z*4.99)]*(.85+.3*vR.y);vec2 w=vec2(vUV.x/2.6,vUV.y/uStorey),f=fract(w),id=floor(w);float win=step(.3,f.x)*step(f.x,.7)*step(.3,f.y)*step(f.y,.74);float fr=step(.26,f.x)*step(f.x,.74)*step(.26,f.y)*step(f.y,.78)-win;c*=1.+.35*fr*smoothstep(.3,.05,px);win=mix(win,.18,smoothstep(.4,1.6,px));float h=hash1(id+vR.z*311.);c=mix(c,vec3(.03,.04,.05),win*.85);glow=win*step(.52,h)*(.4+h);glow=mix(glow,.12,smoothstep(.6,2.5,px));}
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,n);float nt=smoothstep(.04,-.06,mu);o=vec4(c*(L*max(dot(n,uSun),0.)*3.1+skyAmbient(mu)*3.1*(.7+.3*top))+vec3(1.,.66,.32)*glow*nt*.09,1.);}`;
export const BLD_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec4 aCol;layout(location=3)in vec2 aUV;uniform mat4 uVP;uniform float uLog;uniform vec3 uBase;out vec3 vP;out vec3 vN;out vec4 vC;out vec2 vUV;
void main(){vP=uBase+aPos;vN=aNor;vC=aCol;vUV=aUV;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const BLD_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec4 vC;in vec2 vUV;out vec4 o;uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform float uStorey;uniform sampler2D uNoise;
void main(){if(uDepthOnly>.5){o=vec4(1);return;}vec3 n=normalize(vN);float dist=length(vP),px=dist*uPix,mu=dot(uUp,uSun);vec3 c=lin(vC.rgb);float glow=0.,sp=0.;float seed=fract(dot(vC.rgb,vec3(91.7,57.3,33.1)));
 if(vC.a>.5){float t=texture(uNoise,vUV/9.).r;c*=.82+.36*t;if(n.z*0.+dot(n,uUp)<.97)c*=1.-.22*smoothstep(.35,.5,abs(fract(vUV.y*2.6)-.5))*smoothstep(.16,.03,px);c=mix(c,vec3(.8,.84,.9),uSnowT*.9);}
 else{c*=.88+.24*texture(uNoise,vUV/7.).g;float w0=mix(2.4,3.6,seed),st=vUV.y/uStorey;vec2 w=vec2(vUV.x/w0,st),f=fract(w),id=floor(w);bool ok=st>0.&&vUV.y<90.;float gw=mix(.20,.31,fract(seed*7.)),aa=px/w0*.7+.004,ab=px/uStorey*.7+.004;
  float win=smoothstep(gw-aa,gw+aa,f.x)*smoothstep(1.-gw+aa,1.-gw-aa,f.x)*smoothstep(.26-ab,.26+ab,f.y)*smoothstep(.80+ab,.80-ab,f.y);win=mix(win,(1.-2.*gw)*.54,smoothstep(.5,1.6,px));if(!ok)win=0.;float h=hash1(id+seed*311.);
  float led=smoothstep(.06,.02,abs(f.y-.03))*smoothstep(.12,.03,px);c*=1.-.14*led;c*=mix(.72,1.,smoothstep(-.2,2.4,vUV.y));vec3 V=normalize(-vP),R=reflect(-V,n);float F=.05+.6*pow(1.-max(dot(n,V),0.),4.);vec3 gl=mix(vec3(.018,.024,.03),vec3(.10,.095,.085),step(.62,h)*.8);c=mix(c,gl,win*.92);sp=win*F*(.5+.5*dot(R,uUp));glow=win*step(.55,h)*(.4+h);glow=mix(glow,.14*float(ok),smoothstep(.6,2.5,px));}
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,n);float nt=smoothstep(.04,-.06,mu),au=dot(n,uUp);o=vec4(c*(L*max(dot(n,uSun),0.)*3.1+skyAmbient(mu)*3.1*(.62+.38*au)+sunLight(RE+.05,mu)*cloudShade(uUp,mu)*.16*max(mu,0.)*(1.-au))+skyAmbient(mu)*2.2*max(sp,0.)+vec3(1.,.70,.38)*glow*nt*.34,1.);}`;
