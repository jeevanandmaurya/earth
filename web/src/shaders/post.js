// Composition, temporal anti-aliasing, bloom, exposure, tone. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { AIR, SKYFN } from './air.js';
export const COMPOSE_FS = COMMON + AIR + `
uniform sampler3D uN3;uniform float uDay;
#define FOGN(p) (textureLod(uN3,((p)+vec3(uDay*90.,uDay*40.,0.))/vec3(3.1),0.).r*.6+textureLod(uN3,((p)+vec3(uDay*90.,uDay*40.,0.)).yzx/.71,0.).r*.4-.5)*2.
` + SKYFN + `
in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uDepth;uniform sampler2D uCloud;uniform sampler2D uCloudT;uniform sampler2D uShade;uniform sampler2D uBack;uniform float uBackOn;uniform sampler2D uLocS;uniform mat4 uInv;uniform vec3 uCK;uniform vec3 uViewZ;uniform int uSkyN;uniform sampler2D uStars;uniform float uExpo;uniform vec3 uWhite;uniform float uCloudOn;uniform vec2 uRes;uniform mat4 uSid;uniform float uFrame;uniform float uClear;uniform float uAod0;uniform float uFarK;uniform float uFilm;uniform float uDim;
uniform vec4 uGlowS;uniform vec3 uGlowC;uniform float uAur;uniform vec3 uPole;uniform vec4 uOval;uniform vec3 uAurL;uniform vec3 uAurH; // airglow shell, aurora
vec3 aurora(vec3 d,float tg,float sky){vec3 S=vec3(0);float r0=length(uCK);vec2 hi=ray2(uCK,d,RE+uOval.w),lo=ray2(uCK,d,RE+uOval.z);if(hi.y<0.||hi.x>1e8)return S;
 float jn=ign(gl_FragCoord.xy+mod(uFrame,32.)*5.588);for(int s=0;s<2;s++){float t0,t1;if(lo.x>1e8){if(s==1)break;t0=max(hi.x,0.);t1=hi.y;}else if(s==0){t0=max(hi.x,0.);t1=lo.x;}else{t0=max(lo.y,0.);t1=hi.y;}if(t1<=t0||t0>tg)continue;float dt=(t1-t0)/10.;
  for(int i=0;i<10;i++){float t=t0+dt*(float(i)+jn);vec3 p=uCK+d*t;float r=length(p),h=r-RE;vec3 q=p/r;float c=dot(q,uPole),th=degrees(acos(min(abs(c),1.)));vec3 sn=normalize(uSun-uPole*dot(uSun,uPole)),qn=normalize(q-uPole*c);float night=-dot(qn,sn),dk=smoothstep(-.02,-.22,dot(q,uSun));if(dk<=0.)continue;
   vec3 m=qn*3.+vec3(uDay*3.,uDay*2.,0.);float wob=(textureLod(uN3,m*.11,0.).r-.5)*7.+(textureLod(uN3,m*.61+.3,0.).r-.5)*1.5,x=th-uOval.x-night*1.0*uOval.y*1.-wob*.7,w=2.6;float env=exp(-x*x/(w*w));if(env<.02)continue;
   float gap=smoothstep(.36,.66,textureLod(uN3,qn*.95+vec3(uDay*5.,x*.05,.3),0.).r),f=abs(fract(x*.42+wob*.55)-.5)*2.,arc=(pow(f,7.)*2.8+.14)*gap,ray=.55+.9*textureLod(uN3,vec3(qn.xy*47.,uDay*40.),0.).g,H=(h-uOval.z)/(uOval.w-uOval.z);
   S+=dt*env*arc*ray*dk*(uAurL*exp(-H*H*22.)*smoothstep(0.,.04,H)+uAurH*.22*smoothstep(.2,.55,H)*exp(-(H-.5)*3.));}}return S*uAur*.02;}
void main(){ivec2 ip=ivec2(gl_FragCoord.xy);vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(texelFetch(uDepth,ip,0).r);bool sky=z>5e8;float vz=max(.05,dot(d,uViewZ)),tg=sky?1e9:z*.001/vz;
 vec3 c=sky?vec3(0):texelFetch(uColor,ip,0).rgb;vec4 cl=vec4(0,0,0,1);float tc=1e9,shaft=1.;
 if(uCloudOn>.5){cl=texture(uCloud,vUV);{vec4 ct=textureLod(uCloudT,vUV,0.);tc=ct.r;shaft=ct.b;}if(tc>6e4)tc=1e9;if(cl.a>.998)tc=1e9;}
 if(!sky){vec2 n=vec2(textureSize(uShade,0)),f=vUV*n-.5,b=floor(f);f-=b;vec3 s=vec3(0),back=vec3(0);for(int i=0;i<4;i++){vec2 e=vec2(i&1,i>>1);vec4 x=texelFetch(uShade,ivec2(clamp(b+e,vec2(0),n-1.)),0);float w=(e.x>.5?f.x:1.-f.x)*(e.y>.5?f.y:1.-f.y)+.001;w*=exp(-abs(x.z-min(z,6e4))/(z*.02+.02))+1e-4;s+=vec3(x.xy,1.)*w;}s/=s.z;if(uBackOn>.5&&z<1500.){float k=0.;vec2 m=floor(vUV*n);for(int i=0;i<16;i++){ivec2 e=ivec2(clamp(m+vec2(i&3,i>>2)*1.-1.5+.5*sign(f-.5),vec2(0),n-1.));float w=exp(-abs(texelFetch(uShade,e,0).z-z)/(z*.03+.03))+1e-4;back+=texelFetch(uBack,e,0).rgb*w;k+=w;}back/=k;}vec3 q=uCK+d*tg;float r=length(q),sea=smoothstep(.004,.0015,abs(r-RE));vec3 own=c/max(dot(c,vec3(.3,.59,.11)),1e-6);c*=mix(s.x,1.,.12)*mix(s.y,1.,sea*pow(1.-abs(dot(d,q)/r),3.));c+=min(own,vec3(2.5))*.35*back; /* a surface gives back a third of what falls on it */} // a sea seen at a slant shows the sky, which no shadow can darken
 vec2 g=ray2(uCK,d,RE-.2);bool hitG=g.x>0.&&g.x<1e8;if(hitG&&!sky&&length(uCK)>RE+90.)tg=g.x;
 if(sky&&!hitG){float cs=dot(d,uSun);float disc=smoothstep(.999982,.9999895,cs);vec3 s3=(uSid*vec4(d,0.)).xyz;vec3 st=textureLod(uStars,skyUV(s3),0.).rgb;c+=st*sqrt(st)*.30;c+=disc*vec3(120.);
  float cm=dot(d,uMoon);if(cm>.99998){float x=acos(min(cm,1.))/.00452;if(x<1.){vec3 n=normalize(-uMoon*sqrt(1.-x*x)+(d-uMoon*cm)/.00452);float l=max(dot(n,uSun),0.);c=vec3(.55,.54,.51)*(l*1.1+.004)*(.75+.25*hash1(floor(n.xy*9.)));}}}
 // haze is regional: near, the camera's own air; far, what lies over the ground being looked at
 {float tm=hitG?min(g.x,tg):min(tg,60.);vec3 q=normalize(uCK+d*tm);vec4 l=textureLod(uLocS,geoUV(q),0.);float a=l.b*l.b*2.*uClear/uAod0;gHaze=mix(1.,clamp(a,.1,6.),max(uFarK,smoothstep(15.,250.,tm)*.8));gDust=mix(vec3(1),mix(vec3(1),vec3(1.08,1.03,.74),smoothstep(.45,.9,l.a)),uFarK);}
 vec2 a=ray2(uCK,d,RT);vec3 T=vec3(1),S=vec3(0);if(a.y>0.){float t0=max(a.x,0.),t1=min(a.y,tg);if(hitG&&sky)t1=min(t1,g.x);if(t1>t0)S=scatter(uCK,d,t0,t1,sky||uFog.x>0.||tc<1e8?uSkyN:min(uSkyN,4+int(sqrt(tg)*2.5)) /* over a short way the air is the same all along */,tc,cl.a,T);if(!sky||hitG)S*=mix(mix(.55,.5,smoothstep(20.,400.,length(uCK)-RE)),1.,max(mix(smoothstep(.10,.55,1.-T.g),smoothstep(.42,.85,1.-T.g),smoothstep(60.,400.,length(uCK)-RE)) /* seen from above the haze of a summer's day is not yet the thick air of the horizon */,smoothstep(12.,90.,tg-(length(uCK)-RE))*(1.-uFarK)));} // thin air is kept thinner than it is, most of all from space, as in satellite pictures; air one cannot see through ends in the colour of the sky, or the land would stop at a line
 S*=mix(.38+.62*shaft,1.,uFarK); /* air in the shadow of clouds stays dark, and between the shadows stand shafts of light */
 vec3 Tc=vec3(1);if(tc<1e8&&cl.a<.999){float t0=max(a.x,0.);vec3 od=vec3(0);for(int i=0;i<3;i++){vec3 k=airDensity(max(0.,length(uCK+d*mix(t0,tc,(float(i)+.5)/3.))-RE));k.y*=gHaze;od+=extinct(k);}Tc=exp(-od/3.*(tc-t0)-gFogD);}
 c=c*T*cl.a+cl.rgb*Tc+S;
 {vec2 o1=ray2(uCK,d,RE+uGlowS.x+uGlowS.y*.5),i1=ray2(uCK,d,RE+uGlowS.x-uGlowS.y*.5);if(o1.y>0.&&o1.x<1e8){float len=o1.y-max(o1.x,0.)-(i1.x<1e8?max(i1.y,0.)-max(i1.x,0.):0.);if(hitG||!sky)len*=.5;vec3 q=normalize(uCK+d*(max(o1.x,0.)+o1.y)*.5);if(length(uCK)>RE+uGlowS.x||(!hitG&&sky))c+=uGlowC*uGlowS.z*min(len/uGlowS.y,40.)*smoothstep(-.02,-.25,dot(q,uSun))*(sky?1.:cl.a);}
  if(uAur>0.)c+=aurora(d,hitG?g.x:tg,1.)*(length(uCK)<RE+60.?cl.a:1.);}
 float cg=max(dot(d,uSun),0.);if(sky&&!hitG)c+=T*cl.a*(pow(cg,2600.)*2.+pow(cg,320.)*.10);
 float dk=cl.a<.55&&tc<tg?tc:tg;if(uDim<1.&&(!sky||hitG)){float day=smoothstep(-.08,.25,dot(normalize(uCK+d*max(g.x,0.)),uSun));c*=mix(1.,uDim,day);}
 if(uFilm>0.){float day=smoothstep(-.02,.22,dot(normalize(uCK+d*max(dot(-uCK,d),0.)*(hitG?0.:1.)+(hitG?d*g.x:vec3(0))),uSun));c*=pow(clamp(dot(c,vec3(.27,.56,.17))*uExpo/.62,.45,1.12),.2*uFilm*day);} /* a camera in space takes the sunlit side on a steeper film than the eye below, which has a whole sky of light in the shadows */
 o=vec4(max(c*uExpo*uWhite,0.),min(dk,6e4));}`;
