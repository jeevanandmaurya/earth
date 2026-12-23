// Sea. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { LIGHT } from './air.js';
export const WATER_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vO;in vec3 vB;in vec3 vT;in float vW;flat in vec4 vI;out vec4 o;
uniform sampler2DArray uT1;uniform sampler2D uWave;uniform sampler2D uTemp;uniform sampler2D uNoise;uniform sampler2D uSky;uniform vec3 uAbs;uniform vec3 uScat;uniform vec3 uRivA;uniform vec3 uRivS;uniform vec4 uIce;uniform vec3 uIceC;uniform float uDT;uniform float uWaveH;uniform sampler2D uNight;uniform vec3 uCU;uniform vec3 uCS;uniform vec3 uCR;uniform float uAltK;
vec2 pl(vec3 p,int a){return a==0?p.yz:a==1?p.xz:p.xy;}
vec3 un(vec2 d,int a,vec3 n){vec3 t=a==0?vec3(0,d):a==1?vec3(d.x,0,d.y):vec3(d,0);return t-n*dot(t,n);}
void main(){float dep=-vW;if(dep<=0.)discard;vec3 pe=uCam+vP,up=normalize(pe);float dist=length(vP);vec3 V=-vP/dist;int ax=int(vI.z);vec2 q=pl(vO,ax),Q=pl(vB,ax),g=geoUV(up);float px=dist*uPix;
 float mu=dot(up,uSun);vec4 w=texture(uWeather,g);float wind=.45+.9*w.r+.5*w.b;
 vec2 d1=texture(uWave,q/128.+uTime*vec2(.016,.011)).rg-.5,d2=texture(uWave,vec2(q.x+2.*q.y,2.*q.x-q.y)/128.-uTime*vec2(.021,.017)).gr-.5,d3=texture(uWave,vec2(2.*q.x-q.y,q.x+2.*q.y)/32.+uTime*vec2(-.06,.045)).rg-.5,d4=texture(uWave,Q/1024.+uTime*vec2(.004,.003)).rg-.5;
 float f1=smoothstep(22.,2.,px),f3=smoothstep(.5,.05,px);vec2 dd=(d1*1.0+d2*.8)*f1+d3*.75*f3+d4*.5*smoothstep(400.,30.,px);float amp=.42*wind*smoothstep(0.,3.,dep)*(1.-.7*step(.5,vI.w)*step(.75,texture(uT1,vT).a));
 vec3 n=normalize(up+un(dd*amp,ax,up));float rough=.0025+.010*wind*(1.-f3)+.030*wind*(1.-f1);
 vec3 L=sunLight(RE+.001,mu)*cloudShade(up,mu)*(dist<40000.?shadow(vP,up):1.);
 float nv=max(dot(n,V),.02),F=.02+.98*pow(1.-nv,5.);F*=mix(1.,.55,smoothstep(1000.,60000.,dist));
 vec3 R=reflect(-V,n);R=normalize(R+up*max(0.,.04-dot(R,up)));vec3 sky;
 if(uAltK<60.){float el=dot(R,uCU),az=atan(dot(R,uCR),dot(R,uCS));sky=textureLod(uSky,vec2(abs(az)/PI,sqrt(sat(el))),0.).rgb;}else sky=skyAmbient(mu)*1.6;
 sky=mix(sky,skyAmbient(mu)*2.2*(w.r*.6+.7),smoothstep(.2,.8,w.r)*.6*uCloudOn);
 vec3 H=normalize(V+uSun);float nh=max(dot(n,H),0.),a2=rough,D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));vec3 spec=L*D*.25*F*8.*step(0.,mu+.02)/max(.25,nv+max(dot(n,uSun),0.));spec=min(spec,vec3(40.));
 vec3 bot=vI.w>.5?lin(texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z)).rgb):vec3(.2,.2,.15);bot=mix(mix(vec3(.07,.075,.06),vec3(.36,.31,.22),smoothstep(17.,26.,textureLod(uTemp,g,0.).r*128.-64.)),bot*1.2,.55)*(.75+.5*texture(uNoise,q/90.).r);
 vec4 t1=texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z));float rv=step(.5,vI.w)*smoothstep(.72,.9,t1.a);float path=dep*(1.+1./max(.35,nv));vec3 tr=exp(-mix(uAbs,uRivA,rv)*path);float cau=1.+.5*(texture(uWave,q/9.+uTime*.05).b-.5)*2.*smoothstep(8.,1.,dep)*f3;
 vec3 turb=mix(mix(uScat,vec3(.022,.048,.042),.55*smoothstep(35.,2.,dep)),uRivS*.75,rv);vec3 irr=L*max(mu,0.)*3.1+skyAmbient(mu)*3.1;vec3 body=turb*(1.-tr)*1.5+bot*tr*cau;
 float crest=max(0.,(texture(uWave,q/128.+uTime*vec2(.016,.011)).b*.6+texture(uWave,q.yx/64.-uTime*vec2(.021,.017)).b*.4)-.64);float foam=(1.-rv)*smoothstep(.02,.16,crest*wind)*f1*.6*texture(uNoise,q/7.).r*smoothstep(4.,30.,dep);
 float sw=dep+1.1*sin(uTime*.55+texture(uNoise,q/240.).r*9.)*.35;foam=max(foam,smoothstep(.55,.08,sw)*smoothstep(.35,.6,texture(uNoise,q/11.+uTime*.012).g)*.85*smoothstep(8.,1.,px)*(1.-rv));
 body=mix(body,vec3(.72),foam);vec3 c=body*irr*(1.-F*.9)+sky*F+spec*(1.-foam);
 float T=textureLod(uTemp,g,0.).r*128.-64.+uDT;float ic=smoothstep(uIce.y,uIce.x,T);if(ic>.0){vec4 nz=texture(uNoise,Q/(uIce.z*9.)),nb=texture(uNoise,Q/90000.);float fl=texture(uNoise,Q/uIce.z).a;float m=smoothstep(1.02-ic*1.1,1.10-ic*1.1,nz.g*.45+nb.r*.4+fl*.15);float crack=smoothstep(.02,.06,abs(nz.b-.5)+(ic-.75)*.12);m*=mix(crack,1.,smoothstep(300.,3000.,px)*.6);c=mix(c,uIceC*(.85+.3*nz.r)*irr*.95,m);}
 float ml=pow(max(dot(n,normalize(V+uMoon)),0.),90.)*uMoonLit*smoothstep(.02,-.1,mu);c+=vec3(.006,.0075,.01)*(ml*2.+.05);
 o=vec4(c,mix(1.,smoothstep(.0,.55,dep),smoothstep(3000.,500.,dist)));}`;
