// Light of lamps, shop fronts and headlights on whatever stands near them. The map they are looked up in is drawn by glow.js.
import { TOP } from '../lamps.js';
/** the lamps of a piece of ground, straight from above. Goes with SHAPE_VS */
export const GLOW_FS = `in vec3 vP;in vec3 vT;in float vW;out vec4 o;uniform sampler2DArray uLampT;uniform highp sampler2D uPiece;uniform vec3 uUp;uniform float uLift;
void main(){float k=texelFetch(uPiece,ivec2(2,int(vT.z+.5)),0).w,e=k>.5?texture(uLampT,vT).r:0.;o=vec4(e*e*${TOP.toFixed(1)},0.,max(k-1.,0.),dot(vP,uUp)-uLift);}`;
/** and what shines besides: a shop front lights a half circle of pavement, headlights a long patch of road. iS: place, bearing, kind (below 1: a shop, how wide in tens of metres; 1: a vehicle) */
export const SHINE_VS = `layout(location=0)in vec2 aQ;layout(location=1)in vec4 iS;uniform float uHalf;out vec2 vQ;flat out float vK;
void main(){vK=iS.w;vec2 a=vK<.95?vec2(-1.-iS.w,-1.)*9.:vec2(1.,-10.),b=vK<.95?-a:vec2(46.,10.),q=mix(a,b,aQ);vQ=q;float c=cos(iS.z),s=sin(iS.z);gl_Position=vec4((iS.xy+vec2(q.x*c-q.y*s,q.x*s+q.y*c))/uHalf,0.,1.);}`;
export const SHINE_FS = `in vec2 vQ;flat in float vK;out vec4 o;
void main(){float e;if(vK<.95){float x=max(abs(vQ.x)-vK*4.,0.),r2=x*x+vQ.y*vQ.y+5.;e=2.1/r2*max(0.,1.-r2/86.);}else{float w=.9+.17*vQ.x,y=vQ.y/w;e=1.15*exp(-y*y*1.4)*vQ.x/(vQ.x+3.)/(1.+vQ.x*vQ.x/110.)*(1.-smoothstep(34.,46.,vQ.x));}o=vec4(0.,e,0.,0.);}`;
/** which lamp stands nearest: its head as east, north and height from the middle of the square. The nearest wins by depth. iS: head, metres (glow.js) */
export const HEAD_VS = `layout(location=0)in vec2 aQ;layout(location=1)in vec4 iS;uniform float uHalf;out vec2 vQ;flat out vec4 vH;void main(){vQ=(aQ*2.-1.)*34.;vH=iS;gl_Position=vec4((iS.xy+vQ)/uHalf,0.,1.);}`;
export const HEAD_FS = `in vec2 vQ;flat in vec4 vH;out vec4 o;void main(){float r=length(vQ);if(r>34.)discard;gl_FragDepth=r/34.;o=vH;}`;
/** The shadows of a lamp, worked out once. The lamp hangs H up; a thing of height h that stands r away shades at every distance R behind it all that is lower than H - R (H - h) / r. So one number for each direction and
 *  distance says it all: the least (H - h) / r of what stands nearer. 512 directions, 128 distances (finer near the lamp) for each lamp; what is low and what is high apart. iS: place in the picture + height of the lamp / 32, head of the lamp from the middle of the picture of heights */
const CELLS = '#define DIRS 512\n#define RINGS 128\n#define FAR 24.\n';
export const POLAR_VS = `layout(location=0)in vec2 aQ;layout(location=1)in vec4 iS;flat out vec4 vS;void main(){vS=iS;float k=floor(iS.x);gl_Position=vec4((vec2(mod(k,4.),floor(k/4.))+aQ)/vec2(4.,16.)*2.-1.,0.,1.);}`;
export const POLAR_FS = CELLS + `flat in vec4 vS;out vec4 o;uniform highp sampler2D uTall;uniform float uHalf;
void main(){ivec2 c=ivec2(gl_FragCoord.xy)&ivec2(DIRS-1,RINGS-1);float r0=float(c.y)/float(RINGS),r1=float(c.y+1)/float(RINGS);r0*=r0*FAR;r1*=r1*FAR;float low=60.,high=60.,here=60.,n=float(textureSize(uTall,0).x);
 for(int j=0;j<3;j++){float a=(float(c.x)+(float(j)+.5)/3.)/float(DIRS)*6.2831853;vec2 d=vec2(cos(a),sin(a));for(int i=0;i<5;i++){float r=mix(r0,r1,(float(i)+.5)/5.);vec2 u=((vS.yz+d*r)/uHalf*.5+.5)*n;if(min(u.x,u.y)<0.||max(u.x,u.y)>=n)continue;float h=(1.-2.*texelFetch(uTall,ivec2(u),0).r)*900.,k=(vS.w-h)/r;if(r<1.2&&h>vS.w-1.4)continue; /* its own arm */ here=min(here,vS.w-h);if(h<vS.w-fract(vS.x)*32.+2.6)low=min(low,k);else high=min(high,k);}}
 o=vec4(low,high,here,1.);} // here: how far below the lamp the highest thing at this very spot ends`;
