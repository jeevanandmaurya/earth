// Where snow lies. Two things decide it: how much of the land around was white in this month, as measured, and how cold this very spot is. Cold alone is not enough: deserts and high plains
// that no wet wind reaches stay brown at -20 C. The same rule in both languages.
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** share: measured, 0..1 of the land within some 20 km; cold: 1 where it is cold enough for snow to stay, 0 where it melts; T: degrees here; shift: warmer (+) or colder (-) than today, for other ages */
export function snowHere(share, cold, T, shift = 0) { const s = shift < 0 ? Math.max(share, cold * smooth(-1, -6, shift)) : share, dust = .22 * smooth(-20, -34, T); return smooth(.30, .70, s + (cold - .5) * .3 + dust) * smooth(4.5, .5, T); }
/** uneven: -.5 .. .5, what wind and hollows do: it only moves the edge, so the share stays as measured */
export const SNOW = `float snowHere(float share,float cold,float T,float shift,float uneven){float s=shift<0.?max(share,cold*smoothstep(-1.,-6.,shift)):share;return smoothstep(.30,.70,s+(cold-.5)*.3+.22*smoothstep(-20.,-34.,T)+uneven)*smoothstep(4.5,.5,T);}
`;
