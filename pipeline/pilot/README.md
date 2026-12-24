# Pilots for the real map

Small programs that measure the numbers in [docs/MAP-PLAN.md](../../docs/MAP-PLAN.md). They write nothing into `web/`. Raw data and results go to a folder of your choice outside the repository (`MAP_WORK`, about 60 GB free, 16 GB of memory).

```
python3 -m venv venv && venv/bin/pip install numpy scipy pyarrow duckdb osmium shapely numba pillow      # needs gcc and node too
export MAP_WORK=/some/empty/folder
```

| Order | Program | What it does |
|---|---|---|
| 1 | `roads_list.py`, `roads_fetch.py` | reads the needed columns of the Overture road files (45 of 73 GB), keeps motorway to tertiary |
| 2 | `lengths.py`, `names.py` | km by class and cell; bridges, tunnels; size of all names and numbers |
| 3 | `cells.py` | chooses the regions, the 48 world cells and the training cells |
| 4 | `pilot.py cells.json out mode,limit,classes,one` | cleans (`graph.py`) and packs (`roads.c`) |
| 5 | `decode.mjs out/name` | unpacks in plain JavaScript (`roads.mjs`), measures the time |
| 6 | `check.py [--fix] out/name` | compares with the map before cleaning; `--fix` writes the list of repairs, then pack again with `one` = 2 and check again |
| 7 | `world.py` | from the 48 cells to the world, with a range |
| | `water.py`, `water.mjs` | do packed roads get wet more often than the real ones? |
| | `seams.py` | do roads meet where two cells touch? |
| | `source_check.py region` | the ready extract against a raw OpenStreetMap file `raw/osm/region.pbf` |
| | `arcs.py`, `path_lines.py`, `path.mjs` | the formats that lost: arcs, and paths over the app's terrain |
| | `today.py`, `budget.mjs`, `room.py`, `wobble.mjs` | the app as it is: error of its roads, what the bytes are spent on, where room could be made |
| | `colour_packs.py 88 82`, `colour_views.mjs now` (then `again`, `88`, `82`), `colour_sheet.py out.jpg` | smaller colour pictures, seen in the real app |
| Places | `admin_codes.py`, `places_dump.mjs`, `tree.py 2`, `tree.mjs $MAP_WORK 2`, `search.py` | codes in GeoNames, the packed tree, "Rampur, Uttar Pradesh" |
| | `outlines_fetch.py`, `gaps.py` | can mapped outlines fill missing districts? |

`mode`: 0 points, 1 steps (chosen), 2 arcs, 3 steps with twice the limit for secondary roads. `classes`: 3 to primary, 4 to secondary, 5 to tertiary. `one`: 0 both sides of divided roads, 1 one line for both, 2 the same after repairs.

Places need, in `$MAP_WORK/geonames`: `allCountries.zip`, `admin1CodesASCII.txt`, `admin2Codes.txt`, `countryInfo.txt` from GeoNames, and

```
unzip -p $MAP_WORK/geonames/allCountries.zip | awk -F'\t' '$7=="P" || $7=="A"' > $MAP_WORK/work/pa.tsv
for k in 0 1 2; do node places_dump.mjs $MAP_WORK $k 3; done
```
