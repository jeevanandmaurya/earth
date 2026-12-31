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
/** vec3 lampLight(P, n): light falling on a surface at P that looks along n; times the colour of the surface it is what the eye sees. On level ground right under a lamp .075, as in terrain.js.
 *  The lamp is H metres up. How fast its light grows along the ground says how far away its foot is: for one lamp gradient / light = 3 r / (r² + H²) */
export const LAMPS = `
uniform sampler2D uGlowT;uniform vec4 uGlowA[3];uniform vec3 uGlowE;uniform vec3 uGlowN;uniform vec3 uGlowU;uniform float uGlowOn;uniform float uGlowH; // height of the lamps of this country
const vec3 SHOP=vec3(1.,.86,.66);vec3 lampTone(float k){return mix(vec3(1.,.55,.20),vec3(1.,.88,.70),k);}
int glowAt(vec3 P,out vec2 s){vec2 q=vec2(dot(P,uGlowE),dot(P,uGlowN));for(int i=0;i<3;i++){vec2 u=(q+uGlowA[i].xy)/uGlowA[i].z;if(max(abs(u.x),abs(u.y))<.97){s=vec2(u.x*.5+.5,(u.y*.5+.5+float(i))/3.);return i;}}return -1;}
vec3 lampLight(vec3 P,vec3 n){if(uGlowOn<.5)return vec3(0);vec2 s;int i=glowAt(P,s);if(i<0)return vec3(0);vec4 a=textureLod(uGlowT,s,0.),x=textureLod(uGlowT,s+vec2(1.5/512.,0.),0.),y=textureLod(uGlowT,s+vec2(0.,.5/512.),0.);float e=a.r+a.g,ex=x.r+x.g,ey=y.r+y.g,m=3.*uGlowA[i].z/512.;if(max(e,max(ex,ey))<.0005)return vec3(0);
 float H=uGlowH;float h=max(dot(P,uGlowU)+uGlowA[i].w-a.a,0.);vec2 g=vec2(ex-e,ey-e)/(m*max(e,.01));float gl=length(g),R=min(gl*H*H*.38,14.),near=1.-smoothstep(4.,16.,m);
 vec3 d=(uGlowE*g.x+uGlowN*g.y)*(R/max(gl,1e-4))+uGlowU*max(H-h,1.2);float l2=dot(d,d),nd=dot(n,d),one=(nd>0.?nd/sqrt(l2):0.) /* a corner without a direction gives no number, and one such pixel would spread through all pictures after it */ *min(pow(R*R+H*H,1.5)/(H*max(l2,8.)),1.6)*(1.-smoothstep(H-1.2,H+1.2,h)),up=dot(n,uGlowU);up=up>-1.?min(up,1.):-1.; /* the lamp itself, for what is below it */
 float all_=(.5+.5*up)*.7*exp(-h/H)+.13*exp(-h/34.); /* many lamps from all sides, and what the ground throws back */
 return (lampTone(a.b)*a.r+SHOP*a.g)*mix(all_,one*.8+all_*.32,near)*.075;}
`;
