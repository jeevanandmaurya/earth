# Land colours, version 1

What colour real land has, measured from two satellites, to test a generated land colour against. Built 26 December 2026 by the programs in `pipeline/colours/`. All colours are **linear sRGB surface reflectance**: a perfect white sheet is 1, 1, 1; no air, no gamma. For the screen, apply the sRGB curve last.

![patches](v1/patches.png)

| File in `v1/` | What it is |
|---|---|
| `samples.csv.gz` | 9,291 points of one pure cover, 50,965 readings in single months (Sentinel-2) |
| `target_MM.npz` | true land colour of the world in month MM, 0.1 degree (MODIS) |
| `definitions.csv` | mean colour and spread per cover, climate group and season, from training points only |
| `bare_ground.csv` | bare ground against climate, rock class and soil facts |
| `explained.json` | how much of the test points these facts explain |
| `blue_marble_check.json` | the app's `season_0..3.webp` against the target |
| `sensors_check.json` | Sentinel-2 against MODIS |
| `test_blocks.csv` | blocks of 10 x 10 degrees; **blocks marked `test` must never be used for fitting** |
| `bands_to_srgb.json` | matrices from satellite bands to linear sRGB, with their test |

```python
import numpy as np, pandas as pd
z = np.load('colours/v1/target_07.npz')                       # needs Python's lzma, part of every normal install
rgb = z['rgb'].astype('f4') / z['scale']; rgb[z['rgb'] == 65535] = np.nan     # 1800 x 3600 x 3, row 0 north, column 0 west; scale 5000
snow = z['snow']                                              # per cent of readings with snow, 255 = no data
d = pd.read_csv('colours/v1/samples.csv.gz', keep_default_na=False); fit = d[d.part == 'train']
```

## A. The points

One ESA WorldCover 2021 class fills at least 95 % of the 100 x 100 m and 90 % of the 200 x 200 m around each point; patches are at least about 480 m wide. Points are dealt out evenly over climates (by the square root of their area) and blocks: all 31 climate codes, 345 of 354 land blocks. The climate is that of `kgcpy`, the project's own source, with the codes of `data/biosphere/biomes.yaml`. 71 blocks, a fixed fifth, are `test`: 1,775 points against 7,516 for training.

| cover | points | with 4+ months | mean r, g, b |
|---|---|---|---|
| tree | 1,898 | 1,847 | 0.046, 0.043, 0.019 |
| shrub | 654 | 644 | 0.110, 0.080, 0.049 |
| grass | 1,390 | 1,337 | 0.118, 0.087, 0.052 |
| crop | 1,596 | 1,582 | 0.126, 0.091, 0.054 |
| built | 454 | 448 | 0.177, 0.145, 0.115 |
| bare | 1,601 | 1,407 | 0.266, 0.186, 0.122 |
| snow and ice | 441 | 408 | 0.834, 0.843, 0.844 |
| wetland | 569 | 508 | 0.071, 0.056, 0.032 |
| mangrove | 351 | 339 | 0.044, 0.044, 0.018 |
| moss and lichen | 337 | 196 | 0.098, 0.078, 0.057 |

8,716 points have four or more clear months; the column `months` tells how many. Columns: `B02` to `B11` reflectance; `r g b` by the matrix; `sd_*` spread of the 100 pixels; `clear` clear pixels out of 100 (always 100: a reading with any other was not taken); `sun` height in degrees; `baseline` of the processing.

**Cleaning.** Sen2Cor's scene classes must be clear on all of the 100 m and nearly all of the 300 m around. Then 321 readings with snow, 1,579 with haze the scene classes had missed and 75 out of range were dropped (3.7 %). From baseline 04.00 on, 1000 is taken off the numbers. Test: at the same points, scenes with and without that offset differ by less than 0.007 in red, green and blue for tree, crop, bare and built.

