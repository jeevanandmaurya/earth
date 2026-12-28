# World statistics: people, height, work and age, and the truth about 312 squares

Two things were made: `web/assets/world.bin` with its reader `web/src/world.js`, and `data/facts/density.json`. Nothing in the app uses them yet. Everything below was measured on the files in this branch unless it says "estimated".

## 1. `world.bin`

| | |
|---|---|
| size | **1,046,126 bytes** (limit 1,050,000); the `web/` folder of this branch is then 99.60 MB |
| of that | people about 565 kB, height 245 kB, work 103 kB, decade 81 kB, land share 19 kB, tables 12 kB (shares taken one round before the last) |
| people in the world | 7.806 billion summed at 2.4 km, 7.800 billion at 1.2 km (source 7.841 billion): 0.5 % too few |
| opening, first time in a new Chromium worker | 20 to 28 ms (4 starts); again: 9 to 16 ms. In Node the very first time takes 47 to 61 ms, after that 10 ms |
| first question in a region | 13 to 15 ms (one tile of 5.6 degrees is decoded; 18 ms was the slowest of 844), then from memory (at most 48 MB) |
| the whole world as 1000 x 500 points, `row(..., apart)` | 140 ms the first time, about 30 ms after that |

### What a value means

- `people`: people per km2 of **land** in 2020. Steps of 12 % from 1 up; fewer than 0.7 is 0.
- `height`: building volume / ground under buildings, in metres. Steps of 12 % from 2.5 m, the lowest value of the source. It is a mean by area, so a few towers among low houses hardly show: Midtown Manhattan has 30 m here, and 94 m by its mapped buildings.
- `work`: share of the building volume that GHSL calls not residential, 16 steps. **Shops and offices under or among flats count as homes in the source**: Paris Sentier has 0.07. Read it as "industry, malls, office districts", not as jobs.
- `decade`: when half of today's built-up ground was built up: 1970 (= before 1980, the first of the ten-year classes), 1980, 1990, 2000, 2010; 0 without buildings. It is about the ground, not the houses: a block rebuilt in 2005 on old town ground says 1970. So it tells new suburbs from old ones, not old towns from modern ones: 177 of the 300 places below say 1970.

### Resolution

The finest cells are 360 / 32768 degrees: 1.22 km at the equator, 0.80 x 1.22 km in Paris. A cell is cut into four only where that is worth its bits: (error the cell leaves) x (people or building volume) x (density of the 5 km around / 2000)^1.5. For people the coarsest cell is 39 km everywhere; for the others it can be larger where hardly anybody lives. Share of the inhabited cells that are cut further, by the density of the 5 km around:

| people per km2 | 700 to 1500 | 1500 to 3000 | 3000 to 6000 | over 6000 |
|---|---|---|---|---|
| people: 4.9 km cells cut to 2.4 | 17 % | 63 % | 86 % | 92 % |
| people: 2.4 km cells cut to 1.2 | 0 % | 11 % | 42 % | 60 % |
| height: 4.9 km cells cut to 2.4 | 12 % | 40 % | 75 % | 85 % |
| height: 2.4 km cells cut to 1.2 | 2 % | 10 % | 28 % | 43 % |

### Errors

Against the source brought to the same 1.2 km cells, all cells of the world where the 5 km around have more than 300 people per km2. Mean of |ln(file / source)|, weighted by people or building volume; 0.05 is about 5 %. Beside it, even grids with **unrounded** values, which would need 11.8 million (2.4 km) and 3.6 million (4.9 km) inhabited cells:

| people per km2, 5 km around | people living there | people: file / 2.4 km / 4.9 km | height: file / 2.4 km / 4.9 km | work, off by | decade wrong |
|---|---|---|---|---|---|
| over 15,000 | 615 M | **0.044** / 0.240 / 0.373 | **0.043** / 0.077 / 0.114 | 0.03 | 1 % |
| 5000 to 15,000 | 1197 M | **0.069** / 0.316 / 0.531 | **0.055** / 0.086 / 0.134 | 0.03 | 3 % |
| 1500 to 5000 | 1757 M | **0.220** / 0.427 / 0.740 | 0.106 / 0.101 / 0.160 | 0.05 | 15 % |
| 300 to 1500 | 2555 M | **0.930** / 0.497 / 0.805 | 0.214 / 0.113 / 0.185 | 0.07 | 38 % |

