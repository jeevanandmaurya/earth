// Everything too far away for its own shape: houses, towers, woods, poles, cars. One draw for all of them. Units: metres relative to the camera.
import { COMMON } from './common.js'; import { LIGHT } from './air.js'; import { FOLIAGE, TINT } from './plants.js'; import { FROM, WIDE, HIGH } from '../thin.js';
/** records on a page, corners and triangles of each */
export const PAGE = 128, CORNERS = 9, FACES = 9;
/* corners of a house as the eye sees it: 0 1 foot of the wall towards it, 2 3 its eaves, 4 5 the ridge, 6 7 foot and eaves of the far end of the side wall, 8 the eaves behind.
   The LAST corner of a triangle gives its face and colour: 0 wall, 3 slope, 6 side wall, 7 gable, 5 the slope behind. Crowns use the same nine corners as a rim (0 1 6 7 8 5 3) round 2 and 4 */
export const FACE = [1, 2, 0, 2, 3, 0, 2, 4, 3, 4, 5, 3, 2, 1, 6, 7, 2, 6, 4, 2, 7, 4, 7, 5, 7, 8, 5];
const SEASON = `uniform sampler2D uSeaA;uniform sampler2D uSeaB;uniform sampler2D uJuly;uniform float uSeaMix;uniform sampler2D uTemp;uniform vec4 uSnow;uniform float uLapse;uniform float uDT;
vec3 groundColour(vec2 g,vec3 h,vec3 mean){vec3 sea=mix(textureLod(uSeaA,g,.6).rgb,textureLod(uSeaB,g,.6).rgb,uSeaMix),J=textureLod(uJuly,g,.6).rgb,mac=h*min((sea+.004)/(J+.004),vec3(1))+max(sea-J,vec3(0));
 float ml=dot(mac,vec3(.3,.6,.1));return mix(mac,mean*mix(1.,clamp(ml/max(dot(mean,vec3(.3,.6,.1)),.02),.8,1.5),.6),.62);}
float tempAt(vec2 g,vec3 p){vec3 u=normalize(p);float alt=length(p)-6378137.*(1.-.00335281*u.z*u.z);return textureLod(uTemp,g,0.).r*128.-64.+uDT-uLapse*max(alt,0.)*.001;}`;
export const FAR_VS = `precision highp usampler2D;` + COMMON + SEASON + TINT + `
uniform vec4 uCold;uniform float uRise;uniform vec3 uDry;uniform vec3 uBrief;
layout(location=0)in uvec4 iPage; // page, piece, records on it, -
uniform highp usampler2D uRec;uniform highp sampler2D uPiece;uniform mat4 uVP;uniform float uLog;uniform float uTreeFar;uniform float uReach;uniform float uLeast;uniform vec3 uEye; // uEye: direction things are looked at from; 0 0 0: the camera. uLeast: lower things are left out
out vec3 vP;out vec3 vN;flat out vec3 fN;flat out vec3 fC;out vec3 vC;out vec2 vQ;flat out vec2 vL;flat out vec4 vK;flat out float vS; // vK: crown, smooth, share of a pixel, number of its own; vS: snow; vL: leaves (bare share, number of the thing); vQ: metres across a crown
const float FROM[8]=float[8](${FROM.map(v => v.toFixed(1)).join()},0.);
vec3 c565(uint v){return pow(vec3(float((v>>11)&31u)/31.,float((v>>5)&63u)/63.,float(v&31u)/31.),vec3(2.2));}
float sq(uint v){float x=float(v)/255.;return x*x;}
void main(){int v=gl_VertexID%${CORNERS},r=gl_VertexID/${CORNERS},p=int(iPage.y);gl_Position=vec4(9.,9.,9.,1.);vP=vN=fN=fC=vC=vec3(0);vQ=vL=vec2(0);vK=vec4(0);vS=0.;if(r>=int(iPage.z))return;
 uvec4 R=texelFetch(uRec,ivec2(int(iPage.x&3u)*${PAGE}+r,int(iPage.x>>2)),0);vec4 A=texelFetch(uPiece,ivec2(0,p),0),B=texelFetch(uPiece,ivec2(1,p),0),C=texelFetch(uPiece,ivec2(2,p),0),D=texelFetch(uPiece,ivec2(3,p),0),M=texelFetch(uPiece,ivec2(4,p),0),O=texelFetch(uPiece,ivec2(5,p),0),W=texelFetch(uPiece,ivec2(6,p),0);
 vec2 q=(vec2(R.x&65535u,R.x>>16)/65535.*2.-1.)*A.w;if(W.w>.5){vec2 g=vec2(dot(M.xy,q),dot(M.zw,q))+O.xy;if(any(lessThan(g,W.xy))||any(greaterThanEqual(g,W.xy+W.z)))return;}
 vec3 E=B.xyz,N=C.xyz,U=D.xyz,foot=A.xyz+E*q.x+N*q.y+U*(B.w+float(R.y&65535u)/65535.*C.w);uint s=(R.y>>16)&31u,from=(R.y>>21)&7u;float yaw=float(R.y>>24)/256.*6.2831853,seed=float(R.z>>25)/127.;
 vec3 S=vec3(sq(R.z&255u)*${WIDE}.,sq((R.z>>8)&255u)*${WIDE}.,sq((R.z>>16)&255u)*${HIGH}.),ca=c565(R.w&65535u),cb=c565(R.w>>16);float dist=length(foot),px=dist*uPix,go=D.w; // a pixel in metres; how much of it stands already
 float id=fract(float(r)*.7548777+seed*3.17);if(O.w<0.?id<-O.w:id>O.w)return; // one after the other comes or goes
 if(from==7u){float u=mix(.42,1.,fract(float(r)*.5698403+seed*5.3));go*=smoothstep(u-.05,u+.03,dist/(uTreeFar*clamp(.18+S.z*1.2/22.,.25,1.15)));} /* pictures of trees thin out over this stretch: as many crowns take over */
 else if(from>0u&&from<7u)go*=smoothstep(.86,1.,dist/(FROM[from]*uReach));if(go<=0.||S.z<uLeast)return;S.xy*=O.z;S.z*=go;
 vec3 eye=dot(uEye,uEye)>.5?uEye:-foot/dist,X,n=U;float a=1.,ht=0.;vec2 g=geoUV(normalize(uCam+foot));
 if(s==6u){vec3 T=normalize(cross(U,eye)+vec3(1e-5));float w=max(S.x,px*1.05);a=min(1.,S.x/w);float x=(v==0||v==3)?-.5:.5,y=v<2?0.:1.;X=foot+T*x*w+U*y*S.z;n=normalize(eye+U*.2);fN=n;fC=mix(cb,ca,y);ht=1.;}
 else if(s>2u&&s<6u){ // crowns: the outline of an egg, whatever side it is seen from
  vec3 T=normalize(cross(U,eye)+vec3(1e-5)),V=cross(eye,T);float up=clamp(dot(eye,U),0.,1.),ce=sqrt(1.-up*up),hw=S.x*.5,hh=S.z*.5,ry=sqrt(hh*hh*ce*ce+hw*hw*up*up);
  vec2 k=v==0?vec2(-.62,-.86):v==1?vec2(.02,-1.):v==6?vec2(.62,-.84):v==7?vec2(1.,.02):v==8?vec2(.56,.86):v==5?vec2(-.42,.94):v==3?vec2(-1.,.06):v==2?vec2(-.05,-.22):vec2(.10,.46);
  if(s==4u)k=mix(v==0?vec2(-.9,-.8):v==1?vec2(0.,-1.):v==6?vec2(.9,-.8):v==7?vec2(.48,.06):v==8?vec2(.05,1.):v==5?vec2(-.05,1.):v==3?vec2(-.48,.06):v==2?vec2(0.,-.3):vec2(0.,.3),k,up*up);
  if(s==5u)k=mix(v==0?vec2(-.05,-1.):v==1?vec2(0.,-1.):v==6?vec2(.05,-1.):v==7?vec2(1.,.62):v==8?vec2(.6,1.):v==5?vec2(-.6,1.):v==3?vec2(-1.,.62):v==2?vec2(0.,.45):vec2(0.,.8),k,up*up);
  float l=hash1(vec2(float(v)*7.3+seed*91.,q.x*.37+float(r)));k*=.80+.36*l;X=foot+U*hh+T*k.x*hw+V*k.y*ry+eye*(v==2||v==4?hw*.35:0.);float z=sqrt(max(0.,1.-min(1.,dot(k,k))));n=normalize(T*k.x*.9+V*k.y+eye*(z+.25)+U*.35);
  uint year=R.y>>24;vec3 leaf;if(year==0u)leaf=groundColour(g,cb,ca)*(.82+.40*fract(seed*7.7));else{ // the same leaves, tints and calendar as plants.js
   float T=tempAt(g,uCam+foot);vec3 st=year==2u?(uRise>.5?vec3(0.,.8-.8*smoothstep(uCold.x,uCold.y,T),1.-smoothstep(uCold.z,uCold.w,T)):vec3(1.-smoothstep(uCold.x,uCold.y,T),0.,1.-smoothstep(uCold.z,uCold.w,T))):year==3u?uDry:year==4u?uBrief:vec3(0);
   leaf=ca*mix(vec3(1),treeTint(vec4(0.,id,seed,0.)),.8);if(year>1u)leaf=turned(leaf,ca,cb,st.x,fract(seed*3.7+id),.5)*mix(vec3(1),vec3(1.35,1.18,.9),st.y);leaf=mix(leaf,vec3(.105,.088,.072),st.z*.8);vL.x=st.z;}
  fC=leaf;vC=leaf*(.94+.12*l);vQ=vec2(k.x*hw,k.y*ry);vL.y=id*97.+seed*13.;vK.x=1.;vK.w=smoothstep(-1.,.35,k.y);fN=n;ht=1.;}
 else{ // houses: the two walls and the roof that can be seen
  float cy=cos(yaw),sy=sin(yaw);vec3 L=E*cy+N*sy,Q=N*cy-E*sy;float sa=dot(eye,L)<0.?-1.:1.,sb=dot(eye,Q)<0.?-1.:1.,hw=S.x*.5,hd=S.y*.5,t=S.z,e=t,rb=-sb*hd,in_=0.;if(s==1u||s==2u){float rise=min(hd*.72,t*.45);e=t-rise;rb=0.;if(s==2u)in_=min(hw,hd);}
  float sink=min(2.5,.4+S.x*.05);bool far_=v==0||v==3||v==5||v==8;float x=far_?-sa*hw:sa*hw,y=v<4?sb*hd:v<6?rb:-sb*hd,z=(v==0||v==1||v==6)?-sink:(v==4||v==5)?t:e;if(v==4||v==5)x-=sign(x)*in_;if(s==7u){float f=v<2||v==6?1.:v==4||v==5?.35:.8;x*=f;y*=f;z=v<2||v==6?0.:v==4||v==5?t:t*.68;}
  X=foot+L*x+Q*y+U*z;float run=max(hd,.1),rs=t-e;n=v==0?Q*sb:v==6?L*sa:v==3?normalize(Q*sb*rs+U*run):v==5?normalize(-Q*sb*rs+U*run):in_>0.?normalize(L*sa*rs+U*max(in_,.1)):L*sa;if(s==0u&&(v==3||v==5))n=U;
  bool roof=v==3||v==5||(v==7&&in_>0.);fN=n;fC=(roof?ca:cb)*(.86+.28*fract(seed*5.3));ht=roof?1.:smoothstep(-.02,.75,z/max(t,1.));if(s==7u){fN=normalize(X-foot+U*.1);fC=ca;}}
 {float T=tempAt(g,uCam+foot);vS=1.-smoothstep(uSnow.x,uSnow.y,T);}if(vK.x<.5){vC=vec3(ht,0.,0.);vL.y=id*97.+seed*13.;if(s<3u)vQ=vec2(v==0||v==3?S.x:v==6||v==7?S.y:0.,v==2||v==3||v==7?S.z:0.);}vP=X;vN=n;vK.y=float((R.z>>24)&1u);vK.z=a;if(vK.x<.5)vK.w=seed;gl_Position=uVP*vec4(X,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const FAR_FS = COMMON + LIGHT + FOLIAGE + `
