# Fine plant cover, version 1

What grows or lies on the land, in cells of 1/60 degree (1.85 km), packed for the app. **Size in use: 9.3 MB for the world**, chosen by the user; 5.1 MB was the recommendation (see the table). 7.2 % of the land ends up in a wrong class, the colour that follows from it is off by 0.40 Lab in the middle and 2.4 at worst (95 %). The 0.1 degree map alone has 14.5 %, 0.67 and 5.1.

![overview](overview.png)

| File | What it is |
|---|---|
| `v1/packs/X_Y.bin` | the map: 96 files, 560 tiles, 9,294,336 bytes |
| `v1/start.bin` | 816 bytes, start values the reader needs once |
| `reader.js` | the reader, plain JavaScript, no libraries |
| `test/` | the Node test, exact shares of six tiles, a checksum of every tile |
| `v1/examiner.npz` | true land colour in 40 areas, **for checking only, never for fitting** |
| `v1/error.json`, `sizes.json`, `truth.json` | all figures behind this page |

## Use

```js
import { tiles, decode, CLASSES, N, ONE } from './reader.js';
const list = tiles(new Uint8Array(await (await fetch('packs/8_2.bin')).arrayBuffer()));   // [{ tx, ty, step, data }]
const share = decode(list[0], start);                    // start = bytes of start.bin; Uint16Array(452 * 452 * 11)
const tree = share[(row * N + column) * 11 + 0] / ONE;   // CLASSES[0] = 'tree'
```

- Classes, in the order of `facts/v1/cover.npz`: tree, shrub, grass, crop, built, bare, snow_ice, water, wetland, mangrove, moss_lichen. **The 11 shares of a cell always add up to exactly 16384 (`ONE`).**
- Tile `tx, ty` starts at 180 W + 7.5 tx and 90 N - 7.5 ty, as in the app's packs. It is 452 x 452: 450 cells and a rim of one cell from the neighbours, row 0 north. The neighbour packs its own copy of these cells, so the two can differ a little along the seam.
- **`water` also means "not mapped"**: open sea, Antarctica, and land north of about 83 N. For land colour, leave water out and divide by the rest.
- A tile that is missing has no land in WorldCover. Antarctica is missing altogether.
- Speed in Node on one 2.1 GHz cloud processor: middle 10 ms per tile, 95 % 27 ms, slowest 34 ms; 4 of 5 tiles take less than 20 ms. At 5.1 MB it was 9, 22 and 28 ms, and 9 of 10. The very first tile takes about 45 ms, because the browser has not yet optimised the code. Not tried in a browser or on a phone.

## Format

`packs/X_Y.bin` holds 3 x 3 tiles, `X = tx / 3`, `Y = ty / 3`: `u32 count`, then per tile `u8 tx, u8 ty, u16 step, u32 offset, u32 length`, then the streams. All low byte first.

A stream goes from coarse to fine: first the mean shares of the whole tile (11 x 15 bits), then level by level (1, 2, 4, 8, 15, 29, 57, 113, 226, 452 cells wide) every cell is split into 2 x 2. For each split one bit says whether anything is sent. If so, three differences follow for every class that is there (left-right, up-down, diagonal), in whole steps; the step halves with each coarser level. What is not sent is guessed: from the slope between the neighbours, and from the rule that when one class goes up the others go down in proportion. Classes that are not there cost nothing. A share below 0.2 % goes to the largest class. The bits are packed by a range coder with 816 adaptive chances. `step` grows towards the poles, where cells are smaller. Only whole numbers go in and out, so reader and encoder agree to the last bit. Encoder: `pipeline/cover_fine/codec.c`. **Changing one of the two means changing both.**

## Size against error

The whole world, every cell weighted by its land area. *Misplaced*: part of the land that is in a wrong class. *Lab*: difference in colour if the mean colour of each class is mixed by the packed and by the exact shares (2 is barely visible). *Real detail*: see "Is the detail real?".

| step | MB | misplaced | right main class | Lab, middle | Lab, 95 % | real detail explained |
|---|---|---|---|---|---|---|
| 0.1 degree map (`cover.npz`, 6.6 MB) | | 14.5 % | 84.9 % | 0.67 | 5.05 | 0 % |
| 4500 | 1.3 | 13.4 % | 87.9 % | 0.70 | 4.55 | 12 % |
| 3000 | 2.8 | 11.3 % | 90.3 % | 0.59 | 3.81 | 17 % |
| 2200 | 5.1 | 9.4 % | 92.7 % | 0.50 | 3.14 | 21 % |
| **1500, in use** | **9.3** | **7.2 %** | **95.1 %** | **0.40** | **2.39** | **25 %** |
| 1100 | 13.4 | 5.8 % | 96.6 % | 0.32 | 1.92 | not computed |
| 750 | 19.4 | 4.4 % | 97.8 % | 0.25 | 1.48 | 28 % |
| exact | | 0 | 100 % | 0 | 0 | 32 % |