**The last row is the price.** In the countryside with many villages the file knows the mean of some 5 to 20 km, not the single village; a point there is off by a factor of 2.5 on average. Where the villages are and how large they are is in `places.bin`; take the density of a village from its size there, not from `world.bin`.

Twelve centres and twelve suburbs against the untouched 1 km cells of the source, averaged over the same ground (`tests/world.json`): middle error 10 % for people, 4 % for height. The five largest for people: New Cairo 726 instead of 375, Sant Cugat 6043 instead of 7906, Odintsovo 3053 instead of 3912, Karol Bagh 47,907 instead of 58,206, Mushin 28,020 instead of 33,987. Largest for height: Dwarka 14.6 m instead of 18.7 m. In all twelve cities centre and suburb are the right way round (Paris: Sentier 27,263 people per km2 and 19 m, Drancy 7,896 and 11 m).

Part of this is the new grid, not the packing: bringing 1 km cells to 1.2 km cells rounds off peaks (Karol Bagh is 48,727 before any packing).

### How to use it

```js
import { World } from './world.js';
const w = await World.open(bytes);              // Uint8Array of world.bin
w.at(48.8665, 2.348);                           // { people: 27263, height: 19.2, work: 0.08, decade: 1970 }
w.row(LA, LO, 0, n, 'people', out, apart);      // apart = degrees between points, 0 if left out
w.tile(k, l);                                   // whole tiles, 32 rows x 64 columns as in places.bin
```

- `open` is asynchronous (the tables are gzip), `at` and `row` are not.
- **Give `row` the distance of the points** for maps of large regions. Then it reads the grid that fits (up to 625 km), the world costs 0.14 s, and nothing flickers. Without it every tile is decoded to 1.2 km: 7 s for the whole world.
- Next to the coast the value goes on into the sea for one cell, because it is per km2 of land. The map has to draw the sea itself.
- The roof share in `places.bin` was **not** used to predict anything. It would have tied `at` to the places worker and made it asynchronous. How many bytes it would save was not measured.

### Layout

`WLD1`, u32 length of the gzip part, the gzip part, one range-coded stream for the grids from 1250 km to 156 km, then one stream per tile. The gzip part: 13,120 starting chances (u8, log-odds in steps of 1/20), the two straight-line rules (i16: guess 3 x 16 x 15, doubt 3 x 16 x 15, level 3 x 16 x 6, 15 limits), the five maps at 1250 km (32 x 16, u8: land, people, height, work, decade), u32 length of the first stream, 2048 x u24 tile lengths. A tile goes from the coarse to the fine grids, so a reader can stop where it has enough.

### Rebuild

`python3 pipeline/world_stats.py RAW web/assets/world.bin`: 0.8 GB of downloads, 22 GB of disk, a machine with 16 GB of memory (that was enough; less was not tried), 4 minutes on 4 cores without the downloads. Two runs gave the same bytes. The script raises its own threshold until the file fits. Of the downloads only the age file was fetched by the script itself; the other five had been fetched before, by hand, from the same bucket. `pipeline/world_truth.py` makes `tests/world.json`.

## 2. `density.json`

300 squares of 500 x 500 m in 81 countries, drawn with a fixed seed: 1 km cells with at least 10 % built-up ground (1.11 million cells, 4.41 billion people), one from every 300th part of their people along a space-filling curve, then a 100 m cell in it by its people. So a place is drawn by people, not by area: dense towns are common, and villages below 10 % are missing. Plus the 12 districts.

