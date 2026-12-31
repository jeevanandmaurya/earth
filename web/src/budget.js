// A fixed budget for what a picture may cost, so that the speed hardly changes from place to place. Each class of things has its own share; when a view asks for
// more, that class is drawn more simply, from the far end first, never more slowly. The answer depends on the view alone: the same view is always drawn the same.
/** triangles a frame, in millions, by quality; far: thin things a frame (far.js), in thousands */
export const BUDGET = { lite: { houses: .3, trees: .3, things: .18, far: 40 }, low: { houses: .5, trees: .5, things: .3, far: 70 }, medium: { houses: 1.2, trees: 1.2, things: .8, far: 150 }, high: { houses: 2.5, trees: 2.5, things: 2, far: 260 }, ultra: { houses: 3.75, trees: 3.75, things: 3, far: 390 } };
/** what a user may allow: 1 as the quality says, .5 half, 2 twice */
export const allow = (quality, k = 1) => Object.fromEntries(Object.entries(BUDGET[quality]).map(([c, v]) => [c, v * k * (c === 'far' ? 1e3 : 1e6)]));
/** draw(rough) -> triangles when everything may be `rough` times as coarse (1: as fine as it can be seen). Gives the first of a few fixed steps that fits; so it does not swing between two */
export function fit(most, draw) { let rough = 1, n = draw(1); for (let i = 0; n > most && i < STEPS.length; i++) { const next = STEPS.find(s => s > rough && s >= rough * Math.min(4, Math.sqrt(n / most))) || STEPS[STEPS.length - 1]; if (next === rough) break; n = draw(rough = next); } return { rough, n }; }
/** What is left of the time that one picture may take on the processor for bringing in new things: ground, houses, shapes, plants. All of them take from it, bit by bit; what does not fit waits for the next picture */
export const spare = { room: Infinity, used: 0, keep: 0 /* ms that the ground leaves for the things on it */, t: 0, start(ms, keep = 0) { this.room = ms; this.used = 0; this.keep = keep; }, open() { this.t = performance.now(); }, shut() { this.used += performance.now() - this.t; }, left() { return this.room - this.used - (performance.now() - this.t); } };
/** How sharp the picture may be drawn. Goes by how regularly pictures come, not by the time the graphics card needs for one: a card with little to do slows itself down, and then takes long for little.
 *  Coarser as soon as they come late because of the card, but only if that helps: else it was something else, and the step is taken back. Sharper again after a while in time; after a try that failed it waits twice as long for the next */
export class Sharpness {
  constructor(least) { this.steps = [1, .92, .84, .76, .68, .6, .55, .5].filter(k => k >= least); this.k = 1; this.n = this.gap = 0; this.till = this.rose = this.vain = -1e9; this.wait = 1500; this.rest = 8000; this.from = null; /* sharpness and gap before the last step down */ this.calm = -1e9; }
  /** the eye has jumped to another place: the pictures now come late because everything is new, not because they are too sharp. And each step makes some fifteen new pictures to draw into, which is a stall of its own */
  jumped(now) { this.calm = now + 1500; this.n = this.gap = 0; this.from = null; }
  /** gap: ms since the last picture. goal: ms there should be at most. card: ms the graphics card took for one of the last, cpu: ms the processor took */
  step(gap, goal, card, cpu, now) {
    if (gap > 250 || now < this.calm) return this.k; const { steps, k } = this, at = steps.indexOf(k); this.n++; this.gap += (Math.min(gap, goal * 1.7) /* a single long one says nothing */ - this.gap) * Math.max(.06, 1 / this.n); if (this.n < 12) return k; const over = this.gap / goal;
    if (this.from && this.n > 24) { const [was, g] = this.from; this.from = null; if (this.gap > g * .92 && over > 1.12) { this.vain = now + this.rest; this.rest = Math.min(6e4, this.rest * 2); return this.set(was); } this.rest = 8000; }
    if (over > 1.12 && card > cpu * 1.1 && now > this.vain && at < steps.length - 1) { this.from ||= [k, this.gap]; this.wait = now - this.rose < 5000 ? Math.min(6e4, this.wait * 2) : 1500; this.till = now + this.wait; return this.set(steps[Math.min(steps.length - 1, at + (over > 1.5 ? 2 : 1))]); }
    if (over < .97 && at > 0 && now > this.till && this.n > 30) { this.rose = now; let up = at - 1; while (up > 0 && goal > 20 /* at rest */ && card > 0 && card * (steps[up - 1] / k) ** 2 < goal * .7) up--; /* with much room to spare not step by step: each one is a small stall */ return this.set(steps[up]); } return k;
  }
  /** the picture has its new size now: what was measured before does not count */
  fresh() { this.n = this.gap = 0; }
  set(k) { if (k !== this.k) { this.k = k; this.n = this.gap = 0; } return k; }
}
export const STEPS = [1, 1.25, 1.6, 2, 2.5, 3.2, 4, 5, 6.4, 8];
