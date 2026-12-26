# Town patterns: every town of the world from a few numbers

`patterns.bin` (2,113,961 bytes, **2.11 MB**) says for every built-up square of the world (2.4 km) which street pattern it has, which way the streets run and what the houses are like. `web/src/townplan.js` makes streets and building plots out of it, joined to the real main roads of the app. No street and no house is stored.

## Result

1000 test towns in 61 countries, picked by a fixed random rule in a fifth of the world that was kept out of the learning. Streets and houses are grown, measured with the same program as the real map, and compared. An error of 1 means: as far off as two random places of the world typically differ from the middle.

| | **packed file, 2.11 MB** | one average pattern per country | today's `settle.js` |
|---|---|---|---|
| streets, error | **0.50** | 0.87 | 2.20 |
| buildings, error | **0.51** | 0.92 | 1.48 |
| direction of the streets, median error (chance 22.5°) | **1.8°** | 21.4° | 18.4° |
| streets, error, if towns end where the app thinks they end | **0.66** | (0.87) | (2.20) |
| a program picks the right town out of ten real maps (chance 10 %) | **84 %** | 22 % | 13 % |
| ... and the right country | **87 %** | 32 % | 21 % |
| another program, that only looks at the picture: right town / right country | **55 % / 62 %** | 16 % / 25 % | 19 % / 31 % |

