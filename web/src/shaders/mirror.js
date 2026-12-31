// What a smooth surface shows is what stands around it. The picture before this one (mirror.js: its light before camera and air, and in the last number how far each point is) is followed along the mirrored
// line of sight, in steps that grow; where the line passes behind something that is seen, that is what the mirror shows. a: 0 where the line leaves the picture or meets nothing: there the sky is shown.
import { COMMON } from './common.js';
export const MIRROR = `
uniform highp sampler2D uMirC;uniform mat4 uMirVP;uniform vec3 uMirMove;uniform float uMirOn;
vec4 mirror(vec3 P,vec3 R,vec3 N,float rough){if(uMirOn<.5)return vec4(0);float dist=length(P),t=max(dist*.006,.03)*(.6+.8*ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588)),last=0.;vec3 o=P+uMirMove+N*max(dist*.002,.01);vec4 a=uMirVP*vec4(o,1.),b=uMirVP*vec4(R,0.);ivec2 S=textureSize(uMirC,0);
 for(int i=0;i<22;i++){vec4 h=a+b*t;if(h.w<.05)return vec4(0);vec2 u=h.xy/h.w*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec4(0);float d=h.w-texelFetch(uMirC,min(ivec2(u*vec2(S)),S-1),0).a;
  if(d>0.&&d<abs(b.w)*(t-last)*1.3+h.w*.012+.05){float x=last,y=t;for(int k=0;k<5;k++){float m=(x+y)*.5;h=a+b*m;u=h.xy/h.w*.5+.5;if(h.w>texelFetch(uMirC,min(ivec2(u*vec2(S)),S-1),0).a)y=m;else x=m;}
   vec2 e=smoothstep(vec2(0),vec2(.07),u)*smoothstep(vec2(1),vec2(.93),u);return vec4(min(textureLod(uMirC,u,min(log2(1.+rough*60.*min(y/dist,2.)),5.)).rgb,vec3(40.)),e.x*e.y);}
  last=t;t*=1.42;}
 return vec4(0);}
`;
/** half the width and more: the brightest of what lies together must not get lost, or lamps would flicker in the water */
export const MIRCOPY_FS = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uDepth;
void main(){vec2 s=vec2(textureSize(uDepth,0)),p=vUV*s-.5;ivec2 i=ivec2(floor(p)),m=ivec2(s)-1;float z=1e9;for(int k=0;k<4;k++)z=min(z,unlogz(texelFetch(uDepth,clamp(i+ivec2(k&1,k>>1),ivec2(0),m),0).r));vec3 c=min(textureLod(uColor,vUV,0.).rgb,vec3(60.));o=vec4(c.r>=0.&&c.g>=0.&&c.b>=0.?c:vec3(0),min(z,6e4));}`;
