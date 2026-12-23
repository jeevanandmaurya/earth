// Plants: near meshes, the pictures that replace them far away, and grass. Units: metres relative to the camera.
import { COMMON } from './common.js';
import { LIGHT } from './air.js';
// ---- one light for every plant, near or far, so that the change from mesh to picture does not show
const FOLIAGE = `
uniform vec3 uThrough;uniform float uGloss;uniform float uThroughK;
vec3 lightPlant(vec3 c,float leaf,vec3 n,float ao,float sh,vec3 V,vec3 up,float gloss){
 float mu=dot(up,uSun);vec3 L=sunLight(RE+.05,mu)*cloudShade(up,mu)*3.1,A=skyAmbient(mu)*3.1;float nl=dot(n,uSun),open=smoothstep(0.,.75,ao);
 float front=mix(max(nl,0.),sat(nl*.78+.22),leaf),back=leaf*sat(.30-nl*.70),fwd=pow(sat(dot(-V,uSun)),6.);
 vec3 thr=c*uThrough*uThroughK*back*(.55+1.5*fwd);
 float sky=(.60+.40*dot(n,up))*mix(ao,1.,.06);vec3 bounce=vec3(.055,.060,.035)*L*max(mu,0.)*(.5-.5*dot(n,up))*(.25+.75*ao);
 vec3 H=normalize(V+uSun);float spec=leaf*gloss*pow(sat(dot(n,H)),18.)*.055*sh*open;
 float in_=mix(.60,1.,open); // light that got past the sprays above
 return (c*front*mix(1.,.82,leaf)+thr)*L*sh*in_+c*(A*sky*mix(1.7,2.0,leaf)+bounce)+c*L*max(mu,0.)*vec3(.065,.066,.048)*mix(.5,1.,ao)+spec*L+c*vec3(.006,.0075,.01)*uMoonLit*smoothstep(.02,-.1,mu);}
`;
const INST = `layout(location=3)in vec4 iP;layout(location=4)in vec4 iR; // foot and height; yaw, tint, random, rank or dryness
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;
`;
// how far a plant of height h is drawn as a mesh, and how wide a plant is for its height (Tallo exponents)
const SIZE = `uniform float uMesh;uniform vec4 uAllo; // typical height, crown exponent-1, stem exponent, -
float meshReach(float h){return uMesh*clamp(h/16.,.38,1.);}
float girth(float h,float r){return pow(clamp(h/uAllo.x,.25,3.),uAllo.y)*(.86+.28*r);}
`;
export const PLANT_VS = COMMON + INST + SIZE + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec2 aUV;layout(location=5)in vec4 aOff;layout(location=6)in vec4 aMisc; // aOff: from own centre, rank; aMisc: leaf?, open sky, hue
uniform float uWindK;uniform float uKeep;uniform float uFull;uniform float uFade;
out vec3 vP;out vec3 vN;out vec2 vUV;out vec4 vM;flat out vec4 vR;out float vH;
void main(){vec3 b=uBase+iP.xyz;float H=iP.w,dist=length(b+uUp*H*.4),leaf=step(.5,aMisc.x);
 float px=H/(max(dist,.5)*uPix),keep=uKeep>0.?uKeep:clamp(px/uFull,.30,1.),go=uFade>0.?1.-smoothstep(uFade*.62,uFade,dist):uFade<0.?1.:1.-smoothstep(meshReach(H)*.93,meshReach(H)*1.02,dist);
 vec3 mid=aPos-aOff.xyz,off=aOff.xyz;float w=girth(H,iR.z);
 float grow=mix(1.,min(sat((keep*1.12-aOff.w)/.12)*pow(keep,-.5),1.85),leaf)*go;
 mid.xy*=w;off.xy*=mix(pow(clamp(H/uAllo.x,.25,3.),uAllo.z),w,leaf);off*=grow;if(uFade>0.)mid.z*=mix(.0,1.,go);
 if(leaf>.5&&uKeep<=0.&&uFade>=0.)off*=smoothstep(.35,2.2,length(b+uUp*mid.z*H+(uEast*(mid.x*cos(iR.x)-mid.y*sin(iR.x))+uNorth*(mid.x*sin(iR.x)+mid.y*cos(iR.x)))*H)); // never a leaf in the eye
 vec3 q=mid+off;float c=cos(iR.x),s=sin(iR.x);q.x*=iR.y>.5?1.:-1.;q.xy+=q.z*vec2(iR.y-.5,fract(iR.z*7.3)-.5)*.07;
 vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z)*H,nn=aNor;nn.x*=iR.y>.5?1.:-1.;vec3 n=vec3(nn.x*c-nn.y*s,nn.x*s+nn.y*c,nn.z);
 float gust=sin(uTime*.9+iP.x*.05+iP.y*.07)*.6+.4*sin(uTime*2.3+iP.y*.21+aPos.z*3.),fl=leaf*sin(uTime*5.+aMisc.z*40.+p.x*2.)*.02;
 p.xy+=vec2(1.,.45)*(gust*aPos.z*aPos.z*min(H,14.)*.011+fl)*uWindK;
 vP=b+uEast*p.x+uNorth*p.y+uUp*p.z;vN=uEast*n.x+uNorth*n.y+uUp*n.z;vUV=aUV;vM=vec4(leaf,aMisc.yz,aOff.w);vR=iR;vH=aPos.z;gl_Position=uVP*vec4(vP,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const PLANT_FS = COMMON + LIGHT + FOLIAGE + `
in vec3 vP;in vec3 vN;in vec2 vUV;in vec4 vM;flat in vec4 vR;in float vH;layout(location=0)out vec4 o;
#ifdef BAKE
layout(location=1)out vec4 o1;uniform mat4 uFrame;
#endif
uniform sampler2D uLeaf;uniform sampler2D uBark;uniform vec3 uLeafC;uniform vec3 uTurnC;uniform float uTurn;uniform float uFresh;uniform vec3 uBarkC;uniform float uBare;uniform vec3 uBloomC;uniform float uBloomK;uniform vec3 uUp;uniform float uSnowT;uniform float uMoss;
vec3 autumn(vec3 c,float r,float h){float k=sat(uTurn*1.7-r*.75+(h-.5)*.35);c*=mix(vec3(1),uTurnC/uLeafC,k);return c*mix(vec3(1),vec3(1.35,1.18,.9),uFresh);}
void main(){vec3 g=normalize(vN),up=uUp;bool leaf=vM.x>.5;vec4 t=leaf?texture(uLeaf,vUV):texture(uBark,vUV);
 bool stalk=false;if(leaf){
#ifdef BAKE
 if(t.a<mix(.33,.10,sat(uBare)))discard;
#else
 if(t.a<.5)discard;
#endif
 stalk=t.r<.31;if(!stalk&&uBare>0.&&fract(vM.z*13.1+vR.z*3.+floor(vUV.x*5.)*.37+floor(vUV.y*5.)*.61)<uBare*1.02)discard;}
#ifdef DEPTH
 o=vec4(1);
#else
 // frame of this triangle: texture slopes and which side we see
 vec3 dx=dFdx(vP),dy=dFdy(vP);vec2 ux=dFdx(vUV),uy=dFdy(vUV);vec3 T=dx*uy.y-dy*ux.y,B=dy*ux.x-dx*uy.x;float inv=1./sqrt(max(max(dot(T,T),dot(B,B)),1e-20));T*=inv;B*=inv;
 vec2 s=t.gb*2.-1.;vec3 n,c;float ao=vM.y;
 if(leaf){vec3 f=normalize(cross(dx,dy));n=normalize(g*.80+(T*s.x+B*s.y)*.75);
  if(stalk){c=uBarkC*.9;}else{c=uLeafC*(t.r*1.36)*mix(vec3(.84,.90,1.02),vec3(1.12,1.06,.95),ao)*(.84+.32*vR.y)*(.90+.20*vM.z);
   #ifndef BAKE
   c=autumn(c,vR.z,vM.z);
   #endif
   c=mix(c,uBloomC*(.7+.4*t.r),step(fract(vM.z*31.7+floor(vUV.x*4.)*.33+floor(vUV.y*4.)*.21),uBloomK));}}
 else{n=normalize(g+(T*s.x+B*s.y)*.9);c=uBarkC*(t.r*1.42)*mix(vec3(.52,.48,.44),vec3(1.),smoothstep(.08,.5,vM.z))*(.86+.28*vR.y);float moss=uMoss*smoothstep(.12,.0,vH)*smoothstep(.45,.75,t.a+.25);c=mix(c,vec3(.050,.066,.026),moss*.7);ao*=smoothstep(-.02,.035,vH)*.4+.6;ao*=.65+.35*t.a;}
#ifdef BAKE
 vec3 v=mat3(uFrame)*n;if(v.z<0.)v.z*=-1.;v=normalize(v);o=vec4(pow(c,vec3(1./2.2)),1.);o1=vec4(v.xy*.5+.5,leaf&&!stalk?1.:0.,ao);
#else
 vec3 V=normalize(-vP);float sn=uSnowT*smoothstep(.15,.65,dot(n,up))*(leaf?.55+.35*ao:.6)*smoothstep(.2,.5,ao);c=mix(c,vec3(.80,.84,.90),sn);
 float lf=leaf&&!stalk?1.-sn:0.;o=vec4(lightPlant(c,lf,n,ao,shadow(vP+(leaf?uSun*.25:vec3(0)),g),V,up,uGloss),1.);
#endif
#endif
}`;
// ---- pictures: 6 bearings x 3 heights of the eye, colour + facing, lit when drawn
export const IMP_VS = COMMON + INST + SIZE + `
layout(location=0)in vec2 aQ;uniform float uExt;uniform float uFar;uniform float uShadowPass;
out vec2 vQ;out vec3 vP;flat out vec4 vR;flat out vec2 vS;flat out vec3 vRt;flat out vec3 vUt;flat out vec3 vTo;flat out float vK;
void main(){float H=iP.w;vec3 b=uBase+iP.xyz,ctr=b+uUp*H*.5,to=uShadowPass>.5?uSun:normalize(-ctr);float dist=length(ctr),el=asin(clamp(dot(to,uUp),-1.,1.)),e=el+(iR.z-.5)*.12;
 float ring=e<.40?0.:e<.96?1.:2.,be=ring<.5?.14:ring<1.5?.663:1.257;vec3 h=to-uUp*dot(to,uUp);float hl=length(h);h=hl>.02?h/hl:uNorth;vec3 rt=normalize(cross(uUp,h));vTo=h*cos(be)+uUp*sin(be);vUt=uUp*cos(be)-h*sin(be);vRt=rt;
 float az=atan(dot(h,uNorth),dot(h,uEast))-iR.x;vS=vec2(floor(fract(az/(2.*PI))*6.),ring);
 float R=meshReach(H);vK=uShadowPass>.5?1.:smoothstep(R*.80,R*.93,dist);float lim=uFar*mix(1.,.42,iR.w),out_=1.-smoothstep(lim*.84,lim,dist);
 float w=girth(H,iR.z),S=uExt*H*out_*(1.+.18*sat(dist/uFar));if(vK<=0.||out_<=0.)S=0.;
 vec3 r=b+uUp*H*.5*out_+rt*aQ.x*S*w+vUt*(aQ.y*2.-1.)*S;vQ=vec2(aQ.x*.5+.5,aQ.y);vP=r;vR=iR;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const IMP_FS = COMMON + LIGHT + FOLIAGE + `
in vec2 vQ;in vec3 vP;flat in vec4 vR;flat in vec2 vS;flat in vec3 vRt;flat in vec3 vUt;flat in vec3 vTo;flat in float vK;out vec4 o;
uniform sampler2DArray uAtlas;uniform sampler2DArray uFacing;uniform float uLayer;uniform vec3 uUp;uniform float uDepthOnly;uniform float uSnowT;uniform vec3 uLeafC;uniform vec3 uTurnC;uniform float uTurn;uniform float uFresh;uniform float uCell;uniform float uSpan;
void main(){vec3 u=vec3((vS+clamp(vQ,.006,.994))/vec2(6.,3.),uLayer);vec4 t=texture(uAtlas,u);
 float lod=max(0.,log2(max(length(dFdx(vQ)),length(dFdy(vQ)))*uCell));float cut=mix(.45,.24,sat(lod/3.))+(1.-vK)*.5;
 if(lod<.6)t.a+=(hash1(floor(vQ*uCell*2.)+vR.z*91.)-.5)*.42*(1.-lod/.6)*step(.22,t.a);if(t.a<cut)discard;
 if(uDepthOnly>.5){o=vec4(1);return;}
 t=texture(uAtlas,u);vec4 f=min(texture(uFacing,u)/max(t.a,.1),vec4(1.));vec3 c=lin(min(t.rgb/max(t.a,.1),vec3(.95)))*(.84+.32*vR.y);float lf=sat(f.b),ao=sat(f.a);vec2 s=clamp(f.xy*2.-1.,-1.,1.);vec3 n=normalize(vRt*s.x+vUt*s.y+vTo*sqrt(max(.04,1.-dot(s,s))));
 float k=sat(uTurn*1.7-vR.z*.75);c*=mix(vec3(1),mix(vec3(1),uTurnC/uLeafC,k)*mix(vec3(1),vec3(1.35,1.18,.9),uFresh),lf);
 float sn=uSnowT*smoothstep(.1,.6,dot(n,uUp))*(.35+.5*ao);c=mix(c,vec3(.80,.84,.90),sn);
 o=vec4(lightPlant(c,lf*(1.-sn),n,ao,shadow(vP+n*uSpan*.35+uSun*uSpan*.35,uUp),normalize(-vP),uUp,uGloss),1.);}`;
// ---- grass: every blade starts in the colour of the ground it stands on, worked out just as the ground shader does
export const GRASS_VS = COMMON + INST + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec2 aUV;layout(location=5)in vec4 aOff;layout(location=6)in vec4 aMisc;
uniform float uWindK;uniform float uReach;uniform float uSnowT;uniform vec3 uLeafC;uniform vec3 uDryC;uniform vec3 uFlowers[3];uniform float uFlowerK;uniform sampler2D uSeaA;uniform sampler2D uSeaB;uniform sampler2D uJuly;uniform float uSeaMix;uniform float uLiveMap;
out vec3 vP;out vec3 vN;out vec3 vC;out float vA;out float vT;
vec3 unpack(float v){return lin(vec3(floor(v/65536.),mod(floor(v/256.),256.),mod(v,256.))/255.);}
vec3 groundColour(vec3 up,vec3 h,vec3 mean){vec2 g=geoUV(up);vec3 sea=mix(textureLod(uSeaA,g,0.).rgb,textureLod(uSeaB,g,0.).rgb,uSeaMix),J=textureLod(uJuly,g,1.2).rgb,mac;
 mac=uLiveMap>.5?pow(h,vec3(1.06))*.80*mix(vec3(1),clamp((sea+.01)/(J+.01),.55,1.7),.7):pow(sea*pow(clamp((h+.012)/(J+.012),.3,2.8),vec3(1.3)),vec3(.93))*1.45;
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
export const GRASS_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec3 vC;in float vA;in float vT;out vec4 o;uniform vec3 uUp;uniform vec3 uThrough;uniform float uThroughK;
void main(){vec3 n=normalize(vN);float mu=dot(uUp,uSun),nl=max(dot(n,uSun),0.),sh=shadow(vP,uUp);vec3 V=normalize(-vP),L=sunLight(RE+.05,mu)*cloudShade(uUp,mu);
 float fwd=pow(sat(dot(-V,uSun)),4.);vec3 lit=L*mix(max(mu,0.),nl,.5)*sh*3.1+skyAmbient(mu)*3.1*vA;
 o=vec4(vC*lit*mix(vA,1.,.35)+vC*uThrough*uThroughK*L*3.1*sh*vT*(.10+.55*fwd)+vC*vec3(.006,.0075,.01)*uMoonLit*smoothstep(.02,-.1,mu),1.);}`;
