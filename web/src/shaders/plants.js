// Plants: near meshes, the pictures that replace them far away, and grass. Units: metres relative to the camera.
import { COMMON } from './common.js';
import { LIGHT } from './air.js'; import { LAMPS } from './glow.js';
// ---- one light for every plant, near or far, so that the change from mesh to picture does not show
export const FOLIAGE = `
#define WOODK 1.13 /* leaves shade each other: how much brighter one leaf is than its wood. Measured with the light meter (docs/LIGHT.md) */
uniform vec4 uWood; /* measured colour of the woods here today, and whether it is known */
uniform vec3 uThrough;uniform float uGloss;uniform float uThroughK;
/* light under a canopy, scattered leaf to leaf and coming through them (the eye opens to it): greenish, from all sides */
vec3 deep(vec3 c,vec3 L,vec3 A,float mu){return c*(L*max(mu,0.)*vec3(.24,.29,.15)+A*vec3(.48,.56,.42));}
vec3 lightPlant(vec3 c,float leaf,vec3 n,float ao,float sh,vec3 V,vec3 up,float gloss){
 if(uWood.a>.5)c=mix(c,uWood.rgb*pow(max(c,vec3(.002))/vec3(.055,.085,.028),vec3(.35))*WOODK,leaf);else c=mix(c,mix(vec3(dot(c,vec3(.25,.65,.10))),c,.86)*.74,leaf); /* kinds differ around what the whole wood was measured to be */ // a crown is many leaves at all angles, with dust and shine: duller than one leaf
 float mu=dot(up,uSun);
#ifdef LIT
 vec3 L=vL,A=vA; /* the same for a whole picture: worked out at its corners */
#else
 vec3 L=sunLight(RE+.05,mu)*cloudShade(up,mu)*3.1,A=skyAmbient(mu)*3.1;
#endif
 float nl=dot(n,uSun),open=smoothstep(0.,.75,ao);
 float front=mix(max(nl,0.),sat(nl*.78+.22),leaf),back=leaf*sat(.30-nl*.70),fwd=pow(sat(dot(-V,uSun)),6.);
 vec3 thr=c*uThrough*uThroughK*back*(.55+1.5*fwd);
 float sky=mix(ao,1.,.06);
 vec3 H=normalize(V+uSun);float spec=leaf*gloss*pow(sat(dot(n,H)),18.)*.055*sh*open;
 float in_=mix(.30,1.,open); // light that got past the sprays above
 return (c*front*mix(1.,.82,leaf)*sh+thr*mix(.22,1.,sh))*L*in_+c*skyE(n,up,mu)*3.1*sky*mix(.45,1.,open)+c*L*max(mu,0.)*vec3(.10,.104,.072)*mix(.6,1.,ao)+spec*L+mix(vec3(dot(deep(c,L,A,mu),vec3(.3,.6,.1)))*.55,deep(c,L,A,mu),.25+.75*leaf)*(1.-sh*open)+c*vec3(.006,.0075,.01)*uMoonLit*smoothstep(.02,-.1,mu);}
`;
// each tree its own green: yellower or bluer, lighter or darker (same in mesh and picture)
export const TINT = `vec3 turned(vec3 c,vec3 leafC,vec3 turnC,float turn,float r,float h){float a=fract(r*17.31),k=sat(turn*1.7-r*.75+(h-.5)*.55)*(a<.22?.25:a<.40?.65:1.);vec3 t=mix(vec3(dot(turnC,vec3(.3,.6,.1))),turnC,.80);t=mix(t,dot(turnC,vec3(.3,.6,.1))*vec3(1.15,.80,.52),smoothstep(.62,.95,fract(r*7.77+h*.6))*.75);return c*mix(vec3(1),t/leafC,k);}
vec3 treeTint(vec4 r){float a=fract(r.z*5.31+r.y*.37),b=fract(r.z*11.7);return mix(vec3(1.20,1.07,.74),vec3(.82,.96,1.14),a)*(.80+.40*b);}
`;
const INST = `layout(location=3)in vec4 iP;layout(location=4)in vec4 iR; // foot and height; yaw, tint, random, rank or dryness
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;
`;
// how far a plant of height h is drawn as a mesh, and how wide a plant is for its height (Tallo exponents)
const SIZE = `uniform float uMesh;uniform vec4 uAllo; // typical height, crown exponent-1, stem exponent, -
float meshReach(float h){return uMesh*clamp(h/16.,.38,1.);}
float girth(float h,float r){return pow(clamp(h/uAllo.x,.25,3.),uAllo.y)*(.86+.28*r);}
`;
export const PLANT_VS = 'invariant gl_Position;\n' + COMMON + INST + SIZE + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec2 aUV;layout(location=5)in vec4 aOff;layout(location=6)in vec4 aMisc; // aOff: from own centre, rank; aMisc: leaf?, open sky, hue
uniform float uWindK;uniform float uKeep;uniform float uFull;uniform float uFade;uniform vec4 uMore; // uKeep: share of the foliage; 0: by the height in pixels (all of it at uFull), below 0: the same but never more than this. uMore: growth of what stays, step by step (grow.js)
out vec3 vP;out vec3 vN;out vec2 vUV;out vec4 vM;flat out vec4 vR;out float vH;
void main(){vec3 b=uBase+iP.xyz;float H=iP.w,dist=length(b+uUp*H*.4),leaf=step(.5,aMisc.x);
 float px=H/(max(dist,.5)*uPix),keep=uKeep>0.?uKeep:clamp(px/uFull,.08,uKeep<0.?-uKeep:1.),go=uFade>0.?1.-smoothstep(uFade*.62,uFade,dist):uFade<0.?1.:1.-smoothstep(meshReach(H)*.93,meshReach(H)*1.02,dist);
 vec3 mid=aPos-aOff.xyz,off=aOff.xyz;float w=girth(H,iR.z);
 vec4 st=clamp(vec4(-log2(keep)*1.0977)-vec4(0.,1.,2.,3.),0.,1.);float there=sat((keep*1.12-aOff.w)/(.12*keep)),grow=there*(1.+leaf*dot(st,uMore))*go;
 mid.xy*=1.-leaf*min(.7,max(grow-1.,0.)*length(off.xy)*.8/max(length(mid.xy),.001)); /* larger sprays sit further in, the outline stays */
 mid.xy*=w;off.xy*=mix(pow(clamp(H/uAllo.x,.25,3.),uAllo.z),w,leaf);off*=grow;if(uFade>0.)mid.z*=mix(.0,1.,go);
 if(leaf>.5&&uKeep<=0.&&uFade>=0.)off*=smoothstep(.35,2.2,length(b+uUp*mid.z*H+(uEast*(mid.x*cos(iR.x)-mid.y*sin(iR.x))+uNorth*(mid.x*sin(iR.x)+mid.y*cos(iR.x)))*H)); // never a leaf in the eye
 vec3 q=mid+off;float c=cos(iR.x),s=sin(iR.x);q.x*=iR.y>.5?1.:-1.;q.xy+=q.z*vec2(iR.y-.5,fract(iR.z*7.3)-.5)*.07;
 vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z)*H,nn=aNor;nn.x*=iR.y>.5?1.:-1.;vec3 n=vec3(nn.x*c-nn.y*s,nn.x*s+nn.y*c,nn.z);
 float gust=sin(uTime*.9+iP.x*.05+iP.y*.07)*.6+.4*sin(uTime*2.3+iP.y*.21+aPos.z*3.),fl=leaf*sin(uTime*5.+aMisc.z*40.+p.x*2.)*.02;
 p.xy+=vec2(1.,.45)*(gust*aPos.z*aPos.z*min(H,14.)*.011+fl)*uWindK;
 vP=b+uEast*p.x+uNorth*p.y+uUp*p.z;vN=uEast*n.x+uNorth*n.y+uUp*n.z;vUV=aUV;vM=vec4(leaf,aMisc.yz,aOff.w);vR=iR;vH=aPos.z;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
