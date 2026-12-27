# City form: how built-up land is laid out

**In one sentence:** a few facts about a place (how dense, how rich, how old, how steep, how far from the centre, which building custom) give about thirty numbers, and these numbers cut a piece of town into streets, blocks, plots, houses and open ground. No city is named anywhere in the rules.

## What is defined

| Step | File | In | Out |
|---|---|---|---|
| Custom of a region | `web/src/rules/cityform.js`, `tradition(iso2)` | country code | nine shares 0..1: net plans, wall to wall, inner courts, state estates, plan and permit, car, dead ends, small plots, towers |
| Form of a quarter | the same file, `cityForm(facts)` | density, income, size of the town, distance to the centre, year, slope, climate, custom, hash of the place | block and street sizes, plot width and depth, share of touching walls, cover, floors, courts, slabs, towers, use, open ground |
| Streets and blocks | `web/src/rules/block.js`, `blocks(polygon, form, h)` | a piece of town | street lines with width and class, block polygons between them |
| One block | the same file, `layBlock(block, form, h)` | one block | plots, houses (outline, floors, height, use, walls that touch, gate, inner court), ground pieces |
| Numbers of a block | the same file, `measure(result, block)` | the laid out block | cover, floor area ratio, floors, touching walls, plot size |
| Facts and sources | `data/anthroposphere/urban_form.yaml`, `docs/features/cities.yaml` | | real ranges with source, year and confidence |

How the different quarters come about:

- **Walls that touch** come from land price (density, income, distance to the centre) and custom. Where they touch, a house goes from side boundary to side boundary, so there is no strip of grass between two houses.
- **Courts** come from deep plots: a house is only as deep as daylight reaches from two sides. What lies behind is a court with wings, or a yard.
- **Free standing blocks on common ground** come from the share of homes that the state or a large builder put up at once, and from the year.
- **Dead ends and lanes** come from custom, from the car (loops of the suburb) and from slope and lack of a plan (paths on a steep hillside).
- **Height** comes from the wanted floor area over the ground that may be covered, then from the lift (before about 1890 few houses pass six floors) and the law.

## How to call it

```js
import { cityForm, tradition } from './rules/cityform.js'; import { blocks, layBlock, measure } from './rules/block.js';
const form = cityForm({ density: 26000, income: 55000, pop: 10.9e6, dist: 2500, radius: 24000, year: 1870, slope: 1, temp: 12, rain: 640, lat: 48.9, tradition: tradition('FR'), h });
const { blocks: cut, streets } = blocks([0, 0, 500, 0, 500, 500, 0, 500], form, h);   // metres, x east, y south
for (const b of cut) { const r = layBlock(b, form, h2); /* r.plots, r.houses, r.ground */ }
```

The same facts and the same `h` always give the same town. Plans: `node docs/cloud/city-form/draw.mjs`. Test: `node --test tests/rules.cityform.test.mjs` (needs `npm install` once, for the YAML reader).

## Plans

Each shows 300 x 300 m, drawn from the rules without any touch by hand. Darker houses have more floors; green is garden, beige is yard or paving, grey is parking.

| | |
|---|---|
| ![Closed blocks of the 19th century](city-form/closed-19th-century.svg) | ![Very small plots with narrow gaps](city-form/small-plots-gaps.svg) |
| ![Houses in walled yards](city-form/compound-houses.svg) | ![Suburb made for the car](city-form/car-suburb.svg) |
| ![Estate of long blocks](city-form/panel-estate.svg) | ![Houses round inner courts](city-form/court-houses.svg) |
| ![Self-built on a steep slope](city-form/steep-self-built.svg) | ![Towers in a compound](city-form/tower-compound.svg) |

## How close it is to real numbers

Each value is pooled over the blocks of three pieces of town of 500 x 500 m. In brackets stands the real range; `!` marks a value outside the range widened by 20 %.

<!-- TABLE -->

## What the test checks

Same input, same town; no two houses share more than 0.05 m2; no house stands outside its block, so none stands on a street; every plot has at least 0.8 m of street, and every house behind another one has a gate, a wall in common with the front house or a free way of 0.6 m; neighbours share a wall or stand at least 0.4 m apart; houses and ground pieces add up to the block; the values above; the switch in `townplan.js` is off.

## What is missing

<!-- MISSING -->

## What the main session has to connect

<!-- CONNECT -->
