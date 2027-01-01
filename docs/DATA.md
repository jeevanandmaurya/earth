# Data

## Sources and licences

| Used for | Source | Terms |
|---|---|---|
| Land height, 15 arc seconds (515 of 690 tiles) | USGS / NGA GMTED2010, mean | public domain, credit USGS and NGA |
| Named summits: place and height | GeoNames | CC BY 4.0, credit geonames.org |
| Steep mountains where GMTED2010 has gaps (6.65 million cells), outlines of some famous rocks | Copernicus WorldDEM-30 (GLO-90 and GLO-30) | free to use, change and pass on with the notice below |
| Outlines of the other famous rocks | SRTM and USGS 3DEP, 1 arc second, via Terrain Tiles on AWS | public domain, credit NASA and USGS |
| River centre lines and widths | GRWL (Allen and Pavelsky 2018) | CC BY 4.0, credit the authors |
| Direction and flow of rivers; lines where GRWL has none | RiverATLAS 1.0 (Linke et al. 2019) | CC BY 4.0, credit the authors |
| Land height elsewhere and at one minute | GEBCO_08 / NASA Visible Earth, 21600x10800, 8 bit | public domain, credit GEBCO and NASA |
| Seabed, summits, smoothing | NOAA ETOPO5 (via NOAA-PMEL FerretDatasets) | public domain |
| Land mask | GLOBE via `global-land-mask` | MIT |
| Night lights | NASA Black Marble 2016 | public domain, credit NASA |
| Plant cover, 11 classes at 1/60 degree | ESA WorldCover 2021 v200 | CC BY 4.0 |
| Soil, iron, rock, blown sand, forest kinds, rain, greenness, snow | SoilGrids 2.0, Goncalves Ageitos 2023, World Ecological Land Units 2015 (GLiM), GUM 1.0, Copernicus Global Land Cover 2019, CHELSA 2.1, MODIS MOD13A1, IMS and ESA Snow CCI | see web/credits.txt |
| Climate zones | Koppen-Geiger maps (Rubel et al.) via `kgcpy` | BSD package; cite the authors |
| Monthly temperature | ERA-Interim 2005 sample from NCAR GeoCAT-datafiles | ECMWF attribution |
| Roads: motorway, trunk, primary, secondary (`web/assets/roads`) | OpenStreetMap, through the Overture Maps transportation extract; road numbers from the planet file of 21 December 2026 by way id | ODbL 1.0: credit © OpenStreetMap contributors and Overture Maps Foundation, the files stay under ODbL |
| Street and house patterns of towns (`web/assets/patterns.bin`) | Measured from Overture Maps transportation and buildings, release 2026-12-16.0 (OpenStreetMap, Microsoft, Google Open Buildings, Esri Community Maps and others), and GHSL R2023A; see `town_patterns/README.md` | ODbL 1.0; full credit in web/credits.txt |
| State and district of places (`web/assets/tree.bin`) | GeoNames admin codes; gaps filled from Overture division outlines, in countries that pass a check (list: `docs/research/districts.json`) | CC BY 4.0; outlines ODbL 1.0 |
| Coast, lakes, towns, railways, peaks, places | Natural Earth 1:10m | public domain |
| Rock regions, playas, reefs, glaciers | Natural Earth 1:10m | public domain |
| Volcanoes (place, height, type) | NOAA / Smithsonian GVP list, via plotly/datasets | credit NOAA and Smithsonian |
| Places: names and positions | GeoNames `allCountries.zip` of 24 December 2026, 422.6 MB, download.geonames.org | CC BY 4.0, credit GeoNames |
| Built-up land, hole filling, size of places | GHSL R2023A, European Commission JRC: GHS_BUILT_S E2020 (2,057 MB) and GHS_BUILT_H ANBH E2018 (1,621 MB), 100 m Mollweide, from JRC's own bucket `jrc-ghsl.s3.eu-central-1.amazonaws.com` (`ghs-built-s/r2023a/54009/100m/2020/`, `ghs-built-h-anbh/r2023a/54009/100m/2018/`) | CC BY 4.0, credit the European Commission, JRC |
| People, building height, workplaces, age of towns (`web/assets/world.bin`) | GHSL, European Commission JRC: GHS-POP, GHS-BUILT-S, GHS-BUILT-V R2023A for 2020, GHS-LAND R2022A, GHS-AGE R2025A, 1 km; see `docs/cloud/world-stats.md` | CC BY 4.0 |
| Stars | d3-celestial star catalogue (HIP) | BSD-3 |

Copernicus notice, to be kept with anything made from these heights: Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. Whoever passes these files on has to pass this notice on too.

RiverATLAS stands in for HydroRIVERS, whose licence does not allow passing it on in this way. WorldClim was left out on purpose: it does not allow redistribution.

