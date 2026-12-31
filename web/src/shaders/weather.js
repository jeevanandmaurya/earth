// Global weather map and clouds. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { AIR } from './air.js';
// weather map, two layers. A: cover, top/16 km, rain, high ice cloud. B: base/8 km, layered, streets, morning fog.
export const WEATHER_FS = COMMON + `
in vec2 vUV;out uvec4 oo;uniform float uDay;uniform vec3 uWind;uniform vec4 uCyc[18];uniform vec4 uCyc2[18];uniform float uTwist;uniform float uCycTop;uniform int uNone;/* 0: a loop to n+uNone is not written out n times by the compiler. Written out, this shader took it many seconds, and the picture stood still for as long */uniform sampler2D uDry;uniform sampler2D uLocA;uniform sampler2D uLocB;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int n){float a=.5,s=0.,t=0.;for(int i=0;i<n+uNone;i++){s+=a*vn(p);t+=a;p=p.yzx*2.07+7.3;a*=.55;}return s/t;}
vec3 rot(vec3 d,float a){float c=cos(a),s=sin(a);return vec3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);}
vec3 rotAx(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
vec2 field(vec3 d,float seed){ // x cover, y streaks. Zonally stretched and warped twice, with thin ridges: weather lies in bands and filaments, not in round blobs
 vec3 q=d*vec3(2.6,2.6,4.2)+seed*3.7;vec3 w=vec3(fbm(q+vec3(0,3,1),4),fbm(q+vec3(5,1,2),4),fbm(q+vec3(2,7,4),4))-.5;
 vec3 r=d*vec3(4.2,4.2,9.5)+w*3.4+seed*11.;float a=fbm(r,5);vec3 w2=vec3(a,fbm(r*2.3+4.,3),w.x+.5)-.5;float b=fbm(r*3.+w*4.5+w2*4.,6),k=1.-abs(fbm(r*1.7+w2*5.+11.,5)-.5)*2.;
 float x=a*.46+b*.32+k*k*k*.22; /* brought back to the spread coverOf() was fitted to */ return vec2((x-.524)*.946+.497,fbm(d*vec3(3.5,3.5,17.)+w*4.5+w2*2.+seed*5.,5));}
void main(){
 float lon=(vUV.x-.5)*2.*PI,colat=vUV.y*PI,lat=90.-degrees(colat);vec3 d=vec3(sin(colat)*cos(lon),sin(colat)*sin(lon),cos(colat));
 float al=abs(lat),u=mix(uWind.x,uWind.y,smoothstep(22.,42.,al));u=mix(u,uWind.z,smoothstep(62.,74.,al)); // m/s, eastward
 vec4 A=texture(uLocA,vUV),B=texture(uLocB,vUV);float cover=A.x*2.-1.,lay=A.y,base=A.z*8.,top=A.w*16.;
 vec3 e=d;float storm=0.,arms=0.,dry=0.;
 for(int i=0;i<18+uNone;i++){vec4 c=uCyc[i];float x=acos(clamp(dot(d,c.xyz),-1.,1.))/c.w;if(x<1.5){float s=uCyc2[i].x,k=max(0.,1.-x*x*.6);k*=k;e=rotAx(e,c.xyz,-uCyc2[i].y*uTwist*1.5*k*s*smoothstep(1.5,.8,x));
   vec3 t=normalize(cross(vec3(0,0,1),c.xyz)),b=cross(c.xyz,t);float an=atan(dot(d,b),dot(d,t))*uCyc2[i].y,wob=fbm(d*23.+float(i),3)-.5,sp=an+log(x+.06)*2.6+uCyc2[i].z+wob*1.3;
   float cs=.5+.5*cos(sp),env=smoothstep(1.5,.7,x)*smoothstep(.03,.2,x);float arm=(pow(cs,6.)+pow(.5+.5*cos(sp*2.+an+2.1),5.)*.45*smoothstep(.8,.3,x))*env;arms=max(arms,arm*s);/* the cold front: one long tail sweeping toward the equator */ arms=max(arms,pow(.5+.5*cos(an+log(x+.06)*1.15+uCyc2[i].z+wob),22.)*smoothstep(1.5,1.,x)*smoothstep(.15,.4,x)*s*.9);dry=max(dry,pow(.5+.5*cos(sp+1.25),4.)*smoothstep(1.2,.5,x)*smoothstep(.08,.2,x)*s);
   storm=max(storm,s*smoothstep(.26,.02,x+wob*.25)*.85);}}
 float per=5.,ph=uDay/per,ang=u*86400.*per/(6.371e6*max(.28,cos(radians(lat))));
 float f0=fract(ph),f1=fract(ph+.5),k0=floor(ph),k1=floor(ph+.5);vec2 a=field(rot(e,-ang*(f0-.5)),mod(k0,97.)),b=field(rot(e,-ang*(f1-.5)),mod(k1,97.)+41.);
 float w=abs(f0*2.-1.);vec2 f=mix(a,b,w);f.x=(f.x-.5)/sqrt(w*w+(1.-w)*(1.-w))+.5; // keep contrast while cross-fading
 vec2 dr=texture(uDry,vUV).rg;float heat=smoothstep(-.25,.55,dot(d,rot(uSun,.45)));cover+=dr.g*(1.-lay)*mix(-.20,.10,heat); // land grows its heaps in the afternoon and loses them at night
 float sy=sat(max(arms,storm));dry*=1.-.65*smoothstep(.75,.95,lay); /* the decks off western coasts are not cleared by passing fronts */ cover=mix(cover,max(cover,.1),sy)+arms*.62+storm*.45-dry*.40;lay=mix(lay,.75,sat(sy*1.3));lay=mix(lay,.1,dry*.7);top=mix(top,max(top,uCycTop),sat(sy*1.4-.15));
 float g=(f.x-.5)*2.3+.42+cover*.95;float cov=mix(smoothstep(.12,1.05,g),smoothstep(.30,.62,g),lay);
 top=base+(top-base)*mix(.55,1.1,sat(f.x*1.7-.35));
 float cir=smoothstep(.40,.82,f.y+(B.x*2.-1.)*.45+arms*.26)*.8;
 float rain=smoothstep(.62,.95,cov)*smoothstep(3.,8.,top-base)*smoothstep(.55,.95,g*.8);
 uvec4 o=uvec4(clamp(vec4(cov,top/16.,rain,cir),0.,1.)*255.+.5),o2=uvec4(clamp(vec4(base/8.,lay,B.y,B.z),0.,1.)*255.+.5);oo=uvec4(o.x|(o.y<<8)|(o.z<<16)|(o.w<<24),o2.x|(o2.y<<8)|(o2.z<<16)|(o2.w<<24),0u,0u);}`;
