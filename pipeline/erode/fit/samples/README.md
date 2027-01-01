# Relief samples

Eighteen squares of real 30 m heights: three (steep, middle, flat) from each of five landscapes, the Alps, the Smoky Mountains, Java, the Ethiopian highlands and Iceland, and three of the Grand Canyon. They are used for measuring only, to fit the settings of the erosion, and never go into the app. `cut.py` made the fifteen, `canyon.py` the three of the Canyon.

**This is a surface model:** the heights contain treetops and buildings, not only the ground.

## Format

`<place>_<steep|middle|flat>.bin` (`canyon_<a|b|c>.bin`) is 768 x 768 cells of 28.75 m, row 0 in the north, column 0 in the west. With the centre `la`, `lo` from `index.json`, the centre of the cell in row `j`, column `i` is

    lat = la - (j - 383.5) * 28.75 / 111195
    lon = lo + (i - 383.5) * 28.75 / 111195 / cos(la)

Heights were sampled bilinearly between the pixel centres of the source and stored as `q = round((h - lo_m) / 0.25)`, a uint16. Each cell holds the difference to the cell on its left, the first cell of a row the difference to the one above it, and the first cell of all its own value, modulo 65536. All 589824 low bytes come first, then all high bytes, compressed with zlib. To read one:

```python
b = np.frombuffer(zlib.decompress(open(name + '.bin', 'rb').read()), np.uint8).reshape(2, 768, 768).astype(np.int64)
d = b[0] + 256 * b[1]; d[:, 0] = np.cumsum(d[:, 0]); h = lo_m + .25 * (np.cumsum(d, axis=1) % 65536)
```

`index.json` has for every square: `name`, centre `la` and `lo` in degrees, lowest and highest height `lo_m` and `hi_m` in metres, `slope_deg` (mean over all cells of the slope in degrees, from central differences on the 28.75 m grid), `water` (share of cells in flat water: 3 x 3 source pixels or more of one and the same height, as the makers levelled lakes, wide rivers and the sea), and the `source` file.

## Choice

Candidates are all squares on a 1 km grid of centres that keep at least 4 km to the edge of their file, have less than 5 % flat water and are not one level surface. *Steep* and *flat* have the greatest and the least mean slope, *middle* is the nearest to the median of all candidates; the three do not overlap. In Java the steep one was chosen among those that hold the summit of the volcano Arjuno with 5 km around it.

The Canyon: `canyon_a` lies around 36.15, -112.1, where the settings were first fitted, `canyon_b` 15 km north and 14 km east of it, `canyon_c` 5 km south and 17 km west (both share a little ground with `canyon_a`).

## Source and credit

Copernicus DEM GLO-30, from `https://copernicus-dem-30m.s3.amazonaws.com/NAME/NAME.tif` (the names are in `cut.py` and `canyon.py`).

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.