// Leaves throw a broken shade of their own: how soft its edge is cannot be seen, so a few looks at the map do; beyond some metres two, which the frames after one another blend
const LEAF_SHADE = `float leafShade(vec3 P,vec3 n){if(uShOn<.5)return 1.;float rn=ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588);for(int i=0;i<3;i++){float sc=1./length(vec3(uShM[i][0][0],uShM[i][1][0],uShM[i][2][0]));vec3 q=(uShM[i]*vec4(P+n*sc*.0035,1.)).xyz*.5+.5;vec2 m=abs(q.xy-.5);float ed=max(m.x,m.y);if(ed<.485-.05*rn&&q.z<1.&&q.z>0.){
 q.z-=.0006;float A=rn*6.2832,w=1.3/float(textureSize(uSh0,0).x);vec2 r=vec2(cos(A),sin(A))*w;float s=(shTap(i,q+vec3(r,0))+shTap(i,q-vec3(r,0)))*.5;
#ifndef FAR
 r=vec2(-r.y,r.x);s=s*.5+(shTap(i,q+vec3(r,0))+shTap(i,q-vec3(r,0)))*.25;
#endif
 return i==2?mix(s,1.,smoothstep(.36,.45,ed)):s;}}return 1.;}
`;
export const PLANT_FS = COMMON + LIGHT + '#define NOSHADE\n' + LAMPS + FOLIAGE + TINT + LEAF_SHADE + `
in vec3 vP;in vec3 vN;in vec2 vUV;in vec4 vM;flat in vec4 vR;in float vH;layout(location=0)out vec4 o;
#ifdef BAKE
layout(location=1)out vec4 o1;uniform mat4 uTurnM;
#endif
uniform sampler2D uLeaf;uniform sampler2D uBark;uniform vec3 uLeafC;uniform vec3 uTurnC;uniform float uTurn;uniform float uFresh;uniform vec3 uBarkC;uniform float uBare;uniform vec3 uBloomC;uniform float uBloomK;uniform vec3 uUp;uniform float uSnowT;uniform float uMoss;
vec3 autumn(vec3 c,float r,float h){c=turned(c,uLeafC,uTurnC,uTurn,r,h);return c*mix(vec3(1),vec3(1.35,1.18,.9),uFresh);}

#ifdef FAR
float vnoise2(vec2 p){return .5;}
#else
float vnoise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+1.),f.x),f.y);}
#endif
/* a shoot, its side twigs running forward and finer ones off those; thinned to their share of cover where too small to draw */
bool twig(vec2 u,float k){float v=u.y-.5+.05*sin(u.x*9.+k*31.),d=abs(v),reach=.46*(1.-u.x*.55);if(d>reach)return false;float f=max(fwidth(u.x),fwidth(u.y));
 if(f>.05)return hash1(floor(gl_FragCoord.xy)+k*71.)<.075;
 float side=step(0.,v),t=u.x-d*(.75+.3*hash1(vec2(k,side))),i=floor(t*5.+side*.5+k*3.),g=fract(t*5.+side*.5+k*3.)-.5+(hash1(vec2(i,k*17.+side))-.5)*.4;
 if(d<.018*(1.-u.x*.6)+f*.3)return true;if(abs(g)<.035+f*1.2&&d<reach*(.55+.45*hash1(vec2(i,k))))return true;
 float h=fract((u.x+v*1.4*sign(g))*15.+i*.37)-.5;return abs(g)<.22&&abs(h)<.05+f*2.;}
void main(){vec3 g=normalize(vN),up=uUp;bool leaf=vM.x>.5;vec4 t=leaf?texture(uLeaf,vUV):texture(uBark,vUV);
 bool stalk=false;if(leaf){
/* the painted outline, except where the leaves are down and only twigs remain */
 if(t.a<.5&&uBare<=0.)discard;
 bool cut=t.a<(uBare>0.?.40:.5);
 /* twigs are told from leaves by their darkness, which only the full picture knows: in its smaller copies both are mixed, and whole crowns would turn to dark twigs while one flies away from them */float ld=log2(max(length(dFdx(vUV)),length(dFdy(vUV)))*float(textureSize(uLeaf,0).x)+1e-6);stalk=t.r<.31*(1.-smoothstep(.2,1.4,ld));t.r=mix(t.r,max(t.r,.44),stalk?0.:1.);
#if defined(DEPTH)&&!defined(PRE)
 if(!stalk&&hash1(floor(vUV*48.)+vM.z*97.+vR.z*31.)<.34)discard; /* real crowns let flecks of sun through */
#endif
 if(uBare>0.&&fract(vM.z*13.1+vR.z*3.+floor(vUV.x*5.)*.37+floor(vUV.y*5.)*.61)<uBare*1.02){if(!twig(vUV,vM.z))discard;stalk=true;}else if(cut)discard;}
#ifdef DEPTH
 o=vec4(1);
#else
 // frame of this triangle: texture slopes and which side we see
 vec3 dx=dFdx(vP),dy=dFdy(vP);vec2 ux=dFdx(vUV),uy=dFdy(vUV);vec3 T=dx*uy.y-dy*ux.y,B=dy*ux.x-dx*uy.x;float inv=1./max(sqrt(max(dot(T,T),dot(B,B))),1e-9);T*=inv;B*=inv;
 vec2 s=t.gb*2.-1.;vec3 n,c;float ao=vM.y;
 if(leaf){vec3 f=cross(dx*1e3,dy*1e3);f/=max(length(f),1e-12);n=g*.80+(T*s.x+B*s.y)*.75;n/=max(length(n),1e-4);
  if(stalk){c=mix(uBarkC,vec3(.085,.062,.050),.75);}else{c=uLeafC*(t.r*1.36)*mix(vec3(.84,.90,1.02),vec3(1.12,1.06,.95),ao)*treeTint(vR)*(.82+.36*vM.z);
   c*=mix(vec3(1),vec3(.74,.78,.72),1.-smoothstep(-.35,.05,dot(f,up)));
   #ifndef BAKE
   c=autumn(c,vR.z,vM.z);
   #endif
   c=mix(c,uBloomC*(.7+.4*t.r),step(fract(vM.z*31.7+floor(vUV.x*4.)*.33+floor(vUV.y*4.)*.21),uBloomK));}}
 else{n=normalize(g+(T*s.x+B*s.y)*.9);c=uBarkC*(t.r*1.42)*mix(vec3(.52,.48,.44),vec3(1.),smoothstep(.08,.5,vM.z))*(.86+.28*vR.y)*.84;float blot=vnoise2(vec2(vUV.x*1.7,vUV.y*.45)+vR.z*37.),streak=vnoise2(vec2(vUV.x*11.,vUV.y*.8)+vR.y*19.);c*=(.78+.40*blot)*(.87+.26*streak);float crack=vnoise2(vec2(vUV.x*27.,vUV.y*3.2)+vR.y*5.);c*=mix(.74,1.,smoothstep(.18,.42,crack))*mix(.80,1.,smoothstep(.20,.45,dot(uBarkC,vec3(.3,.6,.1))*-1.+.55));c*=mix(1.,.66,smoothstep(.16,.42,dot(uBarkC,vec3(.3,.6,.1))));c*=mix(vec3(1),vec3(.66,.58,.48),smoothstep(.45,.8,vnoise2(vec2(vUV.x*3.+5.,vUV.y*.9))));
#ifdef BAKE
 c*=.62+.38*smoothstep(0.,.65,abs((mat3(uTurnM)*g).z));
#else
 c*=.62+.38*smoothstep(0.,.65,abs(dot(g,normalize(vP))));
#endif
 n=normalize(n+(T*(streak-.5)+B*(crack-.5))*.7);c=mix(c,vec3(.10,.115,.075),smoothstep(.62,.85,vnoise2(vUV*vec2(2.3,1.3)+9.))*.45*step(.3,vM.z));float moss=uMoss*smoothstep(.12,.0,vH)*smoothstep(.45,.75,t.a+.25);c=mix(c,vec3(.050,.066,.026),moss*.7);ao*=smoothstep(-.02,.035,vH)*.4+.6;ao*=.65+.35*t.a;}
#ifdef BAKE
 vec3 v=mat3(uTurnM)*n;if(v.z<0.)v.z*=-1.;v=normalize(v);o=vec4(pow(c,vec3(1./2.2)),1.);o1=vec4(v.xy*.5+.5,leaf&&!stalk?1.:0.,ao);
#else
 vec3 V=normalize(-vP);float sn=uSnowT*smoothstep(.15,.65,dot(n,up))*(leaf?(stalk?.22:.55+.35*ao):.6)*smoothstep(.2,.5,ao);c=mix(c,vec3(.80,.84,.90),sn);
 float lf=leaf&&!stalk?1.-sn:0.;
 float lit=leafShade(vP+(leaf?uSun*.25:vec3(0)),g),fleck=leaf?step(.90,fract(vM.z*57.3+vR.z*11.)):smoothstep(.66,.74,vnoise2(vUV*vec2(3.1,1.7)+vR.z*29.))*step(.25,vnoise2(vUV*vec2(.7,.35)+vR.y*7.));lit=max(lit,fleck*.55); /* flecks of sun that found a way down */{float nt=smoothstep(.04,-.06,dot(up,uSun));o=vec4(lightPlant(c,lf,n,ao,lit,V,up,uGloss)+(nt>0.?c*lampLight(vP,n-up*.35*lf)*nt*(.4+.6*ao):vec3(0)),1.);}
#endif
#endif
}`;
// ---- pictures: 6 bearings x 3 heights of the eye, colour + facing, lit when drawn
export const IMP_VS = COMMON + LIGHT.replace(/gl_FragCoord/g, 'vec4(0)') + INST + SIZE + `
flat out vec3 vL;flat out vec3 vA;
layout(location=0)in vec2 aQ;uniform float uExt;uniform float uWide;uniform float uFar;uniform float uShadowPass;
out vec2 vQ;out vec3 vP;flat out vec4 vR;flat out vec2 vS;flat out vec3 vRt;flat out vec3 vUt;flat out vec3 vTo;flat out float vK;
void main(){float H=iP.w;vec3 b=uBase+iP.xyz,ctr=b+uUp*H*.5;float dist=length(ctr),R=meshReach(H),lim=uFar*mix(1.,.42,iR.w);vP=vRt=vUt=vTo=vec3(0);vQ=vS=vec2(0);vR=vec4(0);vL=vA=vec3(0);vK=0.;gl_Position=vec4(9.,9.,9.,1.);if(dist>lim||(uShadowPass<.5&&dist<R*.80))return; // still a mesh, or a thin crown by now
 vec3 to=uShadowPass>.5?uSun:normalize(-ctr);float el=asin(clamp(dot(to,uUp),-1.,1.)),e=el+(iR.z-.5)*.12;
 float ring=e<.40?0.:e<.96?1.:2.,be=ring<.5?.14:ring<1.5?.663:1.257;vec3 h=to-uUp*dot(to,uUp);float hl=length(h);h=hl>.02?h/hl:uNorth;vec3 rt=normalize(cross(uUp,h));vTo=h*cos(be)+uUp*sin(be);vUt=uUp*cos(be)-h*sin(be);vRt=rt;
 float az=atan(dot(h,uNorth),dot(h,uEast))-iR.x;vS=vec2(floor(fract(az/(2.*PI))*6.),ring);
 {float mu=dot(uUp,uSun);vL=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*3.1;vA=skyAmbient(mu)*3.1;}
 vK=uShadowPass>.5?1.:smoothstep(R*.80,R*.93,dist);float out_=1.-smoothstep(lim*.84,lim,dist);
 float w=girth(H,iR.z),S=uExt*H*out_*(1.+.18*sat(dist/uFar));if(vK<=0.||out_<=0.)S=0.;
 vec2 q=vec2(aQ.x,aQ.y*2.-1.)*min(vec2(1.),vec2(uWide,.5*cos(be)+uWide*sin(be))/uExt*1.03); /* only the part of the picture the tree fills */
 vec3 r=b+uUp*H*.5*out_+rt*q.x*S*w+vUt*q.y*S;vQ=q*.5+.5;vP=r;vR=iR;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const IMP_FS = '#define FAR\n#define LIT\nflat in vec3 vL;flat in vec3 vA;\n' + COMMON + LIGHT + '#define NOSHADE\n' + LAMPS + FOLIAGE + TINT + LEAF_SHADE + `