| | buildings /km2 | ground under roofs | footprint middle, 90 % (m2) | touch a neighbour | height (m) | floor area ratio | people /km2 | people /m2 floor |
|---|---|---|---|---|---|---|---|---|
| Paris Sentier | 2604 | 0.66 | 172, 490 | 1.00 | 17.7 mapped | 3.88 | 29,681 | 0.0077 |
| Drancy | 4244 | 0.25 | 54, 100 | 0.79 | 8.8 GHSL | 0.74 | 8,881 | 0.0121 |
| Delhi Karol Bagh | 2476 | 0.39 | 138, 273 | 0.08 | 11.6 GHSL | 1.51 | 58,278 | 0.0385 |
| Mumbai Dharavi | 5960 | 0.46 | 36, 118 | 0.84 | 16.6 GHSL | 2.56 | 84,474 | 0.0331 |
| Manhattan Midtown | 669 | 0.58 | 453, 1881 | 0.97 | 94.3 mapped | 15.92 | 738 | 0.00005 |
| Chicago | 2360 | 0.32 | 108, 160 | 0.08 | 9.6 mapped | 0.86 | 8,831 | 0.0102 |
| Tokyo Shinjuku | 2753 | 0.49 | 75, 359 | 0.62 | 45.0 mapped | 4.72 | 18,689 | 0.0040 |
| Lagos Mushin | 3160 | 0.43 | 92, 297 | 0.22 | 9.4 GHSL | 1.34 | 23,130 | 0.0172 |
| Berlin Mitte | 1606 | 0.36 | 173, 416 | 0.93 | 14.5 mapped | 1.76 | 14,084 | 0.0080 |
| Sao Paulo centre | 1750 | 0.41 | 157, 496 | 0.96 | 35.6 mapped | 4.75 | 10,801 | 0.0023 |
| Phoenix | 627 | 0.19 | 275, 361 | 0.03 | 4.7 mapped | 0.30 | 2,392 | 0.0079 |
| Barcelona Eixample | 1107 | 0.62 | 432, 903 | 0.99 | 24.2 GHSL | 5.01 | 45,058 | 0.0090 |
| **300 places: 10 % / middle / 90 %** | 264 / 1168 / 3252 | 0.09 / 0.20 / 0.35 | middle 50 / 92 / 265 | 0.01 / 0.27 / 0.64 | 5.0 / 8.3 / 15.5 | 0.22 / 0.73 / 1.61 | 2042 / 9526 / 40,307 | 0.0044 / 0.0142 / 0.0456 |

### What is measured and what is not

- **Buildings, roofs, footprints, touching** come from Overture outlines of 10 m2 or more, sheds included; "touching" is a gap of at most 0.5 m. Everything is per km2 of land. `roofs_ghsl` is GHSL's figure for the same ground; Overture has 0.68 of it at the middle place. Which one is right was not tested.
- **Overture has holes.** At 63 of 300 places (27 of the 56 in China) it has less than half of GHSL's roofs. There `buildings_km2`, `roofs` and the footprints are too low, not true.
- **Heights** are `Overture` only where mappers or surveys gave metres or storeys for at least half of the roof area: **25 of 300 places** and 7 of the 12 districts. 275 heights are **GHSL's estimate from satellites**. Heights that Microsoft guessed from pictures are not counted as known (`heights_guessed`). At those 25 places Overture / GHSL is 1.0 in the middle, but 0.52 to 1.50 between the 10th and 90th place; so one GHSL height can be off by half.
- **Floor area ratio**: `floor_area_from` says how. Mapped storeys, or height / 3.0 m (assumed): 25 places. Overture roofs x GHSL height / 3.0: 213. GHSL alone, where Overture has holes: 62; these are probably too high, as GHSL has more roofs. `floor_area_ratio_ghsl` is there for every place.
- **People** are GHSL's: census counts spread over the buildings by their volume. Midtown's 738 people per km2 follow from that. **So people per m2 of floor is partly built into the source**: inside one census district it is nearly constant by construction.

### Relations