**From bands to colour.** The true colour of a spectrum is reflectance x daylight D65 x the CIE 1931 observer. A matrix from blue, green, red was fitted on 470 spectra of plants, soils, building materials, snow and water (USGS library) and tested on spectra left out: median error 1.8 dE for Sentinel-2 and 1.2 for MODIS (3.8 and 2.3 if the bands are simply used as red, green, blue), brightness within 0.3 % and 0.6 %. The matrix has to guess the deep blue below 440 nm, so blue is the least certain channel. Vivid paints are clearly worse; they were left out of the fit.

## B. The target

MODIS MCD43A4: seen from straight above, sun at its noon height, clouds taken out, days 8 and 23 of each month of 2019 to 2022, averaged. **Snow is in the picture** as it lay in those years; `snow` tells where. No data: sea, polar night, always cloudy. Values are rounded to 1 % of themselves. Lakes keep their water colour.

| month | cells with data | land north of 60 S without data |
|---|---|---|
| 1 | 1,773,692 | 343,932 |
| 2 | 2,059,583 | 95,306 |
| 3 | 2,064,310 | 3,135 |
| 4 | 1,654,099 | 865 |
| 5 | 1,548,374 | 866 |
| 6 | 1,546,397 | 2,824 |
| 7 | 1,543,227 | 5,994 |
| 8 | 1,560,277 | 6,086 |
| 9 | 1,784,877 | 3,228 |
| 10 | 2,101,324 | 51,264 |
| 11 | 1,900,508 | 253,771 |
| 12 | 1,707,456 | 430,091 |

In winter the missing land is the polar night. A few values, for example `r, g, b` in July: Sahara (24 N 10 E) 0.39, 0.26, 0.16; Amazon (4 S 62 W) 0.042, 0.046, 0.015; Simpson Desert (25 S 137 E) 0.22, 0.08, 0.03; Greenland (72 N 40 W) 0.96, 0.97, 0.99.

### Is it right? Two satellites compared

| | Sentinel-2 / MODIS in r, g, b | typical difference in brightness |
|---|---|---|
| bare ground in deserts | 1.04, 1.07, 1.15 | 11 % |
| grass | 1.08, 1.07, 1.21 | 18 % |
| crop | 1.09, 1.07, 1.20 | 24 % |
| tropical forest | 0.87, 0.91, 1.08 | 19 % |
| boreal forest, no snow | 0.83, 0.85, 0.76 | 22 % |
| ice sheets | 1.13, 1.10, 1.10 | 13 % |

Part of this is real: a pure 100 m patch against a mixed cell of 11 km, and another height of the sun. As a rule **do not chase differences below about 10 % on bright land or 20 % in forest and in blue**: the examiners themselves disagree by that much.

### The Blue Marble pictures of the app are not true reflectance

Brightness of the pictures divided by true brightness, land without snow in either, inland only:

| climate | January | April | July | October | red / green, true and picture (July) | blue / green, true and picture (July) |
|---|---|---|---|---|---|---|
| rainforest | 0.51 | 0.47 | 0.47 | 0.47 | 0.95, 0.53 | 0.37, 0.18 |
| savanna | 0.74 | 0.74 | 0.68 | 0.75 | 1.25, 1.00 | 0.43, 0.28 |
| subtropical | 0.74 | 0.76 | 0.67 | 0.72 | 1.18, 0.90 | 0.46, 0.27 |
| highland | 0.71 | 0.68 | 0.69 | 0.73 | 1.29, 1.26 | 0.46, 0.34 |
| oceanic | 0.75 | 0.70 | 0.64 | 0.66 | 1.17, 0.84 | 0.45, 0.27 |
| continental | 0.95 | 0.97 | 0.72 | 0.86 | 1.13, 0.82 | 0.42, 0.27 |
| boreal | 0.98 | 1.26 | 0.64 | 1.47 | 1.07, 0.77 | 0.39, 0.29 |
| tundra | 1.18 | 1.07 | 1.10 | 1.23 | 1.31, 1.18 | 0.58, 0.53 |
| mediterranean | 0.87 | 0.92 | 0.95 | 0.92 | 1.38, 1.33 | 0.55, 0.40 |
| steppe cold | 1.00 | 1.04 | 1.03 | 1.01 | 1.40, 1.34 | 0.58, 0.46 |
| steppe hot | 0.97 | 1.02 | 1.03 | 1.07 | 1.50, 1.44 | 0.52, 0.42 |
| desert cold | 1.28 | 1.22 | 1.20 | 1.22 | 1.43, 1.34 | 0.61, 0.55 |
| desert hot | 1.32 | 1.34 | 1.35 | 1.37 | 1.68, 1.51 | 0.51, 0.53 |

