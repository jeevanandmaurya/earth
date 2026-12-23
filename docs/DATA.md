# Data

## Sources and licences

| Used for | Source | Terms |
|---|---|---|
| Land height | GEBCO_08 / NASA Visible Earth, 21600x10800, 8 bit | public domain, credit GEBCO and NASA |
| Seabed, summits, smoothing | NOAA ETOPO5 (via NOAA-PMEL FerretDatasets) | public domain |
| Land mask | GLOBE via `global-land-mask` | MIT |
| Satellite colour, 4 seasons; night lights | NASA Blue Marble Next Generation, Black Marble 2016 | public domain, credit NASA |
| Climate zones | Koppen-Geiger maps (Rubel et al.) via `kgcpy` | BSD package; cite the authors |
| Monthly temperature | ERA-Interim 2005 sample from NCAR GeoCAT-datafiles | ECMWF attribution |
| Coast, lakes, rivers, towns, roads, railways, peaks, places | Natural Earth 1:10m | public domain |
| Rock regions, playas, reefs, glaciers | Natural Earth 1:10m | public domain |
| Volcanoes (place, height, type) | NOAA / Smithsonian GVP list, via plotly/datasets | credit NOAA and Smithsonian |
| Stars | d3-celestial star catalogue (HIP) | BSD-3 |

WorldClim was left out on purpose: it does not allow redistribution.

## Rebuild

`pipeline/build_landmask.py RAW` then `pipeline/build_rasters.py RAW web/assets` then `pipeline/pack.py web/assets`, then `pipeline/build_forms.py RAW web/assets` (30 s, can be rerun alone), then `npm run data`. Needs numpy, opencv, netCDF4, Pillow, gcc and about 6 GB of memory. File names expected in RAW are at the top of each step.

## Layout

`base.bin` (gzip): 3600x1800 grids in order: height int16 (sign x sqrt|m| x 8, horizontal delta, low bytes then high bytes), relief uint8 (sqrt x 6, delta), climate uint8 (delta), water level int16 (delta; 0 sea, -32000 dry basin), then 12 x 180 x 360 int8 sea-level temperature in half degrees. Then the ground atlas, written by `pipeline/build_forms.py`: three more 3600x1800 uint8 grids (delta): rock class (low 4 bits, order of `rocks.yaml`; +16 = under ice in the last ice age), zone (1-based order of `zones.yaml`, 0 none), glacier share (x 248); `u32` volcano count, `u32` reef count; volcanoes as 4 x f32 (lat, lon, height m, kind: 0 strato, 1 shield, 2 caldera, 3 small cone); reefs as `u16 n, u16 closed, i32 lon, i32 lat` (1e-4 degrees) then n-1 pairs of `i16` steps. **Changing the order of rocks or zones, or any `where`, needs a rerun of build_forms.py.**

`packs/X_Y.bin`: 3x3 tiles of 7.5 degrees. `u32 count`, then per tile `u8 tx, u8 ty, u16 0, u32 offset, u32 length, u32 webpOffset, u32 webpLength`. A tile is `u32 waveletLength`, the wavelet stream (454x454 residual), then gzip of: climate 227x227 (delta), water level 227x227 (delta int16), urban share 227x227 (delta), `u32` size and polylines `u16 width|flags, u16 n, n x (u16, u16)`; bit 15 marks a road, bit 14 a railway.

## Known limits

- Height is real to about 1.85 km. Anything finer is plausible, not surveyed.
- Rivers follow the smoothed map, so a few run slightly uphill. Small rivers are missing.
- Streets and buildings are invented inside real urban outlines.
- Temperature comes from a single year, 2005.
