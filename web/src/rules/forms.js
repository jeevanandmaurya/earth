// One rule for everything that stands on the ground: what has been seen stays represented until it is truly out of view or hidden.
// A thing has a list of forms: its full shape, simpler shapes, a thin stand-in, a part of the colour of the ground. For all of them holds:
// 1. the ranges of two neighbouring forms overlap, and where one ends and the next begins is ONE number that both sides ask for here;
// 2. a form goes only when the next one is ready and has grown: first the new one comes, then the old one leaves;
// 3. a budget lowers forms. It never takes away what is large on the screen, and tall things count by their height;
// 4. a step once taken is held: it is left again only with room to spare, so nothing swings to and fro.
// Pure functions, no graphics: cells.js, homes.js, props.js, plants.js and far.js ask them, tools/flow/vanish.mjs checks them.
import { STEPS } from '../budget.js';
/** ms in which one form hands over to the next */
export const FADE = 400;
/** pixels: what is at least this large on the screen is never taken away by a budget, only drawn more simply */
export const LARGE = 3;
/** share of the budget a finer step may cost before it is taken again */
export const SPARE = .85;
/** pixels on the screen of something `size` metres wide or high (the larger of both) at d metres; pix: metres a pixel at one metre */
export const onScreen = (size, d, pix) => size / (Math.max(d, .5) * pix);
/** the part of its range that a near form keeps when the budget asks for things `rough` times as coarse. The next form begins by the same share sooner */
export const share = rough => 1 / Math.sqrt(rough);
/** metres at which a thing that has NO next form may be left out: where its range ends, or under a budget sooner, but never while it is large on the screen */
export const ends = (reach, size, rough, pix) => Math.min(reach, Math.max(reach * share(rough), size / (LARGE * pix)));
/** hand-over, age 0..1: [part of the new form that stands already, part of the old one that has gone]. The new one is complete before the first of the old ones goes */
export const hand = age => [Math.min(1, age * 2), Math.max(0, age * 2 - 1)];
/** is a piece still to be drawn: in use now, or left so short a time ago that what takes its place has not grown yet. n: keeps the time in n.last */
export const stays = (n, used, now) => { if (used) { n.last = now; return true; } return now - (n.last ?? -1e9) < FADE; };
/** The step of a budget (budget.js), held from picture to picture. Coarser at once, for the budget has to be kept; finer only when that costs less than SPARE of it.
 *  A new Steady, or one after reset(), gives what the view alone asks for, as fit() does */
export class Steady {
  constructor() { this.rough = 0; }
  reset() { this.rough = 0; }
  /** draw(rough) -> cost. Gives { rough, n } */
  fit(most, draw) {
    let i = this.rough ? STEPS.indexOf(this.rough) : 0, n = draw(STEPS[i]);
    if (n > most) while (n > most && i < STEPS.length - 1) { const want = STEPS[i] * Math.min(4, Math.sqrt(n / most)); do i++; while (i < STEPS.length - 1 && STEPS[i] < want); n = draw(STEPS[i]); }
    else while (i > 0) { const m = draw(STEPS[i - 1]); if (m > most * SPARE) break; i--; n = m; }
    this.rough = STEPS[i]; return { rough: STEPS[i], n };
  }
}
