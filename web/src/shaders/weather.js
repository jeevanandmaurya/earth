// Global weather map and volumetric clouds. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { AIR } from './air.js';
export const WEATHER_FS = COMMON + `
in vec2 vUV;out vec4 o;uniform float uDay;uniform float uDec;uniform vec4 uBelt[5];uniform vec3 uWind;uniform vec4 uCyc[18];uniform vec4 uCyc2[18];uniform float uTwist;uniform sampler2D uTemp;uniform sampler2D uDry;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.07+7.3;a*=.52;}return s/.97;}
vec3 rot(vec3 d,float a){float c=cos(a),s=sin(a);return vec3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);}
vec3 rotAx(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
vec2 field(vec3 d,float seed){ // x cover, y streaks
 vec3 q=d*3.1+seed*3.7;vec3 w=vec3(fbm(q+vec3(0,3,1)),fbm(q+vec3(5,1,2)),fbm(q+vec3(2,7,4)))-.5;
 vec3 r=d*vec3(5.2,5.2,7.6)+w*2.4+seed*11.;float a=fbm(r),b=fbm(r*3.1+w*4.);return vec2(a*.66+b*.34,fbm(d*vec3(4.,4.,15.)+w*3.5+seed*5.));}
void main(){
 float lon=(vUV.x-.5)*2.*PI,colat=vUV.y*PI,lat=90.-degrees(colat);vec3 d=vec3(sin(colat)*cos(lon),sin(colat)*sin(lon),cos(colat));
 float al=abs(lat),u=mix(uWind.x,uWind.y,smoothstep(22.,42.,al));u=mix(u,uWind.z,smoothstep(62.,74.,al)); // m/s, eastward
 vec3 e=d;float storm=0.,arms=0.;
 for(int i=0;i<18;i++){vec4 c=uCyc[i];float x=acos(clamp(dot(d,c.xyz),-1.,1.))/c.w;if(x<1.){float s=uCyc2[i].x,k=(1.-x)*(1.-x);e=rotAx(e,c.xyz,-uCyc2[i].y*uTwist*k*s);
   vec3 t=normalize(cross(vec3(0,0,1),c.xyz)),b=cross(c.xyz,t);float an=atan(dot(d,b),dot(d,t))*uCyc2[i].y,sp=an+log(x+.06)*2.4+uCyc2[i].z;float arm=pow(.5+.5*cos(sp),2.2)*smoothstep(1.,.55,x)*smoothstep(.02,.16,x);arms=max(arms,arm*s);storm=max(storm,s*smoothstep(.34,.0,x)*.8);}}
 float per=5.,ph=uDay/per,ang=u*86400.*per/(6.371e6*max(.28,cos(radians(lat))));
 float f0=fract(ph),f1=fract(ph+.5),k0=floor(ph),k1=floor(ph+.5);vec2 a=field(rot(e,-ang*(f0-.5)),mod(k0,97.)),b=field(rot(e,-ang*(f1-.5)),mod(k1,97.)+41.);
 float w=abs(f0*2.-1.);vec2 f=mix(a,b,w);f.x=(f.x-.5)/sqrt(w*w+(1.-w)*(1.-w))+.5; // keep contrast while cross-fading
 float bias=0.;for(int i=0;i<5;i++){float c=uBelt[i].x+uBelt[i].w*uDec/23.44,z=(lat-c)/uBelt[i].y;bias+=uBelt[i].z*exp(-z*z);}
 vec2 dr=texture(uDry,vUV).rg; // r dryness over land, g land
 float conv=dr.g*(1.-dr.r)*.05;bias+=-.16*dr.r*dr.g+conv;
 float cov=smoothstep(.34,.86,f.x+bias*.55+arms*.30+storm*.28);
 float tall=sat(smoothstep(12.,0.,abs(lat-uDec*.35))*.75+storm*.6+arms*.35+f.x*.4-.1);
 float cir=smoothstep(.5,.85,f.y+bias*.25+arms*.12)*.7;
 float rain=smoothstep(.72,1.,cov)*smoothstep(.62,.86,f.x+arms*.3+storm*.3);
 o=vec4(cov,tall,rain,cir);}`;
