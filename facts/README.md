# Facts that decide what land looks like

World grids for the colour generator. They say what is on the land. They hold no colours. The makers of `cover`, `green`, `forest` and `soil` did look at satellite images to find out what stands where, but no colour value is passed on: only classes, shares and a plant index.

All files are in `facts/v1/`, together 51.2 MB. The programs are in `pipeline/facts/`, one small picture of each grid is in `facts/pictures/`.

## The grid

1800 rows x 3600 columns, cells of 0.1 degree. Row 0 is the northernmost (middle 89.95 N), column 0 the westernmost (middle 179.95 W). Same grid as `base.bin`. Layers come first: `[layer, row, column]`.

```python
z = np.load('facts/v1/cover.npz')
tree = z['share'][list(z['classes']).index('tree')] / 250     # 255 = no data: mask it first
```

All values are `uint8`. **255 is always "no data".** Every file carries its class list, its scale or a `decode` text, and `nodata`. Open sea is 255 everywhere: values are kept on land of the project's own map, on land seen by WorldCover, and on every cell touching either. The rim is there so that coasts can be blended; it is not a land mask.

## Files

| File | Layers | Read as |
|---|---|---|
| `cover.npz` | `share[11]`: tree, shrub, grass, crop, built, bare, snow_ice, water, wetland, mangrove, moss_lichen | v / 250 = share of the mapped pixels of the cell |
| | `mapped` | v / 250 = part of the cell WorldCover maps at all |
| `rain.npz` | `rain[12]`, January to December | mm of water per month = (v / 4)^2, mean of 1981-2010 |
| `green.npz` | `ndvi[12]` | plant index NDVI = v / 200 - 0.2, mean of 2015-2024, snow and cloud left out |
| `snow.npz` | `snow[12]` | v / 250 = share of days with snow on the ground, 2015-2024 north and 2009-2018 south of the equator |
| `soil.npz` | `carbon` | organic carbon, g/kg = (v / 10)^2 |
| | `clay`, `sand`, `stones` | clay and sand in % of weight, stones in % of volume = v / 2 |
| | `ph` | pH in water = v / 25 |
| | `wrb`, `wrb_share` | number of the most probable soil class in `wrb_classes` (30); its share of the cell = v / 250 |
| | `hematite_clay`, `goethite_clay`, `hematite_silt` | red and yellow iron oxide: % of the clay = v / 20, % of the clay = v / 5, % of the silt = v / 20 |
| `rock.npz` | `share[16]`, `mapped` | v / 250; names in `classes` |
| | `rock` | number of the leading class |
| `forest.npz` | `canopy[6]`: evergreen_needle, evergreen_broad, deciduous_needle, deciduous_broad, mixed, unknown | v / 250 = part of the cell under tree crowns of that kind, 2019. The six add up to the tree canopy |
| `salt_sand.npz` | `share[10]`: dunes, aeolian_other, loess, salt, playa, peat, alluvial, glacial, lake_marine, pyroclastic | v / 250 |
| | `mapped` | v / 250 = part of the cell where the source shows any loose ground |

Soil values are for the top 5 cm.

## Sources and licences

All were fetched on 26 December 2026. All allow derived data to be passed on. Those marked "credit" need the line shown wherever the data are used.

