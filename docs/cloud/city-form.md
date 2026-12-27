# City form: how built-up land is laid out

A few facts about a place (how dense, how rich, how old, how steep, how far from the centre, which building custom) give 34 numbers, and these numbers cut a piece of town into blocks, plots, houses and open ground. No rule names a city; a country code only picks the building custom of its region.

## What is there

| Part | File | What it does |
|---|---|---|
| Facts to form | `web/src/rules/cityform.js` | `cityForm(facts)`: block and street sizes, plot width and depth, share of touching walls, cover, floors, courts, estates, towers, open ground. `tradition(iso2)`: nine shares 0..1 for the custom of 34 regions |
| Block generator | `web/src/rules/block.js` | `layBlock(block, form, h)`: plots, houses (outline, floors, height, walls that touch, passage, inner court) and ground pieces (court, yard, garden, paving, parking). `blocks()` cuts a piece of town into blocks; `layTown()` uses the blocks that grown streets enclose |
| Data | `data/anthroposphere/urban_form.yaml` | the anchor numbers with source and confidence, and 60 real quarters to check against (the app does not load it) |
| Switch | `web/src/townplan.js`, `FORM` | off by default |

```js
const form = cityForm({ density: 26000, income: 55000, pop: 10.9e6, dist: 2500, radius: 24000, year: 1870, slope: 1, temp: 12, rain: 640, lat: 48.9, tradition: tradition('FR'), h });
const { houses, ground, plots } = layBlock([0, 0, 120, 0, 120, 70, 0, 70], form, h);   // metres, x east, y south
```

## Plans

Drawn from the rules alone (`node docs/cloud/city-form/draw.mjs`), 300 x 300 m, the two with tiny plots 200 x 200 m. Darker means more floors.

| | |
|---|---|
| ![Closed blocks of the 19th century](city-form/closed-19th-century.svg) | ![Very small plots with narrow gaps](city-form/small-plots-gaps.svg) |
| ![Houses in walled yards](city-form/compound-houses.svg) | ![Suburb made for the car](city-form/car-suburb.svg) |
| ![Estate of long blocks](city-form/panel-estate.svg) | ![Houses round inner courts](city-form/court-houses.svg) |
| ![Self-built on a steep slope](city-form/steep-self-built.svg) | ![Towers and slabs in a compound](city-form/tower-compound.svg) |

## How close it is

293 of 348 numbers of the 60 quarters lie in their real range widened by 20 % (84 %). **This shows fit, not proof:** the rules were tuned on these same quarters, 48 of the 60 are estimates from general knowledge, and most sources are cited from memory (`seen: false`). Sixteen of them (real range in brackets, `!` outside):