## Rebuild

`pipeline/build_landmask.py RAW` then `pipeline/build_rasters.py RAW web/assets` then `pipeline/pack.py web/assets`, then `pipeline/build_forms.py RAW web/assets` (30 s, can be rerun alone), then `npm run data`. Needs numpy, opencv, netCDF4, Pillow, gcc and about 6 GB of memory. File names expected in RAW are at the top of each step.

Then the finer heights, patched into packs that exist because the raw files above are not kept: `python3 pipeline/build_land.py OLD_ASSETS GMTED.npy WORK web/assets` (5 min; OLD_ASSETS are the assets of commit `origin/next` before this step), then `python3 pipeline/build_tops.py allCountries.txt GMTED.npy web/assets` (30 s), then `npm run data`.

Mending and rivers. Before `build_land.py`: `python3 pipeline/mend_gmted.py GMTED.npy PATCH.npz`, then the same with `apply` (15 min; changes GMTED.npy). After `build_tops.py`: `python3 pipeline/rivers_raw.py grwl|atlas` makes the two inputs, then `python3 pipeline/build_rivers.py GRWL.npz ATLAS.npz WORK docs/features/water.yaml web/assets` (1.5 min; WORK is the folder of `build_land.py`; it can be repeated on its own). `build_land.py` takes the rivers from OLD_ASSETS, so rivers always come last. If they must be smaller, raise WMIN, QMIN and QFLOW at its top.

Famous rocks: `python3 pipeline/build_rocks.py docs/features/land.yaml CACHE data/geosphere/named_rocks.yaml`, then `npm run data`. It draws the rows of `named_shapes` that have `top_m`.

## Layout

`base.bin` (gzip): whole maps of the Earth, 3600x1800 cells, row 0 in the north, read by `web/src/basefile.js`, written by `tools/base.mjs` (the scripts in `pipeline/` go through `pipeline/basefile.py`). `u32 'BAS2'`, then the smooth maps height int16 (sign x sqrt|m| x 8), relief uint8 (sqrt x 6) and climate uint8. Each cell is guessed from its neighbours left (L), above (U) and above left (A): the smaller of L and U if A is at least as large as both, the larger if A is at most as large as both, else L + U - A. Kept is the miss, as 2m or -2m-1, in one byte (255: it stands in the list of large misses), in the stream for the roughness |L-A| + |U-A| + |U - above right|. A block is `u32` length of every stream, `u32` number of large misses, the streams, the large misses (low bytes, high bytes). Then water level int16 (0 sea, -32000 dry basin), rock class (low 4 bits, order of `rocks.yaml`; +16 = under ice in the last ice age), zone (1-based order of `zones.yaml`, 0 none) and glacier share (x 248) as runs of equal cells: `u32` runs, `u32` bytes, the lengths in 7 bits a byte, the values. Then 12 x 180 x 360 int8 sea-level temperature in half degrees, each month as the change of its west-east steps from the month before. Last, written with rock, zone and glaciers by `pipeline/build_forms.py`: `u32` volcano count, `u32` reef count; volcanoes as 4 x f32 (lat, lon, height m, kind: 0 strato, 1 shield, 2 caldera, 3 small cone); reefs as `u16 n, u16 closed, i32 lon, i32 lat` (1e-4 degrees) then n-1 pairs of `i16` steps. **Changing the order of rocks or zones, or any `where`, needs a rerun of build_forms.py.**

`cover.bin`: for every block of 15 km the share of each kind of land (the start of a map tile as `web/src/cover.js` reads it). `growth.bin`: the function that grows the land from its causes, and for each map tile what no cause tells, see GROWTH.md: u32 n, n bytes of the function (`Net::read` in `pipeline/grow/src/net.rs`), u32 count, count x { u8 tx, u8 ty, u16 0, u32 bytes }, the bytes. `facts.bin`, `rules.json`: facts at 0.2 to 1 degree and the rules that turn them into the colours of 11 surfaces (`web/src/landcolor.js`). `web/src/land.js` mixes them by cover and adds snow; the globe comes live out of the same files (`web/src/globeworker.js`), no picture of it is shipped.

`packs/X_Y.bin`: 3x3 tiles of 7.5 degrees. `u32 count`, then per tile `u8 tx, u8 ty, u16 0, u32 offset, u32 length, u32 coverOffset, u32 coverLength` (now 0: the map of plant cover that stood here is grown, see GROWTH.md). A tile is `u32 waveletLength`, the wavelet stream (454x454 residual), then gzip of: climate 227x227 (delta), water level 227x227 (delta int16), urban share 227x227 (delta), `u32` size and polylines `u16 width|flags, u16 n, n x (u16, u16)`; bit 15 marks a road, bit 14 a railway.