// The history has the full size of the screen, whatever size the pictures are drawn at. Each picture is shifted by a part of a pixel (jitter in look.js), so its dots fall between those of the last ones; each dot
// counts for a pixel of the screen by how near it lies. A picture of half the size so grows sharp within some frames, instead of being stretched. The camera moves in doubles; only its movement since the last frame reaches this shader.
export const TAA_FS = COMMON + `
in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uHist;uniform mat4 uInv;uniform mat4 uPrev;uniform vec3 uMove;uniform float uKeep;uniform vec2 uRes;uniform vec2 uOut;uniform vec2 uJit; // uRes: size drawn at, uOut: size of the screen, uJit: shift of this picture
vec3 en(vec3 c){c=c/(1.+max(c.r,max(c.g,c.b)));return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.5,1.,-.5)));}
vec3 de(vec3 y){float t=y.x-y.z*.5;vec3 c=vec3(t+y.y*.5,y.x+y.z*.5,t-y.y*.5);c=max(c,0.);return c/max(1.-max(c.r,max(c.g,c.b)),.004);}
void main(){vec2 k_=uOut/uRes,X=(vUV+uJit*.5)*uRes;ivec2 p=ivec2(floor(X)),n=ivec2(uRes)-1;vec3 m=vec3(0),m2=m,c=m;float t=1e9,W=0.,big=0.;
 for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 q=p+ivec2(i,j);vec4 x=texelFetch(uColor,clamp(q,ivec2(0),n),0);vec3 y=en(x.rgb);m+=y;m2+=y*y;t=min(t,x.a);vec2 e=(vec2(q)+.5-X)*k_;float w=exp(-5.5*dot(e,e));c+=y*w;W+=w;big=max(big,w);}
 c/=max(W,1e-5);m/=9.;m2=sqrt(max(m2/9.-m*m,0.));float up=max(k_.x*k_.y,1.);
 vec4 v=uInv*vec4(vUV*2.-1.+uJit,-1.,1.);vec3 d=normalize(v.xyz);vec4 h=uPrev*vec4(d*(t<5.9e4?t*1000.:1e9)+uMove,1.);vec2 u=h.xy/h.w*.5+.5;float N=1.;vec3 r=c;
 if(uKeep>.5&&h.w>0.&&all(greaterThan(u,vec2(0)))&&all(lessThan(u,vec2(1)))){vec2 S=vec2(textureSize(uHist,0)),x=u*S,f0=floor(x-.5)+.5,f=x-f0,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,a=(f0-1.)/S,b=(f0+w2/w12)/S,e=(f0+2.)/S; // sharp history: Catmull-Rom without the corners
  vec4 H=texture(uHist,b)*w12.x*w12.y;float G=w12.x*w12.y;H+=texture(uHist,vec2(a.x,b.y))*w0.x*w12.y;G+=w0.x*w12.y;H+=texture(uHist,vec2(e.x,b.y))*w3.x*w12.y;G+=w3.x*w12.y;H+=texture(uHist,vec2(b.x,a.y))*w12.x*w0.y;G+=w12.x*w0.y;H+=texture(uHist,vec2(b.x,e.y))*w12.x*w3.y;G+=w12.x*w3.y;H/=G;
  vec3 y=en(max(H.rgb,0.));float cnt=texture(uHist,u).a,mv=length((u-vUV)*uOut),still=smoothstep(1.5,.05,mv);vec3 lim=m2*mix(1.0,1.6,still)*mix(1.,1.25,smoothstep(1.,2.,up))+.002,q=(y-m)/lim;float k=max(abs(q.x),max(abs(q.y),abs(q.z)));if(k>1.){y=m+(y-m)/k;cnt*=mix(.45,.85,still);}
  /* the more old pictures are mixed into a moving one, the softer it gets: each time it is moved by parts of a pixel. So fewer of them count while it moves */
  float cap=mix(mix(uKeep,5.,smoothstep(.15,1.5,mv)),2.,smoothstep(6.,60.,mv))*min(up,2.5),in_=max(big,.03);N=min(cnt+in_,cap);r=mix(y,c,clamp(in_/N,0.,1.));}
 o=vec4(de(r),N);}`;