// the two layers out of one packed picture: long shaders have one output only, see terrain.js
export const SPLIT_FS = `layout(location=0)out vec4 o;layout(location=1)out vec4 o2;uniform highp usampler2D uRaw;vec4 un(uint u){return vec4(u&255u,(u>>8)&255u,(u>>16)&255u,u>>24)/255.;}void main(){uvec4 u=texelFetch(uRaw,ivec2(gl_FragCoord.xy),0);o=un(u.x);o2=un(u.y);}`;
// ---- one cloud, from orbit to the ground
/** Sizes of the noise a cloud is made of, km after which it repeats; what can be seen in it is a quarter to a sixteenth of that. Every size is turned its own way, or the repeats would show as a grid from orbit */
export const SIZES = [640, 170, 45, 11, 2.9, .75, .17, 240];
const TURN = SIZES.map((_, i) => { const a = 1.1 + i * 2.39996, b = .7 + i * 1.7, [x, y, z] = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)], t = .9 + i * 1.3, C = Math.cos(t), S = Math.sin(t), D = 1 - C; return [[C + x * x * D, x * y * D - z * S, x * z * D + y * S], [y * x * D + z * S, C + y * y * D, y * z * D - x * S], [z * x * D - y * S, z * y * D + x * S, C + z * z * D]]; });
/** how far the noise has been carried on this day, in parts of its size. Worked out in doubles: kilometres since the year 2000 are too many for the graphics card */
export const drifts = day => SIZES.flatMap((s, i) => { const v = [day * 160, day * 70, 0]; return TURN[i].map(r => { const x = (r[0] * v[0] + r[1] * v[1]) / s; return x - Math.floor(x); }); });
const F = x => { const s = x.toFixed(6); return s.includes('.') ? s : s + '.'; };
// density of cloud at a point: shared by the picture of the clouds and by their shadows on the ground
export const CLOUDFN = `
uniform sampler2D uWeather;uniform sampler2D uWeather2;uniform sampler3D uN3;uniform vec4 uLayer;uniform vec3 uDr[8];vec4 gW,gV;vec3 gWp;float gOp,gFoot,gA,gB,gCell,gTop,gCol,gK,gG,gBs,gTp,gMb,gMt; // gBs, gTp: foot and ceiling of the clouds just here; gMb, gMt: of the middle layer
 // gTop: height of the cloud over this point, km; gCol: optical depth of the whole column, about
${SIZES.map((z, i) => `vec2 o${i}(vec3 p){return textureLod(uN3,mat3(${[0, 1, 2].map(k => TURN[i].map(r => F(r[k])).join()).join()})*p*${F(1 / z)}+uDr[${i}],max(0.,log2(gFoot*${F(64 / z)}))).rg-vec2(.518,.493);}`).join('\n')}
vec4 wtex(sampler2D s,vec2 g){vec2 n=vec2(textureSize(s,0)),x=g*n-.5,f=fract(x);return textureLod(s,(floor(x)+f*f*(3.-2.*f)+.5)/n,0.);}
void wx0(vec3 dir){vec2 g=geoUV(dir);gW=wtex(uWeather,g);gV=wtex(uWeather2,g);}
// Air shears whatever floats in it: heaps are pulled into streets, hooks and filaments. gWp: how far the larger sizes are carried off here, km; decks under an inversion hardly move against themselves.
// gOp: how much there is of the cloud. Seen from orbit most clouds are grey and let the land through, few are white
void wx(vec3 dir){wx0(dir);gWp=vec3(0);gOp=1.;if(gW.x<.015)return;vec3 p=dir*RE;gA=o0(p).r;float s1=o0(p.yzx+211.).r,s2=o0(p.zxy+97.).r,free=1.-.75*gV.y;gWp=vec3(s1,s2,gA-s1)*230.*free;vec2 b1=o1(p+gWp);gB=b1.r;gG=b1.g;gWp+=vec3(gB,-gG,gG-gB)*46.*free;gOp=mix(1.,exp(clamp((gG+s2*.6)*8.,-2.1,.35)),smoothstep(.08,.9,gFoot)*mix(1.,.45,gV.y));gCell=gV.y>.05?o7(p).g:0.;}
float n3r(vec3 m,float per){return textureLod(uN3,m/per,max(0.,log2(gFoot*64./per))).r;}
// the value that a share c of all points lies above, in units of the spread (Tukey's lambda)
float above(float c){c=clamp(c,.002,.998);return 4.91*(pow(1.-c,.14)-pow(c,.14));}
float sharp(float c){return mix(c,c*c*(3.-2.*c),.8);} // weather comes in fronts and clear air, not in an even mix
float thin(){return uLayer.x*mix(1.,.15,smoothstep(.05,.6,gFoot));} // loss per km. A cloud seen from afar is full of holes finer than a pixel: its mean loss is far below that of a solid heap (.15: estimated)
float lost(float per){return smoothstep(per*.04,per*.4,gFoot);} // how much of a size is finer than a pixel
// h: km above sea level. What is thick enough reaches higher, so heaps get a flat base and a domed top
// Air is not equally damp everywhere: the height at which heaps begin differs by some hundred metres from one stretch of land to the next, and how high they grow by several times.
// A field of flat fair-weather heaps lies beside one that towers up. Decks under an inversion are the exception: their lid is the same for hundreds of kilometres
void heights(){float lay=gV.y,b=gV.x*8.,t=max(gW.y*16.-b,.2),big=smoothstep(3.,6.,t);gBs=max(.12,b+clamp(gB*3.2+gA*2.+gCell*.6,-1.,1.2)*mix(.62,.10,lay)*min(b,1.7));gTp=gBs+t*mix(exp(clamp(gG*5.2,-1.2,1.05)),mix(1.,1.+gG*.6,big),max(lay*.85,big));}
float lowAt(vec3 p,float h,float det,out float x){heights();float base=gBs,top=gTp,th=top-base,lay=gV.y,cov=sharp(pow(gW.x,mix(2.2,1.45,lay))) /* the map's number and the share of the sky that is covered */;x=(h-base)/th;gTop=h;gCol=0.;gK=cov<.003?-.13:-max(base-h,h-top)*.10;if(x<-.02||x>1.04||cov<.003)return 0.;
 float deep=smoothstep(4.,7.5,th),lost3=lost(45.),lost4=lost(11.);float c=o2(p+gWp).r,D=0.;{float g=mix(gA*.30+gB*.46+c*.55,gA*.50+gB*.46+abs(gCell)*.36+c*.32,lay)-above(mix(cov,cov*.55,deep*(1.-lay)))*.140,q=max(g+.26,deep>0.?gA*.70+gB*.60+max(c,0.)*.35-above(cov*.80)*.137+.14:-1.);if(q<-.10){gK=q-.14;return 0.;}} /* nothing here whatever the finer sizes say */ float d=lost4<1.?o3(p+gWp*.35).r:0.;
 float sd=mix(.02,.149,sqrt(sat(.18*lost(640.)+.25*lost(170.)+.30*lost3+.16*lost4)));
 // the low layer: heaps where the air is loose, a deck of cells where it is layered. Cells are bright in the middle where the deck is closed, rings where it breaks up
 float tl=mix(th,min(th,2.6),deep),y=(h-base)/tl;
 if(y<1.04){float cs=mix(-1.,1.,smoothstep(.40,.62,cov));float n=mix(gA*.30+gB*.46+c*.55+d*.46,gA*.50+gB*.46+gCell*.36*cs+c*.32+d*.16,lay);
  if(gV.z>.05&&gFoot<4.)n+=gV.z*(1.-lay)*.05*sin(asin(clamp(p.z/length(p),-1.,1.))*RE*1.05+gB*22.);
  float cv=mix(cov,cov*.55,deep*(1.-lay)),m=n-above(cv)*.140,up=mix(.21,.15,lay),yy=max(y,0.),rise=up*pow(yy,mix(1.35,2.2,lay))/(1.-.5*yy*yy*yy)/* few heaps reach the ceiling: they end in domes, not in a flat lid */;float k=m-rise;
  if(k>-.10-sd){float w=det*mix(1.,.6,lay)*smoothstep(-.07,.03,k)/* the skin of a cloud is rough; the air beside it is clear */;if(gFoot<1.1&&det>0.){k+=o4(p).g*w*.20*(1.-lost(2.9));if(gFoot<.28)k+=o5(p).g*w*.115*(1.-lost(.75));if(gFoot<.05)k+=o6(p).g*w*.06*smoothstep(.05,.012,gFoot);}
   {gK=k;float w2=mix(mix(.028,.045,smoothstep(.004,.05,gFoot)),.24,smoothstep(.05,.6,gFoot)),q=sat((k+sd)/(w2+sd*2.));D=q*mix(q*(3.-2.*q),q,smoothstep(.05,.6,gFoot));}D*=smoothstep(-.015,.05,y)*smoothstep(1.04,.96,y);float hi=pow(max(m,0.)/up,1./mix(1.35,2.2,lay));hi/=pow(1.+hi*hi*hi*hi,.25);gTop=base+hi*tl;gCol=(hi*tl+.05)*thin()*max(D,sat(m/mix(.05,.24,smoothstep(.05,.6,gFoot))));}}
 // storms: a few towers through the whole height, and the ice that spreads from their tops as a wide thin shield
 if(deep>0.){float s=gA*.55+gB*.60+c*.35+d*.15,f=cov*mix(.13,.55,lay),m=s-above(f)*.134,k=m-.10*max(x,0.)*max(x,0.)/(1.-.5*x*x*x);
  if(k>-.08-sd){gK=max(gK,k);if(det>0.&&gFoot<1.1){float w=smoothstep(-.06,.03,k);k+=o4(p).g*.15*w*(1.-lost(2.9));if(gFoot<.28)k+=o5(p).g*.08*w*(1.-lost(.75));if(gFoot<.05)k+=o6(p).g*.04*w*smoothstep(.05,.012,gFoot);}float t=smoothstep(-sd,sd*1.5,k)*smoothstep(-.01,.03,x)*smoothstep(1.03,.97,x)*deep;if(t>.001){D=max(D,t);gTop=max(gTop,base+th*min(1.,sqrt(max(m,0.)/.13)*.8+.2));gCol=max(gCol,th*thin()*t);}}
  if(x>.55){float fi=o2(p*vec3(1.,1.,1.7)).r*.30+o3(p*vec3(1.,1.,1.6)).r*.18,ms=gA*.70+gB*.52+fi-above(cov*.80)*.137,w=abs(x-.86)/.15;if(det>0.&&gFoot<1.1){fi+=o4(p).g*.10*(1.-lost(2.9));if(gFoot<.28)fi+=o5(p).g*.05*(1.-lost(.75));ms+=fi*.5;}gK=max(gK,ms-.09*w*w);float a=smoothstep(-sd,.30+sd,ms-.09*w*w)*(.75+1.6*max(fi+.1,0.))*smoothstep(1.02,.95,x)*deep*(1.-smoothstep(.0,.6,D));if(a>.001){a*=.07+.55*smoothstep(.06,.34,ms+fi*.6);/* thick over the towers, a veil at its rim */D=max(D,a);gTop=max(gTop,base+th*.95);gCol=max(gCol,a*uLayer.x*th*.25);}}}
 gCol*=gOp;return D*gOp;}
// The middle layer, 2 to 8 km up, on its own: rows and flakes of small clouds (altocumulus) where there is little of it, a grey sheet (altostratus) where there is much. Lower toward the poles, higher in the tropics
float midAt(vec3 p,float h,float det){vec3 q=p*1.013;float n0=o0(q.yzx+17.).r,n1=o1(q.zxy+31.).r,al=abs(p.z)/length(p),mc=sat(gW.a*.62+gW.x*.42-.22+n0*1.5);gMb=clamp(mix(5.0,2.7,al*al)+n1*5.+n0*2.,2.1,7.3);gMt=gMb+.22+.75*mc;if(mc<.03){gK=-.13;return 0.;}
 if(h<gMb-.02||h>gMt+.02){gK=-max(gMb-h,h-gMt)*.10;return 0.;}
 float as=smoothstep(.52,.82,mc),y=(h-gMb)/(gMt-gMb),l3=lost(45.),l4=lost(11.),sd=mix(.02,.10,sqrt(sat(.5*l3+.5*l4))),m=o2(q.yzx).r*.55+n1*.35+o3(q.zxy).r*.34*(1.-l4)-above(mc*.86)*.115,k=m;gK=m;
 if(gFoot<1.1){vec2 e=o4(p*1.31);float roll=sin(dot(p,normalize(vec3(.62,-.41,.67)))*4.4+n1*40.+e.r*3.)*(1.-lost(1.4));k+=((e.g*.34+roll*.05)*(1.-as*.75)-.02)*(1.-lost(2.9));if(gFoot<.28)k+=o5(p).g*.10*(1.-as*.6)*(1.-lost(.75))*det;}
 k-=abs(y-.42)*mix(.20,.06,as);return smoothstep(-sd,mix(.05,.16,as)+sd,k)*mix(.30,.20,as)*smoothstep(0.,.12,y)*smoothstep(1.,.86,y);}
float cloudAt(vec3 p,float h,float det,out float x){float D=lowAt(p,h,det,x);if(h<1.5||h>9.)return D;float k=gK,m=midAt(p,h,det);gK=max(k,gK);if(m>.001){gCol+=m*(gMt-gMb)*thin()*1.6;if(m>D){D=m;gTop=gMt;gBs=h-9.;gTp=gMt;x=.5;}}return D;}`;
export const CLOUD_FS = COMMON + AIR + CLOUDFN + `
in vec2 vUV;out uvec4 oo;uniform sampler2D uDepth;uniform vec4 uCast;uniform int uShaft;uniform int uNone;uniform mat4 uInv;uniform vec3 uCK;uniform float uSteps;uniform float uFrame;uniform vec3 uViewZ;uniform vec2 uSlab;uniform vec3 uMoonC;uniform float uRainOn;uniform vec2 uSee; // map views: nothing may hide what the camera looks at. Distance to it (km), strength
float see(float t){return 1.-uSee.y*(1.-smoothstep(uSee.x*1.5,uSee.x*3.,t));}
// Light inside a cloud. od: optical depth toward the sun, tc: of the whole column. Once scattered light keeps its direction (the silver lining); what has bounced often comes from everywhere,
// and there is the more of it the thicker the cloud: a column of depth 26 sends back .7 of the sun, one of 2 a sixth (two-stream, g .85)
vec3 lightOf(vec3 sl,float od,float tc,float cs){float p0=mix(phaseM(cs,-.22),phaseM(cs,.80),.62),p1=mix(phaseM(cs,-.10),phaseM(cs,.42),.62),r=tc*.13/(1.4+tc*.13);return sl*(10.*(p0*exp(-od)+.45*p1*exp(-od*.45))*.8+r*(1.75*exp(-od*.24)+.40*exp(-od*.045)));}
uniform sampler2D uNight;
// the same clouds without their finer sizes: enough for the shadow they throw into the air
float massAt(vec3 p,float h){heights();float lay=gV.y,cov=sharp(pow(gW.x,mix(2.2,1.45,lay))),th=gTp-gBs,y=(h-gBs)/th;if(cov<.003||y<0.||y>1.)return 0.;float c=o2(p+gWp).r,n=mix(gA*.30+gB*.46+c*.55,gA*.50+gB*.46+abs(gCell)*.36+c*.32,lay)-above(mix(cov,cov*.55,smoothstep(4.,7.5,th)*(1.-lay)))*.140;return smoothstep(-.03,.07,n-.18*y*y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// Trails of airliners, 9 to 12 km up: thin where fresh, broad and frayed where old. Most of them between 25 and 62 degrees north, where most of the flying is done
float trails(vec3 p,vec3 q,float wet){float la=degrees(asin(clamp(q.z,-1.,1.))),tr=smoothstep(18.,36.,la)*smoothstep(66.,54.,la)+.10;if(tr*wet<.02||gFoot>3.)return 0.;vec2 g=vec2(atan(q.y,q.x)*cos(radians(clamp(la,-70.,70.))),radians(la))*RE;float s=0.;
 for(int j=0;j<3+uNone;j++){float a=j==0?.35:j==1?-.5:1.25,sp=j==2?230.:150.;vec2 e=vec2(dot(g,vec2(-sin(a),cos(a))),dot(g,vec2(cos(a),sin(a))));float i=floor(e.x/sp),r=hash1(vec2(i,float(j)*17.+3.));if(r>tr*.75)continue;float old=hash1(vec2(i,float(j)*7.+91.)),w=mix(.10,1.5,old*old),bend=sin(e.y*.011+r*40.)*4.+sin(e.y*.043+r*9.)*.7,x=abs(e.x-(i+.5+(old-.5)*.6)*sp+bend),wd=max(w,gFoot*.8);
  s+=exp(-x*x/(wd*wd))*(w/wd)*mix(1.,.45,old)*smoothstep(.0,.16,textureLod(uN3,vec3(e.y/420.,r,old),0.).r-.44)*(.7+.9*textureLod(uN3,vec3(e/vec2(3.,9.)*.1,r),max(0.,log2(gFoot*2.))).g);}return s*wet;}
vec4 ice1(vec3 d,float r0,float cs,float tg,float H,float sd1,out float tt){vec2 c=ray2(uCK,d,RE+H);bool over=r0>RE+H;tt=over?c.x:c.y;if(!(tt>0.&&tt<1e8&&tt<tg))return vec4(0,0,0,1);vec3 p=uCK+d*tt,q=normalize(p),p0=p;vec4 w=wtex(uWeather,geoUV(q));if(w.a<.01)return vec4(0,0,0,1);
 gFoot=tt*uPix*1.4/max(.3,abs(dot(d,q)));p+=sd1*vec3(911.,-377.,523.);p+=vec3(o0(p.zxy).r,o0(p.yzx+90.).r,o0(p.xzy+30.).r*.35)*mix(45.,95.,fract(sd1*.37)); /* fibres drawn out along the high westerlies. They bend by less than their own length, or they curl up like stirred paint */
 vec3 e=p*vec3(1.,1.,mix(2.,3.4,fract(sd1*.61)));float f=o0(e).r*.62+o1(e).r*.55+o2(e*vec3(1.,1.,1.2)).r*.26+o3(e*vec3(1.,1.,1.4)).r*.12+(gFoot<.6?o4(e*vec3(1.,1.,1.8)).r*.07:0.),s=.03+.13*sqrt(sat(.3*lost(640.)+.3*lost(170.)+.3*lost(45.)+.1*lost(11.)));
 float k=smoothstep(-s,.36+s,f-above(w.a*.52)*.13)*.24;if(abs(sd1-1.)<.1)k+=trails(p0,q,.35+.65*smoothstep(.05,.4,w.a))*.30;k/=max(.22,abs(dot(d,q))+.08);k=sat(1.-exp(-k*1.3))*see(tt);float mu=dot(q,uSun);
 // ice crystals bend light by 22 degrees: a faint ring round the sun
 float an=degrees(acos(clamp(cs,-1.,1.))),halo=exp(-pow((an-22.3)/1.1,2.))*.55+exp(-pow(max(an-22.,0.)/9.,2.))*.12*step(22.,an);vec3 hc=mix(vec3(1.),vec3(1.25,.98,.80),exp(-pow((an-21.7)/.5,2.)));
 vec3 L=sunLight(RE+H,mu)*(10.*(.35*phaseM(cs,.72)+.65*phaseM(cs,.1))*.55+.55+halo*hc*(over?0.:1.))+skyAmbient(mu)*1.4+uMoonC*max(dot(q,uMoon),0.)*smoothstep(.02,-.12,mu);return vec4(L*k,1.-k);}
// Ice clouds lie at several heights at once: against each other they shift as one flies past
vec4 ice(vec3 d,float r0,float cs,float tg,out float tt){vec4 C=vec4(0,0,0,1);tt=0.;float W=0.;bool over=r0>RE+uLayer.y;for(int i=0;i<3+uNone;i++){float k=float(over?2-i:i),t;vec4 a=ice1(d,r0,cs,tg,uLayer.y+(k-1.)*2.2,k,t);if(a.a<1.){float w=C.a*(1.-a.a);C.rgb+=C.a*a.rgb;tt+=w*t;W+=w;C.a*=a.a;}}if(W>0.)tt/=W;return C;}
// Lightning inside storms: now and then a part of a tower lights up from within, some flashes in quick succession
float flash(vec3 p){vec3 c=floor(p/34.);float a=h31(c),t=uTime*.45+a*60.,e=fract(t),on=step(.62,h31(c+floor(t)*.37+7.));if(on<.5)return 0.;vec3 m=(c+.3+.4*vec3(a,fract(a*7.3),fract(a*13.7)))*34.;float r=length(p-m*(length(p)/length(m)));return exp(-e*13.)*(.55+.45*sin(e*120.))*exp(-r*r/55.);}
void main(){vec2 U=vUV+uCast.xy/uCast.zw;vec4 v=uInv*vec4(U*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(textureLod(uDepth,U,0.).r),tg=z>5e8?1e9:z*.001/max(.05,dot(d,uViewZ));
 float r0=length(uCK);if(r0>RE+90.)tg=1e9;float cs=dot(d,uSun),rn=ign(gl_FragCoord.xy+mod(uFrame,64.)*5.588);vec3 C=vec3(0);float T=1.,tc=0.,ts=0.;vec2 a=ray2(uCK,d,RE+uSlab.x),b=ray2(uCK,d,RE+uSlab.y);
 float ti;vec4 ci=ice(d,r0,cs,tg,ti);bool over=r0>RE+uLayer.y;
 if(b.y>0.&&b.x<1e8){float t0,t1;if(r0>RE+uSlab.y){t0=b.x;t1=a.x<1e8?a.x:b.y;}else if(r0<RE+uSlab.x){t0=a.y;t1=b.y;}else{t0=0.;t1=a.x>0.&&a.x<1e8?a.x:b.y;}
  t0=max(t0,0.);t1=min(min(t1,tg),t0+(r0>RE+uSlab.y?900.:420.));
  // tighten to the clouds that are really along this ray, so few steps land inside them
  if(t1>t0){float lo=99.,hi=0.,k=clamp(log((t1+2.)/(t0+2.)),.02,5.),ek=exp(k)-1.;for(int i=0;i<5;i++){vec3 p=uCK+d*(t0+(t1-t0)*(exp(k*float(i)*.25)-1.)/ek);wx0(normalize(p));if(gW.x>.015){float bs=gV.x*8.,tk=gW.y*16.-bs;lo=min(lo,bs*.45);hi=max(hi,bs+1.+tk*(tk<4.?2.9:1.1));}if(gW.a*.62+gW.x*.42>.02){lo=min(lo,2.05);hi=max(hi,8.4);}}if(hi<=lo)t1=t0;else{lo-=.03;hi+=.05;vec2 A=ray2(uCK,d,RE+lo),B=ray2(uCK,d,RE+hi);float s0,s1;if(r0>RE+hi){s0=B.x;s1=A.x<1e8?A.x:B.y;if(B.x>1e8)s1=-1.;}else if(r0<RE+lo){s0=A.y;s1=B.y;}else{s0=0.;s1=A.x>0.&&A.x<1e8?A.x:B.y;}t0=max(t0,s0);t1=min(t1,s1);}}
  if(t1>t0&&!(t0>9000.&&r0<RE+80.)){float ln=t1-t0,c0=t0<.01?.8:2.,k=clamp(log((t1+c0)/(t0+c0)),.02,6.5),ek=exp(k)-1.,pt=t0,x,nr=.6,fn=1.,lim=.3;int back=0;bool moved=true;
   // long steps through clear air, short ones where a cloud is near
   for(float i=0.;i<uSteps*1.7;i++){if(pt>=t1)break;float dt=k/uSteps*(pt-t0+ln/ek),need=(1.-log((pt-t0)*ek/ln+1.)/k)*uSteps/max(uSteps*1.7-i,1.);/* the pace that gets it to the end with the steps that are left */dt=min(max(min(dt*nr,max(lim,dt*.3)),dt*need*mix(.6,1.,sat(i/uSteps)))*fn,t1-pt+.001);float t=pt+dt*fract(rn*7.13+i*.61803);pt+=dt;if(i<.5){pt=t0+dt*rn;t=t0+dt*rn*.5;dt*=rn;} /* each ray starts its walk elsewhere, or steps of the same length draw rings */vec3 p=uCK+d*t;float r=length(p),h=r-RE;gFoot=max(t*uPix*1.4,min(dt*.06,1.6));vec3 q=p/r;if(dt>2.5||mod(i,2.)<.5||moved){wx(q);moved=false;}float dn=cloudAt(p,h,1.,x)*see(t);nr=mix(.42,1.8,smoothstep(.02,.14,-gK));lim=max(-gK*8.,.05);if(dn>.003&&back<2&&T>.3&&dn*thin()*dt>.5&&i>.5&&i<uSteps*1.2){/* it went too deep at once: back, and look for the surface */back++;pt-=dt;fn*=.3;moved=true;continue;}fn=min(1.,fn*1.25);
    if(dn>.003){float ext=dn*thin()*dt,st=1.-exp(-ext);int nl=T*st>.05?3:T*st>.01?2:0;float mu=dot(q,uSun),top=max(gTp,h+.1),bs=gBs,upw=max(gTop-h,0.)*thin()*min(dn*2.,1.),col=gCol,ft=gFoot,L=min((top-h+.05)/max(mu,.05),45.),od=0.,y,o=0.;
     // toward the sun: near steps show the billows, far ones the shadow of the next tower
     bool same=ft>1.5;for(int j=0;j<nl;j++){float u=j==0?.035:j==1?.16:.62,len=j==0?.08:j==1?.22:.70;float s=L*u;s=j<2?min(s,j==0?.12:.5):s;len=j==0?min(L*.08,.25):j==1?min(L*.22,1.):L*len;vec3 w=p+uSun*s;float rw=length(w);gFoot=max(ft,s*.12);if(s>5.&&!same){wx(w/rw);moved=true;}od+=cloudAt(w,rw-RE,j<2?1.:0.,y)*len;}gFoot=ft;od*=thin();
     vec3 sl=sunLight(r,mu),am=skyAmbient(mu);
     float dp=1.-exp(-upw*.12),tr=1.4/(1.4+col*.13);/* what comes through: white, for sun and sky are mixed in it, and brighter where the cloud is thin */float dell=mix(.42,1.,sat((h-bs)/clamp(top-bs,.3,2.6)));/* the hollows between the heads see less of sun and sky */vec3 S=lightOf(sl,od,col,cs)*mix(1.,dell,.9)+sl*(2.4*max(mu,0.)*tr*dp)+(am*1.75*dell*exp(-upw*.10)+mix(am,vec3(dot(am,vec3(.3,.55,.15))),dp)*.55)*mix(.55,1.,sat(col*.08))+sl*max(mu,0.)*.10*(1.-sat(x))/* sunlit ground below */+uMoonC*max(dot(q,uMoon),0.)*smoothstep(.02,-.12,mu)*.9*exp(-upw*.05);
     if(gW.z>.12)S+=vec3(.72,.82,1.1)*flash(p)*smoothstep(.12,.5,gW.z)*mix(1.6,.05,smoothstep(-.1,.2,mu));if(mu<.02&&h<7.){float ng=textureLod(uNight,geoUV(q),2.).r;S+=vec3(1.,.70,.40)*ng*ng*.028*smoothstep(.02,-.10,mu)*exp(-max(h-bs,0.)*1.4);} /* towns light the undersides from below */
     C+=T*st*S;ts+=T*st*t;tc+=T*st;T*=1.-st;if(T<.012){T=0.;break;}}}}
  if(uRainOn>.5&&uSee.y<.5&&T>.02&&r0<RE+uSlab.x+2.){float e=min(min(a.y>0.?a.y:1e9,tg),70.);float od=0.,tm=0.;for(int i=0;i<4;i++){float t=e*(float(i)+rn)/4.;vec3 p=uCK+d*t;wx0(normalize(p));gFoot=.5;float h=length(p)-RE;if(h<gV.x*8.+.1&&h>-.5){float s=o3(p*vec3(1.,1.,.3)).r+.518;od+=gW.z*smoothstep(.35,.75,s)*uLayer.z*e/4.;tm+=t*.25;}}
   float k=1.-exp(-od);vec3 up=normalize(uCK);float mu=dot(up,uSun);vec3 rc=skyAmbient(mu)*1.7+sunLight(RE+1.,mu)*max(mu,0.)*.20;C=C*(1.-k)+rc*k;ts=ts*(1.-k)+tm*k;tc=tc*(1.-k)+k;T*=1.-k;}}
 if(ci.a<1.){float k=1.-ci.a,qk=over?1.:T;C=C*(over?ci.a:1.)+qk*ci.rgb;ts=ts*(over?ci.a:1.)+k*ti*qk;tc=tc*(over?ci.a:1.)+k*qk;T*=ci.a;}
 float sh=1.;{vec3 up=uCK/r0;float mu=dot(up,uSun);if(r0<RE+14.&&mu>.015&&uShaft>0){float e=min(tg,60.),V=0.,W=.02;V=W;for(int i=0;i<uShaft;i++){float u=(float(i)+rn)/float(uShaft),t=e*u*u;vec3 p=uCK+d*t;float r=length(p),h=r-RE;if(h<-.3||h>9.)continue;float w=exp(-max(h,0.)/1.7-t/26.)*u;vec3 n=p/r;wx(n);if(gW.x<.02){V+=w;W+=w;continue;}heights();float m2=max(dot(n,uSun),.03),od=0.;
   float s=(gBs+(gTp-gBs)*.28-h)/m2;if(s>0.){vec3 a2=p+uSun*s;float l=length(a2);gFoot=max(.12,s*.0047);if(s>2.)wx(a2/l);od=massAt(a2,l-RE)*min(gTp-gBs,2.5);}V+=w*exp(-od*thin()*.5);W+=w;}sh=V/W;}}
 oo=uvec4(packHalf2x16(C.rg),packHalf2x16(vec2(C.b,T)),floatBitsToUint(tc>.0005?ts/tc:65000.),floatBitsToUint(sh));}`;