Rivers: in tiles with fine heights the polylines hold one block `u16 0x2000, u16 count, u32 size`: count x u16 points, count x i32 x0, count x i32 y0, then for all points of the tile dx, dy, dWidth, dHeight as u16 (lowest bit = sign; width and height start from 0 in every river). Every quantity is stored low bytes first, then high bytes. Places in 1 / 2^17 tile (6 m), widths in metres, water surface in quarter metres, points running downstream. Other tiles keep the old polylines.

Fine heights: flag bit 0 in the pack's u16 says that `u32 length` and a fine stream follow the wavelet stream. Stream: `u8 step / 4` of the one-minute level, `u8 0`, `u16 n`, n summits (`i16 x * 8, i16 y * 8, i16 height, u16 crater radius`), 16 x `u32 length | (step / 4) << 24`, then 16 blocks of 454x454 in whole half metres: a difference to the cubic prediction from the one-minute level.

`places.bin`: `PLC1`, u32 length of the JSON, u32 length of the whole head, JSON (letters, code depths, starting weights, countries), then per area 4 x u32 (offset; places + key area << 16; home country; crc32), the cuts of the world depth first (0xffffffff = an area, else axis << 31 | coordinate), 2,049 offsets of the built-up tiles; then the areas and the tiles. One unit is 360 / 2^18 degrees (153 m). Built by `pipeline/build_built.py RAW` then `pipeline/build_places.py RAW web/assets` (needs numpy, scipy, rasterio, Pillow, gcc), which also writes `tests/places.json` and `docs/research/coverage.md` with its maps; coder `pipeline/places.c`, reader `web/src/places.js`. **Changing one of these two means changing both.**

`roads/X_Y.bin`: the same squares as the packs, 12 x 12 cells of 1.875 degrees in rows from the north. `RDS1`, u16 length of the notice, u16 0, the notice, 148 x u32 (144 cell sizes, 0 = no road; size of the gzip part; 3 x 0), the gzip part, then the cells. The gzip part holds for every cell with road four varint lengths, then all road numbers (one a line, in the order they first appear), all edge bytes (4 bits for each loose end near the border: 0 = ends there, else its place on the border minus the nearest tick plus 8), all side bits (1 = the second carriageway is left of the line), all spans (varint gap and length * 2 + tunnel, in steps of 4 units along all lines of the cell). A cell is a range-coded stream: junctions and lines, each line a chain of steps (16 lengths, a sideways number), whole numbers only; one unit is about 3.1 m. Reader: `web/src/roads.js`; writer: `pipeline/pilot/roads.c`.

`roads/index.bin` (gzip): 8192 u16 starting chances, 8192 u8 how sure they are, 96 x (u32 width, u32 height) of a cell in units by row, 128 bytes: which files exist.

`tree.bin`: `TRE1`, u32 length of the gzip part, that part, then one range-coded stream per area of `places.bin`. The gzip part: u32 units, u32 areas, u32 bytes of names, 1024 u16 + 1024 u8 starting chances, a depth for every unit (0 country, 1 state, 2 district, in tree order), u16 stream lengths, names. Reader: `web/src/units.js`.

Railways: one block `u16 0x2001, u16 count, u32 size` a tile: counts, first x, first y (u16), then dx and dy as u16 with the sign in the lowest bit; 1/21845 tile.

Rebuild roads and tree (needs the downloads named in `pipeline/pilot/README.md`): `MAP_WORK=folder python pipeline/build_tree.py`; `python pipeline/roads/ids_fetch.py`, `refs_fetch.py`, `join_refs.py`, then `build.py nets`, `match`, `pack`, `write`; `python pipeline/repack.py web/assets`; `npm run data`; `python pipeline/check_tree.py` and `python pipeline/check_roads.py`.

## Known limits

- Roads are within 50 m of the real line, usually about 14 m. Tertiary and smaller roads are not in the map; streets in towns are invented.

- Height is real to about 460 m (median error 6.5 m, 95 % within 40.5 m of GMTED2010), in Greenland and Antarctica to about 1.85 km. Anything finer is plausible, not surveyed. That error is against the mended GMTED2010, itself not perfect.
- Rivers under about 150 m wide are kept only if they carry 60 m3/s or more (25 if the old map had them). About a quarter of the lines come from RiverATLAS; their width is an estimate from the flow. A surface that would run uphill is flattened, so some reaches stand above or below the ground beside them (5 % by more than 12 m below or 20 m above).
- The Danube in Vienna is 466 m wide, New Danube included (285 m without it); the Sumida in Tokyo is missing.
- 23 famous rocks have an outline in 24 directions: no overhangs, no holes. Fitz Roy and Makalu are still 650 and 300 m too low.
- Streets and buildings are invented inside real urban outlines.
- Temperature comes from a single year, 2005.
