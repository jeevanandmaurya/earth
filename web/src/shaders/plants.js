// Plants, near meshes and distant pictures. Units: metres relative to the camera; air and clouds in km from Earth's centre.
import { COMMON } from './common.js';
import { LIGHT } from './air.js';
export const PLANT_VS = COMMON + `
layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNor;layout(location=2)in vec3 aUV;layout(location=3)in vec4 iP;layout(location=4)in vec4 iR; // pos+scale, yaw, tint, material rnd, fade
uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform float uWindK;uniform vec3 uBase;
out vec3 vP;out vec3 vN;out vec3 vUV;flat out vec4 vR;out float vH;
void main(){float c=cos(iR.x),s=sin(iR.x);vec3 p=vec3(aPos.x*c-aPos.y*s,aPos.x*s+aPos.y*c,aPos.z)*iP.w;vec3 n=vec3(aNor.x*c-aNor.y*s,aNor.x*s+aNor.y*c,aNor.z);
 float sw=(sin(uTime*1.3+iP.x*.13+iP.y*.17)+.5*sin(uTime*3.1+iP.y*.4+p.z))*uWindK*(aUV.z>.5?1.:.25)*aPos.z*aPos.z*iP.w*.018;p.x+=sw;p.y+=sw*.5;
 vec3 r=uBase+iP.xyz+uEast*p.x+uNorth*p.y+uUp*p.z;vP=r;vN=normalize(uEast*n.x+uNorth*n.y+uUp*n.z);vUV=aUV;vR=iR;vH=aPos.z;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const PLANT_FS = COMMON + LIGHT + `
in vec3 vP;in vec3 vN;in vec3 vUV;flat in vec4 vR;in float vH;out vec4 o;uniform sampler2D uLeaf;uniform sampler2D uBark;uniform vec3 uLeafC;uniform vec3 uBarkC;uniform float uBare;uniform float uDepthOnly;uniform vec3 uUp;uniform float uSnowT;uniform float uBake;uniform vec2 uRange;uniform vec3 uDryC;
void main(){vec3 n=normalize(vN);bool leaf=vUV.z>.5;vec3 c;float dist=length(vP);
 if(uBake<.5){float k=hash1(gl_FragCoord.xy+vR.z*97.);if(smoothstep(uRange.x,uRange.y,dist)>k||(leaf&&smoothstep(6.,2.5,dist)>k&&uRange.y>40.))discard;}
 if(leaf){vec4 t=texture(uLeaf,vUV.xy);if(t.a<.45||fract(vUV.z*7.13+vR.z)<uBare)discard;c=mix(uLeafC,uDryC,vR.w)*lin(t.rgb)*7.6*(.75+.5*vR.y);}
 else{vec4 t=texture(uBark,vUV.xy);c=uBarkC*lin(t.rgb)*4.6;n=normalize(n+(t.a-.5)*.7*vec3(1,-1,1));}
 if(uDepthOnly>.5){o=vec4(1);return;}
 if(uBake>.5){o=vec4(pow(c,vec3(1./2.2)),1.);return;}
 if(!gl_FrontFacing)n=-n;float mu=dot(uUp,uSun);float sn=uSnowT*smoothstep(.1,.6,n.z*0.+dot(n,uUp))*.85;c=mix(c,vec3(.8,.84,.9),sn);
 vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,n);vec3 V=normalize(-vP);float nl=dot(n,uSun),wrap=leaf?sat(nl*.6+.4):max(nl,0.);
 float tr=leaf?pow(sat(dot(-V,uSun)),3.)*.9*sat(.6-nl*.4):0.;float ao=leaf?mix(.68,1.,sat(vH*1.1)):.85;
 o=vec4(c*(L*(wrap+0.)*3.1*mix(.55,1.,ao)+skyAmbient(mu)*3.1*1.7*ao*(.7+.3*dot(n,uUp)))+c*vec3(1.3,1.35,.6)*(tr*1.5+.12*wrap)*L+c*vec3(.006,.0075,.01)*uMoonLit*smoothstep(.02,-.1,mu),1.);}`;
export const IMP_VS = COMMON + `
layout(location=0)in vec2 aQ;layout(location=3)in vec4 iP;layout(location=4)in vec4 iR;uniform mat4 uVP;uniform float uLog;uniform vec3 uUp;uniform vec3 uEast;uniform vec3 uNorth;uniform vec3 uBase;uniform vec3 uFace;uniform float uShadowPass;
out vec2 vQ;out vec3 vP;flat out vec4 vR;flat out float vS;out vec3 vRt;
void main(){vec3 b=uBase+iP.xyz;vec3 to=uShadowPass>.5?uSun:normalize(-b);vec3 rt=normalize(cross(uUp,to));vec3 r=b+rt*aQ.x*iP.w*.62+uUp*(aQ.y*1.10-.04)*iP.w;
 float az=atan(dot(to,uNorth),dot(to,uEast))-iR.x;vS=floor(fract(az/(2.*PI))*8.);vQ=vec2(aQ.x*.5+.5,aQ.y);vP=r;vR=iR;vRt=rt;gl_Position=uVP*vec4(r,1.);if(uLog>.5)gl_Position=logz(gl_Position);}`;
export const IMP_FS = COMMON + LIGHT + `
in vec2 vQ;in vec3 vP;flat in vec4 vR;flat in float vS;in vec3 vRt;out vec4 o;uniform sampler2D uAtlas;uniform float uRow;uniform float uRows;uniform vec3 uUp;uniform float uDepthOnly;uniform float uSnowT;uniform vec4 uRange;uniform vec3 uTint;uniform float uBare;
void main(){float dist=length(vP);float k=hash1(gl_FragCoord.xy+vR.z*97.);if(uDepthOnly<.5&&(smoothstep(uRange.x,uRange.y,dist)<k||smoothstep(uRange.z,uRange.w,dist)>k))discard;
 vec2 u=vec2((vS+clamp(vQ.x,.01,.99))/8.,(uRow+clamp(vQ.y,.01,.99))/uRows);vec4 t=texture(uAtlas,u);if(t.a<.38)discard;bool lf=t.g>t.r*1.04;if(lf&&hash1(floor(vQ*vec2(40.,48.))+vR.z*51.)<uBare*.93)discard;if(uDepthOnly>.5){o=vec4(1);return;}
 vec3 c=lin(t.rgb/max(t.a,.3))*(.6+.4*vR.y);if(lf)c*=uTint;c=mix(c,vec3(.75,.8,.86),uSnowT*smoothstep(.3,.9,vQ.y)*.6);vec3 V=normalize(-vP);vec3 n=normalize(vRt*(vQ.x-.5)*1.7+uUp*(vQ.y*1.3-.35)+V*.7);
 float mu=dot(uUp,uSun);vec3 L=sunLight(RE+.05,mu)*cloudShade(uUp,mu)*shadow(vP,uUp);o=vec4(c*(L*sat(dot(n,uSun)*.6+.4)*3.1*mix(.6,1.,vQ.y)+skyAmbient(mu)*3.1*mix(.35,1.,vQ.y)),1.);}`;