- **The contrast is stretched.** Averaged over the world the pictures are only 5 to 10 % too bright, but that hides two opposite errors: rainforest climates are about **half** as bright as they should be, the other green climates about two thirds to three quarters (July), hot desert is about **a third too bright**. No single factor mends that.
- **The tint is wrong too**: less red against green everywhere (rainforest 0.53 instead of 0.95) and less blue in all green climates, so forests are far too green and too saturated.
- **The pattern is good in deserts** (correlation 0.97; divide by 1.35 and the typical cell is right within 7 %), fair in forests, weak in autumn in the boreal zone (0.29), where the snow of one year decides.
- Snow is about right (0.96 to 1.09 over all). 0.5 to 2.4 % of the snow-free cells show snow in the pictures, from 2004.

**So: do not fit to `season_0..3.webp`; use `target_01`, `_04`, `_07`, `_10`.** The pictures sit on the same grid (4096 x 2048 instead of 3600 x 1800). All numbers, with medians and correlations: `blue_marble_check.json`.

## C. First definitions

Test points only, never seen in fitting; one value per point and season. R2 is the share of the variation explained; dE is colour distance (2 is barely visible).

| known | R2 brightness (log), all | the same without snow and ice | R2 tint, without snow | median dE | median brightness error |
|---|---|---|---|---|---|
| climate only | 0.38 | 0.37 | 0.17 | 8.9 | 36 % |
| cover only | 0.79 | 0.66 | 0.24 | 7.1 | 26 % |
| cover + climate | 0.82 | 0.70 | 0.33 | 6.8 | 25 % |
| **cover + climate + season = `definitions.csv`** | **0.83** | **0.73** | **0.36** | **6.5** | **24 %** |
| learned from cover, climate code, month, latitude | 0.84 | 0.74 | 0.32 | 6.5 | 22 % |
| the same + soil and rock | 0.86 | 0.76 | 0.38 | 6.3 | 21 % |

(dE and brightness error without snow and ice.)

**In plain words.** Cover does most of the work, climate and season add little on top. Brightness is explained to about three quarters, **tint only to about a third**. A learning machine with the same facts does hardly better than the table, so the table is not the bottleneck: facts are missing. Of the variation in brightness (snow left out) 70 % lies between the cells of the table, 20 % between points of one cell, 10 % between months of one point.

Inside one class little is explained (R2 of brightness): shrub 0.40, grass 0.29, tree 0.26, mangrove 0.24, wetland 0.21, **crop 0.14, moss 0.13, bare 0.12, built 0.06**. What is missing, most likely: for bare ground the kind and colour of rock and sand (iron, salt, lime); for crops what stands on the field that week; for grass and shrub how much soil shows between the plants; for towns the roofs.

A season is the local one (the southern half moved by six months); in the tropics "summer" is mostly the rainy half. Empty combinations had fewer than 8 training points: use the row with season `*`, then the one with climate `*`.

### Bare ground