**There is no sharp knee.** Each step costs about 1.8 times the bytes and takes off about a fifth of the error. 5.1 MB holds two thirds of the real detail that cover can give at all, 9.3 MB four fifths; that is why 5.1 MB was recommended. The user chose 9.3 MB for the sharper map. To go back: `pack.py WORK DEFINITIONS 2200 write`.

Error of each share, mean / 95 %, in per cent of the cell:

| class | 0.1 degree | 2.8 MB | 5.1 MB | **9.3 MB** |
|---|---|---|---|---|
| tree | 7.3 / 31.6 | 5.3 / 21.4 | 4.3 / 17.2 | **3.2 / 12.3** |
| shrub | 2.6 / 15.8 | 2.2 / 12.2 | 1.8 / 10.3 | **1.4 / 8.0** |
| grass | 8.1 / 30.3 | 6.1 / 21.4 | 5.1 / 17.3 | **3.8 / 12.8** |
| crop | 3.8 / 23.3 | 2.9 / 16.2 | 2.3 / 12.9 | **1.7 / 9.3** |
| built | 0.65 / 2.7 | 0.69 / 3.3 | 0.63 / 3.1 | **0.56 / 2.9** |
| bare | 2.2 / 14.1 | 1.8 / 10.3 | 1.5 / 8.8 | **1.2 / 7.0** |
| snow and ice | 0.28 / 0 | 0.23 / 0 | 0.19 / 0 | **0.14 / 0** |
| water | 2.0 / 10.8 | 1.6 / 8.6 | 1.4 / 7.6 | **1.2 / 6.5** |
| wetland | 0.90 / 4.0 | 0.80 / 4.1 | 0.69 / 3.6 | **0.56 / 3.1** |
| mangrove | 0.08 / 0 | 0.07 / 0 | 0.06 / 0 | **0.04 / 0** |
| moss and lichen | 1.1 / 6.6 | 0.94 / 6.0 | 0.82 / 5.3 | **0.65 / 4.3** |

(95 % is 0 where a class is absent from more than 95 % of the land.)

### Other ways that were tried

On every 14th tile (40 tiles); MB scaled to the world with the factor 13.3 that the chosen method shows. The chosen method for the same tiles is in the last column, at about the same size.

| way | MB | misplaced | Lab, middle / 95 % | chosen method |
|---|---|---|---|---|
| main class only | 4.0 | 18.7 % | 0.57 / 6.7 | about 9.7 % |
| main + second class + share in 3 levels | 14 | 7.5 % | 0.29 / 2.4 | about 5.2 % |
| the same, 5 levels | 18 | 5.9 % | 0.21 / 2.1 | about 4.2 % |
| 7 layers in 3 levels (tree, bare, crop, grass + shrub + moss, wet, built, ice) | 6.8 | 11.9 % | 0.42 / 3.5 | about 7.9 % |
| the same, 5 levels | 11 | 8.2 % | 0.31 / 1.9 | about 6.0 % |
| the same, 9 levels | 17 | 6.1 % | 0.21 / 1.1 | about 4.4 % |
| the app's wavelet on each class | 15 | 8.5 % | 0.39 / 2.4 | about 5.1 % |
| difference to the 0.1 degree map, app's wavelet | 14 | 8.2 % | 0.36 / 2.3 | about 5.3 % |

The first six are shown better than they would be: their size is a computed lower limit, not a real file, and the layers and the difference get the 0.1 degree map for free. In the 95 % of Lab the layers in 5 and 9 levels are a little better than the chosen method (1.9 against 2.0, 1.1 against 1.5), but only at 11 and 17 MB, far above the budget.

## Is the detail real?

The examiner says so. In 40 areas the exact cover, turned into colour by one mean colour per class, lands best on the true brightness without any shift in 32 of the 33 areas where the match is clear. For the detail inside 0.1 degree cells (104 areas and months without snow; detail minus the mean of its cell):

- the true detail has a spread of 2.2 Lab; **exact cover explains 32 % of it** (correlation of brightness 0.65), the packed map 25 % (0.58), the one of 5.1 MB 21 % (0.54), the 0.1 degree map nothing by definition;
- so **two thirds of the fine detail in true colour is not cover** as seen by one colour per class. It is soil, rock, moisture, slopes, the state of fields. A generator that also uses rock, soil and heights can win more there than a bigger cover map can.

## Examiner

`v1/examiner.npz`, 2.8 MB. 40 areas of 1.5 x 1.5 degrees, each wholly inside a `test` block, one per block at most, all 14 climate groups, 11 areas in Asia, 10 in North America, 7 in Africa, 5 in Europe, 5 in South America, 2 in Oceania.

| array | |
|---|---|
| `rgb[40, 4, 90, 90, 3]` | linear sRGB surface reflectance x 5000, 65535 = no data; rounded to 1 % of itself |
| `snow`, `days` | per cent of readings with snow (255 = no data); number of days, of 8, with a reading |
| `months` | 1, 4, 7, 10 |
| `north`, `west` | upper left corner of each area in degrees; `climate`, `group`, `continent`, `cover` describe it |