export const FINAL_VS = `out vec2 vUV;flat out float vE;uniform sampler2D uBloom;uniform float uMeter;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);
 float s=0.,w=0.;for(int j=0;j<7;j++)for(int i=0;i<7;i++){vec2 u=(vec2(i,j)+.5)/7.;vec3 c=textureLod(uBloom,u,0.).rgb;float k=exp(-3.*dot(u-.5,u-.5));s+=k*log2(clamp(dot(c,vec3(.25,.6,.15)),.004,8.));w+=k;}
 vE=exp2(clamp((log2(.17)-s/w)*.42,-.68,.8)*uMeter);}`; // the camera corrects under half of what its meter asks, so noon stays bright and dusk stays dim
export const FINAL_FS = COMMON + `in vec2 vUV;flat in float vE;out vec4 o;uniform sampler2D uColor;uniform sampler2D uBloom;uniform vec2 uRes;
// Film-like response: a straight middle, a soft shoulder over six stops, and colours that pale as they burn out instead of changing hue. Pale colours get a fifth more colour, strong ones none: brown would turn orange and grass neon.
vec3 mixw(vec3 c,float k){return c*(1.-k)+dot(c,vec3(.27,.56,.17))*k;}
vec3 tone(vec3 x){x=max(mixw(x*vE,.08),1e-5);vec3 s=(log2(x/.18))*.205;vec3 hi=s/pow(1.+pow(abs(s)/.545,vec3(2.5)),vec3(1./2.5)),lo=s/pow(1.+pow(abs(s)/.47,vec3(2.6)),vec3(1./2.6));vec3 y=.462+mix(lo,hi,step(0.,s));y=pow(clamp(y,0.,1.),vec3(2.2));{float hi_=max(y.r,max(y.g,y.b)),k=.20*smoothstep(.12,.62,min(y.r,min(y.g,y.b))/max(hi_,1e-4));y=clamp((y-dot(y,vec3(.27,.56,.17))*k)/(1.-k),0.,1.);}return mix(12.92*y,1.055*pow(y,vec3(1./2.4))-.055,step(.0031308,y));}
vec3 s(vec2 u){return texture(uColor,u).rgb;}
void main(){vec2 p=1./vec2(textureSize(uColor,0));vec3 M=s(vUV),a=s(vUV+vec2(p.x,0)),b=s(vUV-vec2(p.x,0)),c=s(vUV+vec2(0,p.y)),d=s(vUV-vec2(0,p.y));vec3 mn=min(M,min(min(a,b),min(c,d))),mx=max(M,max(max(a,b),max(c,d)));
 vec3 k=sqrt(clamp(min(mn,1.-min(mx,1.))/max(mx,1e-4),0.,1.))*-.17;vec3 r=(M+(a+b+c+d)*k)/(1.+4.*k);r=clamp(r,mn*.8,mx*1.2);
 r=tone(r+texture(uBloom,vUV).rgb*.022);r+=(hash1(gl_FragCoord.xy)-.5)/255.;o=vec4(r,1.);}`;
export const BLOOM_FS = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform vec2 uDir;void main(){vec3 s=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)*.07);s+=min(texture(uColor,vUV+uDir*float(i)).rgb,vec3(30.))*k;w+=k;}o=vec4(s/w,1.);}`;
