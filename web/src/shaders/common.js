// Shared GLSL: units, hashing, logarithmic depth. Units: metres relative to the camera; air and clouds in km from Earth's centre.
export const COMMON = `
const float PI=3.14159265;const float RE=6371.0;const float FC=${(2 / Math.log2(1e9 + 1)).toFixed(9)};
uniform vec3 uCam;      // camera, metres, Earth-centred (float is enough for directions)
uniform vec3 uSun;uniform vec3 uMoon;uniform float uMoonLit;uniform float uTime;uniform float uPix;uniform float uFine;
float sat(float x){return clamp(x,0.,1.);} vec3 sat3(vec3 x){return clamp(x,0.,1.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float hash1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec2 skyUV(vec3 d){return vec2(atan(d.y,d.x)/(2.*PI)+.5,acos(clamp(d.z,-1.,1.))/PI);}
vec2 geoUV(vec3 d){return skyUV(normalize(vec3(d.xy,d.z*1.0067395)));} /* maps are drawn by the latitude of the level ground, not by the angle at the Earth's centre: 21 km apart at 45 degrees */
#ifdef EXACT
vec4 logz(vec4 p){p.z=.05;return p;}
float unlogz(float d){return d>0.?.05/d:1e9;} /* see deep() in gl.js */
vec4 overz(vec4 p){p.z=p.w>.3?.05*p.w/(p.w*.988-.10):.0764;return p;} /* what lies on the ground: pulled 10 cm and 1.2 % towards the eye; a corner behind the eye keeps the last value, or the piece at one's feet is cut off */
#else
vec4 logz(vec4 p){p.z=(log2(max(1e-6,1.+p.w))*FC-1.)*p.w;return p;}
float unlogz(float d){return exp2(d*2./FC)-1.;}
vec4 overz(vec4 p){p.z=(log2(max(1e-6,1.+p.w*.988-.10))*FC-1.)*p.w;return p;}
#endif
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
`;
export const FULL = `out vec2 vUV;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