in vec3 vP;in vec3 vN;flat in vec3 fN;flat in vec3 fC;in vec3 vC;in vec2 vQ;flat in vec2 vL;flat in vec4 vK;flat in float vS;out vec4 o;uniform vec3 uUp;uniform float uLampOn;
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+1.),f.x),f.y);}
void main(){if(vK.z<.99&&ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588)>vK.z)discard;
if(vL.x>.01&&ign(gl_FragCoord.yx+mod(uFrame,16.)*3.7+vL.y)<vL.x*.62)discard; // bare crowns let the ground through
#ifdef DEPTH
 o=vec4(1);
#else
 bool crown=vK.x>.5;vec3 n=normalize(crown?vN:fN),V=-normalize(vP),c=crown?vC:fC;float mu=dot(uUp,uSun),nt=smoothstep(.04,-.06,mu),ao=crown?1.:mix(.62,1.,vC.x),au=dot(n,uUp),nl=dot(n,uSun);if(au>.35)c=mix(c,vec3(.80,.84,.90),vS*(crown?.55:.85));
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu),K=skyAmbient(mu)*3.1;float s=shadow(vP,n),d=crown?max(nl,0.)*.80+.20*max(mu,0.):max(nl,0.);
 vec3 res=c*(L*s*d*3.1*(crown?.86:1.)+K*(.62+.38*au)*ao+L*.17*max(mu,0.)*(1.-au));if(crown)res+=c*L*vec3(.16,.15,.05)*s*sat(.3-nl);
 if(vK.y>.5){vec3 R=reflect(-V,n);float F=.05+.95*pow(1.-max(dot(n,V),0.),5.);res=mix(res,skyAmbient(mu)*mix(vec3(.55,.5,.45),vec3(2.3,2.5,2.8),smoothstep(-.12,.10,dot(R,uUp))),.45*F+.05);}
 if(crown){float px=length(vP)*uPix,m=vn(vQ/3.6+vL.y);c*=mix(1.,.62+.76*m,sat(1.6-px/3.));res=lightPlant(c,1.-vS*.5,n,mix(.42,1.,vK.w)*mix(1.,.7+.5*m,sat(1.6-px/3.)),s,V,uUp,uGloss);}
 else if(nt>0.&&au<.5&&vK.y>-1.){ // windows, a room each: near ones one by one, far ones as the light of the whole house
  vec2 q=vQ/vec2(3.3,3.05),f=fract(q);float px=max(length(dFdx(vQ)),length(dFdy(vQ))),far=smoothstep(.7,2.2,px),r=hash1(floor(q)+vL.y),w=step(r,uLampOn)*step(abs(f.x-.5),.19)*step(abs(f.y-.55),.22)*(.5+r/max(uLampOn,.05)),all=uLampOn*.16*(.35+1.3*vK.w);
  res+=mix(vec3(1.,.66,.34),vec3(.92,.88,.82),step(.7,fract(vL.y*.37+floor(q.y)*.31)))*mix(w,all,far)*nt*.30;}
 o=vec4(res+c*vec3(.006,.0075,.01)*uMoonLit*nt,1.);
#endif
}`;
