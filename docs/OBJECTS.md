# One tree for every thing on Earth

A street in Lagos and one in Oslo are made of the same few kinds of things: houses, cars, trees, people, poles. What changes is which kinds there are, how many,
and how one differs from the next. So the app keeps

1. **one tree of kinds** with their facts (`data/objects/*.yaml`),
2. **a few shared shapes** for each kind (`web/src/things/*.js`), made once and held once,
3. and for each single thing **only its differences**: place, size, colour, which variant.

Nothing is stored for a single thing: a random number made from its place gives its differences, always the same ones.

## The tree

One root, `thing` (`data/objects/thing.yaml`), with five branches: `living`, `mover`, `built`, `outfit` (what streets, shores and buildings are fitted with), `stuff` (what walls and roofs are made of).
Below them one file a family. A kind `extends` a group, of its own file or another, and says only what sets it apart. Each thing is in the tree once: a school that `landmarks` builds is not listed again as a building type.

**Buildings.** Their kinds are the building types of `building_types.yaml`; the build hangs them under `building`. `web/src/society.js` says how many of which stand at a place: homes from people,
schools and clinics from who needs them, shops from who buys (on ground floors where houses are tall), offices and works (`fills`) from the share of workplaces that satellites see (`work` in world.bin). `mix().wide` and `.plot` make the plots of `city.js` larger where offices, halls or tall buildings stand.
Checked against buildings counted in OpenStreetMap at 14 places (`data/facts/building_counts.json`). `house.js` dresses them: workplaces and types with `own` wear the materials of
their type (`wall_stuff`, `roof_stuff` in fittings.yaml; `local` ones only where the country builds with them anyway), other homes those of the country. Small parts are `building_part` in fittings.yaml.

**Nothing outside the tree.** Every shape is named by a kind (`shape`, `parts.face`) or by `kinds` of its family file; `tests/tree.test.mjs` builds eleven real places and fails on anything else.

```yaml
vehicle: { group: true, what: Anything on wheels, far: { as: box, until_m: 2500 } }
two_wheeler: { extends: vehicle, group: true, what: Motorbikes and bicycles, share: { default: 6, IND: 55, 'NLD DNK': 9 } }
motorcycle:
  extends: two_wheeler
  what: Light motorcycle with one rider       # plain words
  size_m: [0.74, 1.98, 1.1]                   # width, length, height of a usual one
  share: { default: 7, VNM: 20 }              # how common among its brothers and sisters, by place
  where: { in: [asia, A], not: [JPN] }        # only here / never here (country, region of countries.yaml, biome, climate code or its first letters)
  vary: { paint: { '#1c1d20': 5, '#8a1f1f': 2 }, long: [0.95, 1.06] }   # the differences between two of a kind: choices with weights, or [least, most]
  parts: { wheel_m: 0.6 }                     # numbers the shape needs, the same for all of the kind
  amount: { per_100m: { default: 1.2, VNM: 9 } }  # how many
  hours: [24 numbers from 0 to 1]             # the part that is there at each hour of the sun
  shape: motorcycle                           # name in `shapes` of things/<family>.js
  far: { as: dot, until_m: 700 }              # what stands for it beyond its own reach
  priority: 3                                 # who stays longest when the budget is short (10: last to go)
  sure: measured | observed | estimated       # and `sources: [address or name]` for measured
```

Any value may be a **table by place**: an object with `default`. The nearest word wins: country code (`IND`), then the regions above it in `countries.yaml`
(`south_asia`, `asia`), then biome, then climate (`Cwa`, `Cw`, `C`), then `default`. Several words may share a line: `'NLD DNK': 9`.
Children inherit everything except `group what share where when sure sources note`.

**When to split.** Two things belong to one kind when the same shape with other numbers can show both. If it needs another shape, it is a kind of its own.
`tools/check-objects.mjs` (part of `npm run data`) stops the build when a file has more than 90 kinds, a group more than 14 children, a kind more than 14 ways to vary
or a choice more than 26 entries: then put a group in between. Only real facts: numbers from open sources or from `docs/features`, guesses marked `estimated`.

`web/src/objects.js` reads it: `place(lat, lon, climate, biome)`, `pick(group, place, h)` one kind, `differ(kind, place, h)` its differences, `value(table, place)`, `kind(id)`, `leaves(group)`.

## From near to far

| height on the screen | what is drawn | who |
|---|---|---|
| more than 40 pixels | its own shape with every part | props.js, plants.js, cells.js |
| 5 to 40 | its own shape, simpler (made from the same recipe with a tolerance) | the same |
| under 5 | the **thin** one: a box, gable, hip, crown, dome or line of the same size and colours | thin.js, far.js |
| under a pixel | thinned out evenly, the rest a little wider; in the end only the colour of the ground | far.js |

Nothing may simply disappear: where the near shape of a thing ends, its thin one has already grown.
A thin thing is 16 bytes. Workers write them for pieces of ground of level 10 (9.8 km wide) to 14 (610 m); all are drawn in one call.

