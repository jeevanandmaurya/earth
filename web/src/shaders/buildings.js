// Buildings: walls with windows, doors and shop fronts drawn from the style table of data/anthroposphere/facades.yaml, and roofs.
// Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js'; import { LIGHT } from './air.js'; import { LAMPS } from './glow.js'; import { MIRROR } from './mirror.js'; import { NIGHT } from './night.js'; import { FORM_GLSL } from '../form.js';
/** what one draw takes from the records of form.js. texels: of 16 bytes a record; id of a corner in the index buffer: record of the run x 64 + corner */
export const KIND = { box: 0, sheet: 1, face: 2, yard: 3, strip: 4, crown: 5 }, PAGE = 480, BANKW = 1920, PIECES = 512;
/** Every record lies in a large texture and an instance is a run of up to 63 of them: so one call draws the walls of a whole town.
 *  LEAF: crowns, with ragged edges; without it everything else. DEPTH: places only. No `flat` values, they are slow on Windows: what is the same at all corners comes over as it is and is rounded */
export const BLD_VS = `precision highp usampler2D;` + COMMON + `
layout(location=0)in uvec2 iRun; // first texel: across | down << 16; records | piece << 8
uniform highp usampler2D uRec;uniform highp sampler2D uPiece;uniform int uKind;uniform int uStep;uniform mat4 uVP;uniform float uLog;
#ifdef LEAF
uniform vec4 uBall[44];
#endif
#ifndef DEPTH
uniform vec4 uFac[96];out vec4 vC;out vec4 vS;
#else
#ifdef LEAF
out vec4 vS;
#endif
#endif
out vec3 vP;out vec3 vN;out vec2 vUV;
#ifdef DEPTH
float bay(int f){return 1.;}
#else
float bay(int f){return uFac[f*4].z;}
#endif
` + FORM_GLSL + `
void main(){int r=gl_VertexID>>6,v=gl_VertexID&63;gl_Position=vec4(9.,9.,9.,1.);vP=vN=vec3(0);vUV=vec2(0);
#ifndef DEPTH
 vC=vS=vec4(0);
#elif defined(LEAF)
 vS=vec4(0);
#endif
 if(r>=int(iRun.y&255u))return;int row=int(iRun.y>>8);vec4 O=texelFetch(uPiece,ivec2(0,row),0),U=texelFetch(uPiece,ivec2(1,row),0),E=texelFetch(uPiece,ivec2(2,row),0);sU=vec3(O.w,U.w,0.);ivec2 at=ivec2(int(iRun.x&65535u)+r*uStep,int(iRun.x>>16));uvec4 a=texelFetch(uRec,at,0);
#ifdef LEAF
 if(!crown(a,uBall[v]))return;
#else
 uvec4 b=texelFetch(uRec,at+ivec2(1,0),0);if(uKind==1)sheet(a,b,v);else{uvec4 d=texelFetch(uRec,at+ivec2(2,0),0);if(uKind==0){if(!box(a,b,d,v))return;}else if(uKind==2)face(a,b,d,v);else if(uKind==3)yard(a,b,d,v);else strip(a,b,d,v);}
#endif
 vec3 N=cross(U.xyz,E.xyz);vP=O.xyz+E.xyz*fP.x+N*fP.y+U.xyz*fP.z;
 if(fC.a>.5&&abs(fS.x-10.)<.5)vP-=U.xyz*15.*smoothstep(320.,220.,length(vP)); /* street paving of a town piece lies on coarser ground than the streets drawn near (level 15 and more): there it goes under, or it covers wheels */
#ifndef DEPTH
 vN=E.xyz*fN.x+N*fN.y+U.xyz*fN.z;vC=fC;vUV=fUV;vS=fS;if(fC.a<.5)vS.x+=32.*E.w; /* which doors are usual here */
#elif defined(LEAF)
 vN=E.xyz*fN.x+N*fN.y+U.xyz*fN.z;vUV=fUV;vS=fS;
#endif
 gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
/** what throws shadows, and what is laid down for the eye before anything is painted: solid parts need no picture at all, crowns only their ragged edge */
export const CAST_FS = `void main(){}`, CROWN_FS = `in vec3 vP;in vec3 vN;in vec2 vUV;in vec4 vS;uniform sampler2D uNoise;void main(){if(vS.x<8.5&&dot(texture(uNoise,vUV*.83+floor(vS.y+.5)*.113).rg,vec2(.6,.4))<.42+.24*(1.-abs(dot(normalize(vN),normalize(vP)))))discard;}`;
export const BLD_FS = COMMON + LIGHT + LAMPS + MIRROR + NIGHT + `
in vec3 vP;in vec3 vN;in vec4 vC;in vec2 vUV;in vec4 vS;out vec4 o;uniform vec3 uUp;uniform float uSnowT;uniform sampler2D uNoise;uniform vec4 uFac[96];uniform vec3 uDoor[16];
#ifdef LEAF
#define TOP true
#else
#define TOP (vC.a>.5)
#endif
float box(vec2 p,vec2 h,float a){vec2 d=h-abs(p);return smoothstep(-a,a,d.x)*smoothstep(-a,a,d.y);}
/** the room behind a window: p, where the sight passes the glass (across from the middle of the bay, up from the floor); v: towards the eye (across, up, out); R: half width, height, depth. office: rows of desks and strip lights. a: metres a pixel covers. Gives its colour by day; lamp: its colour in the light of a lamp */
vec3 inside(vec2 p,vec3 v,vec3 R,float id,float id2,bool office,float a,out vec3 lamp){
 vec3 d=vec3(-v.xy,max(v.z,.03)),o=vec3(clamp(p.x,-R.x+.01,R.x-.01),clamp(p.y,.02,R.y-.02),0.);vec3 t=vec3((sign(d.x)*R.x-o.x)/(abs(d.x)<1e-4?1e-4:d.x),((d.y>0.?R.y:0.)-o.y)/(abs(d.y)<1e-4?1e-4:d.y),R.z/d.z);t.x=abs(t.x);t.y=abs(t.y);float m=min(t.x,min(t.y,t.z));vec3 h=o+d*m;
 vec3 paint=mix(mix(vec3(.62,.58,.50),vec3(.50,.55,.52),step(.4,id2)),mix(vec3(.58,.44,.36),vec3(.66,.65,.62),step(.5,id)),step(.7,id2)),c;if(office)paint=vec3(.60,.61,.60);
 if(m==t.y)c=d.y>0.?vec3(.70)+(office?1.6*step(.7,fract(h.z/1.9))*step(abs(fract(h.x/1.6)-.5),.36):0.):(office?vec3(.20,.22,.24):mix(vec3(.30,.19,.11),vec3(.34,.31,.28),step(.55,id)))*(.85+.3*step(.5,fract(h.x/.17))*sat(.05/a-.4));
 else if(m==t.z){c=paint;float dr=step(abs(h.x-(id-.5)*R.x),.42)*step(h.y,2.);c=mix(c,vec3(.36,.24,.15),dr);vec2 q=abs(vec2(h.x+(id-.5)*R.x*1.2,h.y-1.55));c=mix(c,vec3(.16,.22,.26)+.3*id2,step(q.x,.34)*step(q.y,.25)*(1.-dr)*step(.3,id2));}
 else{c=paint*.92;float sh=step(h.y,1.95)*step(1.1,h.z)*step(h.z,2.5)*step(.45,id2);vec2 b=vec2(h.z/.07,h.y/.38);vec3 bk=mix(vec3(.10,.07,.05),mix(vec3(.13,.11,.09),vec3(.42,.36,.28),hash1(floor(b)))*mix(vec3(1.),vec3(1.1,.62,.5),step(.7,hash1(floor(b)+3.)))*mix(vec3(1.),vec3(.55,.8,1.05),step(.75,hash1(floor(b)+7.))),step(.18,fract(b.y))*sat(.05/a));c=mix(c,office?paint*.8:bk,sh);}
 for(int i=0;i<2;i++){float z=office?1.4+float(i)*1.9:1.5+float(i)*1.2+id*.5,s=z/d.z;if(s>m)continue;vec2 q=(o+d*s).xy;float x0=office?0.:(i==0?id-.5:id2-.5)*R.x,w=office?R.x*.8:.45+.45*(i==0?id2:id),top=office?.75:(i==0?.48+.35*id:.95);vec2 e=vec2(w-abs(q.x-x0),top-q.y);float in0=sat(min(e.x,e.y)/max(a,.004)+.5);vec3 f=office?mix(vec3(.45,.40,.33),vec3(.05),step(.35,q.y)*step(fract(q.x/1.3),.0)):mix(mix(vec3(.30,.10,.08),vec3(.12,.18,.24),id2),vec3(.33,.22,.13),float(i));f*=.75+.35*step(top-.07,q.y);
  if(office){vec2 u=vec2(fract(q.x/1.4)-.5,q.y-1.);float sc=step(abs(u.x),.18)*step(abs(u.y),.16)*step(abs(q.x),R.x*.75);if(sc>.5){f=vec3(.04,.05,.06);in0=1.;}}
  if(in0>0.){c=mix(c,f,in0);if(in0>.5){h=o+d*s;break;}}}
 lamp=c*(.12+1.1*exp(-length(vec3(h.x,h.y-R.y+.4,h.z-R.z*.5))*.5));return c*(.06+.52*exp(-h.z*.62))*(1.-.35*smoothstep(1.1,2.6,h.y));}