in vec2 vQ;in vec3 vP;flat in vec4 vR;flat in vec2 vS;flat in vec3 vRt;flat in vec3 vUt;flat in vec3 vTo;flat in float vK;out vec4 o;
uniform sampler2DArray uAtlas;uniform sampler2DArray uFacing;uniform float uLayer;uniform vec3 uUp;uniform float uDepthOnly;uniform float uSnowT;uniform vec3 uLeafC;uniform vec3 uTurnC;uniform float uTurn;uniform float uFresh;uniform float uCell;uniform float uSpan;
void main(){vec3 u=vec3((vS+clamp(vQ,.006,.994))/vec2(6.,3.),uLayer);vec4 t=texture(uAtlas,u);
 float lod=max(0.,log2(max(length(dFdx(vQ)),length(dFdy(vQ)))*uCell));float cut=mix(.45,.24,sat(lod/3.))+(1.-vK)*.5;
 if(lod<.6)t.a+=(hash1(floor(vQ*uCell*2.)+vR.z*91.)-.5)*.42*(1.-lod/.6)*step(.22,t.a);if(t.a<cut)discard;
 
#ifdef DEPTH
 if(hash1(floor(vQ*uCell)+vR.z*57.)<.18)discard;o=vec4(1);}
#else
 t=texture(uAtlas,u);vec4 f=min(texture(uFacing,u)/max(t.a,.1),vec4(1.));vec3 c=lin(min(t.rgb/max(t.a,.1),vec3(.95)));float lf=sat(f.b),ao=sat(f.a);vec2 s=clamp(f.xy*2.-1.,-1.,1.);vec3 n=normalize(vRt*s.x+vUt*s.y+vTo*sqrt(max(.04,1.-dot(s,s))));
 c*=mix(vec3(.84+.32*vR.y),treeTint(vR),lf);
 c=mix(c,turned(c,uLeafC,uTurnC,uTurn,vR.z,fract(vR.y*3.7+floor(vQ.x*5.)*.31+floor(vQ.y*7.)*.17))*mix(vec3(1),vec3(1.35,1.18,.9),uFresh),lf);
 float sn=uSnowT*smoothstep(.1,.6,dot(n,uUp))*(.35+.5*ao);c=mix(c,vec3(.80,.84,.90),sn);
 o=vec4(lightPlant(c,lf*(1.-sn),n,ao,leafShade(vP+n*uSpan*.35+uSun*uSpan*.35,uUp)*mix(.35,1.,lf) /* the trunk stands in the shade of its crown and its neighbours */,normalize(-vP),uUp,uGloss),1.);float nt=smoothstep(.04,-.06,dot(uUp,uSun));if(nt>0.)o.rgb+=c*lampLight(vP,n-uUp*.35*lf)*nt*(.4+.6*ao);}