| File | Source and version | Licence | Credit line |
|---|---|---|---|
| cover | ESA WorldCover 10 m 2021 v200, doi 10.5281/zenodo.7254221, from the maker's public S3 bucket | CC BY 4.0, credit | © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| rain | CHELSA V2.1 climatologies 1981-2010, doi 10.16904/envidat.228 | CC0 1.0 | Karger et al., CHELSA V2.1 (asked for, not required) |
| green | NASA MODIS Terra MOD13A1 v061, doi 10.5067/MODIS/MOD13A1.061, copy in Microsoft's Planetary Computer | NASA: free to use and pass on | Didan, K. (2021), MOD13A1 v061, NASA LP DAAC |
| snow, north | IMS Daily Northern Hemisphere Snow and Ice Analysis, 4 km, version 1, doi 10.7265/N52R3PMC | US government, public domain; citation asked for | U.S. National Ice Center, IMS Daily Snow and Ice Analysis, NSIDC |
| snow, south | ESA Snow CCI, snow cover fraction on ground, AVHRR merged, v2.0, doi 10.5285/3f034f4a08854eb59d58e1fa92d207b6 | ESA CCI: any purpose, credit | Contains data of the ESA Climate Change Initiative, Snow_cci project |
| soil | SoilGrids 2.0, ISRIC, files of March and June 2022 (Poggio et al. 2021, doi 10.5194/soil-7-217-2021) | CC BY 4.0, credit | SoilGrids 2.0, ISRIC - World Soil Information |
| soil, iron | Goncalves Ageitos et al. 2023, doi 10.5281/zenodo.8091828, holding the tables of Journet et al. 2014 and Claquin et al. 1999 | CC BY 4.0, credit | Goncalves Ageitos et al. 2023, after Journet et al. 2014 and Claquin et al. 1999 |
| rock | USGS World Ecological Land Units 2015, doi 10.5066/P9WRNPTN; its rock layer is GLiM (Hartmann and Moosdorf 2012) | US government, public domain | USGS and Esri, World Ecological Land Units 2015; rock from GLiM, Hartmann and Moosdorf 2012 |
| forest | Copernicus Global Land Cover 100 m, collection 3, epoch 2019, v3.0.1, doi 10.5281/zenodo.3939050 | CC BY 4.0, credit | Buchhorn et al. 2020, Copernicus Global Land Service |
| salt_sand | Global Unconsolidated Sediments Map GUM v1.0, doi 10.1594/PANGAEA.884822 | CC BY 3.0, credit | Boerker et al. 2018, GUM v1.0, PANGAEA |

Used only for checking, not in any file: GPCC Climatology 2025 (Deutscher Wetterdienst), NOAA CDR of VIIRS NDVI, NASA MOD10A1 v061, Macrostrat, ESA Snow CCI north of the equator.

WorldClim and HydroRIVERS are not used.

## Where there is no data

The project's map has 2,149,804 land cells. 606,371 of them are Antarctica.

| File | Land cells without data | Where |
|---|---|---|
| cover | 608,038 | Antarctica; 1,665 cells north of 82.9 N (north Greenland, Ellesmere); 2 small southern islands |
| rain | 0 | |
| green | 674,703 in every month; without Antarctica 541,124 more in January, few in July | Antarctica; ice (of the other empty cells 93 % is snow and ice). In winter all snowy land of the north |
| snow | 10,266 (0.5 %) | cells the snow chart calls water: coasts and big lakes, small islands |
| soil | 676,156 (carbon), 670,611 (soil class), 713,362 (iron) | Antarctica; Greenland and other ice; big lakes. North of 60 S the empty cells are 86 % ice and 10 % water |
| rock | 613,148 | Antarctica; 6,053 cells north of 60 N, among them a hole inside the Greenland ice |
| forest | 641,177 | Antarctica; everything north of 80 N or that the maker leaves out in the Arctic (34,528 cells) |
| salt_sand | use `mapped` | share 0 with `mapped` 0 means "nothing shown", which can be bare rock or simply not mapped |

Nothing was filled in or guessed.

## Checks

`pipeline/facts/check.py` prints all of this. "Places" are spots whose ground is well known; the ones that came out wrong are listed.

### cover: 13 of 14 places

- Wrong: the Kalahari (25 S, 22 E) should be shrub; it is 69 % grass, 31 % shrub.
- **The small overview pictures inside the WorldCover files are not used.** Each overview pixel takes the most common class of the pixels below, so scattered trees and houses vanish. Checked on ten tiles: at 40 m, 0.6 % of a cell lands in the wrong class on average and 3.9 % at worst; at 80 m 1.7 % and 8.4 %; at 160 m 3.5 % and 13.5 %. In a piece of Punjab, trees fell from 11.8 % to 6.9 % at 320 m. So every 10 m pixel of all 2,651 tiles was counted (124 GB read).
- Land and sea: 25,482 cells are land on the project's map but mostly water here (lakes, coasts); 3,481 the other way round.
- Million km2: tree 44.5, grass 32.4, bare 22.6, crop 12.5, shrub 10.2, moss 3.2, ice 2.5 (without Antarctica), wetland 2.2, built 1.0, mangrove 0.2.
- Doubtful: crop is low (farm statistics give 15 to 16); much of the rest is counted as grass. Grass and shrub are often mixed up in dry lands. Fallow fields and pasture both count as grass.