float lines(float x,float period,float w,float a){float d=abs(fract(x/period-.5)-.5)*period;return smoothstep(w+a,w-a,d)*sat(period/(a*3.)-.6);} // thin line every period, gone before it aliases
vec3 wall(int k,vec2 p,float a,vec3 c,float seed,vec4 n){ // surface pattern, p in metres
 if(k==1){vec2 q=vec2(p.x/.225,p.y/.075);float r=floor(q.y);q.x+=mod(r,2.)*.5;float m=max(lines(p.y,.075,.006,a),lines(p.x+mod(r,2.)*.1125,.225,.006,a));float h=hash1(vec2(floor(q.x),r));float d=sat(.08/a*.5);c*=mix(1.,.72+.56*h,d);return mix(c,vec3(.42,.39,.35),m*.8);}
 if(k==2){float t=fract(p.y/.16);return c*(1.-.45*smoothstep(.86,.98,t)*sat(.05/a))*(1.-.08*t*sat(.06/a));}
 if(k==3){float m=max(lines(p.x,3.2,.018,a),lines(p.y,2.9,.018,a));float h=hash1(floor(vec2(p.x/3.2+.5,p.y/2.9+.5))+seed);return c*(.93+.13*h)*(1.-.45*m);}
 if(k==4){float r=floor(p.y/.34),x=p.x+hash1(vec2(r,seed))*.6;float m=max(lines(p.y,.34,.008,a),lines(x,.62,.008,a)),h=hash1(vec2(floor(x/.62),r));return c*mix(1.,.8+.4*h,sat(.25/a*.5))*(1.-.32*m);}
 if(k==5){float t=sin(p.x*82.);return c*mix(1.,.78+.3*t,sat(.025/a-.3))*(1.-.35*smoothstep(.55,.8,n.g))*mix(vec3(1),vec3(.62,.36,.22),smoothstep(.56,.72,n.r)*.7);}
 if(k==6){float m=max(lines(p.x,.10,.004,a),lines(p.y,.10,.004,a));return c*mix(1.,.94+.12*hash1(floor(p/.10)),sat(.06/a-.4))*(1.-.2*m);}
 if(k==7){float t=p.x/.19;return c*mix(1.,.88+.2*hash1(vec2(floor(t),seed)),sat(.1/a-.3))*(1.-.4*lines(p.x,.19,.012,a));}
 if(k==8){float t=fract(p.y/.24)-.5;return c*mix(1.,.55+.62*sqrt(max(1.-4.*t*t,0.)),sat(.12/a-.4))*(.85+.3*n.r);}
 if(k==9){float fx=lines(p.x,3.4,.16,a),fy=lines(p.y,2.95,.13,a);vec2 q=vec2(p.x/.30,p.y/.19);q.x+=mod(floor(q.y),2.)*.5;float m=max(lines(p.y,.19,.012,a),lines(p.x+mod(floor(q.y),2.)*.15,.30,.012,a));vec3 b=c*mix(1.,.78+.44*hash1(floor(q)),sat(.1/a));b=mix(b,vec3(.36,.34,.31),m*.75);return mix(b,vec3(.33,.32,.30)*(.8+.4*n.g),max(fx,fy));}
 if(k==10)return c*(.78+.44*n.r)*(1.-.12*smoothstep(.5,.8,n.g));
 return c*(.90+.2*n.g);}