The packed file is closer than the country average in 92 % of the towns and closer than `settle.js` in all of them. China and Japan have no town in this test; see [below](#which-countries-are-weak).

**Recommended size: 2.11 MB.** The step to 3.14 MB gains almost nothing (0.49 / 0.50). If bytes are short, 0.88 MB is a fair second choice: error 0.53 / 0.61, right town 80 %. What the larger file buys is mostly inside the town: which part of it looks how (right part among nine: 38 % against 29 %), and the houses.

Three things to know before reading on:

* **The numbers of the test towns are in the file.** They have to be, the file holds the whole world. "Not used for learning" means the 256 + 128 types, the stand-in of the generator, the filling and the calibration never saw them. So the test says how much is lost by packing and growing. It does not say that a town could be guessed without its map.
* **The grown map is not the real map.** The amount of streets, crossings, dead ends, direction, bends and houses is right on average over a place; no single street is where the real one is. Look at the [pictures](pictures).
* **The outline of the town matters more than the size of the file.** With the satellite outline the error is 0.50, with the one the app draws today 0.66.

![Random test towns, real left, grown right](pictures/random_2.jpg)

Left the real map, right the grown one, 1.4 km wide. Red: main roads, real in both. Orange: tertiary roads, which the app does not hold; the grown side has ordinary streets instead. Grey: service lanes. Green: tracks and paths, not grown. [random_1](pictures/random_1.jpg), [random_2](pictures/random_2.jpg), [random_3](pictures/random_3.jpg), [random_4](pictures/random_4.jpg) are the first 32 towns of the random order, not chosen by looks. [best](pictures/best.jpg) and [worst](pictures/worst.jpg) are the 8 best and 8 worst of the 1000 by the street numbers.

## In the app

Connected on 26 December 2026 by `web/src/city.js`. What it adds to the patterns, always as one rule for the whole world:

* **As full of roofs as measured.** The 128 types mix all towns, so the densest quarters came out 35 to 45 % too empty. `places.bin` knows the share of ground under roofs: where it is above a fifth, more lots are used and houses stand wall to wall. 400 places, 0.36 stored: 0.23 grown before, 0.34 now. Fewer districts without streets there, too.
* **A street fits between its houses.** Its width comes from the country; house fronts keep that distance, and a house whose corner would stand on a street gets smaller.
* **Hamlets.** 242 of 520 random settlements were smaller than one block of their pattern and got no street. They get a lane through the middle, side lanes if there is room, and houses of the local type. None of the 520 is empty now.
* **Far away** (pieces of 2.4 km) the same plan is read point by point without growing it (`Town.sketch`).

`tests/city.test.mjs` checks all of this.

## What is in this folder

| file | |
|---|---|
| `../web/assets/patterns.bin` | the packed world |
| `../web/src/patterns.js` | reads it (7 to 12 ms for a tile of 5.6°) |
| `../web/src/townplan.js` | makes streets and plots; plain JavaScript, no library |
| `main_roads.js` | hands it the real main roads of branch `real-map` |
| `outline.js` | where a town ends, as the app knows it; an example |
| `test.mjs`, `test.json`, `places.json` | the Node test, its check sums, 480 random test towns |
| `pictures/` | real against grown; `first_look_*.jpg`: the 62 towns looked at first |

`node town_patterns/test.mjs` checks, with the app's own files: size, reading, that a place cut into 16 pieces and asked for in another order gives exactly the same lines and houses, that ends with one name are one point, that streets meet the main roads, that no house stands in another, that towns across the border of two blocks fit together, check sums and speed. `TOWNS=town_patterns/places.json node town_patterns/test.mjs` does it for 480 towns; there, too, no line and no house differed.

**Speed**, 1 km square, nothing remembered, one core of a cloud machine: over the 480 random towns the middle value is about 5 ms for streets and 13 ms for houses with the streets they need. For the 15 big, dense cities of the test it is about 12 ms and 35 ms, the slowest about 60 ms. So the wish of 20 ms holds for streets everywhere and for houses in ordinary towns, **not for houses in dense big cities**. The test fails above 20 / 40 ms.

## How it works

1. **Measure.** Every cell of 1.2 km with town ground gets 13 numbers for its streets and 15 for its buildings from the real map: 6.9 million cells, 13.5 million km of local streets, 2.03 billion buildings on town ground (2.53 billion read).
2. **Learn types.** 256 street types and 128 building types, each a set of settings of the generator, chosen so that together they come close to all cells of the training part.
3. **Pack.** Every square is first guessed from its neighbours. Only where the gain is worth the bits, a type and a direction are stored, for the whole square or for its four quarters.
4. **Calibrate.** 5000 training squares are grown from a first packing and measured. The types get the numbers they really give in use, and the world is packed again.
5. **Grow.** Streets come from turned lattices with missing pieces, dead ends, shifted crossings, bends and districts; houses stand in rows along them. All chance comes from a hash of the place.

Of the 2,818,453 squares 1,906,037 are guessed from the neighbours, 688,012 have one pattern, 163,968 have four, 60,436 are filled (see below).

### The numbers

Streets: length per km², junctions per km², dead ends, four-way crossings, long : short side of the blocks, order of the directions in the cell, order nearby, turning per 100 m, detour, straight length, pieces under 50 m, pieces over 215 m, service lanes. Three-way crossings are what is left over. Block length and width are in the settings `a` and `b`.

Buildings: houses per km², mean footprint, front length, depth, front within 3 m and 8 m of the street line, front beyond 20 m, not near a street, touching a neighbour, next one within 2 m, next one beyond 10 m, in line with the street, under 35 m², over 250 m². Height comes with the type, from the GHSL height map.

**What was dropped, and why**

* *Rings and radials.* In 39,134 towns the streets hardly turn with the direction to the centre: strength 0.03 on average, against 0.56 for the plain order of the streets. 6 % of the towns are above 0.2. A ring town gets its rings only roughly, from the direction of each square.
* *Change from the centre to the edge* as a rule. The distance from the centre explains at most 1.3 % of the differences inside towns. The squares carry the change themselves.
* *Square corners of houses:* told nothing new.
* In the first look at 62 towns (489 cells) *order nearby, long : short side, order of the cell, straight length* and *long pieces* could go without the towns becoming harder to tell apart. They stayed in with a small weight, because the generator can go wrong in them.
* *Width of the street by class* was **not measured**. What is stored is the distance from the middle of the street to the house fronts. The width of the road itself stays with the app's own tables.

### Where the map is poor

11.9 % of the built-up ground has streets that are badly mapped, 7.4 % lacks the footprints. Worst for streets: China 47 %, Chad 25 %, Pakistan 23 %, Sudan 21 %, Bangladesh and Burkina Faso 19 %, DR Congo 17 %, Mozambique and Zambia 15 %, Tanzania and Nigeria 10 %. Worst for footprints: Oman 60 %, Iran 44 %, Morocco 37 %, South Korea 34 %, Uzbekistan 32 %, Emirates and Turkmenistan 31 %, Azerbaijan 28 %, Georgia 27 %, Tajikistan 23 %.

Such places are filled by a model that learned from well mapped cells: height, share of roofs, size of the town, country, position, mapped neighbours, and the numbers of the houses if those are mapped. In the reader they carry the mark 3 (`source(cx, cy)`, `SOURCE`); a badly mapped square whose neighbour already gives the filled value is marked 0, "guessed", so mark 3 alone does not find all of them. How good the filling is, on cells of the test part where the truth is known (squared error, smaller is better): world average 7.89, country average 6.20, filled without houses 4.61, filled with houses 3.50. The packed measured squares are at about 2.5. **Filled places look too average**: fewer strict grids and fewer mazes than there really are.

Whether footprints are missing is judged against the satellite's roof area and what is usual in the country. That is a rule of thumb: a country where most houses are missing everywhere would pass as normal.

## Tests in full

All with the 2.11 MB file unless said otherwise; 1000 towns, 3.6 km around the centre.

### Streets

| number (error in units of its spread over the world, mean of the absolute) | from the packed file | one pattern per country | settle.js today |
|---|---|---|---|
| street km per km2 (ln) | 0.31 | 0.60 | 2.07 |
| junctions per km2 (ln) | 0.31 | 0.66 | 1.74 |
| dead ends | 0.38 | 0.70 | 1.89 |
| four-way | 0.43 | 0.62 | 3.82 |
| long : short side (ln) | 0.57 | 0.79 | 0.95 |
| order of the cell | 0.32 | 0.86 | 0.96 |
| order nearby | 0.43 | 0.62 | 0.78 |
| turning, rad per 100 m | 0.32 | 0.55 | 0.71 |
| detour | 0.54 | 0.60 | 0.54 |
| straight length | 0.30 | 0.72 | 1.11 |
| pieces under 50 m | 0.43 | 0.66 | 1.02 |
| pieces over 215 m | 0.32 | 0.52 | 0.85 |
| service lanes (ln) | 0.68 | 1.08 | 3.20 |
| **all together** (root mean square, weights of the packer) | **0.50** | **0.87** | **2.20** |
| direction of the streets, median error in degrees (426 towns with order above .5; chance 22.5) | 1.8 | 21.4 | 18.4 |

| median factor between grown and real | from the packed file | one pattern per country | settle.js today |
|---|---|---|---|
| street km per km2 | 1.12 | 1.24 | 2.36 |
| junctions per km2 | 1.16 | 1.41 | 2.78 |

The weakest numbers are service lanes, long : short side and detour. Grown towns have about a tenth too many streets and junctions. By size of the town: 0.53 in the smallest class (from 3,000 people), then 0.46, 0.42, 0.39, 0.31 in the largest.

The baseline "one pattern per country" was made as strong as possible: of the 256 types, the one whose measured numbers are nearest to the average of the training cells of the country. Two weaker or luckier ways of building it gave 0.83 and 0.89.

### Buildings

| buildings (999 towns with more than 60) | from the packed file | one pattern per country | settle.js today |
|---|---|---|---|
| houses per km2 (ln) | 0.35 | 0.66 | 1.56 |
| mean footprint (ln) | 0.27 | 0.61 | 0.58 |
| front length (ln) | 0.33 | 0.65 | 0.67 |
| depth (ln) | 0.43 | 0.75 | 0.96 |
| front within 3 m of the street line | 0.53 | 0.95 | 0.98 |
| front within 8 m | 0.44 | 0.78 | 1.59 |
| front beyond 20 m | 0.50 | 0.71 | 1.36 |
| not near a street | 0.12 | 0.14 | 0.15 |
| touching a neighbour | 0.47 | 0.73 | 1.29 |
| next one within 2 m | 0.49 | 0.83 | 1.68 |
| next one beyond 10 m | 0.30 | 0.64 | 0.66 |
| in line with the street | 0.33 | 0.54 | 0.60 |
| under 35 m2 | 0.42 | 0.63 | 1.29 |
| over 250 m2 | 0.35 | 0.55 | 0.80 |
| **all together** | **0.51** | **0.92** | **1.48** |

### Recognition

Ten real maps, one of them the town that was grown. The program picks the nearest.

| recognition: a grown town and ten real maps, chance 10 % | from the packed file | one pattern per country | settle.js today | the real town itself, other half |
|---|---|---|---|---|
| by the 13 numbers and the direction: right town | 84 % | 22 % | 13 % | 82 % |
| by the 13 numbers and the direction: a town of the right country | 87 % | 32 % | 21 % | 87 % |
| by the 13 numbers and the direction: right town, all ten maps from its own country | 73 % | 11 % | 10 % | 68 % |
| by the 13 numbers and the direction: right country, ten other towns of ten countries | 25 % | 21 % | 8 % | 29 % |
| by the 13 numbers alone: right town | 78 % | 24 % | 13 % | 77 % |
| by the 13 numbers alone: a town of the right country | 82 % | 34 % | 20 % | 82 % |
| by the 13 numbers alone: right town, all ten maps from its own country | 64 % | 12 % | 10 % | 60 % |
| by the 13 numbers alone: right country, ten other towns of ten countries | 24 % | 24 % | 8 % | 28 % |

The last column is the real map of the other half of the same town, so it is about the best one can hope for. The packed file can beat it, because its numbers come from the very ground it is compared with. "Ten other towns of ten countries" is the hard one: the grown town has to be recognised as, say, Turkish from *another* Turkish town. There even the real map only gets 29 %, and the packed file 25 %.

A second program was written so that the 13 numbers do not judge themselves. It sees only pictures of the small streets, without main roads, and learned from real maps of the training part alone what makes two neighbouring pieces of one town alike:

| recognition by picture | from the packed file | one pattern per country | settle.js today | a REAL neighbouring piece of the town (best possible) |
|---|---|---|---|---|
| right town of ten | 55 % | 16 % | 19 % | 70 % |
| a town of the right country | 62 % | 25 % | 31 % | 75 % |
| right town, all ten from its own country | 48 % | 14 % | 11 % | 58 % |
| right country, ten other towns of ten countries | 18 % | 13 % | 16 % | 25 % |

So by eye the grown towns are clearly closer than both baselines, and clearly short of real. A first, cruder picture test (spectrum of the picture, nothing learned) gave 39 % / 11 % / 15 % for the right town.

### Inside the towns

| test towns cell by cell (1.2 km) | streets, error | right cell among the 9 of the town (chance 11 %) |
|---|---|---|
| one pattern per country | 0.976 | 16 % |
| settle.js today | 2.114 | 14 % |
| packed, 0.88 MB | 0.676 | 29 % |
| **packed, 2.11 MB** | 0.639 | 38 % |
| packed, 3.14 MB | 0.627 | 44 % |
| packed, 2.11 MB, with the outline of the app | 0.745 | 36 % |

### Size against error

150 random tiles, scaled to the world, error before calibration (the finished files are a little smaller):

| street / building types | price of a bit, streets : buildings | MB for the world | error streets | error buildings |
|---|---|---|---|---|
| 256 / 128 | 0.035 : 0.1 | 3.31 | 0.51 | 0.51 |
| 256 / 128 | 0.07 : 0.25 | 2.21 | 0.54 | 0.55 |
| 256 / 128 | 0.1 : 0.45 | 1.59 | 0.57 | 0.60 |
| 256 / 128 | 0.18 : 0.8 | 0.92 | 0.62 | 0.68 |
| 256 / 128 | 0.3 : 1.5 | 0.46 | 0.68 | 0.82 |
| 128 / 64 | 0.035 : 0.1 | 3.03 | 0.54 | 0.56 |
| 128 / 64 | 0.07 : 0.25 | 2.07 | 0.56 | 0.58 |
| 128 / 64 | 0.1 : 0.45 | 1.52 | 0.59 | 0.63 |
| 128 / 64 | 0.18 : 0.8 | 0.90 | 0.63 | 0.69 |
| 128 / 64 | 0.3 : 1.5 | 0.49 | 0.69 | 0.80 |
| 64 / 32 | 0.035 : 0.1 | 2.71 | 0.57 | 0.59 |
| 64 / 32 | 0.07 : 0.25 | 1.92 | 0.59 | 0.60 |
| 64 / 32 | 0.1 : 0.45 | 1.46 | 0.60 | 0.63 |
| 64 / 32 | 0.18 : 0.8 | 0.88 | 0.65 | 0.70 |
| 64 / 32 | 0.3 : 1.5 | 0.47 | 0.70 | 0.83 |

Finished files, tested on the 1000 towns:

| file | streets | buildings | right town | right part of the town (of nine) |
|---|---|---|---|---|
| 0.88 MB | 0.53 | 0.61 | 80 % | 29 % |
| **2.11 MB** | **0.50** | **0.51** | **84 %** | **38 %** |
| 3.14 MB | 0.49 | 0.50 | 85 % | 44 % |

These are errors of single squares, so they are not the same as those of whole towns. More types nearly always pay: 256 / 128 is better than 128 / 64 at the same size, except for the houses below 0.5 MB.

### Which countries are weak

Countries with at least 8 test towns; streets.

| country | test towns | packed file | country average | settle.js |
|---|---|---|---|---|
| MEX | 16 | 0.31 | 0.80 | 1.37 |
| BOL | 12 | 0.37 | 1.00 | 1.13 |
| HUN | 11 | 0.38 | 0.64 | 1.95 |
| AUS | 10 | 0.39 | 0.60 | 2.04 |
| CZE | 10 | 0.42 | 0.68 | 2.28 |
| ZAF | 35 | 0.43 | 0.78 | 1.55 |
| IDN | 22 | 0.43 | 0.82 | 2.38 |
| BRA | 21 | 0.44 | 0.86 | 1.34 |
| TUR | 12 | 0.46 | 0.83 | 1.82 |
| YEM | 16 | 0.46 | 0.79 | 2.19 |
| DEU | 16 | 0.47 | 0.65 | 2.07 |
| SAU | 23 | 0.47 | 1.02 | 2.29 |
| EGY | 38 | 0.47 | 0.78 | 1.99 |
| GBR | 105 | 0.47 | 0.77 | 2.34 |
| UKR | 17 | 0.47 | 0.84 | 1.94 |
| ITA | 44 | 0.48 | 0.92 | 2.28 |
| USA | 112 | 0.48 | 0.79 | 1.86 |
| UGA | 13 | 0.50 | 1.09 | 2.87 |
| SVK | 8 | 0.50 | 0.61 | 2.38 |
| PAK | 10 | 0.52 | 1.32 | 2.32 |
| IND | 218 | 0.54 | 0.93 | 2.60 |
| ETH | 11 | 0.55 | 0.85 | 1.95 |
| RUS | 63 | 0.60 | 1.03 | 1.98 |
| LKA | 13 | 0.62 | 1.06 | 3.01 |
| AZE | 8 | 0.65 | 0.77 | 2.35 |
| KEN | 13 | 0.77 | 1.10 | 2.90 |

Weak: Kenya, Azerbaijan, Sri Lanka, Russia, Ethiopia, India. Mostly these are scattered settlements along winding roads. 35 of the 61 countries have fewer than 8 test towns, so nothing is said about them one by one.

**Countries without any test town.** The fifth of the world kept for testing is a fixed set of 10° blocks, and it happens to miss at least 25 countries with 800 or more towns each, among them China (91,523 towns) and Japan (10,981). The rule was not changed afterwards. Instead 60 towns of each of the 12 countries below were tested in the same way (`extra.py`). They lie in the part the types were learned from, so this is **weaker proof**, even though 256 types can hardly remember single towns:

| country | towns | streets: packed | country average | settle.js | buildings: packed | country average | settle.js |
|---|---|---|---|---|---|---|---|
| CHN | 60 | 0.79 | 1.12 | 3.23 | 0.52 | 0.89 | 1.98 |
| JPN | 60 | 0.38 | 0.85 | 2.18 | 0.54 | 0.83 | 1.29 |
| BGD | 60 | 0.73 | 0.89 | 3.31 | 0.51 | 0.81 | 2.30 |
| PHL | 60 | 0.56 | 0.93 | 2.41 | 0.46 | 0.62 | 1.77 |
| VNM | 60 | 0.50 | 0.86 | 2.58 | 0.50 | 0.60 | 1.66 |
| ESP | 60 | 0.49 | 0.84 | 1.98 | 0.88 | 1.34 | 1.73 |
| KOR | 60 | 0.45 | 0.91 | 2.59 | 0.71 | 1.31 | 1.61 |
| UZB | 60 | 0.51 | 0.76 | 2.42 | 0.57 | 0.91 | 1.28 |
| MYS | 60 | 0.41 | 0.64 | 2.53 | 0.57 | 0.92 | 1.51 |
| ROU | 60 | 0.58 | 0.90 | 2.30 | 0.46 | 0.58 | 1.40 |
| GHA | 60 | 0.51 | 0.81 | 2.49 | 0.47 | 0.82 | 1.27 |
| NLD | 60 | 0.41 | 0.73 | 1.88 | 0.57 | 1.08 | 1.85 |

The packed file is ahead of both baselines everywhere, but **China (0.79) and Bangladesh (0.73) are weak**, and only their well mapped towns could be tested at all (in China 24 of 93 candidates were left out as badly mapped). Spain and South Korea are weak in their buildings.

## What is wrong or doubtful

* **Not tried in the running app.** Everything was tested in Node with the app's files. Nobody has yet walked through a grown town.
* **Look.** The grown towns often have round holes without streets inside; real holes are parks, factories and fields with a shape of their own. British and American estates of loops and closes come out as short crooked streets. Hillside roads become zigzags (Sri Lanka in the pictures). A low error means the right amounts, not the right look: some towns under "best" do not look very alike.
* **Tertiary roads** are not in the app's main roads. They count as streets here, so the grown town lacks its through roads of that class.
* **Villages:** the smallest places are the worst, above all because the outline is wrong there.
* **Houses far from any street** (over 100 m, common in Zambia, Kenya, Uganda) cannot be made. Their number was given little weight, so the error above hides it.
* **Big buildings** are rectangles in a row like all others. Factories, malls and courtyard blocks are not made.
* **The limit for the outline** (`EDGE` = 0.05) was the best of four values on 250 of the test towns, so the 0.66 is slightly flattering. The two baselines in that line were tested with the satellite outline, which is kinder to them.
* **The size was recommended after seeing the test results** of the three files.
* **The start values of the coder** were counted over the whole world, test part included. They change bytes, not patterns.
* **The 62 towns of the first look** were picked by hand for variety and 13 of them lie in the test part. They decided which numbers are measured, nothing else.
* **A bug found late:** for a while all directions were packed as north, and the tests got steadily worse results without failing. `test_pack.py` now checks the direction. All results here are from after the repair.
* **Same result everywhere:** reading the file uses whole numbers only. Growing uses `Math.sin`, `cos`, `exp`, `atan2`, which browsers may round differently in the last digit; that could in rare cases switch a street on or off. Only Node 22 was tested.
* **172 + 25 + 168** candidate towns were left out of the 1000: too near another test town, badly mapped, or fewer than 40 pieces of street. So the test speaks for mapped towns.

## The format of `patterns.bin`

All numbers little-endian.

| bytes | |
|---|---|
| 0 to 3 | mark `0x31505754` |
| 4 to 7 | length *n* of the head |
| 8 to 8 + *n* | the head, gzip |
| then | the tiles, one after the other |

Head, unpacked: four bytes (bits of the street type, bits of the building type, limit of the learning rate, least built-up class); table of street types (lowest and highest value of each of the 14 settings as float32, then one byte per type and setting); table of building types in the same way (10 settings, the last is the logarithm of the height); 3200 start chances and 3200 counts for the coder; 2048 sizes of tiles, 16 bits each.

A tile is 5.625° wide, 256 × 256 squares of `web/assets/places.bin`, column + row × 64 from 180° W, 90° N. Only squares with built-up class 2 or more are in it, so **the reader needs `places.bin`, and exactly the version of this branch**: if its classes change, `patterns.bin` has to be packed again. For each square, coded with an adaptive binary range coder: how it is stored (0 guessed, 1 one pattern, 2 four patterns, 3 filled), then type and direction (32, 16 or 8 steps over half a turn, the coarser ones for types without a strict direction), then the building type. The settings themselves are explained in `grow.js` at `PARAM` and `HOUSE`.

## How to connect it to the app

`settle.js` is asked at four places; nothing in `web/` was changed here.

| today | with patterns |
|---|---|
| `terrain.js:122` `towns.street(lat, lon)` paints streets on the ground | distance to the nearest grown line, from a small grid per chunk |
| `terrain.js:171` `townRoads(...)` of `street.js` | `town.streets(bx, by, box).lines`, classes 5 (between districts), 6 (street), 8 (service lane); main roads come back cut at the new junctions, with their class 0 to 3 |
| `terrain.js:181` `T.lots(box, put)` for the houses | `plots(town, at.house, bx, by, box)`: middle, direction, width, depth, a random number |
| `locate()` for the kind of district | `at.house(cx, cy)`, `at.source(cx, cy)` |

```js
import { Town, plots, BLOCK, M } from '../web/src/townplan.js'; import { Patterns } from '../web/src/patterns.js'; import { MainRoads } from './main_roads.js'; import { near } from './outline.js';
const P = await Patterns.open(bytes), tiles = new Map(), roads = new MainRoads(getFile);
tiles.set(i, P.tile(i, (await places.tile(i)).g));              // i = column + row * 64 of the 5.625 degree tile
const at = Patterns.at(P, i => tiles.get(i)), [bx, by] = Town.at(lat, lon); await roads.load(bx, by);
const town = new Town(at.street, await near(link, lat, lon, 3), (x, y) => roads.roads(x, y)), B = town.block(bx, by);
const [x, y] = town.flat(B, lat, lon), box = [x - 500, y - 500, x + 500, y + 500];   // metres in the block, y to the south
const lines = town.streets(bx, by, box).lines, houses = plots(town, at.house, bx, by, box);
```

* All of it belongs in the terrain worker.
* A box must stay inside its block (1.40625°). A chunk that crosses the border asks both blocks; the border itself is a street and fits.
* Ask for the outline at the point itself (`near`, or `Ground.at` > 0.05), never from the grid of a chunk, or neighbouring chunks will disagree.
* Streets and houses of one box need the streets only once: `plots(..., lines)` takes the lines of `streets(bx, by, bigger box, true)`.
* Best next steps for the look: a better outline of small towns (worth 0.16 of error), and tertiary roads in the app.

## Making it again

Everything is in `pipeline/towns_pattern/`; `WORK` is a folder with at least 40 GB free. Programs that read the world skip parts that are done, so they can be stopped and started. In this order:

`app_dump.mjs`, `streets_fetch.py`, `subgrid.py`, `look_draw.py`, `look_numbers.py`, `buildings_fetch.py`, `measure_world.py`, `bld_look.py`, `rings.py`, `norm.py`, `sample.py`, `sample_houses.py`, `emulate.py`, `table.py`, `complete.py`, `arrays.py`, `fill.py`, `houses.py fit`, `houses.py squares`, `weak.py`, `houses.py table 32 64 128`, `sizes.py`, `write.py 256 128 .07 .25 first.bin`, `calibrate.py first.bin 256 128 5000`, `write.py 256 128 .07 .25 mid.bin`, `test_pack.py`, `test_world.py`, `report.py`, `recognise.py learn`, `recognise.py`, `cells.py`, `extra.py`, `pictures.py`.

Each program says at its top what it reads and writes. `test_measure.py` checks the measuring on streets drawn by hand. Reading the source took the longest (about 2.5 billion footprints, streamed, not kept).

## Sources, licences, credit

| source | used for | licence |
|---|---|---|
| Overture Maps, transportation, release 2026-12-16.0 | streets | ODbL 1.0 |
| Overture Maps, buildings, release 2026-12-16.0 | footprints | ODbL 1.0 |
| GHSL R2023A, GHS-BUILT-S (2020) and GHS-BUILT-H (2018), European Commission, Joint Research Centre | built-up ground, height | CC BY 4.0 |
| the app's own `places.bin`, `countries.bin`, main roads | size of towns, country, main roads | as in the app |

**`patterns.bin` is made from ODbL data and is therefore passed on under the ODbL 1.0.** Please show:

> © OpenStreetMap contributors, Overture Maps Foundation (ODbL). Buildings: © OpenStreetMap contributors, Esri Community Maps contributors, Microsoft Global ML Building Footprints, Google Open Buildings, USGS 3DEP, East Asia buildings by Qian Shi et al. (doi:10.5281/zenodo.8174931, CC BY 4.0), BTN 2024 ign.es (CC BY 4.0), City of Vancouver (Open Government Licence). Roads: © OpenStreetMap contributors, TomTom. Height and built-up area: GHSL R2023A, European Commission, Joint Research Centre (CC BY 4.0).

The parts of the Overture buildings: Esri Community Maps and Google Open Buildings CC BY 4.0, Microsoft and OpenStreetMap ODbL.

**GlobalBuildingAtlas was not used.** Its polygons, LoD1 models and heights are CC BY-NC 4.0, which forbids commercial use, so derived data could not be passed on for any purpose. (This is a reading of the licence texts, not legal advice.)