/** the least of all nearer distances: each pass looks twice as far as the one before */
export const NEAREST_FS = CELLS + `out vec4 o;uniform highp sampler2D uFrom;uniform int uStep;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 v=texelFetch(uFrom,p,0);float b=v.b;if((p.y&(RINGS-1))>=uStep)v=min(v,texelFetch(uFrom,p-ivec2(0,uStep),0));o=vec4(v.rg,b,1.);}`;
/** vec3 lampLight(P, n): light falling on a surface at P that looks along n; times the colour of the surface it is what the eye sees. On level ground right under a lamp .075, as in terrain.js.
 *  Near the camera the nearest lamp shines from where its head hangs, and what stands between throws a shadow; the rest of the light comes from all sides. Together they are the light the map holds.
 *  Afterwards gLamp is the way to that lamp and the light it sends here: lampShine() makes its glint on paint, glass and wet ground of it. nightEnv(): what a mirror shows of lit streets and walls outside the picture */
export const LAMPS = `
uniform sampler2D uGlowT;uniform vec4 uGlowA[3];uniform vec3 uGlowE;uniform vec3 uGlowN;uniform vec3 uGlowU;uniform float uGlowOn;uniform highp sampler2D uShadeT;uniform float uShadeOn; // the shadows of the lamps near the camera, see POLAR_FS
vec4 gLamp=vec4(0,0,1,0);vec3 gLampC=vec3(0);
const vec3 SHOP=vec3(1.,.86,.66);vec3 lampTone(float k){return mix(vec3(1.,.55,.20),vec3(1.,.88,.70),k);}
vec2 glowUV(vec2 q,int i){return vec2(q.x/uGlowA[i].z*.5+.5,(q.y/uGlowA[i].z*.5+.5+float(i))*.25);}
int glowAt(vec3 P,out vec2 s){vec2 q=vec2(dot(P,uGlowE),dot(P,uGlowN));for(int i=0;i<3;i++){vec2 u=q+uGlowA[i].xy;if(max(abs(u.x),abs(u.y))<.97*uGlowA[i].z){s=glowUV(u,i);return i;}}return -1;}
float lampShade(vec3 d,vec3 n,float k){if(uShadeOn<.5||k<0.)return 1.;d-=n*.12;float r=length(d.xy);if(r<.2)return 1.;float a=atan(-d.y,-d.x)/6.2831853*512.+511.5,f=fract(a),s=(d.z-.08)/r;ivec2 o=ivec2(mod(k,4.),floor(k/4.))*ivec2(512,128),A=ivec2(int(a)&511,(int(a)+1)&511); // two directions beside the point, and only what stands nearer to the lamp; high things a metre nearer, so that a wall is not shaded by its own eaves
 float w=smoothstep(.5,.9,n.z),x=max(sqrt(clamp((r-.1+.1*w)/24.,0.,.999))*128.-2.,0.),g=fract(x),y=(r-mix(1.1,.35,w))/24.;int l=int(x),h=int(sqrt(clamp(y,0.,.999))*128.);
 vec4 a0=texelFetch(uShadeT,o+ivec2(A.x,l),0),a1=texelFetch(uShadeT,o+ivec2(A.y,l),0),b0=texelFetch(uShadeT,o+ivec2(A.x,l+1),0),b1=texelFetch(uShadeT,o+ivec2(A.y,l+1),0);
 vec4 m=clamp((vec4(a0.r,a1.r,b0.r,b1.r)-s)*r*6.+1.,0.,1.);if(w>0.)m=min(m,mix(vec4(1),clamp((vec4(a0.b,a1.b,b0.b,b1.b)-d.z+.08)*6.+1.,0.,1.),w)); /* under something solid it is dark */
 vec2 t=clamp((vec2(texelFetch(uShadeT,o+ivec2(A.x,h),0).g,texelFetch(uShadeT,o+ivec2(A.y,h),0).g)-s)*r*6.+1.,0.,1.);
 m.xy=min(mix(m.xy,m.zw,g),t);return mix(m.x,m.y,f);}
vec3 lampLight(vec3 P,vec3 n){gLamp.w=0.;if(uGlowOn<.5)return vec3(0);vec2 s;int i=glowAt(P,s);if(i<0)return vec3(0);vec4 a=textureLod(uGlowT,s,0.);if(a.r+a.g<.0005)return vec3(0);
 float up=dot(n,uGlowU);up=up>-1.?min(up,1.):-1.; /* a corner without a direction gives no number, and one such pixel would spread through all pictures after it */
 vec3 p=vec3(dot(P,uGlowE)+uGlowA[i].x,dot(P,uGlowN)+uGlowA[i].y,dot(P,uGlowU)+uGlowA[i].w),T=lampTone(a.b);float h=max(p.z-a.a,0.),rest=a.r,one=0.;
 if(i==0){vec4 l=texelFetch(uGlowT,ivec2(s.x*512.,s.y*2048.+1536.),0);if(l.a>.5){vec3 d=l.xyz-p;float H=max(l.z-a.a,2.),r2=dot(d.xy,d.xy),E0=textureLod(uGlowT,glowUV(l.xy,0),0.).r,k=r2+H*H,on=min(E0*H*H*H/(k*sqrt(k)),a.r);rest=a.r-on;
   if(d.z>.05&&E0>.03){float l2=max(dot(d,d),.6),D=sqrt(l2);float sh=1.;
#ifndef NOSHADE
    sh=lampShade(d,vec3(dot(n,uGlowE),dot(n,uGlowN),up),l.a-2.);
#endif
    float E=E0*H*H/l2*smoothstep(0.,.22,d.z/D)*sh,nd=(dot(n,uGlowE)*d.x+dot(n,uGlowN)*d.y+up*d.z)/D;one=nd>0.?E*nd:0.;gLamp=vec4((uGlowE*d.x+uGlowN*d.y+uGlowU*d.z)/D,E*.075);gLampC=T;}}}
 float all_=(.5+.5*up)*exp(-h/9.),back=(.55-.45*up)*.16*exp(-h/16.); /* other lamps from all sides; and what the lit ground throws back */
 return (T*(one+rest*all_+a.r*back)+SHOP*a.g*(all_+(1.-abs(up))*.5*exp(-h/3.)+back))*.075;}
vec3 lampShine(vec3 n,vec3 V,float F0,float rough){if(gLamp.w<=0.)return vec3(0);vec3 H=normalize(V+gLamp.xyz);float nl=dot(n,gLamp.xyz),nh=max(dot(n,H),0.),A=max(rough*rough,.0022),q=nh*nh*(A-1.)+1.,F=F0+(1.-F0)*pow(1.-max(dot(V,H),0.),5.);return nl>0.?gLampC*min(gLamp.w*nl*A/(3.14159*q*q)*.25/max(nl*max(dot(n,V),.1),.06)*F,6.):vec3(0);}
vec3 nightEnv(vec3 P,vec3 R){if(uGlowOn<.5)return vec3(0);vec2 s;int i=glowAt(P,s);if(i<0)return vec3(0);float h=max(dot(P,uGlowU)+uGlowA[i].w-textureLod(uGlowT,s,0.).a,.1),el=dot(R,uGlowU),t=el<0.?min(h/max(-el,.01),60.):22.;if(glowAt(P+(R-uGlowU*el)*t,s)<0)return vec3(0);vec4 a=textureLod(uGlowT,s,0.);return lampTone(a.b)*(a.r+a.g)*.075*(el<0.?.16:.22*smoothstep(.55,.12,el));} /* below: lit ground; above: walls some 20 m away, lit from the street */
`;