Made like the 0.1 degree target of branch `colours` (MODIS MCD43A4, days 8 and 23, 2019-2022, same quality weights, snow test and colour matrix), but from the full 463 m pixels. No reading was lost. Averaged to 0.1 degree it agrees with that target: correlation 0.98 to 1.00, middle difference 1 to 2 %, brightness 1 to 2 % higher, in October 5 to 10 % higher. **The October gap sits where snow lay on some of the days** (areas 3, 4, 5, 7, 8, 20 and 39, in northern Siberia up to three times as bright): most likely because the target gives days with gaps almost no weight, and those are often the snowy ones. Where `snow` is below 5 the two agree within about 1 %. For checks of bare colour use only cells with `snow < 5`.

- January has data for 87 % of the cells (polar night: 5 areas have none), October for 94 %.
- In each block one of the more varied places was drawn, because detail is to be judged. So the areas are **not** an average of the world.
- MODIS pixels are blurred to about 1 km and more towards the edge of a pass: at 1.85 km the examiner is a little too soft.
- Cloudy tropics rest on few days (Borneo: 3 to 6 of 8). The snow test takes some murky or salty lakes for snow (area 25, Sudan).

## Checks

- All 2,651 map tiles were counted, 40,000 pixels in every cell. Summed to 0.1 degree, **not one share or mapped value differs from `facts/v1/cover.npz`**.
- `node --test cover_fine/test/reader.test.mjs`: every one of the 560 tiles gives exactly the encoder's numbers; on six tiles the shares are close to the exact ones and the mean of each class over the tile is right within 0.2 % (limit 0.5 %).
- The pushed files summed to 0.1 degree: 2.4 % of the land misplaced. World areas are right within 1 % (built 3 %). So this map can also stand in for `cover.npz` in the app.
- The first version failed the test on the class means. The cause was a real fault (cells at the edge of a tile weighted wrongly on the coarse levels); mending it took the error of the 5 MB map from 11.2 to 9.4 % at the same size. All figures here are from after that. After mending, the test on means was also changed to weigh all cells alike, because weighing by land makes every coast look wrong.

## Doubtful, wrong or not done

- **Fine texture is lost**: single villages, narrow rivers and small woods are often blurred over some cells. Compare "packed" and "exact" in the picture. Built hardly gains over the 0.1 degree map; the app has its own map of towns.
- The faults of WorldCover stay: grass and shrub mixed up in dry lands, too little crop. See `facts/README.md`.
- The colour error uses one mean colour per class. It says nothing about climate, season or the generator itself; **the generator has not been run on this map**.
- The "Lab" here is the plain distance (CIE 1976).
- Water was packed as a class of its own. Whether leaving it to the app's own lakes and coast would save much was not tried. Nor was a version that joins grass and shrub.
- The settings of the coder were tuned by hand on a few dozen tiles, on size against error only. The examiner was not used for that; it was looked at for the table above and for the choice between sizes.
- `docs/DATA.md` is not changed. The colour (WebP) in the packs of this branch adds up to 19.8 MB, not to the 9.3 MB named in the task; the app may have moved on since.

## Sources, licences, credit

| Source | Version | Licence | Credit line |
|---|---|---|---|
| ESA WorldCover 10 m, public S3 bucket of the maker | 2021 v200, doi 10.5281/zenodo.7254221 | CC BY 4.0 | © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| MODIS MCD43A4, Microsoft Planetary Computer (examiner only) | v061, 2019-2022 | open, no restriction on use or passing on | Schaaf, C., Wang, Z. (2021). MCD43A4 v061. NASA EOSDIS LP DAAC. doi:10.5067/MODIS/MCD43A4.061 |
| Colour per class, test blocks, colour matrix | this project, branch `colours` | see `colours/README.md` there | |
| Climate zones (choice of the areas) | `kgcpy` 1.1.8 | BSD package | Rubel et al. |

The map is changed from the source: averaged to shares and packed with loss. CC BY asks to say so. No source needed an account. Read on 26 December 2026.

## Run again

`pip install numpy scipy rasterio matplotlib pandas requests pillow kgcpy==1.1.8`, plus gcc. WORK is a folder with 4 GB free, COLOURS a checkout of branch `colours`, DEFS its `colours/v1/definitions.csv`. In `pipeline/cover_fine/`:

| step | time |
|---|---|
| `count.py WORK`, then `count.py WORK check` | 30 min on 4 processors, reads 124 GB; can be stopped and started again |
| `tiles.py WORK` | 1 min |
| `pack.py WORK DEFS 1500 write` | 1 min; other sizes without `write` |
| `compare.py WORK DEFS METHOD` | under 1 min each |
| `examiner.py COLOURS WORK areas`, then without `areas`, then `pack` | 10 min |
| `truth.py WORK DEFS 4500 3000 2200 1500 750` | 1 min, needs `pack.py` for each step first |
| `check_coarse.py`, `picture.py WORK` | 1 min |
