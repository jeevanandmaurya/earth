// A fixed budget for what a picture may cost, so that the speed hardly changes from place to place. Each class of things has its own share; when a view asks for
// more, that class is drawn more simply, from the far end first, never more slowly. The answer depends on the view alone: the same view is always drawn the same.
/** triangles a frame, in millions, by quality; far: thin things a frame (far.js), in thousands */
export const BUDGET = { lite: { houses: .3, trees: .3, things: .18, far: 40 }, low: { houses: .5, trees: .5, things: .3, far: 70 }, medium: { houses: 1.2, trees: 1.2, things: .8, far: 150 }, high: { houses: 2.5, trees: 2.5, things: 2, far: 260 } };
/** what a user may allow: 1 as the quality says, .5 half, 2 twice */
export const allow = (quality, k = 1) => Object.fromEntries(Object.entries(BUDGET[quality]).map(([c, v]) => [c, v * k * (c === 'far' ? 1e3 : 1e6)]));
/** draw(rough) -> triangles when everything may be `rough` times as coarse (1: as fine as it can be seen). Gives the first of a few fixed steps that fits; so it does not swing between two */
export function fit(most, draw) { let rough = 1, n = draw(1); for (let i = 0; n > most && i < STEPS.length; i++) { const next = STEPS.find(s => s > rough && s >= rough * Math.min(4, Math.sqrt(n / most))) || STEPS[STEPS.length - 1]; if (next === rough) break; n = draw(rough = next); } return { rough, n }; }
export const STEPS = [1, 1.25, 1.6, 2, 2.5, 3.2, 4, 5, 6.4, 8];