| quarter | cover | floor area ratio | floors | plot m2 | plot width m | touching walls | fit |
|---|---|---|---|---|---|---|---|
| paris-11e | 0.74 [0.55-0.72] | 4.16 [3-4.3] | 5.6 [5-7] | 442 [200-650] | 12.9 [10-20] | 0.85 [0.9-1] | 6/6 |
| barcelona-eixample | 0.70 [0.6-0.74] | 3.98 [3.8-5.5] | 5.7 [6-8] | 350 [300-900] | 10.9 [12-25] | 0.87 [0.92-1] | 6/6 |
| london-walthamstow | 0.45 [0.38-0.55] | 0.84 [0.75-1.15] | 1.9 [2-2.4] | 176 [90-170] | 5.2 [4.3-6] | 0.92 [0.88-1] | 6/6 |
| moscow-khrushchyovka | 0.26 [0.13-0.22] | 1.15 [0.6-1.05] | 4.4 [4.8-5.5] | - | - | 0.04 [0-0.25] | 4/4 |
| phoenix-suburb | 0.29 [0.25-0.4] | 0.31 [0.25-0.42] | 1.1 [1-1.35] | 641 [560-900] | 18.2 [16-25] | 0.00 [0-0.03] | 6/6 |
| chicago-bungalow | 0.26 [0.33-0.48] ! | 0.44 [0.4-0.7] | 1.7 [1.2-1.9] | 306 [290-440] | 8.6 [7.6-11.5] | 0.05 [0-0.05] | 5/6 |
| manhattan-midtown | 0.87 [0.75-0.97] | 9.67 [9-18] | 11 [12-32] | 962 [180-3500] | 22.7 [7.6-60] | 0.53 [0.7-1] ! | 5/6 |
| rio-rocinha | 0.70 [0.6-0.88] | 1.81 [1.7-3.2] | 2.6 [2.2-3.8] | 68 [25-100] | 6.2 [4-9] | 0.74 [0.6-0.95] | 6/6 |
| lagos-mushin | 0.67 [0.55-0.78] | 0.80 [0.95-1.9] | 1.2 [1.5-2.6] ! | 244 [330-680] ! | 11.5 [12-18.5] | 0.20 [0-0.25] | 4/6 |
| cairo-ard-el-lewa | 0.78 [0.85-1] | 4.30 [3.8-6.5] | 5.5 [4.3-7] | 61 [70-180] | 6.7 [7-12] | 0.91 [0.75-1] | 6/6 |
| fez-medina | 0.70 [0.7-0.9] | 1.37 [1.7-2.8] | 2.0 [2-3.2] | 85 [50-260] | 3.6 [6-16] ! | 0.95 [0.92-1] | 5/6 |
| mumbai-dharavi | 0.89 [0.72-0.95] | 2.73 [1.1-2.1] ! | 3.0 [1.4-2.3] ! | 42 [9-35] | 5.6 [2.4-5] | 0.92 [0.8-1] | 4/6 |
| tokyo-suginami | 0.53 [0.45-0.62] | 0.96 [0.9-1.5] | 1.8 [2-2.6] | 86 [60-170] | 7.2 [6-12] | 0.13 [0-0.12] | 6/6 |
| shanghai-lilong | 0.65 [0.55-0.8] | 2.74 [1.3-2.3] | 4.2 [2-3.2] ! | 546 [40-130] ! | 14.4 [3.5-6] ! | 0.72 [0.88-1] | 3/6 |
| chengdu-xiaoqu | 0.24 [0.15-0.3] | 4.72 [2-4.2] | 19 [11-28] | - | - | 0.13 [0-0.3] | 4/4 |
| hong-kong-mong-kok | 0.35 [0.72-1] ! | 2.80 [6-10.5] ! | 8.0 [7.5-18] | 167 [70-400] | 9.4 [4.5-16] | 0.78 [0.8-1] | 4/6 |

Weakest: Hong Kong kind (too open), lane row houses of Shanghai (too high, plots too wide), the densest slums (too high), Singapore kind of estate (6 floors for 10 to 17).

`node --test tests/rules.cityform.test.mjs` (after `npm ci`) also checks: same input, same town; no two houses share ground; no house outside its block or on a street; a way to every house; walls side by side are one wall or clearly apart (0.5 % of pairs may break this); houses and ground fill the block. With the switch off the town check sum stays 2663665303.

## What is missing

- **With the switch on, ground stays empty** where streets do not close into a block (loops and dead ends of suburbs) or a block is wider than 900 m. Phoenix covers 7 % of all ground by the rules against 17 % today, Tokyo 14 against 27. It is a prototype, not ready to be turned on.
- The app's streets stay as grown: the rule's own block sizes, street widths and dead ends (`blocks()`) only show in the plans.
- Land use is only a share on each house; no own layout for industry, port, campus or market. No age rings (the year must be given). Water, railway and motorway do not shape blocks. Slope changes numbers only, no terraces. No cut corners, arcades or setback tiers.
- A square of 600 x 600 m takes 20 to 170 ms, more than today's plan rows.
- `docs/features/cities.yaml`, the long list of sourced city rules, was not written: that research stopped at a usage limit.

## What the main session has to connect

1. A source of facts, `FORM.facts = (lat, lon) => ({ density, income, pop, dist, radius, year, slope, temp, rain, lat, iso })`. Population and distance to the centre come from `places.bin`, income and code from the countries; **the year a quarter was built is in no data yet** and needs a rule by distance.
2. `FORM.rules = { ...cityform, ...block }; FORM.on = true`. For offline use add `src/rules` to the folder lists in `tools/build-tree.mjs` and `tests/offline.test.mjs`.
3. `house.js` must use each house's `p`, `floors`, `height` and `hole` (until then it sees a rectangle inside the outline). `packHouses` in `plans.js` keeps only the old fields. `plots()` returns no ground pieces, so courts, gardens and parking are not yet painted.
