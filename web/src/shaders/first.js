// The ground in a few lines, for the first seconds of the first start, while the graphics driver still works on the full shader (terrain.js).
// Same map, same light, same names of uniforms; what only shows from close up is left out.
import { COMMON } from './common.js';
import { LIGHT } from './air.js'; import { FULL } from '../nightmap.js';
export const FIRST_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vO;in vec3 vB;in vec3 vT;in float vW;in vec3 vF;flat in vec4 vI;flat in vec4 vA;in vec4 vS;out vec4 o;
uniform sampler2DArray uT0;uniform sampler2DArray uT1;uniform sampler2DArray uT2;uniform sampler2D uSeaA;uniform sampler2D uSeaB;uniform sampler2D uJuly;uniform float uSeaMix;uniform sampler2D uNight;uniform float uPeople;uniform float uNightK;
vec3 oct(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
void main(){vec4 t0=texture(uT0,vT),t1=texture(uT1,vec3(((vT.xy*129.-.5)*2.+.5)/257.,vT.z));vec3 up=normalize(uCam+vP),n=oct(t0.xy*2.-1.);float dist=length(vP);vec2 g=geoUV(up);float lod=max(0.,log2(max(dist*uPix,vI.x)/22200.));
 vec3 col=mix(textureLod(uSeaA,g,lod).rgb,textureLod(uSeaB,g,lod).rgb,uSeaMix);if(t1.a>.2){vec3 J=textureLod(uJuly,g,lod).rgb;col=lin(t1.rgb)*min((col+.004)/(J+.004),vec3(1))+max(col-J,vec3(0));}col=pow(col,vec3(.93))*mix(1.45,1.2,smoothstep(3e5,3e6,dist));
 float mu=dot(up,uSun),nt=smoothstep(.03,-.12,mu);vec3 L=sunLight(RE,mu)*cloudShade(up,mu),res=col*(L*max(dot(n,uSun),0.)*3.1+skyE(n,up,mu)*3.1+vec3(.006,.0075,.010)*max(dot(n,uMoon),0.)*uMoonLit*smoothstep(.02,-.1,mu));
 if(nt>0.)res+=textureLod(uNight,g,lod+1.18).rgb*${FULL.toFixed(2)}*.05*nt*uPeople*uNightK;o=vec4(res,1.);}`;
