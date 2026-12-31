// Streets: road surfaces with markings drawn analytically (sharp at any distance), instanced props, and wires.
// Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { LIGHT } from './air.js'; import { LAMPS } from './glow.js'; import { MIRROR } from './mirror.js';
import { GROUND } from './ground.js';
export const ROAD_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec2 aUV;layout(location=2)in vec4 aA;layout(location=3)in vec4 aB;uniform mat4 uVP;uniform vec3 uBase;uniform vec3 uUp;uniform sampler2D uSoil;out vec3 vS;out vec3 vP;out vec2 vUV;out vec2 vJ;flat out vec4 vA;flat out float vSeed;flat out vec2 vX;
void main(){vP=uBase+aPos+uUp*.015;vS=textureLod(uSoil,geoUV(normalize(uCam+vP)),0.).rgb;vS*=vS;vUV=aUV;vA=aA;vJ=aA.yz/8.;vSeed=aB.x;vX=aB.yz;gl_Position=overz(uVP*vec4(vP,1.));}`; // pulled a little towards the eye: the surface lies on terrain of the same shape
export const ROAD_FS = COMMON + LIGHT + LAMPS + MIRROR + GROUND + `
in vec3 vP;in vec3 vS;in vec2 vUV;in vec2 vJ;flat in vec4 vA;flat in float vSeed;flat in vec2 vX;out vec4 o;uniform vec3 uUp;uniform float uSnowT;uniform sampler2D uNoise;
uniform vec3 uTone;uniform vec3 uDirt;uniform vec3 uPave;uniform vec3 uKerb[2];uniform vec4 uRoad;uniform vec4 uLine;uniform vec4 uLine2;uniform vec3 uCentre;uniform vec3 uEdge;uniform vec4 uLamp;uniform vec3 uLampC;uniform vec4 uKind;uniform float uDeck;uniform vec4 uStay; /* solid line: colour, narrowest half width with a centre line */ // road: wear, concrete, shoulder m, shoulder kind; line: dash, gap, solid share, width; line2: edge dash, gap, minor share, worn; lamp: spacing, height, on; kind: pavement surface, left, double, centre on (0) edge on (.5)
/** the paint of a cycle way: k 0 none */
vec3 cyc(float k,vec3 c){return k<.5?c:mix(k<1.5?vec3(.235,.075,.055):k<2.5?vec3(.06,.20,.09):vec3(.05,.13,.30),c,.25);}
float band(float d,float w,float a){return smoothstep(w+a,w-a,abs(d))*min(1.,w/a*.9);}
float dash(float v,float on,float off,float a){if(off<.01)return 1.;float P=on+off,x=mod(v,P);return mix(smoothstep(-a,a,x)*smoothstep(on+a,on-a,x)+smoothstep(P-a,P+a,x),on/P,smoothstep(on*.4,on*1.2,a));}
void main(){float dist=length(vP),fade=uDeck>.5?1.:smoothstep(860.,560.,dist);if(fade<=0.)discard;float px=dist*uPix;vec3 V=-vP/dist;float gr=max(dot(V,uUp),.02);float a=max(fwidth(vUV.x),1e-4)*.7,al=max(fwidth(vUV.y),1e-4)*.7;
 float hw=vA.x/8.,code=vA.w,ty=mod(code,4.),rank=mod(floor(code/4.),8.),one=mod(floor(code/32.),2.),lit=mod(floor(code/64.),2.),town=step(128.,code),u=vUV.x,v=vUV.y,mu=dot(uUp,uSun);vec2 q=vec2(u,v);vec4 n1=texture(uNoise,q/7.+vSeed*.37),n2=texture(uNoise,q.yx/2.1),n3=texture(uNoise,q/vec2(31.,83.)+vSeed*.11),nf=texture(uNoise,mat2(.8,.6,-.6,.8)*q*.61);float near=sat(.03/px);
 vec3 c;float A=1.,gloss=0.;vec3 Px=dFdx(vP),Py=dFdy(vP);vec2 gx=dFdx(q),gy=dFdy(q),dn=vec2(0);float det=gx.x*gy.y-gy.x*gx.y,fp=max(sqrt(length(gx)*length(gy)),1e-4),hg=.5,shd=0.,ro=.5;vec3 Eu=normalize((Px*gy.y-Py*gx.y)*sign(det)),Ev=normalize((Py*gx.x-Px*gy.x)*sign(det)); // directions across and along the road
 vec3 dirt=mix(uDirt,vS*1.12,.8)*(.85+.3*n3.r);dirt=mix(dirt,vec3(dot(dirt,vec3(.3,.55,.15))),.35+.45*town); /* in towns mostly rubbed stone and soot */ /* trodden and littered, never as pure as the soil */vec2 st=vec2(dot(uSun,Eu),dot(uSun,Ev))/max(mu,.22); // the earth of this place, dusted pale
 float apron=step(6.5,rank);if(ty<.5&&rank>5.5&&rank<6.5){ // a railway: ballast, sleepers and rails. vA.y: gauge in cm, vA.z: tracks, + 4 for sleepers of concrete
  float two=step(1.5,mod(vA.z,4.)),x=two>.5?abs(u)-2.:u,g=vA.y*.005+.036;vec3 tn=mix(vec3(.185,.172,.160),vS,.12);c=tn*(.62+.55*n1.r);stones(q,.06,.85,fp,st,tn,c,dn,hg,shd);stones(q+3.1,.026,.6,fp,st,tn,c,dn,hg,shd);c*=mix(vec3(1),vec3(.80,.66,.54),band(abs(x)-g,.30,a)*.75);
  float sl=smoothstep(.13+al,.13-al,abs(mod(v,.62)-.31))*smoothstep(1.30+a,1.30-a,abs(x));sl=mix(sl,.40*smoothstep(1.3+a,1.3-a,abs(x)),smoothstep(.2,.5,al));vec3 wood=vA.z>3.5?vec3(.25,.24,.225):vec3(.075,.058,.045);c=mix(c,wood*(.75+.5*n2.g),sl*(.55+.4*n1.g));dn*=1.-sl;
  c=mix(c,vec3(.24,.21,.19),band(abs(x)-g,.036,a));A=smoothstep(hw+.25,hw-.15,abs(u)+(n2.g-.5)*.4);
 }else if(ty<.5){float conc=step(fract(vSeed*.6180),uRoad.y);c=mix(uTone,uTone*1.45+.03,conc);c*=(.88+.24*n1.r);grain(q,fp,.007,.30,c,dn);dn*=.6;
  float lanes=max(1.,floor(hw*2./3.3+.35)),lw=hw*2./lanes,lx=abs(fract((u+hw)/lw)-.5)*lw+apron*9.;c*=1.-.13*smoothstep(.5,.1,abs(lx-.78))*uRoad.x*1.6;c*=1.-.10*smoothstep(.35,.0,lx)*uRoad.x;
  float pt=step(1.-uRoad.x*.30,hash1(floor(vec2(u/1.7+vSeed,v/5.3))+vSeed));c*=mix(1.,.80,pt*(1.-conc)); // patches
  float cr=smoothstep(.028,.0,abs(n1.g-.5))*smoothstep(.45,.65,n3.b)*uRoad.x;c*=1.-.55*cr*sat(.05/px);if(conc>.5)c*=1.-.45*max(band(mod(v+2.25,4.5)-2.25,.012,al),band(u,.012,a));
  c=mix(c,dirt*.8,smoothstep(hw-1.4,hw+.1,abs(u)+(n1.b-.5)*1.6+(n2.g-.5)*.5)*sat(uRoad.x*1.3)*(1.-town*.55)); /* dust creeps in from the edges; towns are swept */
  {vec4 ph=texture(uNoise,q/vec2(3.1,4.3)+vSeed*.53);float broke=smoothstep(.55,.85,uRoad.x);c=mix(c,dirt*.55,smoothstep(.66,.70,ph.r*.7+n2.g*.3)*broke*sat(.3/a));c*=1.-.22*smoothstep(.55,.8,n3.g)*uRoad.x;}
  if(px<.12){float ur=mix(.45,1.,town),e=hw-abs(u); // near the eye: the stones in the tar, joints and sealed cracks, covers, gutters and their drains, rubber before the lights
   {vec3 tn=mix(c*1.35,vec3(.30,.29,.27),.35);float k=conc>.5?.10:.42;vec2 d0=dn;stones(q+11.3,.017,k,fp,st,tn,c,dn,hg,shd);stones(q+5.7,.009,k*1.3,fp,st,tn*1.1,c,dn,hg,shd);dn=mix(d0,dn,.35);shd*=.3;}
   if(conc<.5&&lanes>1.5)c*=1.-.35*band(lx-lw*.5+.05+(n2.r-.5)*.06,.012,a)*uRoad.x; /* the joint between two passes of the paver */
   {float t=n1.g*.7+n3.r*.3,s=band((t-.5)*3.2,.020,a*.35)*smoothstep(.50,.62,n3.a)*uRoad.x*(1.-conc),s2=band(v-floor(v/17.+.5)*17.-(n1.r-.5)*1.6,.035,al)*step(.55,hash1(vec2(floor(v/17.+.5),vSeed)))*uRoad.x*(1.-conc);s=max(s,s2)*sat(.05/px);c=mix(c,vec3(.020,.020,.021),s*.85);gloss=max(gloss,s*2.5);dn*=1.-s;} /* cracks filled with tar */
   float jn=smoothstep(26.,4.,vJ.x)*smoothstep(1.,3.,vJ.x)*step(1.5,rank);c*=1.-.30*jn*smoothstep(.34,.10,abs(lx-.80))*(.4+.9*n3.g)*sat(uRoad.x*1.5+.3);
   if(town>.5&&conc<1.5){float gw=.32,in_=smoothstep(gw+a,gw-a,e);if(in_>0.&&rank>.5){vec3 gc=vec3(.27,.265,.25)*(.72+.45*n1.r)*(1.-.4*uRoad.x);gc*=1.-.5*band(mod(v+1.5,3.)-1.5,.008,al);c=mix(c,gc,in_*.9);c=mix(c,dirt*.55,in_*smoothstep(.12,.0,e)*.7);
     float dv=mod(v+vSeed*13.,27.)-13.5,box=smoothstep(.27+al,.27-al,abs(dv))*smoothstep(.17+a,.17-a,abs(e-.18));float slot=step(.5,fract(dv*13.));c=mix(c,mix(vec3(.085,.083,.08),vec3(.006),mix(slot,.5,smoothstep(.01,.04,al))),box);}
    float mk=floor(v/37.),mh=hash1(vec2(mk,vSeed*3.1));if(mh>.45){vec2 o=vec2(u-(floor(mh*7.)-1.5)*.38*min(hw,3.),v-(mk+.3+.4*fract(mh*17.))*37.);float r=length(o);if(r<.42){float rim=smoothstep(.335+a,.335-a,r),pl_=step(.5,fract(o.x*14.))*step(.5,fract(o.y*14.));vec3 mc=vec3(.13,.115,.10)*(.7+.5*n2.r)*(1.+.35*(mix(pl_,.25,smoothstep(.01,.04,a))-.25));c=mix(c,vec3(.022),smoothstep(.40+a,.40-a,r));c=mix(c,mc,rim);dn*=1.-rim;gloss=mix(gloss,1.3,rim);}}}}
  // paint
  float jS=vJ.x,jA=vJ.y,open=smoothstep(.0,.25,jA),W=uLine.w*.5,wr=1.-uLine2.w*smoothstep(.30,.62,n1.b*.6+n2.r*.4)*(.6+.4*near);wr*=1.-.35*uLine2.w;float mine=rank>1.5||fract(vSeed*.7548)<uLine2.z?1.:0.;vec3 paint=vec3(0);float m=0.;
  bool wide=one<.5&&hw>5.9&&rank>2.5;float zeb=town*step(1.5,rank)*step(.35,fract(vSeed*.31+floor(v/90.)*.37)),cz=step(.8,jA)*step(jA,3.8)*zeb;
  if(mine>.5){float run=hash1(vec2(floor(v/110.),vSeed)),solid=step(run,uLine.z);float cl=0.;
   if(uKind.w>.5&&one<.5&&hw>max(2.4,uStay.w)){float dd=uKind.z>.5||wide?band(abs(u)-.13,W,a):band(u,W,a);cl=mix(band(u,W,a)*dash(v,uLine.x,uLine.y,al),dd,max(solid,wide?1.:0.));cl=mix(cl,uKind.z>.5?dd:band(u,W,a),smoothstep(22.,20.,jS));}m=max(m,cl);paint=mix(paint,mix(uCentre,uStay.rgb,max(solid,smoothstep(22.,20.,jS))),cl);
   float ll=0.;if(one>.5&&lanes>1.5){float x=(u+hw)/lw,k=floor(x+.5);if(k>.5&&k<lanes-.5)ll=band((x-k)*lw,W,a)*dash(v,uLine.x,uLine.y,al);}else if(wide)ll=band(abs(u)-hw*.52,W,a)*dash(v,uLine.x,uLine.y,al);m=max(m,ll);paint=mix(paint,vec3(.78),ll);
   if(uKind.w>1.5||(uKind.w<1.&&uKind.w>.4)){float eo=town>.5&&rank<2.5?0.:1.,e=band(abs(u)-(hw-.28),W,a)*dash(v,uLine2.x,uLine2.y,al)*eo;m=max(m,e);paint=mix(paint,uEdge,e);}}
  m*=open*(1.-cz);float z=cz*smoothstep(.25+a,.25-a,abs(mod(u,1.)-.5))*step(abs(u),hw-.35);z=mix(z,cz*.5,smoothstep(.3,1.,a));paint=mix(paint,vec3(.80),z);m=max(m,z);
  float dir=sign(dFdy(vJ.x)*dFdy(v)+dFdx(vJ.x)*dFdx(v)),sd=u*dir*(uKind.y>.5?1.:-1.),sj=zeb>.5?4.9:.5,sl=town*max(mine,step(.5,rank))*step(0.,sd+(one>.5?99.:0.))*step(abs(u),hw-.3)*smoothstep(sj-.02,sj+.02,jS)*smoothstep(sj+.42,sj+.38,jS)*step(jS,30.);if(vJ.x<30.){paint=mix(paint,vec3(.78),sl);m=max(m,sl);}
  {float in2=sd+(one>.5?99.:0.);if(town>.5&&mine>.5&&rank>1.5&&lanes>3.5&&in2>0.&&vJ.x>7.&&vJ.x<22.&&open>.5){float k=floor((u+hw)/lw),x=u+hw-(k+.5)*lw,y=(vJ.x-9.),lft=k<.5||k>lanes-1.5?1.:0.; /* arrows on the lanes before a crossing */
    float ar=smoothstep(.075+a,.075-a,abs(x))*smoothstep(-.02,.05,y-1.1)*smoothstep(3.6,3.5,y),hd=smoothstep(a,-a,abs(x)-.34*sat(y/1.15))*step(0.,y)*step(y,1.15);if(lft>.5){float sg=k<.5?-1.:1.;vec2 p2=vec2(x*sg,y-1.9);ar=max(ar*step(1.8,y),smoothstep(.075+a,.075-a,abs(p2.y))*step(0.,p2.x)*step(p2.x,.45));hd=smoothstep(a,-a,abs(p2.y)-.34*sat((.95-p2.x)/.5))*step(.45,p2.x)*step(p2.x,.95);}float w_=max(ar,hd);m=max(m,w_);paint=mix(paint,vec3(.78),w_);}}
  float cy=mod(vX.x,4.);if(cy>.5&&cy<1.5&&town>.5){float x=hw-abs(u);c=mix(c,cyc(floor(vX.x/4.),c)*(.8+.4*n1.r),smoothstep(1.5+a,1.5-a,x)*(1.-cz));float e=band(x-1.5,.06,a)*dash(v,1.,1.,al)*open;m=max(m*step(x,99.),e);paint=mix(paint,vec3(.78),e);}
  c=mix(c,paint*(.82+.2*n2.g),m*wr*.95);if(vX.y>.5&&town>.5){float g=vX.y*.005,x=abs(abs(u)-1.55),d=abs(x-g);c=mix(c,vec3(.16,.155,.15)*(.8+.4*n1.r),band(d,.16,a)*.55);c=mix(c,vec3(.33,.32,.31),band(d-.0,.032,a));c*=1.-.8*band(x-g+.055,.022,a);}gloss=.35;A=smoothstep(hw+.0,hw-.03-a,abs(u)+(n2.g-.5)*.10*(1.-town)*2.);
 }else if(ty<1.5){float w=hw,rut=smoothstep(.45,.15,abs(abs(u)-.78));c=dirt*(.74+.5*n1.r)*(1.-.16*rut*(.5+n3.g));c*=1.+(nf.r-.5)*.4*near;ro=.45;{float k=.22*(1.-.7*rut);vec3 tn=mix(vec3(.24),vS,.6);stones(q,.075,k,fp,st,tn,c,dn,hg,shd);stones(q+3.1,.026,k*2.,fp,st,tn,c,dn,hg,shd);grain(q,fp,.003,.42,c,dn);}c=mix(c,c*vec3(.55,.62,.35),smoothstep(.40,.0,abs(u))*smoothstep(.5,.75,n1.g)*step(rank,.5)*.6);A=smoothstep(w,w-.9,abs(u)+(n1.b-.5)*1.4);
 }else if(ty<2.5){float x=abs(u)-hw;int k=int(uKind.x+.5);c=uPave*.8*(.86+.28*n1.r)*(1.+(nf.g-.5)*.4*near);float ga=max(a,al);
  if(k==0){float g=max(band(mod(x+.25,.5)-.25,.006,a),band(mod(v+.25,.5)-.25,.006,al));c*=(1.-.4*g)*mix(1.,.9+.2*hash1(floor(vec2(x*2.,v*2.))+vSeed),sat(.3/ga-.3));}
  else if(k==1)c*=1.-.45*band(mod(v+.75,1.5)-.75,.01,al);
  else if(k==2){vec2 b=vec2(v/.2,x/.1);b.x+=mod(floor(b.y),2.)*.5;c*=mix(1.,.76+.48*hash1(floor(b)+vSeed),sat(.08/ga-.3))*(1.-.3*max(band(mod(x+.05,.1)-.05,.005,a),0.));}
  else if(k==4){float r=sin(v*2.1)*.35;vec2 b=floor(vec2(x+r,v)/.09);c*=mix(1.,.8+.4*hash1(b),sat(.06/ga-.2));c=mix(c,vec3(.045),smoothstep(.06,.02,abs(abs(x-.9+r)-.28))*.7*sat(.1/ga));}
  else if(k>=5){c=mix(c,c*vec3(.7,.95,.5),smoothstep(.4,.7,n1.b));}
  if(mod(vX.x,4.)>1.5){float cw=smoothstep(.75-a,.75+a,x)*smoothstep(2.15+a,2.15-a,x);float pk=floor(vX.x/4.);vec3 cc=cyc(pk,vec3(.075));if(pk>.5&&pk<1.5){vec2 b=vec2(v/.2,x/.1);b.x+=mod(floor(b.y),2.)*.5;cc=vec3(.215,.092,.068)*mix(1.,.8+.4*hash1(floor(b)+vSeed),sat(.08/ga-.3));}c=mix(c,cc*(.85+.3*n1.r),cw);c=mix(c,vec3(.6),max(band(x-.75,.04,a),band(x-2.15,.04,a))*.7);}
  c*=1.-.25*smoothstep(.62,.8,n1.b)*uRoad.x*2.;float kb=smoothstep(.17+a,.17-a,x),alt=step(.5,fract(v*.5));vec3 kc=mix(uKerb[0],uKerb[1],mix(alt,.5,smoothstep(.3,1.2,al)))*(.8+.3*n1.g);kc=mix(kc,uPave*.75,.3+.45*smoothstep(.35,.65,n3.r*.5+n1.b*.5)); /* paint fades and wears off */c=mix(c,kc,kb);c*=1.-.55*smoothstep(.05+a,.0,x)*sat(.1/a);float cz=step(.8,vJ.y)*step(vJ.y,3.8);c*=1.-.1*cz*step(x,.5);
 }else{float x=abs(u)-hw,sh=uRoad.z;int k=int(uRoad.w+.5);c=(k==0?mix(dirt,vec3(.30,.29,.27),.6):dirt)*(.76+.48*n1.r)*(1.+(n2.r-.5)*.35*near);ro=.5;{float g=k==0?.8:.25;vec3 tn=mix(vec3(.26),vS,.5);stones(q,.075,g*.6,fp,st,tn,c,dn,hg,shd);stones(q+3.1,.026,g*1.4,fp,st,tn,c,dn,hg,shd);grain(q,fp,.003,.42,c,dn);}A=smoothstep(sh,sh*.25,x+(n1.b-.5)*sh*1.1)*(k==2?.45*smoothstep(.45,.6,n2.b):.92);if(uDeck>.5){c=vec3(.33,.32,.30)*(.85+.25*n1.r);dn=vec2(0);shd=0.;}}
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu);float s=shadow(vP,uUp),nt=smoothstep(.04,-.06,mu);c=mix(c,vec3(.80,.84,.9),uSnowT*(ty<.5?.30*smoothstep(.3,.7,n1.g):.85));float rain=textureLod(uWeather,geoUV(normalize(uCam+vP)),0.).b*uCloudOn*(1.-uSnowT),damp=smoothstep(.02,.25,rain);c*=mix(1.,.55,damp);vec3 N;if(uDeck>.5&&ty>2.5){N=normalize(cross(Px,Py));if(dot(N,V)<0.)N=-N;}else N=normalize(uUp+Eu*dn.x+Ev*dn.y);float nl=max(dot(N,uSun),0.)*step(-.02,mu);
 vec3 res=c*(L*nl*s*3.1*(1.-.85*shd)*facing(nl,max(dot(N,V),.04),dot(V,uSun),ro)+skyE(N,uUp,mu)*3.1);{float F=.02+.98*pow(1.-max(dot(uUp,V),0.),5.);float pud=damp*(.35+.65*smoothstep(.45,.6,n1.r));vec3 sk_=skyR(reflect(-V,N),uUp,mu)*.55;if(damp>.1&&F>.03){vec4 m_=mirror(vP,reflect(-V,normalize(mix(N,uUp,.7*pud))),uUp,.22*(1.-.7*pud));sk_=mix(sk_,m_.rgb,m_.a);}res+=sk_*F*pud*A;}
 vec3 H=normalize(V+uSun);res+=L*s*pow(max(dot(H,uUp),0.),40.)*gloss*.07*(.5+n1.r);
 if(nt>0.){if(uDeck<.5){res+=c*lampLight(vP,N)*nt;res+=lampShine(N,V,.03,mix(.62,.14,damp))*nt*(.3+.7*damp);}
  else if(lit>.5&&uLamp.x>1.){float st=uLamp.x*(rank<1.5?uLamp.z:1.),ph=mod(v,st),d0=min(ph,st-ph);float uo=abs(u)-hw*.55,h2=uLamp.y*uLamp.y,e=0.;for(int k=0;k<2;k++){float d=k==0?d0:st-d0;float r2=d*d+uo*uo*.6+h2;e+=h2*uLamp.y/(r2*sqrt(r2));}res+=c*uLampC*e*.075*nt;}} // on a bridge: the map of light holds the ground below it
 o=vec4(res,A*fade);}`;
export const PROP_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec4 aCol;layout(location=3)in vec2 aUV;uniform highp usampler2D uPick;uniform highp sampler2D uThings;uniform uvec4 uAt[128];uniform vec4 uOwn;
#ifdef DRAWS
#define DRAW gl_DrawID
#else
uniform int uDraw;
#define DRAW uDraw
#endif
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;out vec3 vP;out vec3 vN;out vec4 vC;out vec2 vUV;out vec3 vL;flat out vec3 vT;flat out float vR;
void main(){vec4 iP=vec4(0),iS=uOwn;/* position, yaw; scale, packed colour */float near=0.;if(uOwn.x==0.){uint w=uAt[DRAW>>2][DRAW&3];int g=int(w&0xffffffu)+gl_InstanceID,k=int(texelFetch(uPick,ivec2(g&2047,g>>11),0).r)*2;ivec2 q=ivec2(k&2047,k>>11);iP=texelFetch(uThings,q,0);iS=texelFetch(uThings,q+ivec2(1,0),0);near=float(w>>24)*.05;}float yaw=iP.w;vec2 tip=vec2(0);if(yaw>500.){float w=yaw-1000.,k=floor((w+.5)/512.),kb=floor((k+.5)/481.);yaw=(w-512.*k)*.012271846;tip=vec2((k-481.*kb-240.)*.002,(kb-30.)*.012);} /* a vehicle on a slope: lean() of things/vehicles.js */float c=cos(yaw),s=sin(yaw);vec3 q=aPos*iS.xyz,m=aNor/iS.xyz;q.z+=dot(q.xy,tip);vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z),n=vec3(m.x*c-m.y*s,m.x*s+m.y*c,m.z);vP=uBase+iP.xyz+uEast*p.x+uNorth*p.y+uUp*p.z;vN=normalize(uEast*n.x+uNorth*n.y+uUp*n.z);vC=aCol;vUV=aUV;vL=q;float k=iS.w;vT=lin(vec3(floor(k/65536.),mod(floor(k/256.),256.),mod(k,256.))/255.);vR=hash1(iP.xy*.37+yaw);gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);if(length(uBase+iP.xyz)<near)gl_Position=vec4(9.,9.,9.,1.);}`; // nobody stands inside a car
export const PROP_FS = COMMON + LIGHT + LAMPS + MIRROR + `
in vec3 vP;in vec3 vN;in vec4 vC;in vec2 vUV;in vec3 vL;flat in vec3 vT;flat in float vR;out vec4 o;uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform sampler2D uNoise;uniform sampler2D uAtlas;
void main(){int m=int(vC.a*255./10.+.5);vec4 tx=vec4(1);if(m==9||m==13||m==14)tx=texture(uAtlas,vUV);if(m==9&&tx.a<.5)discard;
#ifdef DEPTH
 o=vec4(1);}
#else
 vec3 n=normalize(vN),V=-normalize(vP);float mu=dot(uUp,uSun),dist=length(vP),px=dist*uPix;if(dot(n,V)<0.)n=-n;vec3 c=lin(vC.rgb),glow=vec3(0);float gloss=0.,spec=60.,coat=0.,nt=smoothstep(.04,-.06,mu),thin=0.;vec4 nz=texture(uNoise,(abs(dot(n,uUp))>.6?vL.xy:vL.xz+vL.yy)/3.+vR);
 if(m==0)c*=.88+.24*nz.r;                                    // plain
  else if(m==15){float t=clamp(vC.r*6.+(fract(vR*7.31)-.5)*vC.g*4.,0.,6.);c=lin(t<3.?mix(vec3(.94,.80,.73),vec3(.71,.48,.32),t/3.):mix(vec3(.71,.48,.32),vec3(.27,.16,.10),t/3.-1.));} // skin of people: mean and spread of the place are in the colour of the mesh, each one has a shade of their own
  else if(m==16){vec3 P[6]=vec3[6](vec3(.14,.15,.18),vec3(.18,.25,.36),vec3(.36,.42,.50),vec3(.54,.48,.37),vec3(.33,.32,.30),vec3(.25,.27,.21));c=lin(P[int(fract(vR*13.7)*6.)])*(.85+.3*nz.r);} // trousers and skirts
  else if(m==17){float t=vC.r*6.,k=fract(vR*3.17);c=lin(t<1.6&&k<.5?(k<.14?vec3(.54,.42,.26):k<.3?vec3(.30,.20,.13):vec3(.17,.11,.08)):vec3(.09,.07,.055));} // hair
 else if(m==1)c*=vT*(.85+.3*nz.r);                           // takes the instance colour
 else if(m==2){c*=mix(vT,vec3(dot(vT,vec3(.3,.55,.15))),.18);float metal=step(.45,fract(vR*5.77)),fl=hash1(floor(vL.xy*380.)+floor(vL.zx*380.)),face_=max(dot(n,V),0.);c*=mix(1.,.70+.42*face_*face_,metal)*(1.+metal*(fl-.5)*.5*sat(.004/px)); /* flakes: brighter where one looks straight on */float splash=smoothstep(.62,.18,vL.z)*(.35+.65*nz.g)+.10*nz.r;c=mix(c,vec3(.20,.175,.145),splash*mix(.10,.62,fract(vR*9.31))*.8);gloss=.95*(1.-splash*.55);spec=900.;coat=1.;}   // car paint: colour, flakes, clear coat, and the dirt of the road from below
 else if(m==3){float in_=smoothstep(.2,-.5,dot(V,uUp));c=mix(vec3(.016,.020,.022),vec3(.05,.047,.043),(.35+.65*nz.g)*.5*(1.-in_));gloss=1.;spec=1400.;coat=1.;}   // glass, and dimly what is behind it
 else if(m==4){gloss=.5;spec=120.;}                          // metal
 else if(m==5){glow=c*6.;}                                   // lamp head, head light
 else if(m==6){glow=c*1.2;}                                  // tail light
 else if(m==7){vec4 l=texture(uNoise,(vL.xz+vL.yx)*1.7+vR),l2=texture(uNoise,(vL.xz+vL.yy)*.45);c*=(.45+1.1*l.r*(.6+.8*l2.g));n=normalize(n+(l.rgb-.5)*1.3);thin=.4;} // hedge
 else if(m==8){float a=px*.7,y=vL.z,x=vL.x+vL.y;vec2 b=vec2(x/.4,y/.2);b.x+=mod(floor(b.y),2.)*.5;float g=max(smoothstep(.012+a,.012-a,abs(fract(b.y-.5)-.5)*.2),smoothstep(.012+a,.012-a,abs(fract(b.x-.5)-.5)*.4))*sat(.08/a-.4);c*=(.88+.24*nz.g)*mix(1.,.86+.28*hash1(floor(b)),sat(.15/a-.4))*(1.-.35*g);} // concrete blocks
 else if(m==9){if(gl_FrontFacing){c=lin(tx.rgb);gloss=.12;}else c=lin(vC.rgb);} // sign face, its back in the colour of the mesh
 else if(m==10){float a=px*.7;c*=mix(1.,.76+.3*sin((vL.x+vL.y)*60.),sat(.04/a-.3))*(1.-.3*smoothstep(.55,.75,nz.g));gloss=.2;}   // profiled sheet
 else if(m==11){float a=px*.7;float d=min(abs(fract((vL.x+vL.y+vL.z)/.07)-.5),abs(fract((vL.x+vL.y-vL.z)/.07)-.5))*.07;if(a<.05&&d>.006+a*.3&&dist<40.)discard;if(a>=.05||dist>=40.){if(hash1(gl_FragCoord.xy)>.32)discard;}} // wire mesh
 else if(m==12)c*=mix(1.,.80+.4*hash1(floor(vec2(vL.x/.11,3.))+vR),sat(.06/px-.2))*(.85+.3*nz.r); // boards
 else if(m==13){float k=tx.a,y=dot(vT,vec3(.3,.55,.15));vec3 ink=y>.22?(vR<.4?vec3(.02):vR<.7?vec3(.40,.02,.02):vR<.9?vec3(.02,.05,.28):vec3(.01,.16,.05)):vR<.3&&y<.12?vec3(.85,.60,.05):vec3(.85);c=mix(vT,ink,k)*(.9+.2*nz.r);glow=c*.35;} // letters on a board of the instance colour
 else if(m==14)c=mix(c*(.88+.24*nz.r),lin(tx.rgb),tx.a); // letters on what the mesh is made of
 else if(m==18){vec4 a=texture(uNoise,(vL.xz+vL.yy*.7)/23.+vR),b=texture(uNoise,(vL.yz+vL.xx*.6)/5.3+vR*3.),d=texture(uNoise,(vL.xy+vL.zz*.5)/1.3);float bed=texture(uNoise,vec2(vL.z/11.+a.r*.3,vR)).r;c*=vT*(.45+.6*a.r+.4*b.g)*(.78+.44*d.r)*(.72+.5*bed);c=mix(c,c*vec3(.56,.52,.47),smoothstep(.55,.7,b.b)*.6);c=mix(c,vec3(.085,.10,.045),smoothstep(.45,.9,dot(n,uUp))*smoothstep(.50,.66,a.g)*.55*(1.-smoothstep(1.35,1.9,vT.r/max(vT.b,.01))));n=normalize(n+(b.rgb-.5)*.9+(d.rgb-.5)*.7);} // rock: beds, varnish, moss on what is level unless the rock is a red one of dry lands
 else if(m==19){vec4 a=texture(uNoise,(vL.xz+vL.yy*.6)/41.+vR),b=texture(uNoise,(vL.xy+vL.zz)/6.);float top=smoothstep(.40,.8,dot(n,uUp)),bn=texture(uNoise,vec2(vL.z/17.+a.r*.12,vR)).r;c*=mix(mix(vec3(.66,.80,.87),vec3(.22,.52,.68),smoothstep(.48,.70,bn+(a.g-.5)*.5)*.8+.2*smoothstep(3.,0.,vL.z)),vec3(.84,.88,.92),top);n=normalize(n+(b.rgb-.5)*.55*(1.-top)+(a.rgb-.5)*.3);gloss=.35*(1.-top);spec=80.;} // ice: blue where dense and old, snow on top
 else if(m==20){c=vec3(.01);gloss=1.;spec=2000.;} // a mirror
 if(dot(n,uUp)>.6&&m!=5&&m!=19)c=mix(c,vec3(.8,.84,.9),uSnowT*.8);
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu),R=reflect(-V,n);float s=shadow(vP,n),au=dot(n,uUp),nl=max(dot(n,uSun),0.),F=.05+.95*pow(1.-max(dot(n,V),0.),5.);nl=mix(nl,sat((dot(n,uSun)+.4)/1.4)*.8,thin);if(m==20)F=.92;
 vec3 res=c*(L*s*nl*3.1+skyE(n,uUp,mu)*3.1);vec3 sky=skyR(R,uUp,mu);if(coat>.5){float h=dot(R,uUp),st=smoothstep(.02,.22,h+.10*(texture(uNoise,R.xy*.7+vR).r-.5));sky=mix(vec3(dot(sky,vec3(.3,.6,.1)))*vec3(.34,.33,.31),sky,st);}if(gloss>.05&&nt>0.)sky+=nightEnv(vP,R)*nt; if(gloss>.3){vec4 m_=mirror(vP,R,n,m==4?.15:.01);sky=mix(sky,m_.rgb,m_.a);}/* what stands around and is not in the picture is darker than the sky: that line along the flanks makes paint look like paint */res=mix(res,res*(1.-F*gloss)+sky*F*gloss,1.)+sky*gloss*.05+L*s*pow(max(dot(R,uSun),0.),spec)*gloss*4.;
 if(nt>0.){res+=c*lampLight(vP,n)*nt;if(gloss>.05)res+=lampShine(n,V,coat>.5?.05:.3,coat>.5?.05:.35)*gloss*nt;}o=vec4(res+glow*nt+(m==5?c*.25:vec3(0)),1.);}
#endif
`;
export const WIRE_VS = COMMON + `
layout(location=0)in vec2 aT;layout(location=1)in vec4 iA;layout(location=2)in vec4 iB;uniform mat4 uVP;uniform vec3 uBase;uniform vec3 uUp;out float vA;out float vW;out vec3 vP;
vec3 at(float t){return uBase+mix(iA.xyz,iB.xyz,t)-uUp*iA.w*4.*t*(1.-t);}
void main(){vec3 p=at(aT.x),d=normalize(at(aT.x+.01)-at(aT.x-.01)),s=normalize(cross(d,normalize(p)));float w=length(p)*uPix*.7,r=max(iB.w,w);vA=min(1.,iB.w/w);p+=s*aT.y*r;vP=p;gl_Position=uVP*vec4(p,1.);vW=gl_Position.w;gl_Position.z=0.;}`; // drawn over the finished picture, after the sky, so it tests depth itself
export const WIRE_FS = COMMON + LIGHT + `in float vA;in float vW;in vec3 vP;out vec4 o;uniform vec3 uUp;uniform sampler2D uDepth;uniform float uExpo;void main(){if(vW<.1||unlogz(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r)<vW-.05)discard;float mu=dot(uUp,uSun);o=vec4(vec3(.02)*(skyAmbient(mu)*3.+sunLight(RE+.05,mu))*uExpo,clamp(vA*1.25,0.,.95)*(1.-smoothstep(300.,620.,length(vP))));}`;
