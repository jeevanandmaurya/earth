// Ground. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { SNOW } from '../snow.js';
import { TOP } from '../lamps.js'; import { FULL } from '../nightmap.js';
import { COMMON } from './common.js';
import { LIGHT } from './air.js'; import { LAMPS } from './glow.js'; import { MIRROR } from './mirror.js';
import { FARM } from './farm.js';
import { GROUND } from './ground.js';
import { SLOT0, SLOTN, M } from '../farm.js';
const CHART = `vec3 chart(vec3 p,vec4 a){float lat=(a.z+a.w)/${M}.*PI/180.,lon=(a.x+a.y)/${M}.*PI/180.,sl=sin(lat),cl=cos(lat),so=sin(lon),co=cos(lon),h=p.x*co+p.y*so,e=-p.x*so+p.y*co,n=-h*sl+p.z*cl,u=h*cl+p.z*sl,w=1./sqrt(1.-.00669438*sl*sl),Rn=6378137.*w,Rm=6335439.3*w*w*w,rho=Rn*cl+u*cl-n*sl,dr=e*e/(length(vec2(rho,e))+rho),n2=n-dr*sl,u2=u+dr*cl;return vec3(atan(e/rho)*180./PI*${M}.,atan(n2/(Rm+u2))*180./PI*${M}.,u2+n2*n2/(2.*Rm));}`;
/* sharp ground is bent onto blurred ground beside it: fronts() and soft() in planet.js */
const BENT = `
layout(location=7)in vec4 iT;layout(location=8)in vec4 iT1;layout(location=9)in vec4 iT2;layout(location=10)in vec4 iT3;layout(location=11)in vec4 iT4;
`, BEND = `vec4 bent(vec4 p,vec2 G){if(iT.w==0.)return p;vec2 a=iT2.xy+G*iT2.z,b=1.-a;vec4 e=iT3*max(vec4(0),1.-2.*vec4(a.x,b.x,a.y,b.y)),c=iT4*max(vec4(0),1.-2.*vec4(length(a),length(vec2(b.x,a.y)),length(vec2(a.x,b.y)),length(b)));float z=max(iT1.w,max(max(max(e.x,e.y),max(e.z,e.w)),max(max(c.x,c.y),max(c.z,c.w))));if(z<=0.)return p;vec2 q=iT.yz+G*iT.w;ivec2 g=ivec2(clamp(q,vec2(0),vec2(63)));vec2 f=q-vec2(g);int L=int(iT.x+.5);vec4 h=mix(mix(texelFetch(uPos,ivec3(g,L),0),texelFetch(uPos,ivec3(g+ivec2(1,0),L),0),f.x),mix(texelFetch(uPos,ivec3(g+ivec2(0,1),L),0),texelFetch(uPos,ivec3(g+1,L),0),f.x),f.y);h.xyz+=iT1.xyz;return mix(p,h,z);}
`;
export const TERRAIN_VS = COMMON + `
layout(location=0)in vec3 aGrid;layout(location=1)in vec4 iC;layout(location=2)in vec4 iI;layout(location=3)in vec3 iO;layout(location=4)in vec3 iB;layout(location=5)in vec4 iA;layout(location=6)in vec3 iW;${BENT} // iW: the part of the piece that is drawn, corner and size. centre+layer, cell/morph/axis/hi, origin mod 1024, origin mod 262144, map anchor (farm.js)
uniform sampler2DArray uPos;uniform mat4 uVP;uniform float uLog;uniform float uSea;uniform sampler2D uWave;uniform float uWaveH;uniform sampler2D uSoil;uniform highp sampler2DArray uT1;out vec4 vS;out float vK; // vS: colour of the bare dry ground, share of it without plants; vK: is this the wall that closes cracks between pieces?
out vec3 vP;out vec3 vO;out vec3 vB;out vec3 vT;out float vW;out vec3 vF;flat out vec4 vI;flat out vec4 vA;
${CHART}
${BEND}
void main(){vec2 G=iW.xy+aGrid.xy*iW.z;ivec2 g=ivec2(min(G,63.));int L=int(iC.w+.5);vec4 p;
 if(iW.z<1.){vec2 f=G-vec2(g);p=mix(mix(texelFetch(uPos,ivec3(g,L),0),texelFetch(uPos,ivec3(g+ivec2(1,0),L),0),f.x),mix(texelFetch(uPos,ivec3(g+ivec2(0,1),L),0),texelFetch(uPos,ivec3(g+1,L),0),f.x),f.y);}
 else{g=ivec2(aGrid.xy);p=texelFetch(uPos,ivec3(g,L),0);}
 if(iW.z==1.&&iI.y<1.){ivec2 o=g&1;if(o.x+o.y>0){vec4 q=.5*(texelFetch(uPos,ivec3(g-o,L),0)+texelFetch(uPos,ivec3(g+o,L),0));p=mix(q,p,iI.y);}}
 p=bent(p,G);
 vec3 r=iC.xyz+p.xyz,up=normalize(uCam+r);vW=p.w;vA=iA;vF=chart(p.xyz,iA);r-=up*(uSea>.5?p.w:0.);
 vO=iO+p.xyz-up*(uSea>.5?p.w:0.);vB=iB+p.xyz;int ax=int(iI.z);
 if(uSea>.5&&uWaveH>0.){float dd=length(r),k=smoothstep(900.,60.,dd)*smoothstep(.2,4.,-p.w);if(k>0.){vec2 q=ax==0?vO.yz:ax==1?vO.xz:vO.xy;float l=max(1.,log2(iI.x*8.));float h=textureLod(uWave,q/128.+uTime*vec2(.016,.011),l).b+.6*textureLod(uWave,q.yx/64.-uTime*vec2(.021,.017),l+1.).b-.8;r+=up*h*uWaveH*2.2*k;}}
 if(iI.x<5.&&uSea<.5){float a=textureLod(uT1,vec3((G*4.+.5)/257.,iC.w),0.).a;r-=up*smoothstep(.40,.58,a)*(1.-smoothstep(.72,.88,a))*(.08+.11*iI.x)*smoothstep(800.,600.,length(r));} // land lies a little under the road drawn on it, or its corners poke through
 r-=up*aGrid.z*max(iI.x*7.,fract(iI.z)*1e6);vK=aGrid.z;
 vS=textureLod(uSoil,geoUV(up),0.);vS.rgb*=vS.rgb;vP=r;vT=vec3((G*2.+.5)/129.,float(L));vI=iI;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
/* the same land with nothing but its shape, for the picture of shapes and for shadows */
export const SHAPE_VS = COMMON + `
layout(location=0)in vec3 aGrid;layout(location=1)in vec4 iC;layout(location=2)in vec4 iI;layout(location=6)in vec3 iW;${BENT}
uniform sampler2DArray uPos;uniform mat4 uVP;uniform float uLog;uniform highp sampler2DArray uT1;
out vec3 vP;out vec3 vT;out float vW;
${BEND}
void main(){vec2 G=iW.xy+aGrid.xy*iW.z;ivec2 g=ivec2(min(G,63.));int L=int(iC.w+.5);vec4 p;
 if(iW.z<1.){vec2 f=G-vec2(g);p=mix(mix(texelFetch(uPos,ivec3(g,L),0),texelFetch(uPos,ivec3(g+ivec2(1,0),L),0),f.x),mix(texelFetch(uPos,ivec3(g+ivec2(0,1),L),0),texelFetch(uPos,ivec3(g+1,L),0),f.x),f.y);}
 else{g=ivec2(aGrid.xy);p=texelFetch(uPos,ivec3(g,L),0);}
 if(iW.z==1.&&iI.y<1.){ivec2 o=g&1;if(o.x+o.y>0){vec4 q=.5*(texelFetch(uPos,ivec3(g-o,L),0)+texelFetch(uPos,ivec3(g+o,L),0));p=mix(q,p,iI.y);}}
 p=bent(p,G);
 vec3 r=iC.xyz+p.xyz,up=normalize(uCam+r);vW=p.w;
 if(iI.x<5.){float a=textureLod(uT1,vec3((G*4.+.5)/257.,iC.w),0.).a;r-=up*smoothstep(.40,.58,a)*(1.-smoothstep(.72,.88,a))*(.08+.11*iI.x)*smoothstep(800.,600.,length(r));} // land lies a little under the road drawn on it, or its corners poke through
 r-=up*aGrid.z*max(iI.x*7.,fract(iI.z)*1e6);
 vP=r;vT=vec3((G*2.+.5)/129.,float(L));gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
/* first the shape alone is drawn, then every pixel is worked out once: with triangles of a few pixels the card would work out most pixels two or three times.
 x distance along the view, y place inside the piece, z facing of the triangle, w height above water and piece + 1 */
/* A shader with two output pictures is compiled twice by browsers on Windows, the second time at its first use, with everything standing still. So the long shaders have one, tightly packed.
 pk9: a colour in 32 bits, 9 for each part and one exponent */
const OCTE = `uint pk9(vec3 c){c=clamp(c,0.,32000.);float e=max(ceil(log2(max(c.r,max(c.g,max(c.b,1e-9))))),-16.);uvec3 q=min(uvec3(c*exp2(9.-e)+.5),511u);return q.x|(q.y<<9)|(q.z<<18)|(uint(e+16.)<<27);}vec3 un9(uint u){return vec3(u&511u,(u>>9)&511u,(u>>18)&511u)*exp2(float(u>>27)-25.);}uint pk4(vec4 v){uvec4 u=uvec4(clamp(v,0.,1.)*255.+.5);return u.x|(u.y<<8)|(u.z<<16)|(u.w<<24);}vec4 un4(uint u){return vec4(u&255u,(u>>8)&255u,(u>>16)&255u,u>>24)/255.;}vec2 octe(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);return n.z<0.?(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.):n.xy;}`;
export const SHAPE_FS = OCTE + `in vec3 vP;in vec3 vT;in float vW;out uvec4 o;
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));vec2 e=octe(n);o=uvec4(floatBitsToUint(1./gl_FragCoord.w),packUnorm2x16(vT.xy),packSnorm2x16(e),(packHalf2x16(vec2(vW,0.))&65535u)|(uint(vT.z+1.5)<<16));}`;
/* where the pixel lies, for the two programs below */
const PLACE = OCTE + `in vec2 vUV;uniform highp usampler2D uShape;uniform sampler2D uPiece;uniform mat4 uInv;uniform vec2 uRes;
vec3 vP,vO,vB,vT;float vW;vec4 vI,vA;vec3 Px,Py,pp;vec2 gx,gy; // gx, gy: how the place on the ground (q) changes from this pixel to the next. Every texture read says it itself: only then can the card really skip a block that is not needed
vec3 oct(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
vec2 pl(vec3 p,int a){return a==0?p.yz:a==1?p.xz:p.xy;}
vec3 un(vec2 d,int a,vec3 n){vec3 t=a==0?vec3(0,d):a==1?vec3(d.x,0,d.y):vec3(d,0);return t-n*dot(t,n);}
uvec4 sh_;bool place(){sh_=texelFetch(uShape,ivec2(gl_FragCoord.xy),0);if(sh_.w==0u)return false;int L_=int(sh_.w>>16)-1;vec4 iC=texelFetch(uPiece,ivec2(0,L_),0),iO=texelFetch(uPiece,ivec2(2,L_),0),iB=texelFetch(uPiece,ivec2(3,L_),0);vI=texelFetch(uPiece,ivec2(1,L_),0);vA=texelFetch(uPiece,ivec2(4,L_),0);
 float zv=uintBitsToFloat(sh_.x);vec3 ry=(uInv*vec4(vUV*2.-1.,-1.,1.)).xyz,tri=oct(unpackSnorm2x16(sh_.z));vP=ry*zv;vT=vec3(unpackUnorm2x16(sh_.y),float(L_));vW=unpackHalf2x16(sh_.w).x;pp=vP-iC.xyz;vO=iO.xyz+pp;vB=iB.xyz+pp;
 vec3 r1=ry+uInv[0].xyz*2./uRes.x,r2=ry+uInv[1].xyz*2./uRes.y;float nr=dot(tri,ry);nr=abs(nr)<1e-5?1e-5:nr;float k1=nr/dot(tri,r1),k2=nr/dot(tri,r2);k1=k1>0.?clamp(k1,.2,5.):5.;k2=k2>0.?clamp(k2,.2,5.):5.;Px=(r1*k1-ry)*zv*uFine;Py=(r2*k2-ry)*zv*uFine; // the neighbour pixels' places on the plane of this triangle
 return true;}
`;
const WAS = `uniform highp usampler2D uWas1;uniform mat4 uPrev;uniform vec3 uMove;uniform vec2 uJit;uniform int uTurn;uniform int uTurn2;uniform float uLong;`;
/* What the ground is made of: colour, facing and the rest that light needs, packed (see the end). Farmland is a program of its own: the time a compiler needs grows faster than the program, and two are prepared side by side */
const LOOK = COMMON + LIGHT + PLACE + SNOW + `out uvec4 o;uniform sampler2D uSoil;vec3 vF;vec4 vS;${CHART}
uniform sampler2DArray uT0;uniform sampler2DArray uT1;uniform sampler2DArray uT2;uniform sampler2DArray uMatC;uniform sampler2DArray uMatN;
uniform sampler2D uSeaA;uniform sampler2D uSeaB;uniform sampler2D uJuly;uniform float uSeaMix;uniform sampler2D uNight;uniform sampler2D uTemp;uniform sampler2D uNoise;
uniform vec3 uAlb[11];uniform vec4 uMatP[11];uniform vec4 uSnow;uniform float uLapse;uniform float uDT;uniform float uPeople;uniform float uTreeFar;uniform vec2 uFall;uniform vec3 uRivS;
` + FARM + GROUND + `
vec4 ng(vec2 u,vec2 a,vec2 b){return textureGrad(uNoise,u,a,b);}
/* the same without repeats: a slow noise picks one of eight places of the picture and goes over from one to the next, so that from high up no pattern comes back every few kilometres */
vec4 nq(vec2 u,vec2 a,vec2 b){float k=textureLod(uNoise,u/7.3+.13,5.).r*24.,i=floor(k),f=k-i;return mix(textureGrad(uNoise,u+sin(vec2(3.1,7.7)*i),a,b),textureGrad(uNoise,u+sin(vec2(3.1,7.7)*(i+1.)),a,b),smoothstep(.25,.75,f));}
// ---- ground materials. Two shifted copies of each tile are cross-faded by slow noise, so no repeat is ever seen; a 16 m copy adds the middle scale.
vec2 gOa,gOb;float gB;
void shuffle(float n){float k=n*9.,i=floor(k);gOa=fract(sin(vec2(3.1,7.7)*i)*43.7);gOb=fract(sin(vec2(3.1,7.7)*(i+1.))*43.7);gB=smoothstep(.3,.7,k-i);}
vec4 st(sampler2DArray s,vec2 u,float L,vec2 dx,vec2 dy){return mix(textureGrad(s,vec3(u+gOa,L),dx,dy),textureGrad(s,vec3(u+gOb,L),dx,dy),gB);}
// Real ground has fresh detail at every distance: patches, tufts, clods, each octave about as strong as the last. The mesh and tiles stop somewhere; this carries on down to the pixel.
/* the unevenness of the land, from kilometres down to a hand: five sheets of noise that lie still on the ground. Each shows once a pixel is small enough for it and stays; none slides along with the zoom. x: brighter or darker, y: warmer or cooler, zw: lean; the mean of exp(x k) is taken care of by the last number, the variance seen */
struct Uneven{float x,y;vec2 d;float v;};
Uneven uneven(vec2 q,vec4 nc,vec4 nb,vec4 nz,float px){Uneven u=Uneven(0.,0.,vec2(0),0.);vec2 a=mat2(.8,.6,-.6,.8)*q,ax_=mat2(.8,.6,-.6,.8)*gx,ay_=mat2(.8,.6,-.6,.8)*gy;vec4 T[5];float S[5];T[0]=nc;S[0]=23000.;T[1]=nb;S[1]=4096.;T[2]=nz;S[2]=512.;T[3]=T[4]=vec4(.5);S[3]=37.;S[4]=2.7;if(px<9.)T[3]=ng(a/37.,ax_/37.,ay_/37.);if(px<.7)T[4]=ng(a.yx/2.7+.3,ax_.yx/2.7,ay_.yx/2.7);
 for(int i=0;i<5;i++){float r=smoothstep(S[i]*.25,S[i]*.03,px);vec4 t=(T[i]-.5)*r;float a_=i<2?.55:1.;u.x+=(t.r*.62+t.a*.55)*a_;u.y+=t.g*a_;u.d+=t.gb*.6*a_;u.v+=r*.0099*a_*a_;}return u;}
struct Mat{vec3 c;vec2 d;float h,w;vec4 p;}; // p: roughness (radians), grain size (m), contrast between grains, share of loose stones
void mat(int l,vec2 q,vec3 tone,float w,float fade,inout Mat m,vec2 dx,vec2 dy){if(w<.07)return;float L=float(l);vec2 u=q*.5;dx*=.5;dy*=.5;vec3 A=lin(textureLod(uMatC,vec3(.5,.5,L),12.).rgb); /* its true mean, so that a material changes the pattern of the ground and never its brightness */
 vec4 a=fade>.01?st(uMatC,u,L,dx,dy):vec4(0,0,0,.5);float bl=max(4.6,log2(max(length(dx),length(dy))*64.+1e-6));vec4 b=textureLod(uMatC,vec3(q.yx/16.+.37,L),bl);vec3 k=mix(vec3(1),lin(a.rgb)/A,fade)*mix(vec3(1),lin(b.rgb)/A,.5);
 vec2 d=(textureLod(uMatN,vec3(q.yx/16.+.37,L),bl).gr-.5)*.9; /* the wide copy only brings light and dark patches: its stones and leaves would be eight times too large */ if(fade>.01)d+=(st(uMatN,u,L,dx,dy).rg-.5)*2.2*fade;
 float hw=w*exp2((a.a-.5)*9.*fade);m.c+=k*tone*hw;m.d+=d*hw;m.h+=a.a*hw;m.w+=hw;m.p+=uMatP[l]*hw;}
`;
/* most of the look does not change from one frame to the next: blocks of 8x8 pixels take turns, the others fetch their place from the last picture (CRAG_FS decides and says where, KEEP_FS fetches), unless something else was there. Ground farther than uLong metres waits four times as long (phones); there the place is rounded differently in every picture (twice the shift), or slow movement would be lost each time and edges fray */
const KEEP = ` ivec2 bl=ivec2(gl_FragCoord.xy)>>3;if(uTurn>=0&&(((bl.x&1)|((bl.y&1)<<1))!=uTurn||(uLong>0.&&dot(vP,vP)>uLong*uLong&&(((bl.x>>1)&1)|(bl.y&2))!=uTurn2))){vec4 h=uPrev*vec4(vP+uMove,1.);vec2 u=((h.xy/h.w+uJit*(uLong>0.?2.:1.))*.5+.5)*uRes;if(h.w>0.&&all(greaterThan(u,vec2(0)))&&all(lessThan(u,uRes))){uvec4 w1=texelFetch(uWas1,ivec2(u),0);float zw=min(uintBitsToFloat(w1.x),6e4),zv=min(h.w,6e4),dz=length(vec2(dot(Px,uInv[3].xyz),dot(Py,uInv[3].xyz)));if((w1.w>>16)==(sh_.w>>16)&&abs(zw-zv)<zv*.004+dz*1.5){KEEP_}}}`;
export const KEEP_FS = COMMON + `out uvec4 o;uniform highp usampler2D uWas;uniform highp usampler2D uCrag;void main(){uvec4 k=texelFetch(uCrag,ivec2(gl_FragCoord.xy),0);if(k.w!=1u)discard;o=texelFetch(uWas,ivec2(k.xy),0);}`;
/* the map, the climate and the noise at this pixel */
const HERE = ` vec4 t0=textureLod(uT0,vT,0.),t1=textureLod(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z),0.),t2=textureLod(uT2,vT,0.);vec3 pe=uCam+vP,up=normalize(pe),n=oct(t0.xy*2.-1.),geo=n;float dist=length(vP);vec3 V=-vP/dist;
 vS=textureLod(uSoil,geoUV(up),0.);vS.rgb*=vS.rgb;vF=chart(pp,vA);vec3 E_=normalize(vec3(-up.y,up.x,1e-9)),N_=cross(up,E_);float ic_=1./max(length(up.xy),.02);vec3 jx=vec3(dot(Px,E_)*ic_,dot(Px,N_),dot(Px,up)),jy=vec3(dot(Py,E_)*ic_,dot(Py,N_),dot(Py,up));
 vec2 g=geoUV(up);float lod=max(0.,log2(max(dist*uPix,vI.x)/22200.));
 vec4 sea4=mix(textureLod(uSeaA,g,lod),textureLod(uSeaB,g,lod),uSeaMix);vec3 sea=sea4.rgb,mac=sea;float white=1.-sea4.a; /* how much of the land here lies under snow, see snow.js */float urb0=t2.a;
 vec3 geol=vec3(1);float hi=step(.2,t1.a),live=step(1.5,vI.w),paved=smoothstep(.40,.58,t1.a)*(1.-smoothstep(.72,.88,t1.a))*(1.-smoothstep(30.,90.,dist*uPix)) /* from high up what lies between land and water is a bank, not a road */;if(hi>.5){vec3 J=textureLod(uJuly,g,lod).rgb,h=lin(t1.rgb);if(live<.5&&paved<.01){geol=clamp((h+.01)/(J+.01),.35,1.9);}vec3 S2=h;if(live>.5){vec3 rt=clamp((sea+.01)/(J+.01),.55,1.7);mac=S2*mix(vec3(1),rt,.7*(1.-paved));}else mac=paved>.5?sea:h*min((sea+.004)/(J+.004),vec3(1))+max(sea-J,vec3(0)); /* the land's own colour at every distance, moved by what the month changes: darker by its share, brighter by its amount, as snow does */}
 mac=live>.5?mac:mac;int ax=int(vI.z);gx=pl(Px,ax);gy=pl(Py,ax);vec2 q=pl(vO,ax),Q=pl(vB,ax);float px=dist*uPix;
 float sinl=up.z,alt=length(pe)-6378137.*(1.-.00335281*sinl*sinl),slope=1.-dot(n,up);
 vec4 tm=textureLod(uTemp,g,0.);float T=tm.r*128.-64.+uDT-uLapse*max(alt,0.)*.001;
 float Tw=g.y<.87?tm.b*128.-64.+uDT-uLapse*max(alt,0.)*.001:20.; // warmest month: below about 5 C nothing green grows on a slope
 vec4 nz=ng(q/512.,gx/512.,gy/512.),nb=nq(Q/4096.,gx/4096.,gy/4096.),nc=nq(Q/23000.,gx/23000.,gy/23000.);
 float bare=smoothstep(6.5,3.,Tw+(nb.r-.5)*3.)*(1.-step(1.5,vI.w));
 float fine=smoothstep(2600.,500.,dist);float fp=max(sqrt(length(gx)*length(gy)),1e-4),near=smoothstep(.15,.03,fp); // fp: ground covered by one pixel; it alone decides what is too small to see
 vec3 soil=vS.rgb*exp((nb.a-.5)*.5+(nz.b-.5)*.22);soil=max(mix(vec3(dot(soil,vec3(.21,.72,.07))),soil,1.+(nc.r-.5)*.5+(nb.r-.5)*.3),vec3(.004));vec4 G=vec4(.5,.003,.3,.02);`, WHAT = ` // what is on the ground here
 float tree=t2.r,dry=t2.g,sand=t2.b,urb=t2.a,crop=t0.a,hold=.10*sat((T+2.)*.2)*(1.-dry*.7)*(1.-bare),rock=smoothstep(.11+hold,.27+hold,slope+.035*bare+(nz.r-.5)*.10+(nb.g-.5)*.05);
 float cold=smoothstep(3.,-6.,T),scree=smoothstep(.045,.10,slope+(nz.g-.5)*.05)*(1.-rock)*max(max(cold,dry*.8),bare)*(1.-sand),gravel=sat(smoothstep(.05,.12,slope)*.3+(nz.g-.55)*.8*dry);
 // a photo is here: it rules until its texels grow past two pixels; materials then add relief, and only later their own colour
 float mag=exp2(vI.w-10.)/px,rel=live>.5?smoothstep(1.2,4.,mag)*(1.-paved*.8):1.;if(live>.5){rock*=rel;scree*=rel;}
 vec3 col=mac;Mat m=Mat(vec3(0),vec2(0),0.,0.,vec4(0));vec2 dn=vec2(0);float hgt=.5;shuffle(ng(q/64.,gx/64.,gy/64.).r);`;
/* only pixels that CRAG_FS did not find in the last picture */
const FILL = `void main(){uvec4 ku=texelFetch(uCrag,ivec2(gl_FragCoord.xy),0);if(ku.w!=2u||!place())discard;`;
export const FARM_FS = LOOK + `uniform highp usampler2D uCrag;` + FILL + HERE + WHAT + `
 hgt=textureGrad(uMatC,vec3(q*.5,3.),gx*.5,gy*.5).a;
 // ---- farmland: the real field plan of this part of the world, in today's colours
 float pond=0.,fcv=0.,yard=0.;vec3 fn=vec3(0);
 Field F;float cr;bool has=false;if(live<.5&&crop>.12&&dist<240000.&&abs(sinl)<.93)has=field(vF.xy,vA,cr,F);
 if(!has){o=uvec4(0);return;}
 {
  vec2 e1=vec2(F.ax.x,-F.ax.y),e2=vec2(F.ax.y,F.ax.x),J1=vec2(jx.x*cr,jx.y),J2=vec2(jy.x*cr,jy.y);float fa=length(vec2(dot(J1,e1),dot(J2,e1)))+1e-4,fb=length(vec2(dot(J1,e2),dot(J2,e2)))+1e-4,fm=max(fa,fb); // pixel footprint along the field's own axes
  vec3 E=normalize(cross(vec3(0,0,1),up)),Nn=cross(up,E),X=E*e1.x+Nn*e1.y,Y=E*e2.x+Nn*e2.y;bool ay=F.sz.y>=F.sz.x;float a=ay?F.f.x:F.f.y,u=ay?F.f.y:F.f.x,len=ay?F.sz.y:F.sz.x,pa=ay?fa:fb,pu=ay?fb:fa;vec3 A=ay?X:Y;
  float vis=1.-smoothstep(.12,.75,max(fa/F.sz.x,fb/F.sz.y)),ed=F.ed,pe2=fm;uint id=F.id;int slot=F.slot;float riser=0.,tn=sqrt(max(0.,1.-dot(geo,up)*dot(geo,up)))/max(dot(geo,up),.05),bench=0.;
  if(gTerr>0.&&tn>.09){float z=(vF.z+(nz.r-.5)*gTerr*.8)/gTerr,k=floor(z),fr=z-k;bench=gTerr/tn;{int kg=int(floor(k/4.));id=hs(kg,int(floor(F.h.x/140.+hu(hs(kg,3,0,0),1))),int(floor(F.h.y/140.)),int(F.ph));}slot=int((id>>4)&15u);a=fr*bench;u=dot(F.h,F.ax.yx);len=1e4;pa=length(vec2(jx.z,jy.z))/tn+1e-4;pe2=pa;A=normalize(geo-up*dot(geo,up));ed=min(fr,1.-fr)*bench;vis=1.-smoothstep(.10,.50,pa/bench);riser=1.;F.pv=F.off=false;}
  if(F.pv){a=F.rr;pa=fm;u=0.;A=normalize(X*(F.f.x-F.sz.x*.5)+Y*(F.f.y-F.sz.y*.5));if(hu(id,14)<.35&&F.f.x>F.sz.x*.5)slot=(slot+5)&15;ed=1e3;}
  else if(gTram>0.&&riser<.5&&min(u,len-u)<11.){float t=a;a=min(u,len-u);u=t;float w=pa;pa=pu;pu=w;A=ay?Y:X;} // headland: the tractor turns, rows run across
  int si=${SLOT0}+slot*${SLOTN};vec3 pc=pf(F.sys,si),p1=pf(F.sys,si+1),p2=pf(F.sys,si+2),mm=pf(F.sys,10);pc*=pc;mm*=mm;float mcov=pf(F.sys,11).x,cov=p1.x,wat=p1.y,row=p1.z*p1.z*12.,hp=p2.x*p2.x*6.,till=p2.y,crown=p2.z*15.94;
  soil*=mix(.60,.88,dry*.4);vec3 mean=mm+soil*(1.-mcov);float v1=hu(id,3),v2=hu(id,9);pc*=mix(1.,.84+.32*v1,smoothstep(.6,.1,fm/sqrt(F.sz.x*F.sz.y)));pc.r*=.92+.16*v2;vec3 bare=soil*(.9+.2*v2)*mix(1.,.80,till*(1.-dry*.6)); // fresh tilth is damp and dark
  float gz=nz.r*.5+nb.r*.5;cov=sat(cov+(gz-.5)*.7*cov*(1.-cov)*2.);vec4 np=ng(q.yx/173.+.31,gx.yx/173.,gy.yx/173.);float pt=(nz.b-.5)*.22+(np.r-.5)*.24+(np.a-.5)*.24*smoothstep(3.,.4,px);pc*=exp(pt)*mix(vec3(1),vec3(1.10,1.,.88),(np.g-.5)*1.4);bare*=exp((nb.a-.5)*.30+(nz.g-.5)*.34+(np.a-.5)*.36); // patchy growth, damp hollows
  float ts=smoothstep(.22,.05,pa*.35);if(gTram>0.&&!F.pv){float pw=abs(fract(a/(gTram*.6666))*2.-1.);pc*=1.+.07*(smoothstep(.45,.55,pw)-.5)*smoothstep(6.,1.5,pa);bare*=1.+.10*(smoothstep(.45,.55,pw)-.5)*smoothstep(6.,1.5,pa);} // up and down passes
  // rows, filtered to nothing once a pixel spans one
  float lc=cov,rv=0.;if(row>.05&&till+cov>.02){rv=smoothstep(.55,.14,pa/row)*(1.-.6*smoothstep(.1,.25,till)*smoothstep(.3,.6,cov)); /* stubble and straw blur the rows */float w=.5+.5*cos(6.2832*a/row+(nz.a-.5)*.6);lc=mix(cov,smoothstep(-.22,.22,w-(1.-cov)+(hgt-.5)*.5*near),rv*.92);float rl=mix(.10,.45,min(1.,till))*rv;fn+=A*sin(6.2832*a/row)*(rl*(1.-cov)+.35*cov*(1.-cov)*2.*rv+.12*rv*cov);}
  else if(till>.5){rv=smoothstep(.5,.12,pa/.45);fn+=A*sin(6.2832*a/.45)*.32*rv;bare*=1.-.18*rv*(.5+.5*cos(6.2832*a/.45));}
  if(near>.01){Mat g1=Mat(vec3(0),vec2(0),0.,0.,vec4(0));mat(till>.45?10:wat>.5?9:3,q,vec3(1),1.-lc*.8,near,g1,gx,gy);mat(cov>.6&&pc.r>pc.g?1:0,q,vec3(1),lc,near,g1,gx,gy);float i=1./max(g1.w,1e-3);vec3 k=g1.c*i;pc*=mix(vec3(1),k,.8);bare*=mix(vec3(1),k,.9);dn=g1.d*i;hgt=g1.h*i;G=g1.p*i;}else G=mix(uMatP[till>.45?10:3],uMatP[0],lc);
  vec3 wc=vec3(.042,.044,.030)+bare*.22;float open=wat*(1.-lc*.85);vec3 fc=mix(mix(bare*mix(1.,.5,wat),wc,open),pc,lc);
  if(gTram>0.&&cov>.12||F.pv){float per=F.pv?54.:gTram,t=abs(fract(a/per+.5)-.5)*per,w=F.pv?cover1(t,1.,pa):cover1(abs(t-.95),.42,pa);fc=mix(fc,bare*.85,w*.95);} // wheelings
  { float pm=sqrt(fa*fb),open_=riser>.5?0.:1.; // no field is even: strips the drill or the water missed, late and early ripening, damp low spots, weeds and bare corners at the edges
    vec4 st=ng(vec2(a/29.+v1,u/520.+v2),vec2(pa/29.,0),vec2(0,pu/520.)),lo=ng(q.yx/367.+.7,gx.yx/367.,gy.yx/367.);float s1=smoothstep(9.,1.5,pa);
    fc*=1.+((st.b-.5)*.34+(st.a-.5)*.22*smoothstep(2.,.4,pa))*s1*open_;
    fc*=mix(vec3(1),vec3(.80,1.06,.92),sat((lo.g-.5)*1.8)*lc*smoothstep(80.,10.,pm));fc*=mix(vec3(1),vec3(1.18,1.04,.82),sat((lo.r-.5)*1.8)*lc*smoothstep(80.,10.,pm));
    fc*=1.-.28*sat((.36-lo.a)*5.)*smoothstep(8.,1.,pm);
    if(!F.pv&&open_>.5){float weed=sat((nz.g*.6+np.a*.8-.55)*3.),w=cover1(ed-.3,1.4+2.2*np.r,pe2)*(.35+.65*weed);fc=mix(fc,mix(vec3(.052,.072,.026),vec3(.15,.125,.062),dry*.7)*(.7+.6*nz.b),w*.8);open*=1.-w;
      float bc=sat((.34-np.g)*6.)*smoothstep(14.,3.,ed)*smoothstep(6.,1.,pm);fc=mix(fc,bare,bc*.8);lc*=1.-bc*.8;} }
  // a closed canopy is bumps and dark gaps between plant tops, not paint: clumps of half a metre and leaves of a hand
  if(lc>.02){float pm=sqrt(fa*fb);vec4 k1=ng(q/11.3+.17,gx/11.3,gy/11.3),k2=ng(q/3.1+.61,gx/3.1,gy/3.1),k3=ng(q.yx/43.+.29,gx.yx/43.,gy.yx/43.);float a1=smoothstep(.55,.09,pm),a2=smoothstep(.13,.025,pm),a3=smoothstep(4.,.7,pm),ht=smoothstep(.05,.7,hp);
    vec4 k4=ng(q/19.+.53,gx/19.,gy/19.);float sh=1.+((k4.g-.5)*.9*smoothstep(1.3,.3,pm)+(k1.a-.5)*1.7*a1+(k2.a-.5)*1.5*a2+(k3.g-.5)*.28*a3)*(.5+.5*ht);fc*=mix(1.,clamp(sh,.3,1.75),lc*(1.-open));
    fc*=1.-.18*lc*ht*smoothstep(60.,14.,dist);fc*=1.+.22*lc*ht*smoothstep(2.5,10.,max(fa,fb)/min(fa,fb))*smoothstep(3000.,300.,dist); /* seen along the field, the eye meets only the lit tops */ /* seen close, the eye looks down into the dark between the plants */
    dn+=((k1.gb-.5)*1.9*a1+(k2.gb-.5)*1.3*a2)*lc*ht*(1.-open);}
  // grain the size of a few pixels at any distance: plant tops, gaps and shadows stay crisp where mip maps would smear them (along the view the footprint is long)
  if(lc>.02){float pm=sqrt(fa*fb),e=log2(clamp(pm*2.6,.12,8.)),i0=floor(e),w=e-i0,s0=exp2(i0)*32.;float g=mix(textureLod(uNoise,q/s0+i0*.37,2.2).a,textureLod(uNoise,q/(s0*2.)+(i0+1.)*.37,2.2).a,w)-.5,g2=textureLod(uNoise,q.yx/(s0*2.)+.71,2.6).a-.5;
    float am=lc*(1.-open)*smoothstep(3.2,.9,pm)*smoothstep(.04,.12,pm)*(.6+.4*smoothstep(.05,.7,hp));fc*=clamp(1.04+(g*1.7+g2*.7)*am,.55,1.6);}
  if(crown>.1){vec3 p3=pf(F.sys,si+3)*15.94,cc=pf(F.sys,si+4);cc*=cc;bool wl=p3.z>8.;vec2 lp=ay?F.f:F.f.yx;float best=1e9;vec2 bv=vec2(0);float bs=1.,shd=0.;vec2 su=vec2(dot(uSun,ay?X:Y),dot(uSun,ay?Y:X))/max(dot(uSun,up),.25)*crown*.55;float r0=floor(lp.x/p3.y);
   for(int i=-1;i<=1;i++){float r=r0+float(i),od=mod(r,2.)*.5,c0=floor(lp.y/p3.x+od);for(int j=0;j<=1;j++){float c=c0+float(j)*(fract(lp.y/p3.x+od)>.5?1.:-1.);uint h=hs(int(id),int(r),int(c),31);vec2 cp=vec2((r+.5+(wl?(hu(h,1)-.5)*.7:0.))*p3.y,(c+.5-od+(wl?(hu(h,2)-.5)*.7:0.))*p3.x),dv=lp-cp;float R=crown*.5*(.8+.4*hu(h,4)),d=length(dv)/R;if(d<best){best=d;bv=dv/R;bs=hu(h,5);}shd=max(shd,smoothstep(1.1,.75,length(dv+su)/R));}}
   float kv=smoothstep(.7,.2,fm/crown),avg=min(.95,.785*crown*crown/(p3.x*p3.y)),far=max(smoothstep(uTreeFar*.5,uTreeFar*.95,dist),0.),cm=mix(avg,smoothstep(1.02,.86,best+(nz.a-.5)*.3),kv);cc*=(.72+.5*bs)*mix(.8,1.12-.4*best*kv,kv);if(wl)cc*=.8+.5*nz.g;fc*=mix(1.-.45*avg,1.-.6*shd,kv);fc=mix(fc,cc,cm*far);if(best<1.&&kv>.1)fn+=(ay?X*bv.x+Y*bv.y:Y*bv.x+X*bv.y)*.8*cm*far*kv;hp=0.;}
  if(F.off){fc=mix(mac,soil*.95,.5)*(.9+.2*nz.g);fc=mix(fc,uAlb[1],(1.-dry)*.5);open=0.;}
  // what lies between fields: hedge, bund, ditch, path; then the tracks between blocks
  vec4 rg=ng(q/29.+.43,gx/29.,gy/29.),rg2=ng(q.yx/113.+.19,gx.yx/113.,gy.yx/113.);float ragd=((rg.a-.5)*1.3+(rg2.r-.5)*1.6)*smoothstep(3.,.6,fm); float tg=gGap>0.&&gGap<60.?smoothstep(60.,8.,gGap):0.,big=step(2.5,float(gEdge))*step(float(gEdge),3.5)+step(5.5,float(gEdge)),far2=smoothstep(uTreeFar*.45,uTreeFar*.9,dist),ew=gEW+big*tg*5.*far2;bool ditch=gEdge==4;vec3 ec=gEC*(.8+.4*nz.g);float el=riser>.5?0.:1.;
  if(riser>.5){float rs=smoothstep(.30,.18,a/bench+pa/bench*.0)*1.,rr=mix(.24,rs,vis);vec3 rc=mix(mix(gEC,soil*.7,.15),vec3(.045,.066,.022)*(1.+dry),sat(nz.g*2.2-.6))*(.55+.5*nc.g); /* grassed and shaded, not a drawn contour */fc=mix(fc,rc,rr);open*=1.-rr;fn=mix(fn,vec3(0),rr);vec3 flat_=up-geo;fn+=mix(flat_*.8,(geo-up)*1.3,rs)*vis;}
  if(gEW>0.&&F.yard<.5&&!F.pv){float hd=.5+.5*sin(dot(q,vec2(.9,.7)))*nz.a,w=cover1(ed-gEW*.5*(1.-el)+ragd*.35*(1.-big),ew*(big>.5?.8+.45*hd:.55+1.1*rg.r),pe2)*el;ec*=.55+.55*rg.b;if(big>.5){vec3 sv=F.f.x<F.f.y?X:Y;fc*=1.-.45*cover1(ed-ew*.5-hp*.0,ew*1.2,pe2)*(1.-w)*smoothstep(.95,.3,dot(up,uSun))*step(dot(uSun,(min(F.f.x,F.sz.x-F.f.x)<min(F.f.y,F.sz.y-F.f.y))?(F.f.x<F.sz.x*.5?-X:X):(F.f.y<F.sz.y*.5?-Y:Y)),0.)*1.;ec*=.7+.6*nz.b;}
   fc=mix(fc,ec,w);open=mix(open,ditch?.75:0.,w);dn*=1.-w*.5*float(!(big>.5));}
  float on=smoothstep(F.need-.05,F.need+.05,crop);
  if(gTW>0.){float tw=gTW*(.8+.7*(rg2.g-.35)),w=cover1(F.bd+ragd*min(1.,gTW*.3),tw,fm)*el;vec3 tc=gTC*(.62+.3*nz.a+.25*nc.g);if(gTWat<.5){float gm=cover1(F.bd,.7,fm),vg=cover1(F.bd-gTW*.5,1.6,fm);tc=mix(tc,vec3(.07,.10,.03),gm*.6*step(gTW,9.));fc=mix(fc,mix(vec3(.050,.072,.024),vec3(.16,.13,.065),dry*.7)*(.7+.6*nz.g),vg*.7*sat(.4+np.b)*el);}float tuft=sat((rg.g-.5)*5.+(np.b-.5)*2.)*smoothstep(3.,.8,fm)*sat((F.bd+ragd*.3)/max(tw*.5,.3)*1.6-.3);vec3 wd=mix(vec3(.050,.074,.024),vec3(.17,.14,.068),dry*.7)*(.65+.8*rg.b);tc=mix(tc,wd,tuft*.85);if(gTWat>.5)tc*=.8+.9*rg2.b;fc=mix(fc,tc,w);open=mix(open,gTWat*(.85-.6*tuft)*(.75+.5*rg2.a),w);on=max(on,w*smoothstep(.15,.3,crop));}
  // farmyards
  if(F.yard>.01){float g0=24.;vec2 hc=floor(F.h/g0),hd=F.h-(hc+.5)*g0;uint h=hs(int(F.ph),int(hc.x),int(hc.y),int(F.id));bool bigY=gHr>40.;float hr=step(-1.,hc.x)*step(hc.x,0.)*step(-1.,hc.y)*step(hc.y,0.)*step(hu(h,1),hc.x==0.&&hc.y==0.?1.:bigY?.7:.35);vec2 hz=bigY&&hc.x!=0.?vec2(7.5,14.):gHr<30.?vec2(3.,4.):vec2(4.5,6.2);
   vec3 yc=mix(soil*1.05,vec3(.075,.110,.036),sat(.80-.75*dry+.3*(nz.g-.5)));yc=mix(yc,vec3(.045,.075,.022),smoothstep(.5,.62,nz.b)*.7*(1.-dry*.5));vec3 rf=mix(vec3(.34,.16,.10),vec3(.30,.29,.28),step(.55,hu(h,3)+dry*.2))*(.8+.4*hu(h,6));
   vec2 ov=sat3(vec3((hz-abs(hd))/fm+.5,0.)).xy;float roof=ov.x*ov.y*hr*smoothstep(uTreeFar*.7,uTreeFar,dist);yc=mix(yc,rf,roof);fc=mix(fc,yc,smoothstep(.2,.6,F.yard));open*=1.-F.yard;fn*=1.-F.yard;on=max(on,smoothstep(.25,.4,crop)*smoothstep(.2,.6,F.yard));yard=F.yard*on;}
  float bv=hu(F.bh,15),vb=1.-smoothstep(.3,1.2,fm/150.);fc=mix(mean*(1.+.16*(bv-.5)*vb),fc,vis); // too small to see: the exact average of the crop mix, with a whisper of block tone
  on*=(1.-rock)*(1.-.9*smoothstep(.45,.8,tree))*smoothstep(240000.,120000.,dist)*(1.-paved);
  {float lm=max(dot(mean,vec3(.3,.6,.1)),.01),s_=clamp(dot(mac,vec3(.3,.6,.1))/lm,.35,3.);vec3 nr=fc*s_;col=max(nr+mac-mean*s_,nr*.35); /* the same at every distance: the fields differ from each other as their crops do, and together they are the measured colour of the land. The difference is added, not multiplied: a ratio per channel turned bare squares pink */pond=open*on*vis;fcv=on;rock*=1.-on*.6;}
  fn*=on;
 }
 uvec3 a=uvec3(clamp(fn/6.+.5,0.,1.)*2047.+.5);uvec2 b=uvec2(clamp(dn/8.+.5,0.,1.)*2047.+.5);uvec4 c=uvec4(clamp(vec4(fcv,pond,hgt,G.x/1.1),0.,1.)*255.+.5);
 o=uvec4(pk9(col),c.x|(c.y<<8)|(c.z<<16)|(c.w<<24),a.x|(a.y<<11)|((a.z&1023u)<<22),b.x|(b.y<<11)|((a.z>>10)<<22)|(uint(clamp(G.w,0.,1.)*255.+.5)<<23)|(1u<<31));}`;
/* the rock, and in the last number a one for pixels that KEEP_FS has filled */
const ROCKY = ` vec3 hd=geo-up*dot(geo,up);float steep=length(hd);hd=steep>.02?hd/steep:normalize(cross(up,vec3(.3,.5,.8)));
 float altp=length(uCam)-6378137.*(1.-.00335281*sinl*sinl)+dot(2.*uCam+vP,vP)/(length(pe)+length(uCam)),crg=smoothstep(.035,.14,slope)*(1.-live)*smoothstep(400000.,150000.,dist);`;
export const CRAG_FS = COMMON + PLACE + GROUND + `out uvec4 o;uniform sampler2D uNoise;uniform sampler2DArray uT0;${WAS}
// ---- crags: the shape of bare rock between the mesh (tens of metres) and the materials (centimetres). Gullies run down, beds run level.
// Read from the noise tile with the height as one axis, so it is stretched down the face; the tile's mip levels keep it still at any distance.
struct Crag{vec3 g;float gul,fine,ledge,bed,patch_,fleck;};
/* the height's slope comes out of the noise itself (lump), in full precision: screen differences of an 8-bit tile showed as blocks */
Crag crag(vec3 Q,float alt,vec3 up,vec3 hd,float px){vec3 s=cross(up,hd);s/=max(length(s),1e-4);vec3 w=s*s;w*=w;w/=max(w.x+w.y+w.z,1e-4);Crag c=Crag(vec3(0),0.,0.,0.,0.,0.,0.);
 float f1=smoothstep(90.,28.,px),f2=smoothstep(22.,7.,px),f3=smoothstep(6.,1.8,px),f4=smoothstep(1.6,.45,px);
 for(int i=0;i<3;i++){float k=w[i];if(k<.05)continue;float u=Q[i],o=float(i)*.31;int j=i*7;
  vec4 wp=textureLod(uNoise,vec2(u,alt)/1024.+o,0.),jd=textureLod(uNoise,vec2(u,alt)/4096.+o+.53,0.);u+=(wp.g-.5)*30.;float br=smoothstep(.38,.62,jd.r),br2=smoothstep(.62,.38,jd.b),a1=.55+.9*br2,a2=.25+1.6*br,a3=.3+1.5*br2;vec2 G=vec2(0);
  vec3 n=lump(vec2(u,alt*.25),256.,j+1);G+=sign(n.x)*n.yz*vec2(1.,.25)*48.*f1*a1;c.gul+=k*(1.-smoothstep(.03,.22,abs(n.x)))*f1*.7*a1;
  if(f2>0.){n=lump(vec2(u+alt*.5,alt*.375),64.,j+2);G+=sign(n.x)*vec2(n.y,n.y*.5+n.z*.375)*13.*f2*a2;c.gul+=k*(1.-smoothstep(.02,.16,abs(n.x)))*f2*.6*a2;}
  if(f3>0.){n=lump(vec2(u-alt*.75,alt*.5),16.,j+3);G+=sign(n.x)*vec2(n.y,-.75*n.y+.5*n.z)*3.6*f3*a3;c.fine+=k*(1.-smoothstep(.02,.17,abs(n.x)))*f3*a3;}
  if(f4>0.){n=lump(vec2(u-alt*.3,alt*.75),4.,j+4);G+=sign(n.x)*vec2(n.y,-n.y*.3+n.z*.75)*.8*f4;c.fine+=k*(1.-smoothstep(.02,.15,abs(n.x)))*f4*.6;}
  n=lump(vec2(u*.25,alt+u*.07+(wp.g-.5)*4.),32.,j+5);float led=smoothstep(.08,.32,n.x)*f2*br,dl=n.x>.08&&n.x<.32?br:0.;G+=vec2(n.y*.25+n.z*.07,n.z)*dl*13.*f2;c.ledge+=k*led;
  vec4 a=textureLod(uNoise,vec2(u/2048.,alt/4096.)+o,0.),b=textureLod(uNoise,vec2(u/256.,alt/1024.)+o*1.9,0.),l=textureLod(uNoise,vec2(u/4096.,(alt+(wp.b-.5)*30.+u*.06)/512.)+o*2.3,0.);
  vec3 e=vec3(0);e[i]=1.;c.g+=k*(e*G.x+up*G.y);c.bed+=k*(l.g+(b.a-.5)*.25);c.patch_+=k*(a.g+(b.r-.5)*.55);c.fleck+=k*b.a;}
 c.gul=min(c.gul,1.);c.fine=min(c.fine,1.);return c;}
void main(){if(!place())discard;` + KEEP.replace('KEEP_', 'o=uvec4(uvec2(u),0u,1u);return;') + `
 vec3 pe=uCam+vP,up=normalize(pe),geo=oct(textureLod(uT0,vT,0.).xy*2.-1.);float dist=length(vP),px=dist*uPix,sinl=up.z,slope=1.-dot(geo,up),live=step(1.5,vI.w);
` + ROCKY + `
 Crag K=Crag(vec3(0),0.,0.,0.,.5,.5,.5);if(crg>0.)K=crag(vB,altp,up,hd,px);
 o=uvec4(packHalf2x16(K.g.xy),(packHalf2x16(vec2(K.g.z,0.))&65535u)|(uint(sat(K.gul)*255.+.5)<<16)|(uint(sat(K.fine)*255.+.5)<<24),pk4(vec4(K.ledge,K.bed*.5,K.patch_*.5,K.fleck)),2u);}`;
/* rock colour from the beds and gullies that CRAG_FS found */
const STONE = `struct Crag{vec3 g;float gul,fine,ledge,bed,patch_,fleck;};
vec3 lumn(vec3 c){return c/max(dot(c,vec3(.21,.72,.07)),.001);}`, ROCK = `
 // bare rock: its own colour from the geology, never the green of the map
` + ROCKY + `
 vec4 k4_=un4(ku.z);Crag K=Crag(vec3(unpackHalf2x16(ku.x),unpackHalf2x16(ku.y).x),float((ku.y>>16)&255u)/255.,float(ku.y>>24)/255.,k4_.x,k4_.y*2.,k4_.z*2.,k4_.w);
 vec3 bsoil=vS.rgb;float dr0=t2.g;
 vec3 rockC=mix(.15,.175,dr0)*mix(vec3(1.02,1.,.96),lumn(bsoil),.10+.62*dr0)*max(geol,vec3(.75));
 {float warm=smoothstep(1.15,1.7,rockC.r/max(rockC.b,.01)),bd=smoothstep(.36,.66,K.bed+(K.patch_-.5)*.5);rockC*=mix(vec3(1),mix(vec3(.66,.52,.45),vec3(1.38,1.32,1.2),bd),(.07+.68*warm*dr0)*crg);
  float wth=smoothstep(.44,.58,K.patch_);rockC*=mix(vec3(1),mix(vec3(1.25,1.25,1.26),mix(vec3(.66,.64,.60),vec3(.60,.46,.36),dr0),wth),crg); // fresh faces are pale, old ones weathered, or varnished in deserts
  rockC*=mix(vec3(1),vec3(.74,.78,.66),smoothstep(.54,.66,K.fleck)*(1.-dr0)*.7*crg); // lichen
  rockC*=(1.-.24*K.fine-.2*K.gul)*(1.+.12*(K.ledge-.2)*crg);}`;
/* first half of the look: materials, fields, woods and bare rock */
export const SOIL_FS = LOOK + `uniform highp usampler2D uField;uniform int uFarm;uniform highp usampler2D uCrag;
` + STONE + FILL + HERE + ROCK + WHAT + `
 if(dist<30000.){
  float gr=(1.-dry)*(1.-sand),dg=dry*(1.-sand),li=tree*tree*.8,so=(.16+.6*dg)*smoothstep(.45,.75,nz.a),playa=smoothstep(.55,.75,dry)*(1.-sand)*smoothstep(.0012,.0002,slope)*smoothstep(.55,.72,nb.b);gr*=(1.-li*.7)*(1.-.9*bare);so+=.35*bare;
  float bald=smoothstep(.55,.92,vS.a),hard=dg*bald*(1.-playa);dg*=1.-bald;gr*=1.-bald;vec4 pn=ng(q/13.,gx/13.,gy/13.),pk=exp2((pn-.5)*7.*smoothstep(.6,.1,fp));gravel=max(gravel,hard*1.3);so+=hard*.8;
  vec3 sd=mix(uAlb[4],soil*1.15,.6);
  mat(0,q,uAlb[0],gr*(.5+nz.b)*pk.x,near,m,gx,gy);mat(1,q,mix(uAlb[1],soil*1.2,.25),dg*(.5+nz.r)*(1.-playa)*pk.y,near,m,gx,gy);mat(2,q,uAlb[2],li*(.4+nz.g)*pk.z,near,m,gx,gy);mat(3,q,soil,so*pk.w,near,m,gx,gy);
  mat(4,q,sd,sand*1.4*mix(1.,pk.z,bald*.6),near,m,gx,gy);mat(6,q,mix(uAlb[6],soil,.35),gravel*(1.-sand)*pk.y,near,m,gx,gy);mat(8,q,mix(uAlb[8],soil,.2),scree*1.6,near,m,gx,gy);mat(9,q,soil*1.35,playa*1.6,near,m,gx,gy);
  Mat r=Mat(vec3(0),vec2(0),0.,0.,vec4(0));if(rock>.02){vec3 aw=pow(abs(n),vec3(4.));aw/=aw.x+aw.y+aw.z;float rf=max(near,smoothstep(1.2,.25,px)*.8);vec3 rc=uAlb[5];mat(5,vO.yz/3.,rc,aw.x,rf,r,Px.yz/3.,Py.yz/3.);mat(5,vO.xz/3.,rc,aw.y,rf,r,Px.xz/3.,Py.xz/3.);mat(5,vO.xy/3.,rc,aw.z,rf,r,Px.xy/3.,Py.xy/3.);
   float i=1./max(r.w,1e-3);r.c*=i;r.d*=i*1.5;r.h*=i;r.p*=i;float z=vF.z+(nb.g-.5)*70.,bd=ng(vec2(z/220.,.37),vec2(jx.z/220.,0),vec2(jy.z/220.,0)).r*.6+ng(vec2(z/47.,.71),vec2(jx.z/47.,0),vec2(jy.z/47.,0)).g*.4; // beds: hard pale, soft dark
   r.c*=mix(vec3(1),mix(vec3(.80,.77,.75),vec3(1.18,1.15,1.1),smoothstep(.34,.66,bd)),.35+.45*dry);r.c*=rockC/uAlb[5];}
  float iw=1./max(m.w,1e-3);dn=mix(m.d*iw,r.d,rock);hgt=mix(m.h*iw,r.h,rock);G=mix(m.p*iw,r.p,rock);vec3 mc=mix(m.c*iw,r.c,rock),mean;{ /* the same mixture without its patches */float a_=gr,b_=dg*(1.-playa),c_=li*.9,d_=(.16+.6*dg)*.17+.35*bare+hard*.8,e_=sand*1.4,f_=max(sat(smoothstep(.05,.12,slope)*.3+.02*dry),hard*1.3)*(1.-sand),g_=scree*1.6,h_=playa*1.6;mean=mix((uAlb[0]*a_+mix(uAlb[1],soil*1.2,.25)*b_+uAlb[2]*c_+soil*(d_+1.35*h_)+sd*e_+mix(uAlb[6],soil,.35)*f_+mix(uAlb[8],soil,.2)*g_)/max(a_+b_+c_+d_+e_+f_+g_+h_,.05),rockC,rock);}
  float ml=dot(mac,vec3(.3,.6,.1)),k=live>.5?.45*smoothstep(2.,14.,mag)*(1.-paved):mix(.18*smoothstep(30000.,15000.,dist),.62,fine)*(1.-.35*sand);vec3 tint=mac*mix(vec3(1),clamp(mc/max(mean,vec3(.01)),.3,2.4),live>.5?rel*.8:smoothstep(30000.,6000.,dist)*(1.-paved*.8));dn*=rel;
  col=mix(tint,mc*clamp(ml/max(dot(mean,vec3(.3,.6,.1)),.01),.3,4.),k);
  if(live<.5)col*=mix(1.,.72+.56*nb.r,.55)*mix(1.,.86+.28*nc.g,.8);else if(paved>.01){col=mix(col,mac*(.86+.28*nz.a)*(.92+.16*textureGrad(uMatC,vec3(q/2.,6.),gx/2.,gy/2.).a),paved);dn*=1.-.85*paved;}
  if(live<.5)col*=1.-.12*rock*(1.-fine);
  col*=1.-(1.-smoothstep(.2,.5,t0.z))*.25; // hollows hold moisture
 }
 if(live<.5&&px<1600.){float md=smoothstep(1600.,500.,px)*smoothstep(2500.,9000.,dist+3000.);vec4 nd=nq(Q.yx/11000.+.2,gx.yx/11000.,gy.yx/11000.);float pa=smoothstep(.35,.65,nb.r*.5+nd.g*.5);float veg=sat((mac.g-mac.r)*12.+.5)*(1.-sand)*(1.-crop);col*=mix(1.,mix(.86+.28*nd.r,mix(1.306,.673,pa),(.35+.5*veg)*.4),md) /* measured: land of one kind differs by 6 % between places 11 km apart, 8 % over 40 km */;col=mix(col,col*mix(vec3(1.12,.98,.966),vec3(.88,1.02,1.034),nb.g),md*.35*(1.-.7*crop));}
 // ---- farmland: worked out by a program of its own (FARM_FS)
 float pond=0.,fcv=0.;vec3 fn=vec3(0);
 uvec4 fu=uFarm>0?texelFetch(uField,ivec2(gl_FragCoord.xy),0):uvec4(0);if(fu.w>>31!=0u){float on0=smoothstep(.12,.3,crop)*(1.-rock);fcv=float(fu.y&255u)/255.;pond=float((fu.y>>8)&255u)/255.;fn=(vec3(fu.z&2047u,(fu.z>>11)&2047u,(fu.z>>22)|(((fu.w>>22)&1u)<<10))/2047.-.5)*6.;if(near>.01){hgt=float((fu.y>>16)&255u)/255.;dn=vec2(0);}dn+=(vec2(fu.w&2047u,(fu.w>>11)&2047u)/2047.-.5)*8.;
  G.x=mix(G.x,float(fu.y>>24)/255.*1.1,on0);G.w=mix(G.w,float((fu.w>>23)&255u)/255.,on0);soil*=mix(.60,.88,dry*.4);rock*=1.-fcv*.6;col=mix(col,un9(fu.x),fcv);}
 // canopy seen from above, once single trees are too small to draw
 float cw=tree*smoothstep(uTreeFar*.45,uTreeFar*.9,dist)*(1.-.9*smoothstep(.20,.36,slope))*(1.-live)*(1.-fcv) /* trees stand up to 37 degrees, hardly any at 50: the same in things/woods.js */;if(cw>.02&&px<120.){vec4 cn=textureGrad(uMatN,vec3((q+(nb.rg-.5)*28.)/64.,3.),gx/64.,gy/64.),c2=textureGrad(uMatC,vec3((q+(nb.rg-.5)*28.)/64.,3.),gx/64.,gy/64.);float cover=smoothstep(.62-cw*.75,.74-cw*.7,c2.a*.6+nz.g*.4);vec4 c3=textureGrad(uMatC,vec3((Q.yx+(nc.rg-.5)*900.)/341.,3.),gx.yx/341.,gy.yx/341.);float cl_=dot(mac,vec3(.3,.6,.1));vec3 cc=mix(mac,vec3(.034,.060,.018)*cl_/.048,.25)*mix(1.,(.30+.80*c2.a+.55*smoothstep(.2,.8,c3.a))/.975,smoothstep(28.,6.,px))*(.75+.5*nb.g)*mix(vec3(1),vec3(1.08,1.,.88),nb.r*nz.b*2.-.5);float fl=(up.z>0.?uFall.x:uFall.y)*smoothstep(.40,.60,abs(up.z))*smoothstep(-6.,3.,T)*smoothstep(20.,13.,T)*.8;cc=mix(cc,cc.g*mix(vec3(2.6,1.25,.25),vec3(3.2,.85,.2),smoothstep(.4,.6,nz.g+(c2.a-.5)*.4)),fl*.5);col=mix(mix(col,cc,cw),mix(col*mix(1.,.62,cw),cc*mix(1.6,1.12,cw),cover),smoothstep(28.,6.,px)); /* a crown shades half of itself and its neighbours: a wood is far darker than its leaves */dn=mix(dn,(cn.rg-.5)*3.2+(textureGrad(uMatN,vec3(q.yx/256.+.3,3.),gx.yx/256.,gy.yx/256.).gr-.5)*2.6,cover*smoothstep(14000.,3000.,dist));}
 // ice and old snow that the map shows: none of the ground patchwork belongs on it
 float icy=smoothstep(.30,.50,dot(mac,vec3(.333)))*smoothstep(9.,2.,T)*(1.-smoothstep(.05,.2,slope));
 // rock as seen from afar: broken edges, its own colour
 float cav=0.,rk=0.;
 if(crg>0.){rk=smoothstep(.055+hold,.17+hold,slope+(K.patch_-.5)*.16+.035*K.ledge-.03*K.gul+.03*bare+.025*dry)*(1.-sand*.85)*(1.-paved)*(1.-.95*smoothstep(.1,.6,tree)*(1.-smoothstep(.20,.36,slope)))*crg;
  col=mix(col,rockC*(.9+.2*nz.a),rk*mix(.92,.45,near));
  float fan=smoothstep(.035,.075,slope)*(1.-rk)*smoothstep(.50,.62,K.patch_+.25*K.gul)*max(max(cold,dry),bare)*(1.-sand)*crg;col=mix(col,rockC*1.18+.012,fan*.7); // scree fans and rubble below the faces
  cav=sat(K.gul*.6+K.fine*.5)*rk;}
 {vec3 v=fn-n*dot(fn,n);float nx=n[ax];v-=n*(v[ax]/(abs(nx)<.05?.05:nx));dn+=pl(v,ax)/mix(1.,.35,smoothstep(0.,4000.,dist));} // the relief of the fields in the same two numbers as that of the materials
 uvec2 b=uvec2(clamp(dn/8.+.5,0.,1.)*65535.+.5);o=uvec4(pk9(col),b.x|(b.y<<16),pk4(vec4(hgt,G.x/1.1,G.w,rk)),pk4(vec4(pond,fcv,rock,cav)));}`;
/* second half: what lies on it. Open ground, sand, salt, towns, stones, water and snow */
export const TERRAIN_FS = LOOK + `uniform highp usampler2D uCrag;uniform highp usampler2D uSoilP;uniform int uFar;
` + STONE + FILL + HERE + ROCK + WHAT + `
 float rk=0.,pond=0.,fcv=0.,cav=0.;if(uFar==0){uvec4 su=texelFetch(uSoilP,ivec2(gl_FragCoord.xy),0);vec4 s1_=un4(su.z),s2_=un4(su.w);col=un9(su.x);dn=(vec2(su.y&65535u,su.y>>16)/65535.-.5)*8.;hgt=s1_.x;G.x=s1_.y*1.1;G.w=s1_.z;rk=s1_.w;pond=s2_.x;fcv=s2_.y;cav=s2_.w;rock=s2_.z;} /* from space SOIL_FS has nothing to add and is left out */ if(fcv>0.)soil*=mix(.60,.88,dry*.4);vec3 bump=vec3(0);
 // ice and old snow that the map shows: none of the ground patchwork belongs on it
 float icy=smoothstep(.30,.50,dot(mac,vec3(.333)))*smoothstep(9.,2.,T)*(1.-smoothstep(.05,.2,slope));
 // ---- the patchwork of open ground: from the air no hillside is one colour
 vec3 ex=col,col0=col;/* ex: what the patches are on the average */if(live<.5&&px<700.){float open=(1.-rk)*(1.-smoothstep(.25,.7,tree))*(1.-paved)*(1.-fcv)*(1.-smoothstep(.15,.5,sand))*(1.-smoothstep(.05,.3,urb))*(1.-smoothstep(.12,.5,crop))*(1.-icy); /* tilled land has its fields, not this */
  if(open>.02){vec2 P=Q;vec4 w0=ng(P/2048.+.17,gx/2048.,gy/2048.);vec2 Pw=P+(w0.rg-.5)*500.+(w0.ba-.5)*220.;vec2 Pf=vec2(.8*P.x-.6*P.y,.6*P.x+.8*P.y);vec4 mf=ng(Pf/29311.+.37,vec2(.8*gx.x-.6*gx.y,.6*gx.x+.8*gx.y)/29311.,vec2(.8*gy.x-.6*gy.y,.6*gy.x+.8*gy.y)/29311.),m1=nq(Pw/4096.,gx/4096.,gy/4096.);m1=mix(m1,ng(Pf.yx/9733.+.61,vec2(.6*gx.x+.8*gx.y,.8*gx.x-.6*gx.y)/9733.,vec2(.6*gy.x+.8*gy.y,.8*gy.x-.6*gy.y)/9733.),.55)+(mf-.5)*.35; /* turned and at sizes that share no measure, or the same patch comes back every 4 km */ vec4 m2=ng(Pw.yx/512.+.43,gx.yx/512.,gy.yx/512.),m3=ng(Pw/128.+.71,gx/128.,gy/128.);
   float e1=smoothstep(.52,.56,m1.g+(m2.r-.5)*.45),e2=smoothstep(.54,.59,m1.b+(m2.g-.5)*.55+(m3.r-.5)*.2),e3=smoothstep(.57,.61,m2.b+(m3.g-.5)*.45),r1=smoothstep(60.,15.,px);e1=mix(.342,e1,r1);e2=mix(.279,e2,r1);e3=mix(.238,e3,smoothstep(90.,20.,px));float s1=smoothstep(60.,8.,px),s2=smoothstep(12.,2.,px);
   float cool=smoothstep(19.,13.,Tw)*(1.-smoothstep(.35,.7,dry));
   if(cool>.02){float lu=max(dot(col,vec3(.21,.72,.07)),.004),k=cool*open;
    col=mix(col,vec3(1.30,.90,.50)*lu*.85,e1*.75*k); /* heather and dead grass */ col=mix(col,vec3(1.45,1.20,.55)*lu,e2*.65*k); /* straw */ col=mix(col,vec3(.72,.70,.55)*lu*.85,e3*.75*k);ex=mix(mix(mix(ex,vec3(1.105,.765,.425)*lu,.256*k),vec3(1.45,1.20,.55)*lu,.181*k),vec3(.612,.595,.468)*lu,.178*k); /* sedge, juniper, wet hollows */
    float blk=smoothstep(.90,.74,dot(geol,vec3(.33)))*smoothstep(13.,8.,Tw)*smoothstep(.55,.3,dry);col=mix(col,vec3(.034,.031,.029),blk*e1*(1.-e2)*.85*open); // young lava and black sand
    float tun=smoothstep(12.5,8.,Tw)*(1.-blk)*open; /* tundra is brown, with bare scoured rock and grey lichen breaking through */
    float out_=smoothstep(.50,.62,m1.r+(m2.a-.5)*.4+(m3.a-.5)*.45)*tun;out_=mix(.30*tun,out_,smoothstep(160.,40.,px));col=mix(col,rockC*(.45+.4*m3.a),out_*.65);ex=mix(ex,rockC*.65,.195*tun);
    }
   float arid=smoothstep(.45,.75,dry)*open*(1.-smoothstep(.02,.06,slope)*.5);
   if(arid>.02){float var=e1*(1.-e3*.5);vec3 si_=bsoil*1.25+.02;si_*=clamp(dot(mac,vec3(.3,.6,.1))/max(dot(si_,vec3(.3,.6,.1)),.02),.5,1.3)*1.2;col=mix(col,col*vec3(.62,.54,.47),var*arid*.75); /* dark varnished stone pavement */ col=mix(col,si_,e2*(1.-var)*arid*.6);ex=mix(mix(ex,ex*vec3(.62,.54,.47),.226*arid),si_,.117*arid); /* pale silt */
    float c1=ng(Pw/8192.+.29,gx/8192.,gy/8192.).g+(m2.r-.5)*.05,c2=ng(Pw.yx/2048.+.57,gx.yx/2048.,gy.yx/2048.).r+(m3.r-.5)*.07,l1=(1.-smoothstep(.004,.016,abs(c1-.5)))*smoothstep(14.,5.,px),l2=(1.-smoothstep(.004,.022,abs(c2-.5)))*smoothstep(10.,3.,px)*smoothstep(.45,.6,m1.r);
    float ch=max(l1,l2*.8)*arid*smoothstep(.04,.015,slope);col=mix(col,(bsoil*1.45+.035)*(.9+.2*m3.b),ch*.85);col=mix(col,vec3(.055,.06,.035),smoothstep(.60,.68,m3.a)*ch*.8*s2);if(ch>.01){vec2 e_=vec2(max(px*1.5,4.),0),g_;for(int i_=0;i_<2;i_++){vec2 h_=i_==0?e_:e_.yx;float d1=ng((Pw+h_)/8192.+.29,gx/8192.,gy/8192.).g+(m2.r-.5)*.05,d2=ng((Pw.yx+h_.yx)/2048.+.57,gx.yx/2048.,gy.yx/2048.).r+(m3.r-.5)*.07;g_[i_]=max((1.-smoothstep(.004,.016,abs(d1-.5)))*smoothstep(14.,5.,px),(1.-smoothstep(.004,.022,abs(d2-.5)))*smoothstep(10.,3.,px)*smoothstep(.45,.6,m1.r)*.8)*arid*smoothstep(.04,.015,slope)-ch;}vec3 gr=un(g_*3./e_.x,ax,geo);bump+=gr*min(1.,1.4/max(length(gr),1e-4))*smoothstep(400000.,100000.,dist);} // dry channels, bushes in them
    col*=1.-.35*arid*smoothstep(.63,.70,m3.g)*s2*(1.-ch);}
   float sav=smoothstep(.15,.4,dry)*(1.-smoothstep(.65,.85,dry))*smoothstep(14.,19.,Tw)*open;
   if(sav>.02){col=mix(col,col*vec3(1.25,.82,.58),e1*sav*.7); /* red earth shows */ col=mix(col,col*vec3(.62,.70,.55),e3*sav*.8);ex=mix(mix(ex,ex*vec3(1.25,.82,.58),.239*sav),ex*vec3(.62,.70,.55),.19*sav);col=mix(col,vec3(.04,.05,.022),smoothstep(.62,.68,m3.a+(m2.a-.5)*.3)*sav*.85*s2);}
   col*=clamp(col0/max(ex,vec3(1e-3)),vec3(.5),vec3(2.)); /* together the patches have the colour that was measured */}}
 // ---- close to the flat ground: stones, tufts and moss you can pick out one by one, small pools, salt crust and wind ripples. All from whole-number noise, full precision, nothing repeats
 vec3 fineB=vec3(0);
 if(live<.5&&dist<20000.){float open=(1.-rk)*(1.-smoothstep(.3,.75,tree))*(1.-paved)*(1.-fcv)*(1.-icy)*(1.-hi*smoothstep(.76,.94,t1.a))*(1.-smoothstep(.05,.3,urb))*(1.-smoothstep(.08,.2,slope));
  if(open>.02&&px<12.){vec2 P=Q;float flat_=smoothstep(.02,.004,slope),sd=smoothstep(.2,.55,sand),lum=dot(mac,vec3(.333)),grey=1.-smoothstep(.12,.3,(max(mac.r,max(mac.g,mac.b))-min(mac.r,min(mac.g,mac.b)))/max(mac.r,.01));
   float salt=smoothstep(.34,.48,lum)*grey*smoothstep(.45,.7,dry)*flat_*smoothstep(0.,8.,T),wetc=(1.-smoothstep(.3,.6,dry))*(1.-smoothstep(16.,21.,Tw));
   vec4 v0=ng(P/1024.+.83,gx/1024.,gy/1024.);float dens=smoothstep(.35,.65,v0.r); /* stones gather in places */
   vec3 n16=lump(P,16.,33),n4=lump(P+n16.x*2.,4.,31),n1=px<1.2?lump(P+n4.x*.5,1.,32):vec3(0);float f16=smoothstep(10.,3.,px),f4=smoothstep(2.6,.8,px),f1=smoothstep(.65,.22,px),o=open*(1.-sd)*(1.-salt);
   col*=1.+(n16.x*.16*f16+n4.x*.10*f4)*open*(1.-.6*sd);
   float st=smoothstep(.34,.48,n4.x*.75+n16.x*.3+(dens-.5)*.4)*f4*o,st1=smoothstep(.40,.55,n1.x*.8+(dens-.5)*.5)*f1*o,tf=smoothstep(.30,.50,-n4.x+n16.x*.25)*f4*o,tf1=smoothstep(.34,.52,-n1.x)*f1*o;
   float veg_=1.-.75*sat((col.g-col.r)*20.+.3);st*=veg_;st1*=veg_;vec3 stone=mix(rockC*.95,col*1.35,.45),tuft=col*mix(vec3(.50,.60,.42),vec3(.62,.52,.40),smoothstep(.4,.7,dry));
   col=mix(col,stone,max(st*.85,st1*.8));col=mix(col,tuft,max(tf*.75,tf1*.7));
   fineB-=un(n16.yz*.9*f16*(1.-sd*.7)+n4.yz*(.35*f4*(1.-sd)+st*.5)+n1.yz*(.10*f1+st1*.15),ax,geo)*open;
   /* pools among the tundra and the bogs */
   if(wetc>.02&&flat_>.01){float w=v0.g+(n16.x)*.05+(n4.x)*.012;float pl_=smoothstep(.615,.63,w)*wetc*flat_*open*smoothstep(.45,.55,v0.b);pond=max(pond,pl_);col=mix(col,col*.55,smoothstep(.58,.615,w)*wetc*flat_*open*(1.-pl_));}
   /* wind ripples on sand, long crests across the wind */
   if(sd>.02){vec3 r_=lump(vec2(P.x*4.+P.y,P.y)+n16.x*5.,16.,35);float v_=smoothstep(2.5,.8,px)*sd*open;fineB-=un(vec2(r_.y*4.,r_.y+r_.z),ax,geo)*.28*v_;col*=1.+r_.x*.07*v_;
    col=mix(col,col*vec3(.78,.74,.70),smoothstep(.30,.55,-n16.x+(v0.a-.5))*(1.-smoothstep(.55,.85,sand))*smoothstep(5.,1.5,px)*open*.7);}}}
 // dunes carry smaller dunes: sharp little crests, lit on one side
 if(sand>.2&&live<.5&&paved<.5&&rk<.5){ /* sand takes its colour from the iron on its grains: red in old inland ergs, pale by the sea */
   col=mix(col,dot(col,vec3(.21,.72,.07))*.85*lumn(pow(max(vS.rgb,vec3(.004)),vec3(1.35))),0.);
   if(dist<60000.){vec2 P=Q;vec4 w0=ng(P/1024.+.6,gx/1024.,gy/1024.);float on=sat((sand-.3)*2.)*(1.-rk);
    for(int q_=0;q_<2;q_++){float c=q_==0?256.:64.,A=(q_==0?14.:2.6)*smoothstep(c/5.,c/20.,px)*on;if(A<.01)continue;vec3 n=lump(vec2(P.x+P.y*.5+(w0.b-.5)*c,P.y*.25+(w0.g-.5)*c*.5),c,51+q_);float m=max(1.-abs(n.x)*1.6,0.);
     vec2 gr=-4.8*m*m*sign(n.x)*vec2(n.y,n.y*.5+n.z*.25)*A;bump-=un(gr,ax,geo);col*=1.+.14*(m*m*m-.2)*on*smoothstep(c/5.,c/20.,px);}}}
  /* sand seas are ordered: great ridges one to six kilometres apart along the main wind, and across them smaller ones; between them flat, paler or stony lanes */
  if(sand>.35&&live<.5&&paved<.5&&dist<2.5e6){float on=smoothstep(.35,.75,sand)*(1.-rk)*(1.-icy);vec4 r0=textureLod(uNoise,g*vec2(23.,11.),1.);float an=(r0.r-.5)*2.6+.6,lin_=smoothstep(.42,.58,r0.g);vec2 ca=vec2(cos(an),sin(an));
   for(int q_=0;q_<3;q_++){float cs=q_==0?mix(2600.,5200.,r0.b):q_==1?1150.:430.,A=(q_==0?95.:q_==1?34.:12.)*smoothstep(cs/3.,cs/10.,px)*on;if(A<.05)continue;vec2 P=vec2(dot(Q,ca),dot(Q,vec2(-ca.y,ca.x)));if(q_>0)P=mix(P,vec2(P.y*.9+P.x*.35,P.x),1.-lin_);
    vec4 wv=ng(P.yx/(cs*9.)+.31*float(q_),vec2(dot(gx,vec2(-ca.y,ca.x)),dot(gx,ca))/(cs*9.),vec2(dot(gy,vec2(-ca.y,ca.x)),dot(gy,ca))/(cs*9.));float ph=P.x/cs+(wv.r-.5)*2.4+(wv.g-.5)*.8,x_=fract(ph),up2=smoothstep(0.,.68,x_)*(1.-smoothstep(.68,1.,x_)),sl_=x_<.68?1./.68:-1./.32,amp_=A*(.45+1.1*wv.b);
    vec2 d_=(q_>0?mix(vec2(ca),vec2(-ca.y,ca.x)*.9+ca*.35,1.-lin_):ca)*sl_*amp_/cs*1.6*smoothstep(0.,.12,x_)*smoothstep(1.,.88,x_);bump-=un(d_,ax,geo);
    float lane=smoothstep(.22,.02,up2)*(q_==0?1.:.5);col=mix(col,col*mix(vec3(1.10,1.08,1.05),vec3(.80,.74,.70),step(.5,wv.a)),lane*.55*on*smoothstep(cs/3.,cs/8.,px));col*=1.+(up2-.5)*.16*on;}}
 if(crg>0.){vec3 gr=K.g-geo*dot(K.g,geo);float l=length(gr);bump-=gr*min(1.,1.6/max(l,1e-4))*crg*mix(.4,1.,rk)*(1.-paved);}
 bump+=fineB;bump*=1.-icy;cav*=1.-icy;rk*=1.-icy;
 // towns
 if(urb>.02&&px<700.){float ml_=dot(mac,vec3(.3,.6,.1)),ur=nq(Q/2300.,gx/2300.,gy/2300.).a;vec3 tc=mix(col,vec3(.17,.16,.148),.30+.35*ur)*(.72+.3*nz.a+.35*ur);tc*=ml_/max(dot(mix(mac,vec3(.17,.16,.148),.475),vec3(.3,.6,.1))*1.045,.01);float tw=smoothstep(.15,.7,urb)*.8*smoothstep(700.,250.,px);
  /* quarters of some hundred metres, each with streets of its own direction; blocks between the streets, and in the blocks roofs, yards and trees. What is smaller than a pixel melts into its mean */
  float vis=smoothstep(75.,18.,px)*(1.-paved)*smoothstep(.10,.32,urb);if(vis>.01){vec2 P=Q,D=P/780.,di=floor(D),df=D-di;float b1=9.,b2=9.;ivec2 id=ivec2(0);for(int b_=-1;b_<=1;b_++)for(int a_=-1;a_<=1;a_++){ivec2 c_=ivec2(di)+ivec2(a_,b_);vec2 r_=vec2(a_,b_)+rnd(c_,61)*.8+.1-df;float d=dot(r_,r_);if(d<b1){b2=b1;b1=d;id=c_;}else if(d<b2)b2=d;}
   vec2 h1=rnd(id,62),h2=rnd(id,63),h3=rnd(id,64);float an=(floor(h1.x*3.)*.26+(nq(Q/9000.,gx/9000.,gy/9000.).r-.5)*5.),ca=cos(an),sa=sin(an);vec2 B=vec2(ca*P.x+sa*P.y,-sa*P.x+ca*P.y),bs=vec2(mix(58.,130.,h1.y),mix(48.,95.,h2.x));B+=(vec2(nz.r,nz.g)-.5)*mix(34.,3.,step(.45,h2.y));
   vec2 bi=floor(B/bs),bf=B-bi*bs,be=min(bf,bs-bf);float ed=min(be.x,be.y),big=(sqrt(b2)-sqrt(b1))*780.*.5,sw=mix(4.,8.,h3.x),st=max(1.-smoothstep(sw-px,sw+px,ed),1.-smoothstep(9.-px,9.+px,big));
   ivec2 bk=ivec2(bi)+id*977;vec2 k1=rnd(bk,65),k2=rnd(bk,66);float park=step(.93,k1.x),dens=smoothstep(.25,.85,urb+(h3.y-.5)*.3);
   vec2 hs_=vec2(mix(11.,26.,dens*k2.x),mix(10.,17.,k2.y)),hi_=floor(bf/hs_),hf=bf-hi_*hs_;ivec2 hk=bk*31+ivec2(hi_);vec2 w1=rnd(hk,67),w2=rnd(hk,68);float gap=mix(2.6,.4,dens),he=min(min(hf.x,hs_.x-hf.x),min(hf.y,hs_.y-hf.y)),row=min(be.x,be.y),inner=smoothstep(26.,34.,row)*(1.-dens*.6),
    roof=smoothstep(gap-px*.5,gap+px*.5,he)*(1.-inner)*step(w1.x,mix(.72,.97,dens))*smoothstep(sw,sw+2.+px,ed);
   float warmT=smoothstep(8.,17.,T+6.)*(1.-smoothstep(.5,.8,dens));vec3 tile=mix(vec3(.30,.135,.080),vec3(.36,.20,.13),w2.x),flat_r=mix(vec3(.30,.29,.275),vec3(.13,.13,.135),w2.x),mud=soil*1.5+.03,rc=mix(flat_r,tile,step(w1.y,mix(.25,.80,warmT)*step(dry,.72)));rc=mix(rc,mud,step(.55,dry)*step(w2.y,.7));rc*=.75+.5*w2.y;
   vec3 yard=mix(vec3(.052,.075,.026),soil*1.1,sat(dry*1.25+w1.y*.4-.2)),road=mix(vec3(.105,.105,.108),soil*.9+.04,smoothstep(.55,.85,dry)*.5);vec2 su=vec2(dot(uSun,E_),dot(uSun,N_));vec3 bc=mix(mix(yard,vec3(.16,.155,.145),dens*.6),rc,roof);
   float lit_=dot(normalize(vec2(ca*su.x+sa*su.y,-sa*su.x+ca*su.y)+1e-4),normalize(hf-hs_*.5+1e-4)),rs=smoothstep(3.,.7,px)*roof*(1.-dens*.7);bc*=1.+.30*lit_*rs;bc*=1.-.45*(1.-roof)*smoothstep(6.,1.5,px)*smoothstep(3.,.5,abs(he-gap))*dens;
   bc=mix(bc,vec3(.046,.076,.022)*(.7+.7*nz.b),park);bc=mix(bc,road,st);bc=mix(bc,vec3(.040,.066,.022),smoothstep(.62,.70,ng(q/37.,gx/37.,gy/37.).g+(1.-dens)*.10)*(1.-roof)*(1.-dry)*smoothstep(8.,2.,px));
   float ps=smoothstep(26.,9.,px);vec3 mean_=mix(mix(yard,rc*.5+vec3(.09),.5+.3*dens),road,.22);bc=mix(mean_,bc,ps);bc*=1.+(h3.x-.5)*.25;bc*=clamp(ml_/max(dot(mean_,vec3(.3,.6,.1)),.01),.55,1.8);tc=mix(tc,bc,vis);tw=mix(tw,.96*smoothstep(.10,.34,urb+(nz.a-.5)*.12),vis);}
  col=mix(col,tc,tw);}
 if(live<.5&&paved>.01){vec3 pv=lin(t1.rgb)*(.86+.28*nz.r);float gr=smoothstep(.006,.03,pv.g-pv.b)*smoothstep(.02,.05,max(pv.r,pv.g)-pv.b)*(1.-smoothstep(.2,.32,pv.r))*smoothstep(1.5,1.25,pv.r/max(pv.g,.001))*smoothstep(5000.,2500.,dist);if(gr>.01){vec4 g1=ng(q/61.+.3,gx/61.,gy/61.),g2=ng(q.yx/17.+.7,gx.yx/17.,gy.yx/17.),g3=ng(q/3.1,gx/3.1,gy/3.1);float lush=smoothstep(-.03,.03,pv.g-pv.r),wear=smoothstep(.52,.70,g1.r*.65+g2.g*.45);vec3 gs=mix(vec3(.105,.108,.045),vec3(.052,.080,.024),lush*(.55+.6*g1.b)),be=vec3(.17,.135,.095);vec3 gc=mix(gs,be,mix(.75,.30,lush)*wear+.10*g3.r)*(.62+.5*g2.a+.35*(g3.g-.3));pv=mix(pv,gc,gr*.85);}col=mix(col,pv,paved);dn*=1.-.8*paved;rock*=1.-paved;}
 /* salt pans: white crust broken into many-sided plates with raised rims, stained brown where mud comes through. The map paints them, so they are found by their colour */
 if(live<.5&&dist<60000.){float lum=dot(col,vec3(.333)),grey=1.-smoothstep(.14,.34,(max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b)))/max(col.r,.01));
  float k=smoothstep(.36,.52,lum)*grey*smoothstep(.45,.7,dry)*smoothstep(.02,.004,slope)*smoothstep(0.,8.,T)*(1.-smoothstep(.2,.5,sand))*(1.-hi*smoothstep(.76,.94,t1.a));
  if(k>.02){vec2 P=Q;vec3 n16=lump(P,16.,33),n4=lump(P,4.,31);vec4 v0=ng(P/1024.+.83,gx/1024.,gy/1024.),v1=ng((P+vec2(n16.x,n4.x)*30.)/4096.+.19,gx/4096.,gy/4096.);
col=mix(col,vec3(.27,.215,.15)*(.9+.3*n16.x),smoothstep(.46,.60,v1.g+(v0.a-.5)*.4)*k*.85);col=mix(col,vec3(.16,.14,.11),smoothstep(.014,.003,abs(v1.r-.5))*k*.7);
    for(int q_=0;q_<2;q_++){float c=q_==0?32.:4.,vis_=smoothstep(c/5.,c/14.,px);if(vis_<.01)continue;vec2 u=P/c,i_=floor(u),f_=u-i_;float d1=9.,d2=9.;vec2 to=vec2(0);
     for(int b_=-1;b_<=1;b_++)for(int a_=-1;a_<=1;a_++){vec2 r_=vec2(a_,b_)+rnd(ivec2(i_)+ivec2(a_,b_),41+q_)*.8+.1-f_;float d=dot(r_,r_);if(d<d1){d2=d1;d1=d;to=r_;}else if(d<d2)d2=d;}
     float rim=1.-smoothstep(.02,.16,sqrt(d2)-sqrt(d1));col*=1.+(rim*.45-.10)*vis_*k*(q_==0?1.:.7);bump+=un(to,ax,geo)*(1.-rim)*.18*vis_*k;}}}
 // rivers too thin for their own geometry
 float riv=hi*smoothstep(.76,.94,t1.a);pond*=1.-riv;
 // ---- finer than the mesh and the tiles: humps of a few centimetres, loose stones, grains
 float shd=0.;{float o=(1.-paved)*(1.-riv)*(1.-pond);vec2 st=pl(uSun-up*dot(uSun,up),ax)/max(dot(uSun,up),.22);
  if(o>.05&&fp<.6){float ho=o*smoothstep(.6,.2,fp);vec3 hm=humps(uNoise,q,fp);dn-=clamp(hm.yz*G.x*.13*(1.-.6*sand),-.6,.6)*ho;col*=1.+hm.x*.55*ho;
   if(fp<.02){float k=G.w*o*(1.-.7*sat(nz.g*1.6-.3));vec3 tone=mix(uAlb[5]*1.1,soil,.6);stones(q,.24,k*.35,fp,st,tone,col,dn,hgt,shd);stones(q+7.3,.075,k*1.5,fp,st,tone,col,dn,hgt,shd);stones(q+3.1,.026,k*2.2,fp,st,tone*1.05,col,dn,hgt,shd);}
   grain(q,fp,G.y,G.z*o,col,dn);}
  G.x=min(1.1,sqrt(G.x*G.x+.10*smoothstep(.02,.4,fp)));} // bumps too small to see still make the ground rough
 {Uneven fr=uneven(q,nc,nb,nz,fp);float on=(1.-paved)*(1.-riv)*(1.-pond)*(live>.5?.4:1.),veg=max(sat((col.g-col.r)*14.+.25),tree),am=mix(mix(.75,.95,rock),1.15,veg)*(1.-.9*sand*(1.-rock))*mix(1.,.62,fcv);
  am*=on*mix(.7,1.,smoothstep(40.,8.,fp))*(1.-.6*icy);col*=exp(fr.x*am-.5*fr.v*am*am);col=mix(col,col*vec3(1.16,1.,.80),(fr.y*1.3)*on*.8);dn+=fr.d*on*mix(.9,1.7,max(rock,veg))*(1.-.6*fcv);hgt=mix(hgt,sat(hgt+fr.x*.4),on);
 }
 // ---- water in the ground: rain now, and the edge of any river, lake or sea. Wet ground is darker and stronger in colour; hollows stay wet longest
 float rain=textureLod(uWeather,g,0.).b*uCloudOn*smoothstep(-2.,1.,T)*smoothstep(60000.,20000.,dist),damp=max(smoothstep(.02,.25,rain)*.85,fine*smoothstep(1.5,.15,vW)*step(-.5,vW)*.8)*(1.-riv)*(1.-pond);
 if(damp>.01){damp=sat(damp+damp*((.5-hgt)*.7*near+(nz.g-.5)*.5));float lu=max(dot(col,vec3(.21,.72,.07)),.002);col=mix(col,col*pow(col/lu,vec3(.25))*mix(.56,.8,smoothstep(1.,1.4,col.g/max(col.r,.001))),smoothstep(0.,.3,damp));
  float pd=smoothstep(.325,.31,ng(q/19.,gx/19.,gy/19.).r+(hgt-.5)*.07*near+(nz.r-.5)*.10)*smoothstep(.03,.01,slope)*smoothstep(.3,.8,rain)*smoothstep(400.,120.,dist)*(1.-rock);pond=max(pond,pd);}
 // season: snow line follows the month's temperature at this height. It fills hollows first; stones and stubble poke through a thin cover
 float sn=smoothstep(uSnow.y,uSnow.x,T+(nb.r-.5)*3.+(nz.r-.5)*1.5+(t0.z-.5)*-5.);if(uSnow.z>.5)sn=snowHere(white,sn,T,uDT,((nz.r-.5)*.34+(nb.r-.5)*.30+(nz.a-.5)*.16-(t0.z-.5)*.55)*(1.-.6*smoothstep(.85,1.,white)));sn*=smoothstep(uSnow.w,uSnow.w*.55,slope*1.6+(nz.b-.5)*.25);
 float bright=dot(mac,vec3(.33));sn=max(sn,smoothstep(.5,.8,bright)*smoothstep(4.,-2.,T));sn*=1.-.45*tree*(1.-near);sn=mix(sn,smoothstep(hgt-.25,hgt+.2,sn*1.25),near*step(.01,sn));
 // on steep ground snow lies in the gullies and on the ledges, with sharp edges, and slides off the faces
 if(crg>0.&&sn>.01){float amt=sn*1.45-smoothstep(.07,.36,slope+(K.patch_-.5)*.2)*1.2+K.gul*.55+K.fine*.45+(K.ledge-.3)*.45+(K.fleck-.5)*.55+(nz.a-.5)*.3*near;float cr_=smoothstep(.43,.57,amt)*smoothstep(0.,.25,sn);sn=mix(sn,cr_,smoothstep(.035,.11,slope)*crg);cav*=1.-sn;}
 if(sn>.01){vec2 wq=vec2(dot(q,vec2(.8,.6)),dot(q,vec2(-.6,.8)));vec4 s1=textureGrad(uMatC,vec3(q/40.,7.),gx/40.,gy/40.),s2=textureGrad(uMatN,vec3(q/8.,7.),gx/8.,gy/8.),s3=textureGrad(uMatN,vec3(wq/vec2(3.,11.),7.),vec2(dot(gx,vec2(.8,.6)),dot(gx,vec2(-.6,.8)))/vec2(3.,11.),vec2(dot(gy,vec2(.8,.6)),dot(gy,vec2(-.6,.8)))/vec2(3.,11.));vec3 sc=uAlb[7]*(.88+.12*s1.a);sc=mix(sc,sc*vec3(.90,.95,1.03),1.-s1.a);col=mix(col,sc,sn);dn=mix(dn,(s2.rg-.5)*.7+(s3.rg-.5)*.9*smoothstep(1.,.15,px),sn*.85);hgt=mix(hgt,.6,sn);G.x=mix(G.x,uMatP[7].x,sn);shd*=1.-sn;damp*=1.-sn;}
  /* glaciers: crevasses open across the way the ice moves where it bends over a step, dirt gathers in long bands along it, blue ice shows where the wind sweeps it. On still snow the wind cuts long low ridges */
 if(sn>.3&&live<.5&&dist<60000.&&T<2.){vec3 dh=geo-up*dot(geo,up);float sl=length(dh),glac_=smoothstep(.45,.7,bright)*smoothstep(4.,-3.,Tw-6.)*sn*(1.-rk);
  if(glac_>.02){vec2 d2=pl(sl>.004?dh/sl:N_,ax);d2/=max(length(d2),1e-3);vec2 a2=vec2(dot(Q,d2),dot(Q,vec2(-d2.y,d2.x)));vec4 z0=nq(Q/1700.+.4,gx/1700.,gy/1700.);float steep_=smoothstep(.05,.13,sl)*(1.-smoothstep(.45,.7,sl))*smoothstep(.42,.62,z0.r);
   for(int q_=0;q_<2;q_++){float c=q_==0?46.:15.,v_=smoothstep(c/3.,c/12.,px)*steep_*glac_;if(v_<.01)continue;vec3 n_=lump(vec2(a2.x/c*4.+z0.g*9.,a2.y/c*.55+z0.b*5.),4.,61+q_);float cr=smoothstep(.13,.02,abs(n_.x))*smoothstep(.1,.5,ng(Q.yx/(c*13.)+.2,gx.yx/(c*13.),gy.yx/(c*13.)).g*1.4-.2);col=mix(col,vec3(.10,.27,.40),cr*v_*.85);bump+=dh/max(sl,.01)*sign(n_.x)*cr*v_*.8;}
   float band_=smoothstep(.56,.66,ng(vec2(a2.x/4200.,a2.y/210.)+z0.rg*.2,vec2(dot(gx,d2)/4200.,dot(gx,vec2(-d2.y,d2.x))/210.),vec2(dot(gy,d2)/4200.,dot(gy,vec2(-d2.y,d2.x))/210.)).r)*smoothstep(1.,6.,Tw)*smoothstep(.01,.05,sl);col=mix(col,vec3(.30,.27,.24),band_*glac_*.6);
   float blue=smoothstep(.58,.70,z0.a+(nb.g-.5)*.4)*glac_*smoothstep(.0,.06,sl+.02);col=mix(col,vec3(.42,.62,.74),blue*.45);}
  if(px<2.5&&sl<.2){vec2 w_=vec2(dot(q,vec2(.8,.6)),dot(q,vec2(-.6,.8)));vec3 s_=lump(vec2(w_.x*.35,w_.y*1.7)+nz.rg*6.,3.,63),s4=lump(vec2(w_.x*.22,w_.y)+nz.gb*9.,9.,64);float v_=smoothstep(2.5,.5,px)*sn*(1.-paved)*smoothstep(3.,-3.,T)*(1.-smoothstep(.2,.5,tree));bump-=un(vec2(s4.y*.22,s4.z)*.55+vec2(s_.y*.35,s_.z*1.7)*.16*smoothstep(.6,.12,px),ax,geo)*v_;col*=1.+(s4.x*.05)*v_;}}
 float wet=max(riv,pond)*(1.-sn);col=mix(col,riv>pond?uRivS*.5+min(mac,vec3(.09))*.45:col*.55,wet);
 n=normalize(n+un(dn,ax,n)*mix(1.,.35,smoothstep(0.,4000.,dist))*(1.-wet)+bump*(1.-wet)*(1.-sn*(1.-.45*smoothstep(.12,.4,slope))));
 float ao=(1.-.3*cav*(1.-sn))*sat(.62+.38*smoothstep(.15,.55,t0.z))*mix(1.,.68+.32*smoothstep(.08,.55,hgt),near),wood=smoothstep(.3,.8,tree)*(1.-paved)*(1.-fcv)*(1.-live)*smoothstep(1500.,300.,dist);
 uvec2 no=uvec2(clamp(octe(n)*.5+.5,0.,1.)*4095.+.5);o=uvec4(pk9(col),no.x|(no.y<<12)|(uint(clamp(G.x/1.1,0.,1.)*255.+.5)<<24),pk4(vec4(ao,hgt,shd,rk)),pk4(vec4(sn,damp,wood,(floor(wet*127.+.5)+(pond>riv?128.:0.))/255.)));}`;
/* light on it: sun, sky, moon, lamps, and the shine of water */
export const LIT_FS = COMMON + LIGHT + LAMPS + MIRROR + PLACE + 'uniform sampler2D uNoise;' + `out vec4 o;uniform highp usampler2D uLook;uniform sampler2DArray uT0;uniform sampler2DArray uT1;uniform sampler2D uNight;uniform sampler2DArray uLampT;uniform float uPeople;uniform float uNightK;
vec4 ng(vec2 u,vec2 a,vec2 b){return textureGrad(uNoise,u,a,b);}
/* the same without repeats: a slow noise picks one of eight places of the picture and goes over from one to the next, so that from high up no pattern comes back every few kilometres */
vec4 nq(vec2 u,vec2 a,vec2 b){float k=textureLod(uNoise,u/7.3+.13,5.).r*24.,i=floor(k),f=k-i;return mix(textureGrad(uNoise,u+sin(vec2(3.1,7.7)*i),a,b),textureGrad(uNoise,u+sin(vec2(3.1,7.7)*(i+1.)),a,b),smoothstep(.25,.75,f));}
${GROUND}
void main(){if(!place())discard;ivec2 ip=ivec2(gl_FragCoord.xy);uvec4 c1=texelFetch(uLook,ip,0);vec4 c0=vec4(un9(c1.x),float(c1.y>>24)/255.*1.1);vec3 col=c0.rgb,n=oct(vec2(c1.y&4095u,(c1.y>>12)&4095u)/4095.*2.-1.),geo=oct(textureLod(uT0,vT,0.).xy*2.-1.),pe=uCam+vP,up=normalize(pe);vec4 k1=un4(c1.z),k2=un4(c1.w);float aos=k1.x,hgt=k1.y,shd=k1.z,rk=k1.w,sn=k2.x,damp=k2.y,wood=k2.z,wet=floor(k2.w*255.+.5);bool still_=wet>127.;wet=(still_?wet-128.:wet)/127.;
 float dist=length(vP),px=dist*uPix,sinl=up.z,alt=length(pe)-6378137.*(1.-.00335281*sinl*sinl);vec3 V=-vP/dist;int ax=int(vI.z);gx=pl(Px,ax);gy=pl(Py,ax);vec2 q=pl(vO,ax),Q=pl(vB,ax);float fp=max(sqrt(length(gx)*length(gy)),1e-4),near=smoothstep(.15,.03,fp);
 float mu=dot(up,uSun),r=RE+max(alt,0.)*.001;vec3 L=sunLight(r,mu)*cloudShade(up,mu);float nl=dot(n,uSun),sh=nl>0.&&mu>-.05?shadow(vP,geo):0.;
 float ms=mix(1.,smoothstep(-.35,.45,(hgt-.42)*1.6+nl*.75),near*.62*(1.-wet)); // hollows of the material fall into shade when the sun is low
 float ao=aos*(.8+.2*dot(n,up));
 vec3 lit=L*max(nl,0.)*sh*ms*3.1*(1.-.85*shd)*facing(max(nl,0.),max(dot(n,V),.04),dot(V,uSun),min(c0.a*1.25,1.))+skyE(n,up,mu)*ao*3.1; // the sun, then sky and land from all sides
 if(wood>0.)lit+=(1.-sh)*wood*max(mu,0.)*L*vec3(.24,.30,.13)*(.55+.9*ng(Q/4096.,gx/4096.,gy/4096.).r*ng(q/512.,gx/512.,gy/512.).a)*(.7+.3*dot(n,up));
 float ml=max(dot(n,uMoon),0.)*uMoonLit*smoothstep(.02,-.1,mu);lit+=vec3(.006,.0075,.010)*ml;
 vec3 res=col*lit;
 if(sn>.3&&near>.01){float gl=step(.9965,hash1(floor(q*90.)+floor(V.xy*40.)));res+=L*gl*sh*sn*near*2.5;} // ice crystals
 if(wet>.01){float still=still_?.22:1.,wf=smoothstep(3.,.1,px);vec2 rp=((textureLod(uNoise,q/19.+uTime*.004,log2(max(px*26.,1.))).rg-.5)+(textureLod(uNoise,q.yx/7.-uTime*.007,log2(max(px*70.,1.))).ba-.5)*.6)*wf*still;vec3 wn=normalize(up+un(rp*.16,ax,up)),H=normalize(V+uSun);float F0=.02+.98*pow(1.-max(dot(V,wn),0.),5.);vec3 sky=mix(skyR(reflect(-V,wn),up,mu),skyAmbient(mu)*vec3(.16,.22,.12),wood);if(F0>.026){vec4 m_=mirror(vP,reflect(-V,wn),up,.02);sky=mix(sky,m_.rgb,m_.a);}res=mix(res,res*(1.-F0)+sky*F0*mix(1.,.55,cloudShade(up,mu)<.7?1.:0.)+L*pow(max(dot(wn,H),0.),mix(900.,140.,wf))*mix(2.,still_?2.2:6.,1.-wf)*sh,wet);}
 if(damp>.25&&wet<.9){float ro=mix(.85,.16,smoothstep(.25,.95,damp)),a2=ro*ro*ro*ro,nv=max(dot(n,V),.05),nh=max(dot(n,normalize(V+uSun)),0.),dd=nh*nh*(a2-1.)+1.,F=.02+.98*pow(1.-nv,5.)*(1.-ro)*(1.-ro)*.6;vec3 film=skyR(reflect(-V,n),up,mu)*.45*(1.-.92*wood);if(F>.03&&damp>.5){vec4 m_=mirror(vP,reflect(-V,normalize(mix(n,up,.5))),up,ro*.4);film=mix(film,m_.rgb,m_.a);}res+=(L*max(nl,0.)*sh*(1.-shd)*9.7*a2/(3.14*dd*dd)*.25/(nv*.8+.2)*F+film*F*(1.-ro)*smoothstep(.02,.2,nv))*(1.-wet)*(1.-rk*.3);} // a film of water shines
 // people at night: the ground shines nowhere by itself. Lamps and houses light its own colour, and from the air the bright spots under the lamps are seen as points until many of them share a pixel.
 // The same light at every distance: near it comes with the piece, on the largest pieces it is the mean of all towns under a point (nightmap.js). Only the camera opens wider the higher it stands (uNightK)
 float nt=smoothstep(.03,-.12,mu)*uPeople,wl=texelFetch(uPiece,ivec2(2,int(vT.z+.5)),0).w;
 if(nt>0.&&wl!=0.){vec3 E;float e;if(wl>.5){e=textureLod(uLampT,vT,0.).r;e*=e*${TOP.toFixed(1)};E=mix(vec3(1.,.55,.20),vec3(1.,.88,.70),wl-1.)*e;}else{E=textureLod(uNight,geoUV(up),max(0.,log2(max(px,vI.x)/9800.))).rgb*${FULL.toFixed(2)};e=E.r;}
  bool by_=false;if(uGlowOn>.5){vec2 s_;int i_=glowAt(vP,s_);if(i_==0){by_=true;res+=col*lampLight(vP,n)*nt*uNightK*(1.-wet);if(damp>.1||wet>.1)res+=lampShine(normalize(mix(n,up,max(damp,wet)*.7)),V,.02,mix(.5,.12,max(damp,wet)))*nt*max(damp,wet);}else if(i_>0)res+=col*SHOP*textureLod(uGlowT,s_,0.).g*.075*nt*(1.-wet);} // near the camera lamps throw shadows; shop fronts and headlights
  res+=nt*uNightK*(1.-wet)*E*((by_?vec3(0):col*.075)+mix(e*.08,.04,smoothstep(5.,40.,px))*smoothstep(1.5,5.,px));}
 o=vec4(res,1.);}`;
