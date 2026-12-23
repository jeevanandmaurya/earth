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
| Stars | d3-celestial star catalogue (HIP) | BSD-3 |

WorldClim was left out on purpose: it does not allow redistribution.

## Rebuild

`pipeline/build_landmask.py RAW` then `pipeline/build_rasters.py RAW web/assets` then `pipeline/pack.py web/assets`. Needs numpy, opencv, netCDF4, Pillow, gcc and about 6 GB of memory. File names expected in RAW are at the top of each step.

## Layout

`base.bin` (gzip): 3600x1800 grids in order: height int16 (sign x sqrt|m| x 8, horizontal delta, low bytes then high bytes), relief uint8 (sqrt x 6, delta), climate uint8 (delta), water level int16 (delta; 0 sea, -32000 dry basin), then 12 x 180 x 360 int8 sea-level temperature in half degrees.

`packs/X_Y.bin`: 3x3 tiles of 7.5 degrees. `u32 count`, then per tile `u8 tx, u8 ty, u16 0, u32 offset, u32 length, u32 webpOffset, u32 webpLength`. A tile is `u32 waveletLength`, the wavelet stream (454x454 residual), then gzip of: climate 227x227 (delta), water level 227x227 (delta int16), urban share 227x227 (delta), `u32` size and polylines `u16 width|flags, u16 n, n x (u16, u16)`; bit 15 marks a road, bit 14 a railway.

## Known limits

- Height is real to about 1.85 km. Anything finer is plausible, not surveyed.
- Rivers follow the smoothed map, so a few run slightly uphill. Small rivers are missing.
- Streets and buildings are invented inside real urban outlines. Major roads are real, to about 1 km.
- Temperature comes from a single year, 2005.