```js
c.thin.put(SHAPE.gable, c.F.at(east, north), yaw, width, depth, height, roofColour, wallColour, { rank, from, lift, look, seed })
```
Colours are linear `[r, g, b]`. For crowns (`round cone umbrella`) the second colour is that of the ground there: it carries the season. `rank` 0 is kept longest,
1 goes first. `from`: `from(metres)` of thin.js when the near shape of this very thing is drawn on the same piece up to that distance (else leave it out).

What a piece of each level is seen from (1080 lines): 14 up to 5.6 km, 13 to 11, 12 to 22, 11 to 45, 10 to 90 km. At 10 km a pixel is 11 m. So write houses on 13,
rows of houses on 12, only what is taller than about 40 m on 11 and 100 m on 10. A few thousand records a piece at most.

## A family file

`web/src/things/<family>.js` may export (all optional; see things.js):

| export | when it runs | for |
|---|---|---|
| `far(c)` | worker, pieces of level 10 to 14 | thin versions |
| `claim(c)` | worker, before `far` and `piece` of all families | `c.hold(outline)`: ground that belongs to this family, such as greenhouses, port yards, power plants, petrol stations and famous buildings; no house stands there, near or far. Whatever `piece` keeps free of houses must be claimed for the far levels too, or houses stand there until one comes near |
| `piece(c)` | worker, level 14, before the houses | things that stand on the ground for kilometres around: `c.put(id, east, north, yaw, sx, sy, sz, colour)`; `c.hold(outline)` keeps houses off |
| `road(c)` | worker, level 15 and more, once a road | things along streets: `c.walk(step, (q, s, i) => ...)`, `c.side(q, metres)`, `c.mine(r, p, q)`, `c.props.put(id, c.at(...p), yaw, sx, sy, sz, colour)` |
| `shapes` | page | `{ name: (MADE, face, ...words) => mesh }`; a thing's id is a recipe: `name\|word\|word`. One mesh a recipe, drawn instanced: so put size and paint into the instance, not into the recipe |
| `reach` | page | `{ name: metres }` up to which the shape is drawn (times .8, 1.2, 1.6 by quality) |
| `hours` | page | `{ name: 24 numbers }` |
| `when` | page | `{ name: (recipe, month 0..12) => is it there now }`: things of one season, such as bales |
| `samples` | viewer | recipes to look at |
| `check(raw, need)` | build | rules of its own for its facts |

`c.mainRoads()` gives the real main roads around a piece; they are searched once, on every map tile the piece touches, and shared. Do not search the map yourself: that made cities load 5 seconds longer.

**Night.** Nothing shines by itself. Light on the ground comes only from lamps and windows (`web/src/lamps.js`); how many of them burn in a place is `web/assets/light.bin`, measured once from a satellite's picture of the night, which is not in the app (docs/LIGHT.md), and the built-up ground by `pipeline/light` (`built.mjs`, `rho.py`, `store.py`, run there in this order).

Everything must follow from place and seed alone: no clock, no `Math.random`, or neighbouring pieces will not fit and saved ground will be wrong.

## A fixed budget

`web/src/budget.js` holds what each class may cost, by quality; `earth.q.budget` in triangles (far: things). `fit(most, draw)` finds the finest of ten fixed steps that keeps it.
The step depends on the view alone, never on the measured speed: the same view is always drawn the same, and the speed stays even.

## Tests

`npm run data`, `node --test tests/objects.test.mjs tests/far.test.mjs`, then all. `node town_patterns/test.mjs` must keep its check sum: streets and plots may not move.

## Open country and airports

`wild.yaml` holds what stands far from houses: rocks, tors, sea stacks and arches, icebergs and floes, dead wood, termite mounds, cairns, ruins, lighthouses, huts, mills, beach things, oil platforms,
quarries, ski lifts, balloons, whales. `web/src/things/wild.js` has **one rule for all of them**: every kind has a lattice of its own over the whole Earth, and at each point it asks whether the ground
suits (`parts.needs`: height over the water, slope, height over the sea, trees, dryness, sand, crops, town, kind of rock, ice age; `shore`, `land`, `top`, `polar`, `boxes`). A new kind is a line in the yaml and a form in `FORMS`.

`airport.yaml` and `web/src/things/airport.js` give each town of more than 300,000 people an airport: the most level open place of forty tried around it, laid out by the distances every airport keeps.
Where it lies is a rule, not a map: real airports would need a list of places. An airport's layout is still mostly estimated.

**Where the amounts of `wild.yaml` come from.** Things people map are counted by country in the open map (`data/facts/wild_counts.json`), other numbers are published ones with their addresses (`wild_published.json`), sizes come from real outlines (`wild_sizes.json`).
`tools/wild-ground.mjs` runs the placing rule on random pieces of 78 countries and Dartmoor to learn how much ground suits each kind (`wild_ground.json`); `node tools/fit-wild.mjs write` divides the one by the other and writes `amount.per_km2`.
A country with very little suitable ground is held back to three times the middle value. Counts are what is mapped, so a country with few mappers gets too few. After a change of `needs`, run both tools again; a test compares the numbers.
`needs.rock` and `needs.iced` ask the rock map; `tone: { ground: 1 }` gives stones and mounds the satellite colour of the bare ground there. What is still a guess: `node tools/basis.mjs e`.

Rock and ice are surfaces of their own in `PROP_FS` (kinds 18 and 19): beds, varnish and moss, or blue ice under snow.
