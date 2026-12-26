# Facts that decide what land looks like

World grids for the colour generator. They say what is on the land; they hold no colours. Satellite colour is not used as an input anywhere here. Greenness is a plant index and "iron" is a table of minerals per soil unit.

**Grid of all files:** 1800 rows x 3600 columns, cells of 0.1 degree. Row 0 is the northernmost (middle 89.95 N), column 0 the westernmost (middle 179.95 W). Same grid as `base.bin`. Files are numpy `.npz`: `np.load('facts/v1/cover.npz')['share']`. Layers come first: `[layer, row, column]`. Every file carries its class list, its scale or a `decode` text, and `nodata`.

**No data** is always 255. Open sea is 255 in every file: values are kept only on land of the project's own map (`base.bin`), on land seen by WorldCover, and on every cell touching either.

## Files (being filled, one push per file)

- `v1/cover.npz`: `share[11]` / 250 = share of each ESA WorldCover 2021 v200 class (names in `classes`) among the mapped pixels of the cell; `mapped` / 250 = part of the cell WorldCover maps at all. Counted from all 10 m pixels. Antarctica is not mapped (255).
- `v1/rain.npz`: `rain[12]`, monthly rain and snow in mm of water, mean of 1981-2010, CHELSA V2.1. mm = (v / 4)^2.
- `v1/rock.npz`: `share[16]` / 250 = share of each GLiM rock class (names in `classes`), `rock` = number of the leading class.