### rain: 12 of 12 places

- Against rain gauges (GPCC, same years): the pattern agrees well (correlation 0.92 for the year), the amount does not. Land without Antarctica gets 915 mm here and 782 mm there.
- **Too wet, or gauges too dry, in mountains and cold lands.** Himalaya and Tibet 976 against 655 mm, Andes 1858 against 1440, Siberia 573 against 397, Congo 1766 against 1417, Amazon 2498 against 2371. The Sahara is the other way: 21 against 44 mm. Gauges are known to lose snow, so part of the gap is theirs.

### green: 11 of 12 places

- "Wrong": the Amazon at 4 S, 63 W is 0.63 to 0.69, expected above 0.7. That cell is 32 % river. Closed forest at 5 S, 65 W is never below 0.83. **Water inside a cell lowers the value**; divide it out with `cover.npz` if the green of the plants alone is wanted.
- Against another satellite (NOAA VIIRS, 2019 only): correlation 0.95 to 0.98 in January, April, July and October, middle difference 0.02.
- Made from ten years of 16-day pictures, only views the maker calls good or marginal, averaged from 1.85 km pixels.
- **In winter the north is empty.** Of the land cells without a value in January, 99 % have snow on more than 80 % of days. Around the edge of the snow, the mean comes from the few snow-free views, so it speaks for the snow-free ground and not for the whole month.
- The sensor's own limits: dense forest stops rising near 0.9, and bare desert reads about 0.1, not 0.

### snow: 12 of 12 places

- Northern snow is 44.3 million km2 in January, 28.8 in April, 2.6 in August. The usual long-term figures are about 47 in January and 3 in August.
- Against ESA Snow CCI in the north: correlation 0.94 to 0.97, but more snow here (January 0.57 against 0.47, November 0.46 against 0.34). Against NASA MODIS on 13 tiles: correlation 0.82 to 0.90, and much more here (February 0.81 against 0.43).
- Why: the chart used here only says snow yes or no for 4 km, so patchy snow counts as full. The satellites miss snow under trees, under cloud and in the polar night. **In dark forest the ground can be white while the view from above stays dark: combine it with `forest.npz`.**
- The two halves of the world come from different makers and years. They meet at the equator, where only a few high peaks have snow.
- Snow is the share of days, not depth.

### soil: 9 of 13 places

- Wrong: the Siberian peat at 60 N, 75 E is given as Albeluvisol (its carbon, 142 g/kg, is right); Taimyr as Cambisol, not frozen soil; the Kanto plain in Japan as Cambisol, not volcanic soil; the sand of the Rub al Khali is 54 % with 18 % stones, where it should be nearly pure sand.
- **Use dunes from `salt_sand.npz` in deserts, not the sand share from here.** SoilGrids is a model learned from soil pits, with few pits in deserts and in the Arctic. It also learned from climate and satellite layers, so it is not fully independent of them.
- Cambisols cover 17.8 % of the land; the class is often a "don't know".
- **The iron layers are weak.** They are one table value per soil unit, not measurements. Central Australia, one of the reddest places on Earth, has only 0.8 % hematite in its clay, Kansas 2.5 %. Good for a rough hint only. `hematite_silt` exists for dry lands only (677,852 cells). No open world map of soil colour was found.

### rock: 12 of 13 places

- Wrong: the Columbia Plateau (46.5 N, 119.5 W) is 87 % sandstone and shale; it should be basalt.
- Against Macrostrat at random land points, by broad group: 87 % agree. Sediment 354 of 377, volcanic 32 of 41, metamorphic 37 of 55, deep-seated (granite and the like) 20 of 37.
- State and country borders show as steps, mostly in the USA and Canada, because the source glued national maps together.
- The USGS table gives class 14 the same name as class 1, "Unconsolidated Sediment". By its place in GLiM's list and on the map it is water, so it is called `water` here.

### forest: 12 of 12 places

