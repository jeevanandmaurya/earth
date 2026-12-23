// Composition, bloom, tone mapping. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { AIR, SKYFN } from './air.js';
export const COMPOSE_FS = COMMON + AIR + SKYFN + `
in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uDepth;uniform sampler2D uCloud;uniform sampler2D uCloudT;uniform mat4 uInv;uniform vec3 uCK;uniform vec3 uViewZ;uniform int uSkyN;uniform sampler2D uStars;uniform float uExpo;uniform float uCloudOn;uniform vec2 uRes;uniform mat4 uSid;
void main(){vec4 v=uInv*vec4(vUV*2.-1.,-1.,1.);vec3 d=normalize(v.xyz);float z=unlogz(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r);bool sky=z>5e8;float tg=sky?1e9:z*.001/max(.05,dot(d,uViewZ));
 vec3 c=sky?vec3(0):texelFetch(uColor,ivec2(gl_FragCoord.xy),0).rgb;vec4 cl=vec4(0,0,0,1);float tc=1e9;if(uCloudOn>.5){vec2 px=1./vec2(textureSize(uCloud,0));cl=vec4(0);for(int i=0;i<4;i++)for(int j=0;j<4;j++)cl+=texture(uCloud,vUV+px*(vec2(i,j)-1.5))*(i==0||i==3?.125:.375)*(j==0||j==3?.125:.375);tc=texture(uCloudT,vUV).r;if(tc>6e4)tc=1e9;}
 vec2 g=ray2(uCK,d,RE-.2);bool hitG=g.x>0.&&g.x<1e8;if(hitG&&!sky&&length(uCK)>RE+90.)tg=g.x;
 if(sky&&!hitG){float cs=dot(d,uSun);float disc=smoothstep(.999982,.9999895,cs);vec3 s3=(uSid*vec4(d,0.)).xyz;vec3 st=texture(uStars,geoUV(s3)).rgb;c+=st*st*.055;c+=disc*vec3(120.);
  float cm=dot(d,uMoon);if(cm>.99998){float x=acos(min(cm,1.))/.00452;if(x<1.){vec3 n=normalize(-uMoon*sqrt(1.-x*x)+(d-uMoon*cm)/.00452);float l=max(dot(n,uSun),0.);c=vec3(.55,.54,.51)*(l*1.1+.004)*(.75+.25*hash1(floor(n.xy*9.)));}}}
 vec2 a=ray2(uCK,d,RT);vec3 T=vec3(1),S=vec3(0);if(a.y>0.){float t0=max(a.x,0.),t1=min(a.y,tg);if(hitG&&sky)t1=min(t1,g.x);if(t1>t0){S=scatter(uCK,d,t0,t1,uSkyN,tc,cl.a,T);if(!sky)S*=mix(.42,.9,smoothstep(300.,3000.,length(uCK)-RE));}}
 vec3 Tc=vec3(1);if(tc<1e8&&cl.a<.999){float e=0.;float t0=max(a.x,0.);vec3 p0=uCK+d*mix(t0,tc,.5);float h=max(0.,length(p0)-RE);Tc=exp(-extinct(airDensity(h))*(tc-t0)*.8);}
 c=c*T*cl.a+cl.rgb*Tc+S;
 float cg=max(dot(d,uSun),0.);float vis=sky?1.:smoothstep(200.,2000.,tg)*0.;c+=vis*(hitG?0.:1.)*T*cl.a*(pow(cg,2600.)*3.+pow(cg,320.)*.16);
 o=vec4(c*uExpo,1.);}`;
export const FINAL_FS = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform sampler2D uBloom;uniform vec2 uRes;
vec3 tone(vec3 x){x*=.92;mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);x=B*x;return pow(sat3(x),vec3(1./2.2));}
vec3 s(vec2 u){return tone(texture(uColor,u).rgb+texture(uBloom,u).rgb*.07);}
float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec2 p=1./uRes;vec3 M=s(vUV);float m=lu(M),a=lu(s(vUV+vec2(-p.x,-p.y))),b=lu(s(vUV+vec2(p.x,-p.y))),c=lu(s(vUV+vec2(-p.x,p.y))),d=lu(s(vUV+vec2(p.x,p.y)));float mn=min(m,min(min(a,b),min(c,d))),mx=max(m,max(max(a,b),max(c,d)));vec3 r=M;
 if(mx-mn>max(.03,mx*.09)){vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03125,.0078);g=clamp(g/(min(abs(g.x),abs(g.y))+k),-6.,6.)*p;vec3 A=.5*(s(vUV+g*(-.1667))+s(vUV+g*.1667)),B=A*.5+.25*(s(vUV-g*.5)+s(vUV+g*.5));float l=lu(B);r=l<mn||l>mx?A:B;}
 r+=(hash1(gl_FragCoord.xy)-.5)/255.;o=vec4(r,1.);}`;
export const BLOOM_FS = COMMON + `in vec2 vUV;out vec4 o;uniform sampler2D uColor;uniform vec2 uDir;uniform float uCut;void main(){vec3 s=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)*.07);vec3 c=min(texture(uColor,vUV+uDir*float(i)).rgb,vec3(30.));s+=max(c-uCut,0.)*k;w+=k;}o=vec4(s/w,1.);}`;