export const CLOUD_FS = COMMON + AIR + `
in vec2 vUV;layout(location=0)out vec4 o;layout(location=1)out vec4 o2;uniform sampler2D uDepth;uniform sampler2D uWeather;uniform sampler3D uN3;uniform mat4 uInv;uniform vec3 uCK;uniform vec4 uLayer;uniform float uSteps;uniform float uFrame;uniform vec3 uViewZ;uniform float uDay;
float gFoot;float lodK(float per){return max(0.,log2(gFoot*64./per));}
float dens(vec3 p,float det,out float h){float r=length(p);h=(r-RE-uLayer.x)/(uLayer.y-uLayer.x);if(h<0.||h>1.)return 0.;vec4 w=textureLod(uWeather,geoUV(p/r),0.);if(w.r<.02)return 0.;
 vec3 m=p+vec3(uDay*160.,uDay*70.,0.);float big=textureLod(uN3,m/420.,lodK(420.)).r,mid=textureLod(uN3,m/74.,lodK(74.)).r;float top=mix(.22,1.,w.g*w.g)*mix(.6,1.,big),prof=smoothstep(0.,.08,h)*smoothstep(top,top*.45,h);
 float s=textureLod(uN3,m/17.,lodK(17.)).r,n=big*.38+mid*.37+s*.25,c=w.r*.86;float d=sat((n*mix(.55,1.,prof)*prof-(1.-c))/max(c,.05));float far=smoothstep(2.5,14.,gFoot);if(far>0.)d=mix(d,pow(smoothstep(.10,1.,w.r),2.)*prof*(.25+.75*smoothstep(.25,.75,mix(big,mid,.5)))*.22,far);if(d>0.&&det>0.){float e=textureLod(uN3,m/3.1,0.).g;d=sat((d-(1.-e)*.32*det)/(1.-.32*det));}return mix(min(1.,d*2.4)*(.3+.7*c),d,far);}
void main(){vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(textureLod(uDepth,vUV,0.).r),tg=z>5e8?1e9:z*.001/max(.05,dot(d,uViewZ));
 float r0=length(uCK);if(r0>RE+90.)tg=1e9;vec2 a=ray2(uCK,d,RE+uLayer.x),b=ray2(uCK,d,RE+uLayer.y);o=vec4(0,0,0,1);o2=vec4(65000.);if(b.y<0.)return;float t0,t1;
 if(r0>RE+uLayer.y){t0=b.x;t1=a.x<1e8?a.x:b.y;}else if(r0<RE+uLayer.x){t0=a.y;t1=b.y;}else{t0=0.;t1=a.x>0.&&a.x<1e8?a.x:b.y;}
 t0=max(t0,0.);t1=min(min(t1,tg),t0+260.);if(t1<=t0||t0>9000.&&r0<RE+80.)return;
 float N=uSteps;float ln=t1-t0;float dt=ln/N;float j=mix(ign(gl_FragCoord.xy+mod(uFrame,8.)*5.588),.5,smoothstep(150.,900.,t0));float det=smoothstep(160.,25.,t0),T=1.,h,tc=0.,ts=0.;vec3 C=vec3(0);
 float cs=dot(d,uSun);float ph=mix(phaseM(cs,.55)*.75+phaseM(cs,-.25)*.35+.02,.0795,.35);vec3 um=normalize(uCK+d*(t0+ln*.5));float mu=dot(um,uSun);vec3 sl=sunLight(RE+uLayer.y*.6,mu),am=skyAmbient(mu);
 for(float i=0.;i<N;i++){float t=t0+(i+j)*dt;gFoot=max(t*uPix*2.5,min(dt*.35,2.));vec3 p=uCK+d*t;float x=dens(p,det,h);if(x>.004){float od=0.,hh;od+=dens(p+uSun*.35,0.,hh)*.5;od+=dens(p+uSun*1.1,0.,hh)*1.0;od+=dens(p+uSun*2.6,0.,hh)*1.8;od*=uLayer.z*.55;
   float ext=x*uLayer.z*dt*.62,st=1.-exp(-ext);float ms=exp(-od)+.42*exp(-od*.22)+.16*exp(-od*.05);vec3 S=sl*ms*(ph*7.+.42)*(1.-.35*exp(-x*7.))+am*(.9+1.1*h);C+=T*st*S;ts+=T*st*t;tc+=T*st;T*=1.-st;if(T<.02)break;}}
 // high ice cloud, one thin sheet
 vec2 c=ray2(uCK,d,RE+10.5);float tt=r0>RE+10.5?c.x:c.y;if(tt>0.&&tt<1e8&&tt<tg){vec3 p=uCK+d*tt;vec4 w=textureLod(uWeather,geoUV(normalize(p)),0.);float s=textureLod(uN3,(p+vec3(uDay*300.,0,0))/vec3(90.,130.,60.),max(0.,log2(tt*uPix*2.5))).r,s2=textureLod(uN3,p/vec3(16.,26.,12.),max(0.,log2(tt*uPix*13.))).r;float k=w.a*smoothstep(.35,.85,s*.7+s2*.4)*.42/max(.3,abs(dot(d,normalize(p)))+.2);k=sat(k)*.8;float q=r0>RE+10.5?1.:T;C=mix(C,vec3(0),r0>RE+10.5?k:0.)+q*k*(sl*(ph*6.+.5)+am*1.4);T*=1.-k;ts+=k*tt*q;tc+=k*q;}
 T=T<.02?0.:T;o=vec4(C,T);o2=vec4(tc>0.?ts/tc:65000.);}`;