// keep last frames' clouds: each frame marches at a different offset, the average is smooth
export const CLOUDACC_FS = COMMON + `
in vec2 vUV;layout(location=0)out vec4 o;layout(location=1)out vec4 o2;uniform highp usampler2D uRaw;uniform sampler2D uHist;uniform sampler2D uHistT;vec4 un(uvec4 u){return vec4(unpackHalf2x16(u.x),unpackHalf2x16(u.y));}
uniform mat4 uInv;uniform mat4 uPrev;uniform vec3 uMove;uniform float uKeep;uniform vec2 uJit;uniform vec4 uCast; // fewer rays than points: in every picture they go through other places of their cells, and what a point keeps comes from those that passed close by. After a few pictures it is as sharp as if each point had its own
void main(){ivec2 n=textureSize(uRaw,0)-1;vec2 rp=vUV*vec2(n+1)-uCast.xy;ivec2 p=clamp(ivec2(floor(rp)),ivec2(0),n);rp-=vec2(p)+.5;float w=max(exp(-dot(rp,rp)*4.),.02);vec4 c=un(texelFetch(uRaw,p,0)),m=vec4(0),m2=m;float t;float ta=0.,tw=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 q=clamp(p+ivec2(i,j),ivec2(0),n);uvec4 X=texelFetch(uRaw,q,0);vec4 x=un(X);x.rgb=x.rgb/(1.+x.rgb);m+=x;m2+=x*x;float tt=uintBitsToFloat(X.z);if(tt<6e4){ta+=tt*(1.001-x.a);tw+=1.001-x.a;}}m/=9.;m2=sqrt(max(m2/9.-m*m,0.));t=tw>0.?ta/tw:65000.;
 vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);vec4 h=uPrev*vec4(d*(t<6e4?t*1000.:1e8)+uMove,1.);vec2 u=(h.xy/h.w+uJit)*.5+.5;float k=1.,sh=uintBitsToFloat(texelFetch(uRaw,p,0).w);o2.b=sh;c.rgb=c.rgb/(1.+c.rgb);vec4 r=c;
 if(uKeep>.5&&h.w>0.&&all(greaterThan(u,vec2(0)))&&all(lessThan(u,vec2(1)))){vec4 H=texture(uHist,u);H.rgb=H.rgb/(1.+H.rgb);float N=texture(uHistT,u).g;vec4 lo=m-m2*1.5-.012,hi=m+m2*1.5+.012,K=clamp(H,lo,hi);float off=sat(length(K-H)*4.),go=smoothstep(3.,45.,length((u-vUV)*vec2(textureSize(uHist,0))));/* in a fast turn old pictures only smear: fewer of them, and the rays round a point stand in for them */N=min(N*(1.-off*.7),mix(uKeep,.8,go));w=mix(w,1.,go);c=mix(c,m,go*.75);N+=w;k=w/N;r=mix(K,c,k);o2.g=N;o2.b=mix(textureLod(uHistT,u,0.).b,sh,max(k,.06));}else o2.g=w;
 r.rgb=r.rgb/max(1.-r.rgb,.004);o=max(r,0.);o2.r=t;o2.a=0.;}`;