`D` = people per km2, `I` = income per person of the country (World Bank, PPP dollars), `O` = share of the built-up ground from before 1980 (0..1). Errors are for places kept out of the fit: ten rounds, each place judged by a rule that has not seen it. Places where Overture has holes, and Taiwan, Cuba and North Korea (no income), are left out: 234 remain. The same numbers for all steps are under `fits` in the file.

**Floor area per person, in m2** (all floors, workplaces too):

    58 x (D / 5000)^-0.52 x (I / 15000)^0.27 x e^(0.55 x O)

| known | typical error (middle place) | two thirds of places within | variance explained |
|---|---|---|---|
| nothing (63 m2) | x 1.93 | x 2.48 | 0 |
| people: 93 x (D / 5000)^-0.57 | x 1.49 | x 1.93 | 49 % |
| people and income | x 1.48 | x 1.79 | 59 % |
| people, income and age | x 1.47 | x 1.71 | 63 % |

Density does nearly all of it. The same fit on the 24 places with mapped heights gives nearly the same slope (-0.55, error x 1.63); there income and age add nothing. Two warnings: D is on both sides (area per person = floor area ratio / D), which by itself makes a negative slope, and the people were spread by volume. Turned round it is the useful rule: **floor area ratio = 0.46 x (D / 5000)^0.43** from people alone.

**Share of attached buildings: no useful relation was found.** With people, income and age the mean error is 0.199 on places kept out, against 0.202 for always saying the same; 4 % of the variance is explained. On the 88 places drawn mostly by mappers it is 0.232 against 0.236. The mean of the five nearest other places does a little better (0.209, 12 %). The number also depends on who drew the outlines: the middle place has 0.47 where most come from Google, 0.35 Microsoft, 0.21 OpenStreetMap, 0.02 where they come from the East Asian set. Programs that see roofs from above join or split houses. So test the attached share only where `sources` is mostly OpenStreetMap, and take it for growing from the house types in `patterns.bin`, not from density.

### Rebuild

`python3 pipeline/density_facts.py RAW data/facts/density.json`: 100 seconds, after `world_stats.py` (uses two of its files in RAW). It takes the newest Overture release, so a later run gives other buildings.

## Sources

| What | Licence |
|---|---|
| GHSL, European Commission, Joint Research Centre: GHS-POP, GHS-BUILT-S, GHS-BUILT-V (all and non-residential) R2023A for 2020; GHS-LAND R2022A for 2018; GHS-AGE R2025A in ten-year classes. 1 km for `world.bin`, 100 m for `density.json`, Mollweide, from `jrc-ghsl.s3.eu-central-1.amazonaws.com` | CC BY 4.0 |
| Overture Maps buildings, release 2026-12-16.0: OpenStreetMap, Google Open Buildings, Microsoft ML Buildings, East Asian buildings (Shi et al. 2023, doi 10.5281/zenodo.8174931), Esri Community Maps, Instituto Geografico Nacional | ODbL 1.0; `density.json` is made from it, so credit © OpenStreetMap contributors and Overture Maps Foundation |
| World Bank, `NY.GDP.PCAP.PP.CD`, newest year of each country | CC BY 4.0 |
| Country of a place: `places.bin` (GeoNames) | CC BY 4.0 |

The age files exist in five-year and ten-year classes. Their counts fit together exactly (classes 1 + 2 of the finer are class 1 of the coarser, and so on), so only the ten-year file is used.

## What did not work

- An early version that smoothed in logarithms came out 11 % short of people, a second one, that divided by the inhabited land only, 21 % too high. Now people are shared out in people per km2 of all land and every cell keeps its sum.
- Weighting only by people gave single villages most of the bits and left Paris with cells of 5 km. The weight by the density around it mended that.
- How fast the chances go on learning while a tile is read hardly matters: 0.1 % of the bytes between the best and the slowest rate tried.
- With the 39 km grid read at opening, and a slower decoder, opening took 90 ms in Node. Now only the 156 km grid is read then.
