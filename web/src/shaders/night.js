// Lit windows of towers: one rule for the near walls (buildings.js) and the thin boxes (far.js), so that a tower keeps its light when it changes shape. Hours: data/objects/towers.yaml.
import { DEG } from '../math.js';
/** hour of the sun, 0..24, at a place; n and sun: directions from the middle of the Earth */
export const sunHour = (n, sun) => (12 - Math.atan2(n[0] * sun[1] - n[1] * sun[0], n[0] * sun[0] + n[1] * sun[1]) * DEG / 15 + 48) % 24;
/** share of the windows that is lit: [offices and hotels, flats] */
export function litShare(towers, h) { const at = k => { const H = towers?.[k]?.hours; if (!H) return .2; const i = Math.floor(h) % 24, f = h - Math.floor(h); return H[i] * (1 - f) + H[(i + 1) % 24] * f; }; return [at('office'), at('flats')]; }
/** towerLight(r, px, id): r: rooms of 3 m along the wall and storeys above the ground, px: metres a pixel, id: 7 bits, the last one: offices. The light of a window there, or, from far away, of the few windows in a pixel */
export const NIGHT = `
uniform vec2 uLit;
vec3 roomLight(vec2 r,float s,float k,float work){float a=hash1(r+k*1.7),b=hash1(r.yx*1.31+k*3.1);
 float on=work>.5?max(max(step(hash1(vec2(r.y,k*2.3)),s*.5),step(hash1(vec2(floor(r.x/6.)+31.,r.y*1.3+k)),s*.35)),step(a,s*.2)):step(a,s); // offices: whole floors, parts of floors, single rooms
 vec3 c=work>.5?mix(vec3(.92,.90,.78),vec3(1.,.72,.42),step(.55,b)):b<.68?vec3(1.,.68,.36):b<.9?vec3(.95,.90,.80):vec3(.55,.68,.95);return c*on*(.3+1.*hash1(r*1.7+k));}
vec3 towerLight(vec2 r,float px,float id){float work=mod(id,2.),k=floor(id*.5)+1.,t=hash1(vec2(k,5.7)),s=(work>.5?uLit.x:uLit.y)*(t<.22?.12:.45+1.25*fract(t*7.3)); // dark towers among the others
 float l=max(0.,log2(max(px,.01)/2.4)),l0=floor(l);vec2 r0=floor(r/exp2(l0)),r1=floor(r/exp2(l0+1.));
 return mix(roomLight(r0,s,k,work),roomLight(r1,s,k,work),fract(l))/(1.+.35*l);}
`;