// half resolution: how much sky each point sees (x) and the shadow of single clouds on the ground (y)
export const SHADE_FS = COMMON + CLOUDFN + `
in vec2 vUV;layout(location=0) out vec4 o;layout(location=1) out vec4 oB;uniform sampler2D uDepth;uniform sampler2D uColor;uniform mat4 uInv;uniform vec3 uViewZ;uniform vec3 uCK;uniform float uFrame;uniform vec2 uRes;uniform float uCloudK;uniform float uCloudOn;uniform float uAO;uniform float uExpo;
float zAt(vec2 u){return unlogz(textureLod(uDepth,u,0.).r);} vec3 ray(vec2 u){return (uInv*vec4(u*2.-1.,-1.,1.)).xyz;}
void main(){float z=zAt(vUV);oB=vec4(0);o=vec4(1.,1.,min(z,6e4),1.);if(z>5e8)return;vec3 rv=ray(vUV),P=rv*z;vec2 px=1./uRes;
 if(uAO>.5&&z<3e4){vec2 e=px*1.5;vec3 xr=ray(vUV+vec2(e.x,0))*zAt(vUV+vec2(e.x,0))-P,xl=P-ray(vUV-vec2(e.x,0))*zAt(vUV-vec2(e.x,0)),yu=ray(vUV+vec2(0,e.y))*zAt(vUV+vec2(0,e.y))-P,yd=P-ray(vUV-vec2(0,e.y))*zAt(vUV-vec2(0,e.y));vec3 dx=dot(xr,xr)<dot(xl,xl)?xr:xl,dy=dot(yu,yu)<dot(yd,yd)?yu:yd,n=normalize(cross(dx,dy));if(dot(n,rv)>0.)n=-n;
  float R=clamp(z*.05,.35,60.),rp=min(R/(z*uPix)*px.y,.12),a0=ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588)*6.2832,oc=0.;for(int i=0;i<8;i++){float l=(float(i)+.5)/8.,a=a0+float(i)*2.39996;vec2 u=vUV+vec2(cos(a)*px.x/px.y,sin(a))*l*rp;vec3 q=ray(u)*zAt(u)-P;float dd=dot(q,q);oc+=max(0.,dot(q,n)/sqrt(dd+1e-6)-.12)*sat(1.5-dd/(R*R)*1.0);}
  o.x=mix(.22+.78*pow(sat(1.-oc/8.*2.0),1.25),1.,smoothstep(1.2e4,3e4,z));
  // light that comes back from what stands around: a wall in the sun lights the shaded one across the street and the ground before it, in its own colour
  if(z<1500.){float Q=clamp(z*.35,1.5,45.),qp=min(Q/(z*uPix)*px.y,.3);vec3 B=vec3(0);for(int i=0;i<10;i++){float l=(float(i)+.5)/10.,a=a0*1.7+float(i)*2.39996;vec2 u=vUV+vec2(cos(a)*px.x/px.y,sin(a))*l*l*qp;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;float zq=zAt(u);if(zq>5e8)continue;vec3 q=ray(u)*zq-P;float dd=dot(q,q),w=max(0.,dot(q,n)/sqrt(dd+1e-4)-.08)*sat(1.6-dd/(Q*Q));if(w>0.)B+=min(textureLod(uColor,u,0.).rgb,vec3(6./max(uExpo,1e-4)))*w;}oB.rgb=B*.2*smoothstep(1500.,700.,z);}}
 if(uCloudOn>.5&&uCloudK>0.){vec3 p=uCK+P*.001;float r=length(p),mu=dot(p,uSun)/r;if(mu>.02){gFoot=max(z*uPix*.0015,.06);float ft=gFoot,x,od=0.;wx0(p/r);float W=gW.x,bs=gV.x*8.,tp=gW.y*16.;vec3 q=p+uSun*(max(bs-(r-RE),0.)+.3)/max(mu,.05);float rq=length(q);wx0(q/rq);bs=gV.x*8.;tp=gW.y*16.;float th=max(tp-bs,.2);
  for(int i=z>3e5?1:0;i<4;i+=z>3e5?2:1){float u=i==0?.10:i==1?.30:i==2?.58:.86,s=(bs+min(th*u,i<2?1.6*u*3.:99.)-(r-RE))/max(mu,.05);if(s<0.)continue;q=p+uSun*s;rq=length(q);gFoot=max(ft,s*.0047);wx(q/rq);od+=cloudAt(q,rq-RE,.6,x)*(i<2?min(th*.2,.6):th*.28)*(z>3e5?2.:1.);}
  {q=p+uSun*(4.6-(r-RE))/max(mu,.05);rq=length(q);wx0(q/rq);midAt(q,0.,0.);float s=(.55*gMb+.45*gMt-(r-RE))/max(mu,.05);q=p+uSun*s;rq=length(q);gFoot=max(ft,s*.0047);od+=midAt(q,rq-RE,1.)*(gMt-gMb)*.8;} /* the middle layer dims, it hardly draws edges */
  od*=uLayer.x/max(mu,.25);float coarse=mix(1.,.34,smoothstep(.15,.95,W)),f=mix(.16,1.,1./(1.+od*.16))*mix(1.,.8,sat(od));o.y=mix(1.,clamp(f/coarse,.2,2.6),uCloudK*smoothstep(.02,.10,mu));}}}`;