vec2 GX,GY;/* slopes of vUV, taken once: with them the compiler can truly skip the branches not taken */
void main(){vec4 S=floor(vS+.5);GX=dFdx(vUV);GY=dFdy(vUV);
#ifdef LEAF
 if(S.x<8.5&&dot(texture(uNoise,vUV*.83+S.y*.113).rg,vec2(.6,.4))<.42+.24*(1.-abs(dot(normalize(vN),normalize(vP)))))discard; /* ragged leaves; what never does this is a program of its own, so that hidden walls are not painted */
#endif
 vec3 PX=dFdx(vP),PY=dFdy(vP),n=normalize(vN),V=-normalize(vP);if(dot(n,V)<0.)n=-n;float dist=length(vP),px=dist*uPix,mu=dot(uUp,uSun),slant=max(dot(n,V),.12);vec3 c=lin(vC.rgb),glow=vec3(0);float gloss=0.,seed=S.y;vec4 nz=textureGrad(uNoise,vUV/9.+seed*.071,GX/9.,GY/9.),nw=textureGrad(uNoise,vUV/vec2(2.3,11.)+seed*.13,GX/vec2(2.3,11.),GY/vec2(2.3,11.));
 if(TOP){int m=int(S.x);float a=px/slant*.6;float t=vUV.y,x=vUV.x;c*=.80+.4*nz.r;
  vec4 big=textureGrad(uNoise,vUV/27.+seed*.0371,GX/27.,GY/27.),mid=textureGrad(uNoise,vUV.yx/6.5+seed*.217,GX.yx/6.5,GY.yx/6.5);float tone=mix(hash1(vec2(seed,3.7)),mod(seed,16.)/15.,.7);

#ifdef LEAF
  if(m==8){vec4 lf=textureGrad(uNoise,vUV*.9+seed*.1,GX*.9,GY*.9);c*=.25+1.0*lf.r*(.4+1.2*nz.g);n=normalize(n+(lf.rgb-.5)*1.1);}
#else
  if(m==0){float w=abs(fract(x/.23)-.5)*2.,k=sat(.11/a-.35);float row=fract(t/.33);c*=mix(1.,(.62+.55*w)*(1.-.3*smoothstep(.85,1.,row)),k);c*=mix(1.,.82+.36*hash1(floor(vec2(x/.23+.5,t/.33))+seed),sat(.16/a-.3));c*=mix(vec3(1),vec3(.55,.56,.50),smoothstep(.45,.75,mid.g*.6+big.r*.4)*(.35+.65*tone));c=mix(c,vec3(dot(c,vec3(.35,.5,.15))),.45*smoothstep(.4,.8,big.b));gloss=.03;}
  else if(m==1){vec2 q=vec2(x/.3,t/.15);q.x+=mod(floor(q.y),2.)*.5;c*=mix(1.,(.8+.4*hash1(floor(q)+seed))*(1.-.35*smoothstep(.82,1.,fract(q.y))),sat(.09/a-.3));}
  else if(m==2){c*=1.-.4*lines(x,.45,.02,a);gloss=.16;}
  else if(m==3){c*=mix(1.,.80+.28*sin(x*82.),sat(.03/a-.25));c=mix(c,c*vec3(.72,.42,.26),smoothstep(.50,.72,nz.g)*.75);c*=1.-.2*lines(t,1.8,.015,a);vec2 sh=floor(vec2(x/.85,t/2.4+hash1(vec2(floor(x/.85),seed))));float hs=hash1(sh+seed*1.3),sk=sat(.6/a-.4);c*=mix(1.,.83+.34*hs,sk);float ru=S.z/255.;c=mix(c,vec3(.14,.085,.055)*(.7+.6*mid.r),(smoothstep(.80-ru*.22,.98-ru*.18,big.g*.6+mid.b*.4)*tone+step(1.-ru*.1,hs)*sk*.6)*ru*.85);gloss=.10*(1.-tone);}
  else if(m==4){c*=.7+.6*textureGrad(uNoise,vec2(x*.9,t*.12),vec2(GX.x*.9,GX.y*.12),vec2(GY.x*.9,GY.y*.12)).r;}
  else if(m==5){c*=(.80+.40*nz.g);vec2 pc=floor((vUV+mid.rg*.7)/vec2(2.6,3.3));float hp=hash1(pc+seed*2.1),pk=sat(1.2/a-.5);c*=mix(1.,hp<.14?.62:hp>.87?1.4:1.,pk);c*=1.-.55*smoothstep(.52,.72,mid.g*.55+big.a*.45)*(.3+.7*tone);c=mix(c,c*vec3(1.25,1.12,.95)+.02,smoothstep(.55,.75,big.b));c*=1.-.3*smoothstep(.6,.7,textureGrad(uNoise,vUV/1.7,GX/1.7,GY/1.7).a)*sat(.3/a-.2);}
  else if(m==7){float paved=step(.5,S.z),green=S.w/255.;vec4 fine=textureGrad(uNoise,vUV/2.9,GX/2.9,GY/2.9);c*=.75+.5*mid.r;/* lawns are patchy: worn, dry and lush parts */c=mix(c,vec3(dot(c,vec3(.3,.55,.15)))*vec3(1.35,1.1,.75),smoothstep(.42,.68,big.r*.6+fine.g*.4)*.75*(1.-paved));c*=.85+.3*big.a;float gm=smoothstep(.78-green*.62,.90-green*.55,big.g*.35+mid.b*.35+fine.a*.3)*(1.-paved);c=mix(c,mix(vec3(.11,.095,.045),vec3(.042,.07,.022),green)*(.6+.8*fine.g),gm);c=mix(c,c*.45,smoothstep(.58,.72,fine.r*.6+mid.a*.4));float lit=step(.88,hash1(floor(vUV*2.2)+seed))*smoothstep(.55,.75,mid.g)*sat(.25/a-.3);c=mix(c,vec3(.3,.29,.28)*(.5+hash1(floor(vUV*2.2))),lit*.6);if(paved>.5)c*=1.-.3*max(lines(vUV.x,1.2,.01,a),lines(vUV.y,1.2,.01,a));c*=1.+(fine.g-.5)*.7*sat(.1/a)+(textureGrad(uNoise,vUV/.41,GX/.41,GY/.41).r-.5)*.9*sat(.02/a);c=mix(c,c*1.5,smoothstep(.58,.66,textureGrad(uNoise,vUV/1.3+.5,GX/1.3,GY/1.3).b)*(1.-paved)*sat(.2/a));}
  else if(m==10){vec4 fine=textureGrad(uNoise,vUV/2.3,GX/2.3,GY/2.3);c*=.86+.28*mid.r;if(S.z<.5){c*=mix(1.,.82,step(.78,hash1(floor(vec2(vUV.x/1.6,vUV.y/4.7))+seed))*sat(.5/a-.4));c=mix(c,c*1.3+.02,smoothstep(.6,.75,big.b)*.6);}else{/* earth: soft ruts and stains, no patches */c*=.8+.4*big.g;c=mix(c,c*.72,smoothstep(.55,.75,textureGrad(uNoise,vec2(vUV.x/1.3,vUV.y/11.),vec2(GX.x/1.3,GX.y/11.),vec2(GY.x/1.3,GY.y/11.)).g));}c*=1.+(fine.g-.5)*.35*sat(.3/a);}

#endif
  if(m==9){c*=.8+.4*mid.r;c*=1.-.18*smoothstep(.5,.75,textureGrad(uNoise,vec2(vUV.x/.7,vUV.y/9.)+seed*.13,vec2(GX.x/.7,GX.y/9.),vec2(GY.x/.7,GY.y/9.)).g);c=mix(c,c*vec3(.55,.5,.42),smoothstep(.9,.0,vUV.y+mid.g*.5));}
  if(m!=6&&m!=9&&m!=10)c=mix(c,vec3(.8,.84,.9),uSnowT*smoothstep(.3,.7,dot(n,uUp))*.92);
 }else{int s0=int(S.x),s=(s0&31)*4,ds=(s0>>5)*4;vec4 A=uFac[s],B=uFac[s+1],C=uFac[s+2],D=uFac[s+3];float nb=S.z,code=S.w,st=2.2+mod(code,32.)*.1,fl=floor(code/32.+.001);bool shop=mod(fl,2.)>.5,door=mod(floor(fl/2.),2.)>.5,gar=mod(floor(fl/4.),2.)>.5,tower=shop&&gar;if(tower)shop=gar=false; /* shop and garage together: a storey of a tower (things/towers.js) */
  vec3 T=normalize(cross(uUp,n));if(dot(T,PX)*GX.x+dot(T,PY)*GY.x<0.)T=-T;vec3 Vl=vec3(dot(V,T),dot(V,uUp),slant);float a=px/slant*.55+.0015,ay=px*.55+.0015;
  int k=int(D.x+.5);float wear=.5;vec4 pa0=textureGrad(uNoise,vUV/vec2(7.,5.5)+seed*.0917,GX/vec2(7.,5.5),GY/vec2(7.,5.5));vec3 base=c;c=wall(k,vUV,max(a,ay),c,seed,nz);if(k!=11)c*=1.-.30*smoothstep(.45,.85,nw.r)*smoothstep(0.,1.,nz.b+.3)*.8;c*=mix(.66,1.,smoothstep(-.3,1.3,vUV.y+nz.r*.7));
  {vec4 pa=pa0;float age=tower?.35*hash1(vec2(seed,11.3)):mod(seed,16.)/15.,far1=sat(.6/a);if(k!=11){
   c*=1.+(hash1(vec2(floor(vUV.y/st),seed*.7))-.5)*.22*far1;
   if(k!=10){/* old repairs and damp: soft-edged, faint */c=mix(c,c*vec3(.72,.70,.68)+vec3(.015),smoothstep(.52,.76,pa.r+(nz.g-.5)*.16)*age);c=mix(c,c*1.07+vec3(.012),smoothstep(.56,.78,pa.a+(nz.g-.5)*.16)*(1.-age*.5));}
   float drip=textureGrad(uNoise,vec2(vUV.x/.55,vUV.y/13.)+seed*.31,vec2(GX.x/.55,GX.y/13.),vec2(GY.x/.55,GY.y/13.)).g;c*=1.-.45*smoothstep(.55,.74,drip)*smoothstep(.15,.95,fract(vUV.y/st))*(.25+.75*age)*sat(.2/a);
   c=mix(c,c*vec3(.55,.50,.42),smoothstep(1.25,.25,vUV.y+pa.g*1.1)*(.3+.7*age));
   if(k!=10&&k!=5&&k!=7&&k!=8){float fb=fract(vUV.y/st+.04);c=mix(c,vec3(dot(base,vec3(.3,.55,.15)))*1.05,step(fb,.08)*step(.5,vUV.y)*.5*sat(.1/a));c*=1.-.3*step(.92,fb)*sat(.1/a);c*=mix(1.,.62,step(vUV.y,.42)*step(-2.,vUV.y));}}}
  bool gone=!tower&&mod(seed,16.)>14.5;/* nobody lives here: boards, broken panes, ivy, no light */if(gone){vec2 lq=vUV/.11+vec2(0.,.5*mod(floor(vUV.x/.11),2.)),li=floor(lq);float fine=sat(.05/a-.4),lf=hash1(li+seed),ld=length((fract(lq)-.5+(vec2(hash1(li+7.+seed),hash1(li+13.+seed))-.5)*.5)*vec2(1.,1.25)*(.75+.6*lf)),iv=pa0.r*.9+pa0.a*.3-.55-.09*vUV.y+.4*(hash1(vec2(seed,31.))-.5);iv=mix(smoothstep(-.06,.06,iv),smoothstep(-.015,.015,iv+(lf-.5)*.16)*step(ld,.62),fine);c=mix(c,mix(vec3(.03,.065,.018),vec3(.085,.15,.04),mix(.5,lf,fine))*mix(1.,1.25-ld,fine),iv);}
  float fy=floor(vUV.y/st),bx=floor(vUV.x/A.z);vec2 p=vec2(vUV.x-(bx+.5)*A.z,vUV.y-fy*st),h=A.xy*.5,ctr=vec2(0.,A.w+h.y);bool on=vUV.x>0.&&bx<nb&&fy>=0.&&vC.a<.01&&p.y<st;h.y=min(h.y,(st-A.w)*.5-.12);ctr.y=A.w+h.y;vec2 q=p-ctr;float id=hash1(vec2(bx,fy)+seed*1.7),id2=hash1(vec2(fy,bx)+seed*3.1),w=0.,far=smoothstep(.35,1.4,px);vec3 lit=mix(vec3(1.,.66,.34),vec3(.92,.88,.82),step(.7,id2));
  float dm=0.;bool ground=on&&fy<.5;
  if(ground&&shop){ // shop front: glass or a roller shutter under a painted board, no real names
   float bw=A.z*nb,sx=vUV.x-bw*.5,unit=max(3.2,bw/max(1.,floor(bw/4.6))),ux=floor(vUV.x/unit),x=vUV.x-(ux+.5)*unit,hu=hash1(vec2(ux,seed));float g=box(vec2(x,p.y-(.12+(st-.95)*.5)),vec2(unit*.5-.18,(st-.95)*.5-.05),a),closed=step(.72,hu);vec3 gl=mix(vec3(.05,.055,.06),vec3(.22,.19,.15)*(.4+nz.a),.65);vec2 dp=vec2(x,p.y)-Vl.xy/Vl.z*.5;gl=mix(gl,mix(vec3(.24,.16,.12),vec3(.14,.20,.23),hash1(floor(dp*vec2(2.2,3.))+ux))*.8,step(.45,hash1(floor(dp*vec2(2.2,3.))+7.))*step(dp.y,1.7)*.7*sat(.2/a-.2));gl*=1.-.7*lines(x-unit*.17,unit*.5,.03,a);
   vec3 sh=mix(vec3(.34,.35,.35),mix(vec3(.12,.22,.30),vec3(.30,.10,.07),hash1(vec2(seed,ux))),.5)*(.8+.25*sin(p.y*78.)*sat(.03/a-.2));c=mix(c,mix(gl,sh,closed),g);w=g*(1.-closed);gloss=w*.8;glow+=w*vec3(1.,.86,.66)*(.5+.6*nz.r)*step(.25,hu);
   float bd=box(vec2(x,p.y-(st-.52)),vec2(unit*.5-.08,.30),a);vec3 bc=.75*pow(vec3(.5)+.5*cos(6.283*(vec3(0.,.33,.67)+hu)),vec3(1.4))+.03;bc=mix(bc,vec3(dot(bc,vec3(.3,.55,.15))),.35)*.85;/* sun-faded paint */bc=mix(bc,vec3(.62),step(.68,hash1(vec2(ux,seed+2.))));vec2 gq=vec2(x/.36,(p.y-(st-.74))/.44),gi=floor(gq);float ink=step(.42,hash1(floor(fract(gq)*vec2(4.,5.))+gi*7.+hu*50.))*step(.12,fract(gq.x))*step(fract(gq.x),.88)*step(0.,gq.y)*step(gq.y,1.)*step(abs(x),unit*.32);ink=mix(.35*step(abs(x),unit*.32),ink,sat(.05/a-.4));c=mix(c,mix(bc,vec3(dot(bc,vec3(.4))>.12?.03:.8),ink*.9),bd);glow+=bd*(bc+.15*ink)*.55*step(.4,hu);}
  else{float db=floor(seed/256.*nb);bool isD=ground&&door&&bx==db,isG=ground&&gar&&(db>nb*.5?bx<1.5:bx>nb-2.5)&&!isD;
   if(isG){float gx=vUV.x-(db>nb*.5?A.z:(nb-1.)*A.z);float g=box(vec2(gx,p.y-1.08),vec2(min(A.z-.3,2.4),1.08),a);vec3 gc=mix(vec3(.62,.61,.58),uDoor[ds+1],step(.6,id2*0.+hash1(vec2(seed,4.))));gc*=1.-.35*lines(p.y,.54,.012,ay)-.12*lines(gx,.6,.01,a);c=mix(c,gc,g);dm=g;}
   else if(isD){float f=box(vec2(p.x,p.y-1.06),vec2(.62,1.16),a),g=box(vec2(p.x,p.y-1.02),vec2(.47,1.04),a);int di=int(hash1(vec2(seed,9.))*3.99);vec3 dc=uDoor[ds+di];float pn=max(box(vec2(abs(p.x)-.21,p.y-.55),vec2(.14,.33),a),box(vec2(abs(p.x)-.21,p.y-1.42),vec2(.14,.42),a));dc*=1.-.25*pn;c=mix(c,B.rgb*.8,f);c=mix(c,dc,g);dm=f;gloss=.04*g;}
   else if(on){float ar=D.w>.5&&q.y>h.y-h.x?length(vec2(q.x,q.y-(h.y-h.x)))-h.x:max(abs(q.x)-h.x,abs(q.y)-h.y),op=smoothstep(a,-a,ar);float rv=k==11?.03:k==10||k==4?.22:.11;vec2 g=q-Vl.xy/Vl.z*rv;vec2 hh=h-B.w;float in0=max(abs(g.x)-h.x,abs(g.y)-h.y),glass=box(g,hh,a);
    // glazing bars
    vec2 pn=vec2(D.y,D.z);vec2 cell=(g+h)/(2.*h)*pn;float bar=0.;if(pn.x>1.5)bar=max(bar,smoothstep(B.w*.45+a,B.w*.45-a,abs(fract(cell.x-.5)-.5)*2.*h.x/pn.x)*step(.5,cell.x)*step(cell.x,pn.x-.5));if(pn.y>1.5)bar=max(bar,smoothstep(B.w*.4+ay,B.w*.4-ay,abs(fract(cell.y-.5)-.5)*2.*h.y/pn.y)*step(.5,cell.y)*step(cell.y,pn.y-.5));bar*=sat(.10/a-.2);
    vec2 r=q-Vl.xy/Vl.z*.45;float cur=step(.30,id)*(smoothstep(.02,-.02,h.x*(.25+.6*id2)-abs(r.x))),bl=step(.72,id2)*step(h.y*(1.-2.*id),r.y);vec3 room=mix(vec3(.022,.026,.030),vec3(.10,.085,.07),step(.5,id)*.7);vec3 lamp=vec3(1.);{float nr=sat(.07/a-.35);if(nr>0.&&!tower){vec3 rm=inside(vec2(p.x,p.y)-Vl.xy/Vl.z*rv,Vl,vec3(A.z*.5,st-.12,k==11?6.:3.6+id),id,id2,k==11,max(a,.002),lamp);room=mix(room,rm,nr);lamp=mix(vec3(1.),lamp*.9,nr);}}room=mix(room,vec3(.42,.40,.36)*(.75+.25*sin(r.x*40.)*sat(.04/a)),max(cur,bl)*.8);if(k==11)room=mix(mix(vec3(.02,.035,.045),vec3(.05,.07,.08),id),room*.7,sat(.07/a-.35));
    if(gone){float pl=step(.35,id),e0=max(a,.004),b1=lines(q.y+id*.3,.24,.012,ay);vec3 wd=mix(vec3(.21,.165,.115),vec3(.32,.29,.24),hash1(vec2(floor((q.y+id*.3)/.24),id)))*(.8+.35*nz.r)*(1.-.6*b1);room=mix(mix(vec3(.012),vec3(.16,.18,.18),step(.62,nz.b+.25*id2)),wd,pl);bar*=1.-pl;}
    w=glass*(1.-bar);vec3 fr=B.rgb*.85;vec3 wc=mix(fr,room,w);wc=mix(wc,base*.45,smoothstep(-a,a,in0));wc*=mix(.55,1.,smoothstep(0.,.35,h.y-q.y));c=mix(c,wc,op);w*=op;dm=op;gloss=w;
    float out0=box(q,h+vec2(.13,.13),a)-op;if(k==1||k==0||k==2||k==7||k==8)c=mix(c,k==1?c*.8+vec3(.08):mix(c,B.rgb*.8,k==2||k==7||k==8?.95:.45),max(out0,0.)*(k==0?sat(1.-abs(q.x)/h.x*0.):1.));float sill=box(q+vec2(0.,h.y+.05),vec2(h.x+.12,.045),ay);c=mix(c,vec3(.52,.50,.46),sill*.8*(k==11?0.:1.));c*=1.-.28*box(q+vec2(0.,h.y+.22),vec2(h.x+.05,.12),ay+.05)*(k==11?0.:1.);
    if(C.a>.5){float sx=abs(q.x)-h.x*1.5-.03,sg=box(vec2(sx,q.y),vec2(h.x*.48,h.y+.04),a);c=mix(c,C.rgb*mix(1.,.72+.4*step(.4,fract(q.y/.09)),sat(.04/ay-.3)),sg);c*=1.-.3*box(vec2(sx,q.y),vec2(h.x*.48+.04,h.y+.08),a)*(1.-sg);}
    float share=4.*h.x*h.y/(A.z*st);c=mix(c,mix(base*.93,mix(vec3(.045,.05,.055),B.rgb,.18),share),far*.9);w=mix(w,share*.8,far);gloss=gone?w*.15:w;float on2=step(.50,id2);glow=gone?vec3(0):w*mix(on2*(.35+.8*id),.16,far)*lit*mix(vec3(1),vec3(1.,.8,.55),max(cur,bl))*mix(lamp,vec3(mix(1.,.3,sat(.07/a-.35))),max(cur,bl));if(tower)glow=w*towerLight(vec2(floor((bx+.5)*A.z/3.),fy),px,mod(seed,128.))*.5;}}
  if(k!=11&&!shop)c*=1.-.10*lines(vUV.y+st*0.,st,.02,ay)*step(.5,fy);
 }
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu),R=reflect(-V,n);float sh=shadow(vP,n),au=dot(n,uUp),nt=smoothstep(.04,-.06,mu),F=.04+.9*pow(1.-slant,5.);vec3 sky=skyR(R,uUp,mu);if(gloss>.05&&nt>0.)sky+=nightEnv(vP,R)*nt;if(gloss>.2){vec4 m_=mirror(vP,R,n,.01);sky=mix(sky,m_.rgb,m_.a);} /* the street in the windows */
 vec3 res=c*(L*sh*max(dot(n,uSun),0.)*3.1+skyE(n,uUp,mu)*3.1);float g=min(gloss,1.);res=mix(res,res*(1.-F*g)+sky*F*g+sky*.045*g,1.);res+=L*sh*pow(max(dot(R,uSun),0.),300.)*g*3.;
 if(nt>0.){res+=c*lampLight(vP,n)*nt;if(g>.1)res+=lampShine(n,V,.05,.05)*g*nt;}o=vec4(res+glow*nt*.30,1.);}`;