#endif
`;
// ---- grass: every blade starts in the colour of the ground it stands on, worked out just as the ground shader does
export const GRASS_VS = COMMON + INST + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec2 aUV;layout(location=5)in vec4 aOff;layout(location=6)in vec4 aMisc;
uniform float uWindK;uniform float uReach;uniform float uSnowT;uniform vec3 uLeafC;uniform vec3 uDryC;uniform vec3 uFlowers[3];uniform float uFlowerK;uniform sampler2D uSeaA;uniform sampler2D uSeaB;uniform sampler2D uJuly;uniform float uSeaMix;uniform float uLiveMap;
out vec3 vP;out vec3 vN;out vec3 vC;out float vA;out float vT;
vec3 unpack(float v){return lin(vec3(floor(v/65536.),mod(floor(v/256.),256.),mod(v,256.))/255.);}
vec3 groundColour(vec3 up,vec3 h,vec3 mean){vec2 g=geoUV(up);vec3 sea=mix(textureLod(uSeaA,g,0.).rgb,textureLod(uSeaB,g,0.).rgb,uSeaMix),J=textureLod(uJuly,g,0.).rgb,mac;
 mac=uLiveMap>.5?h*mix(vec3(1),clamp((sea+.01)/(J+.01),.55,1.7),.7):h*min((sea+.004)/(J+.004),vec3(1))+max(sea-J,vec3(0)); /* as on the ground */
 float ml=dot(mac,vec3(.3,.6,.1));return mix(mac,mean*mix(1.,clamp(ml/max(dot(mean,vec3(.3,.6,.1)),.02),.8,1.5),.6),uLiveMap>.5?.5:.62);}
void main(){vec3 b=uBase+iP.xyz;float H=iP.w,dist=length(b),far=dist/uReach,keep=clamp(1.15-far*1.1,.30,1.),out_=1.-smoothstep(.55+.40*fract(iR.x*5.),1.,far);
 vec3 gc=groundColour(normalize(uCam+b),unpack(iR.y),unpack(iR.z));float dry=sat(iR.w),rnd=fract(iR.x*13.7);
 vec3 mid=aPos-aOff.xyz,q=mid+aOff.xyz*sat((keep*1.1-aOff.w)/.1)*mix(1.,2.4,sat(far*1.3));q.z*=out_*(1.-.8*uSnowT);
 float c=cos(iR.x),s=sin(iR.x);vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z)*H,n=vec3(aNor.x*c-aNor.y*s,aNor.x*s+aNor.y*c,aNor.z);
 float gust=sin(uTime*1.1+iP.x*.10+iP.y*.13)*.6+.4*sin(uTime*2.9+iP.y*.5+aMisc.z*6.);p.xy+=vec2(1.,.45)*gust*aPos.z*aPos.z*H*.13*uWindK*out_;
 vP=b+uEast*p.x+uNorth*p.y+uUp*p.z;float blend=smoothstep(.15,.80,far);vN=normalize(mix(uEast*n.x+uNorth*n.y+uUp*n.z,uUp,.35+.65*blend));
 vec3 leaf=mix(uLeafC,uDryC,sat(dry*1.1+(aMisc.z-.5)*.5));float tip=aPos.z;leaf*=mix(.75,1.25,aMisc.z)*mix(1.,clamp(dot(gc,vec3(.3,.6,.1))/max(dot(leaf,vec3(.3,.6,.1)),.01),.45,1.9),.75);
 vC=mix(gc*mix(.74,1.,blend),mix(leaf*1.12,gc*1.15,.30+.70*blend),smoothstep(.0,.55,tip+blend));if(aUV.x>1.5){int i=int(fract(iR.x*3.1)*2.99);vC=mix(gc,uFlowers[i],uFlowerK*(1.-blend*.6));if(uFlowerK<.03)p*=0.;}
 vC=mix(vC,vec3(.80,.84,.90),uSnowT*.85);vA=mix(mix(.72,1.15,smoothstep(0.,.6,tip)),1.,blend);vT=(1.-blend)*tip;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const GRASS_FS = COMMON + LIGHT + '#define NOSHADE\n' + LAMPS + `
in vec3 vP;in vec3 vN;in vec3 vC;in float vA;in float vT;out vec4 o;uniform vec3 uUp;uniform vec3 uThrough;uniform float uThroughK;
void main(){vec3 n=normalize(vN);float mu=dot(uUp,uSun),nl=max(dot(n,uSun),0.),sh=shadow(vP,uUp);vec3 V=normalize(-vP),L=sunLight(RE+.05,mu)*cloudShade(uUp,mu);
 float fwd=pow(sat(dot(-V,uSun)),4.);vec3 lit=L*mix(max(mu,0.),nl,.5)*sh*3.1+skyE(n,uUp,mu)*3.1*vA+(1.-sh)*3.1*(L*max(mu,0.)*vec3(.30,.38,.20)+skyAmbient(mu)*.8);
 float nt=smoothstep(.04,-.06,mu);if(nt>0.)lit+=lampLight(vP,uUp)*nt;
 o=vec4(vC*lit*mix(vA,1.,.35)+vC*uThrough*uThroughK*L*3.1*sh*vT*(.10+.55*fwd)+vC*vec3(.006,.0075,.01)*uMoonLit*smoothstep(.02,-.1,mu),1.);}`;