- The sum of all kinds agrees with the tree share of `cover.npz` (another satellite, another year): correlation 0.97, mean 0.29 against 0.33.
- **A quarter of all canopy is of unknown kind**: 10 % in dense forest, 61 % where trees cover less than half of the cell. The maker did not name a kind there. Taking the kind of the nearest named forest is a fair guess, but that would be a guess, so it is not done here.

### salt_sand: 10 of 12 places

- Wrong: the Vasyugan bog in Siberia is shown as river ground, and the Ganges plain as "undifferentiated" (so it has `mapped` 1 and all shares 0).
- Million km2: river ground 15.6, glacial ground 14.2, other blown sand 5.9, loess 4.9, dunes 3.8, lake and sea ground 2.5, peat 0.8, salt 0.6, volcanic ash 0.1, playa 0.05.
- **Peat is far too small** (true value 3 to 4). Do not use it as a peat map; see the list below.
- Dunes and other blown sand are split differently from country to country: the Namib sand sea is "aeolian_other". Take the two together for sand. In Central Asia some edges are straight lines from map sheets.
- Dunes can be overgrown: `cover.npz` is 64 % bare on dunes and 50 % bare on salt.
- The meaning of the map's two-letter codes was read from the descriptions inside the file; no separate key was found.

## Missing

- **Lava fields:** no open world map found. Volcanic rock from `rock.npz` together with bare ground from `cover.npz` can stand in.
- **Soil colour:** none found, only the weak iron table.
- Antarctica has rain and snow only.

## Hosts and sources that did not work

- GLiM from its own makers: the file on PANGAEA is broken there, and the full map has no written licence. Hence the USGS copy.
- NASA Earth Observations (monthly pictures) is switched off. MOD13C2 and other NASA monthly grids need an account. Hence the MODIS tiles from the Planetary Computer.
- `globalland.vito.be` and `n5eil01u.ecs.nsidc.org` could not be reached. The new CHELSA address refused; the older one works.

## Running it again

```bash
python3 -I pipeline/facts/cover.py WORK_DIR facts/v1
```

The other programs are called the same way: `rain.py`, `green.py`, `snow.py`, `soil.py`, `rock.py`, `sand.py`, `forest.py`. The first lines of each say what must be in `WORK_DIR` and what it fetches by itself. `cover.py` comes first, because the others take their land from it. They need numpy, scipy, pillow, rasterio, netCDF4, fiona, pyproj, h5py and a C compiler. About 200 GB are read in all, so run them on a machine with fast internet. `overviews.py` is the check of the WorldCover overviews, `second.py` fetches the second sources, `check.py` makes the numbers and pictures.

## More facts worth having (not fetched)

| Fact | Source | Size | Licence |
|---|---|---|---|
| Burnt land | NASA MCD64A1 v061, 500 m, monthly | large; readable by tile on the Planetary Computer | NASA: free to use and pass on |
| Burnt land | Global Fire Atlas, update, Zenodo 17669692 | 8.0 GB | CC BY 4.0 |
| Crop kind | CROPGRIDS, 173 crops, figshare 22491997 | 948 MB | CC BY 4.0 |
| Crop kind | SPAM 2020, Harvard Dataverse DVN/SWPENT | 50 to 150 MB per file | own terms, to be read first |
| Irrigated land | Area Equipped for Irrigation 1900-2015, Zenodo 7809342 | about 20 MB per year | CC BY 4.0 |
| Irrigated land | FAO map GMIA v5 | small | no clear licence found: leave out |
| Peat | PEATMAP, doi 10.5518/252 | 366 MB | CC BY 4.0 |
| Peat | Peat-ML, Zenodo 7352284 | 72 MB | CC BY 4.0 |
| Peat, bare rock, bare sand | Ensemble maps at 1 km, Zenodo 19731872 | 36, 64 and 55 MB | CC BY 4.0 |
| Wetland kinds | GLWD v2, figshare 28519994 | 8.2 GB | CC BY 4.0 |
| Iron oxides seen from space | NASA EMIT L3, 0.5 degree, dry lands, doi 10.5067/EMIT/EMITL3ASA.001 | small | NASA: free, but needs a free account |
| Iron in African soil | iSDAsoil, 30 m | large | CC BY 4.0 |

Best next steps: Peat-ML or the 1 km peat map (mends the biggest hole here), then EMIT for the red of deserts, then irrigated land.