1,300 training and 301 test points. Clear trends, in the median: more carbon means darker and greyer (brightness 0.22 to 0.13, red over blue 2.6 to 1.6 from the poorest to the richest fifth); the more alkaline, the brighter and redder; limestone (0.22) and sandstone (0.21) bright, basalt (0.11) and schist (0.09) dark. Clay, sand and stones say almost nothing by themselves. **On the test points this explains little**: brightness 0.15 from climate, 0.09 from rock class, 0.22 from soil, 0.30 from all together; tint 0.34. A real map of rock types and of soil minerals is the first thing to try.

## What is missing or doubtful

- **WorldCover makes mistakes** (its makers give about 77 % overall accuracy), most in shrub, wetland and moss. Wrong labels sit in the spread and in the unexplained part.
- **Only large pure patches** are measured: built means dense towns and industry, not villages; small fields and mixed land are missing.
- **Haze** too thin to notice remains, most in the wet tropics; it makes dark forest a little brighter and bluer.
- **Months are uneven**: January, April, June, July, September and October are well filled, February, March, November and December hardly. The seasons are safe, single months are not.
- **Far north**: rarely four months without snow and with the sun above 15 degrees, hence the short count for moss. **Antarctica** has no sample points (WorldCover ends at 60 S) but is in the target.
- Sentinel-2 looks in mid-morning and is not corrected to noon. Slopes are corrected by Sen2Cor, not perfectly.
- Snow can read above 1, because it does not scatter light evenly and slopes face the sun: 217 of 2,405 snow readings above 1.05, and at most 0.05 % of the target cells above 1, all polar. Clip at 1 for a picture.
- MODIS beside coasts and gaps is taken from less certain averages, used only where nothing better exists.
- The soil facts are themselves modelled, partly from satellite pictures, at 5 km. The rock class is the project's own coarse, hand-made map.

## Sources

| Source | Version, date | Licence | Credit line |
|---|---|---|---|
| Sentinel-2 Level-2A, processed by Esri, from Microsoft Planetary Computer | scenes 2020-2022, read December 2026 | free, full and open, changes and passing on allowed (Regulation (EU) 1159/2013) | Contains modified Copernicus Sentinel data 2020-2022 |
| MODIS MCD43A4, from Microsoft Planetary Computer | v061, 2019-2022 | open, no restriction on use or passing on | Schaaf, C., Wang, Z. (2021). MCD43A4 v061. NASA EOSDIS LP DAAC. doi:10.5067/MODIS/MCD43A4.061 |
| ESA WorldCover | 2021 v200, 28 October 2022 | CC BY 4.0 | (c) ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. doi:10.5281/zenodo.7254221 |
| USGS Spectral Library | 7a, 2017 | US public domain | Kokaly et al. 2017, doi:10.5066/F7RR1WDJ |
| SoilGrids, 5 km | 2.0, 0-5 cm mean | CC BY 4.0 | Poggio et al. 2021, ISRIC, doi:10.5194/soil-7-217-2021 |
| Climate zones | `kgcpy` 1.1.8 | BSD package | Rubel et al. |
| Rock class, land mask, Blue Marble | this project, `docs/DATA.md` | see there | NASA for Blue Marble |
| Band filters; observer and daylight | `Py6S` 1.9.2; `colour-science` 0.4.7 | tools only, nothing of them is passed on | |

NASA's own policy page did not open from here; the MODIS terms are those given in the Earthdata and Earth Engine catalogues. No source needed an account and no host was blocked. MCD43C4, the same data ready made at 0.05 degrees, needs an Earthdata login and was not used.

## Run again

`pip install -r pipeline/colours/requirements.txt`, set `COLOURS_WORK` to a folder with 1 GB free (default `test/colours`, ignored by git), then in `pipeline/colours`: `fit_srgb.py`, `scan_cover.py` (3 min), `choose_points.py` (2 min), `read_sentinel.py` (40 min), `build_samples.py`, `read_modis.py` (30 to 45 min), `build_target.py`, `definitions.py`, `check_sensors.py`, `patches.py`. Both readers can be stopped and started again. The random choices are fixed by one seed in `common.py`.
