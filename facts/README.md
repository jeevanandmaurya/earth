# Facts that decide what land looks like

World grids for the colour generator. They say what is on the land; they hold no colours. Satellite colour is not used as an input anywhere here. Greenness is a plant index and "iron" is a table of minerals per soil unit.

**Grid of all files:** 1800 rows x 3600 columns, cells of 0.1 degree. Row 0 is the northernmost (middle 89.95 N), column 0 the westernmost (middle 179.95 W). Same grid as `base.bin`. Files are numpy `.npz`: `np.load('facts/v1/cover.npz')['share']`. Layers come first: `[layer, row, column]`. Every file carries its class list, its scale or a `decode` text, and `nodata`.

**No data** is always 255. Open sea is 255 in every file: values are kept only on land of the project's own map (`base.bin`), on land seen by WorldCover, and on every cell touching either.

## Files (being filled, one push per file)

- `v1/cover.npz`: `share[11]` / 250 = share of each ESA WorldCover 2021 v200 class (names in `classes`) among the mapped pixels of the cell; `mapped` / 250 = part of the cell WorldCover maps at all. Counted from all 10 m pixels. Antarctica is not mapped (255).
- `v1/rain.npz`: `rain[12]`, monthly rain and snow in mm of water, mean of 1981-2010, CHELSA V2.1. mm = (v / 4)^2.
- `v1/rock.npz`: `share[16]` / 250 = share of each GLiM rock class (names in `classes`), `rock` = number of the leading class.
- `v1/snow.npz`: `snow[12]` / 250 = share of the days of the month with snow on the ground, mean of 2015-2024 (north of the equator, IMS daily chart) or 2009-2018 (south, ESA Snow CCI).
- `v1/soil.npz`: 0-5 cm, SoilGrids 2.0: `carbon` g/kg = (v / 10)^2, `clay` `sand` `stones` % = v / 2, `ph` = v / 25, `wrb` = number of the most probable soil class (`classes`), `wrb_share` / 250. Iron oxides, rough table per soil unit: `hematite_clay` % = v / 20, `goethite_clay` % = v / 5, `hematite_silt` % = v / 20.
- `v1/salt_sand.npz`: `share[10]` / 250 = share of dunes, other blown sand, loess, salt, playa, peat, river ground, glacial ground, lake and sea ground, volcanic ash; `mapped` / 250 = part of the cell where the source maps any loose ground.
- `v1/forest.npz`: `canopy[6]` / 250 = share of the cell under tree canopy by kind of forest (`kinds`), 80 N to 60 S, 2019.
