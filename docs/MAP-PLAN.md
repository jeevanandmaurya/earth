# Plan: the real map (roads and places)

Status: **built. You chose quality 82 on 24 December 2026; the results are in [section 11](#11-what-was-built). Sections 1 to 10 are the plan as it was before the build, so their estimates are older than section 11.**
Date 24 December 2026. Branch `real-map`, started from `origin/next` (a062f68). Test programs: `pipeline/pilot/`.

## 1. Summary

**What is wrong today**

- The app's roads come from Natural Earth. That map is made for small paper maps. In our four test regions the roads are typically 350 to 800 m away from the nearest real main road. More than 80 % of their length is over 100 m wrong.
- The app has 2.4 million km of road line. The real map has 9.3 million km of motorway, trunk, primary and secondary road (each side of a divided road counted).
- The app knows the country of a place, not its state or district. Our build program throws those codes away. GeoNames has them.

**What I propose**

1. **Roads:** take motorway, trunk, primary and secondary roads of the whole world from OpenStreetMap. Pack them so that no road point is more than **50 m** from the real one. Typical error: 13 m.
2. **Places:** store the real tree village → district → state → country from GeoNames. If GeoNames does not know the district, the app says so. It never guesses.
3. **Room:** the app is 98.6 MB now. New roads need about 14 MB, the tree 0.6 MB. We make room by removing the old roads, packing the railways better, and saving the ground colour pictures at a slightly lower quality.

**What the tests showed**

| | Measured |
|---|---|
| Roads, whole world, 50 m limit | about **14.0 MB**, range 12.7 to 15.3 MB |
| Road error on 843,255 random points in 48 random map cells | half under 13 m, 95 % under 39 m, **largest 50 m** |
| Roads missing or invented | none found at those points |
| Tree for 5.17 million named places | **0.61 MB**, every parent decoded back correctly |
| Places that get a state / a district | 99.5 % / 80.2 % (India 99.99 % / 99.5 %) |
| App size after the change | about **97.4 MB**, range 96.1 to 98.7 MB |

**What stays invented:** small streets, village roads, field tracks. The real ones do not fit in 100 MB.

**The one decision I need from you:** may the ground colour pictures lose a little quality (19.8 → 9.5 MB) to make room for the secondary roads? I recommend yes. If no, see the other options in [section 7](#7-size-budget).

## 2. What the code does now

Your four statements, checked:

| Statement | Result |
|---|---|
| Roads come from Natural Earth, major only, rough | **Correct.** `pipeline/build_rasters.py:188-210` reads `ne_10m_roads.geojson` and gives a road one of two widths. No name, number, class or bridge is kept. Points are stored in steps of about 38 m. |
| The app bends roads sideways up to about 180 m | **Correct.** `web/src/terrain.js:223` (terrain) and `web/src/street.js:32-41` (streets) add the same noise. Half of all points move over 50 m, 5 % over 97 m, the most 181 m. `terrain.js:51` repeats it for `road()`. |
| GeoNames codes are there but dropped | **Correct.** `load()` in `pipeline/build_places.py:38-49` keeps name, position, kind, country, population, id. The state code is used only in the build report. |
| The app is about 98.6 MB | **Correct:** 98,577,925 bytes in `web/`. |

**Today's roads against the real map** (`today.py`; motorway to secondary counted as real)

| Region | Middle error | Over 100 m wrong | App km | Real motorway + trunk + primary km |
|---|---|---|---|---|
| Uttar Pradesh and around | 539 m | 87 % | 8,644 | 51,233 |
| Netherlands and around | 354 m | 83 % | 6,254 | 25,499 |
| Switzerland and around | 444 m | 85 % | 9,954 | 34,342 |
| Namibia | 795 m | 93 % | 11,231 | 14,792 |

App roads that run more than 5 km from any real main road: 1,168 km in the Uttar Pradesh box (nearly all in its Himalaya cells), 2,718 km in the Namibia box.

**Where the megabytes are**

| Part | MB | Can it shrink? (measured) |
|---|---|---|
| Fine heights | 20.91 | not touched: land shape goes last (docs/PLAN.md) |
| Places (`places.bin`) | 25.99 | not touched |
| Colour pictures in the packs | 19.81 | quality 92: 18.3; 88: 13.4; **82: 9.5**; 75: 7.0; 60: 5.6 |
| Rivers | 6.51 | 6.17 with a stronger packer; not worth it now |
| `base.bin` | 5.48 | 4.84 with a stronger packer; reserve |
| **Railways** | 5.11 | **1.45** as whole-number steps (927,330 km, simplified to 40 m) |
| Coarse heights | 5.05 | not touched |
| Season pictures | 3.62 | not tested |
| **Old roads** | 2.83 | **0**, they are replaced |
| Climate, water level, town share | 1.31 | 1.02 with a stronger packer; reserve |
| Program, tree of definitions, night lights, rest | 1.9 | no |

The picture sizes in this table come from a third of the pictures. All pictures were packed later: quality 88 gives **12.9 MB**, quality 82 gives **9.3 MB**. They were then compared in the app, see section 7.

**Everything that reads roads or places** (each must be checked in the build)

| Reads | Where |
|---|---|
| Roads, from the file | `web/src/raster.js:96-100` → `Tile.roads` |
| Roads, terrain | `web/src/terrain.js:8`, `:50-52` nearest road, `:86`, `:122-175` streets and ground under them, `:210-242` cutting roads into the ground |
| Roads, streets | `web/src/street.js:14-101`, `web/src/settle.js:15`, `web/src/towns.js:52` |
| Roads, things beside them | `web/src/props.js:52`, `:125-135`; `web/src/plants.js:28-79`; `web/src/mapdata.js:24-41` |
| Roads, drawing | `web/src/shaders/terrain.js`, `shaders/street.js`, `shaders/ground.js` |
| Roads, asking | `web/src/worker.js:28`, `web/src/planet.js:25`, `web/src/engine.js:87-88`, `web/src/app.js:18` (walk button), `tools/geoguess.mjs:41` |
| Roads, build | `pipeline/build_rasters.py`, `pipeline/land.py:59-75`, `pipeline/build_rivers.py:139` |
| Places | `web/src/places.js` (search at `:143`), `web/src/towns.js`, `web/src/engine.js:89-95`, `web/src/app.js:36-62` (search box, nearest place, labels), `web/src/worker.js`, `web/src/terrain.js`, `web/src/settle.js` |
| Both | `tools/build-tree.mjs:68` (list of files for the version number); tests `street`, `terrain`, `rivers`, `places`, `towns`, `offline`; credits in `web/index.html:56`, `web/credits.txt`, `docs/DATA.md` |

**Two files are not to be touched.** Your PC has unsaved changes in `web/src/planet.js` and `web/src/shaders/terrain.js`.
`planet.js` needs no change in this plan: `query(..., road)` keeps its form. `shaders/terrain.js` needs none for correct roads. It would need one only if you later want road colours by class. That is not part of this plan.

## 3. Sources

| | Roads | Places |
|---|---|---|
| File | Overture Maps, release 2026-12-16.0, `theme=transportation/type=segment`, 128 files. It is made from OpenStreetMap of 5 December 2026 | GeoNames of 24 December 2026: `allCountries.zip`, `admin1CodesASCII.txt`, `admin2Codes.txt`, `countryInfo.txt` |
| Size | 73.1 GB, we read the needed 45 GB in about 8 minutes in the cloud | 422.6 MB + 0.15 + 2.4 + 0.03 MB |
| Licence | ODbL 1.0 | CC BY 4.0 |
| Second source | Raw OpenStreetMap, for road numbers and for checks. Whole planet 96.6 GB; region files at download.openstreetmap.fr | Overture outlines of states and districts, 4.6 GB (35,526 from OpenStreetMap, 7,337 from geoBoundaries) |

Nothing of this goes to your PC. Only the finished files do.

**Is the ready extract the same as the real thing?** (`source_check.py`)

| | Within 5 m of raw OpenStreetMap | Same class | Same road number |
|---|---|---|---|
| Uttar Pradesh | 99.92 % | 99.92 % | **34.3 %** |
| Namibia | 100.00 % | 100 % | 84.5 % |

Lines and classes are good. Road numbers are not: Overture writes "27" where the map says "NH27", and leaves some out. **So lines come from Overture and numbers from raw OpenStreetMap,** joined by the way id that Overture keeps. The number results in section 5 are against Overture's numbers, not raw ones.

**Real length of roads in the world** (each side of a divided road, without ramps)

| Class | km | Has a number |
|---|---|---|
| Motorway | 1,095,173 | 90 % |
| Trunk | 1,969,127 | 79 % |
| Primary | 2,496,632 | 59 % |
| Secondary | 3,786,228 | 35 % |
| *Together* | *9,347,160* | |
| Tertiary (not planned) | 8,016,826 | 15 % |

- Ramps add about 0.4 million km. They are left out. The app may invent simple ones later.
- Bridges: 1.68 million pieces, 276,000 of them 200 m or longer. Tunnels: 107,000 pieces, 72,000 of them 100 m or longer. Plan: store the long ones, and let the app place short bridges where a road crosses a river. The size of this is an **estimate** (about 0.6 MB), not a test.
- Road names would cost about 3.6 MB for the text alone, plus the links to them. They do not fit. Numbers ("NH27") cost about 0.3 MB and are in.

**Places with a state and a district** (codes that GeoNames itself lists; 5,173,487 named places)

| | Places | State | District | Sub-district |
|---|---|---|---|---|
| **World** | 5,173,487 | 99.5 % | 80.2 % | 34.3 % |
| **India** | 549,064 | 99.99 % | 99.5 % | 99.3 % |
| United States | | | 99.9 % | |
| Pakistan | | | 98.8 % | |
| China | | | 91.3 % | |
| Mexico | | | 90.2 % | |
| Germany | | | 52.6 % (its next level: 99.7 %) | |
| Yemen | | | 52.2 % | |
| North Korea | | | 8.3 % | |
| Russia | | | 1.1 % | |
| Iran, Belarus, Bolivia, Mozambique, Bosnia | | | under 0.5 % each | |

India has 763 districts and 6,891 sub-districts in the list. 68 small countries and areas (24,959 places) have no district at all.

**How gaps are handled**

1. Germany and countries like it: the well-filled level is used as "district". One small table in the build says which level that is.
2. A missing district may be filled only if the place lies **inside a real mapped outline**. Of the 1,024,949 places without one, about 897,000 (87.5 %) do. That would give about 97.5 % in total.
3. Outlines are used in a country only if they agree with GeoNames there. India 98.6 %, Indonesia 99.7 %, Mexico 99.7 %, USA 99.3 %, France 99.9 %, China 96.8 %, but **Pakistan only 39 %** (it maps another level). Rule: at least 95 %, or the country keeps its gaps. Where GeoNames has too few districts to compare, the outline's *state* must agree instead.
4. Everything else shows "district unknown". A settlement without a name in our file has no GeoNames code, so it shows its country only.

**What the ODbL licence asks** (my reading of the licence and of the OpenStreetMap Foundation's guidelines; this is not legal advice)

- The packed road file is a changed copy of OpenStreetMap data. So **the road file must itself be under ODbL.** Others may take it and use it under the same terms.
- The app must show "© OpenStreetMap contributors" where people can see it, with a link to the licence. We also name Overture Maps Foundation. The road file and `docs/DATA.md` say the same.
- We must offer the data or the way to make it. The build programs in this public repository do that.
- Your program stays MIT. Heights, pictures and `places.bin` keep their own terms, because they are separate files beside the road file. **So roads go into files of their own, never mixed into the packs.**
- If districts are filled from OpenStreetMap outlines, the file holding the tree gets the same duty. So the tree also gets a file of its own.

## 4. Chosen formats

### Roads: steps with a stored limit

1. **Clean.** Cut the map into cells of 1.875 degrees, 4,130 of them have roads. Find the true junctions. Fold the two sides of a divided road into one line plus a gap width. Drop spikes smaller than the limit.
2. **Draw with steps.** A road is a chain of steps. A step is a length class and a small whole number for "how far to the side of straight on". The packer searches for the cheapest chain **that stays within 50 m of the real line everywhere.** If it finds none, it stores plain points.
3. **Pack.** An arithmetic coder, the same kind as in `places.js`, stores the numbers. Its starting chances were learned on 8 cells that are not in any test.
4. **Repair.** The packed cell is unpacked and compared with the map **before cleaning**, every 10 m. Every piece over the limit is added again. This costs about 4 %.

The app uses whole numbers only, so every computer gets the same road. The unpacked line is made of straight pieces; that line was measured. The app may round its corners only as far as the limit allows. The sideways noise is removed.

**The three ideas compared** (bytes per km of real road, motorway to secondary, before repair)

| | Steps 25 m | **Steps 50 m** | Points 25 m | Points 45 m |
|---|---|---|---|---|
| Uttar Pradesh (dense, flat) | 1.84 | 1.23 | 3.43 | 2.39 |
| Netherlands (very dense) | 2.63 | 1.68 | 4.11 | 2.76 |
| Switzerland (mountains) | 3.32 | 2.04 | 5.67 | 3.72 |
| Namibia (empty) | 0.96 | 0.70 | 1.86 | 1.37 |

- **(a) Simplified points** need 1.6 to 1.9 times the bytes at the same 25 m limit. Loosening them to 45 m still costs more than steps at 25 m.
- **(b) Curves (circular arcs)** gave no gain. Uttar Pradesh cell 8,187 bytes against 8,045 for steps, Namibia 3,103 against 3,129. In the Andes cell arcs took 39,322 bytes against 26,633, because many roads could not be fitted and fell back to points. Arcs are also far slower to pack. (All three at 25 m.)
- **(c) Guess the road from the terrain** does not work. We let a program find the easiest way over the app's own ground between the two real ends, 150 roads per place. Only 11 % of the road (Alps), 8 % (Uttar Pradesh) and 6 % (Andes) lay within 25 m of the guess. A straight line did better in the Alps and Uttar Pradesh. It is also slow: 0.5 to 2.2 ms per km.

### Tree of places

- States and districts are numbered in tree order, neighbours near each other. A list of names and depths is enough to know every parent.
- For each place the app guesses the district from the nearest places it has already unpacked. Only "yes" or a correction is stored.
- **0.079 bytes per place.** 408,242 bytes for the places, 202,562 for 43,676 names, 2,527 for the tree. Together 0.61 MB. No area decoded wrongly.
- With sub-districts: 1.35 MB. Not proposed now, only a third of places have one. India could get its own later.
- Decoding takes 12 ms for a typical area, 57 ms for the slowest, only when names are needed.

## 5. Test results

Machine: 4 cores (Xeon 2.6 GHz), 15 GB memory, 60 GB free disk, Node 22, Python 3.13. Times below are from this machine, in Node, not in a browser and not on your PC.

**Limit 50 m, motorway to secondary, after repair.** Points are taken at random from the map before cleaning.

| | km tested | Bytes per km | Middle error | 95 % | Largest | Joined | Class right | Number right | Slowest cell |
|---|---|---|---|---|---|---|---|---|---|
| Uttar Pradesh (dense, flat) | 74,642 | 1.26 | 13.7 m | 39.4 m | 50.0 m | 99.95% | 99.99% | 99.67% | 8 ms |
| Netherlands (very dense) | 45,241 | 1.87 | 9.1 m | 34.5 m | 49.9 m | 99.61% | 99.98% | 99.63% | 40 ms |
| Switzerland (mountains) | 68,827 | 2.24 | 12.7 m | 38.4 m | 49.6 m | 99.86% | 99.97% | 99.74% | 18 ms |
| Namibia (empty) | 37,025 | 0.70 | 16.9 m | 40.4 m | 49.8 m | 100.00% | 100.00% | 99.98% | 1 ms |
| **World sample, 48 cells** | 329,166 | 1.56 | 13.2 m | 39.0 m | 50.1 m | 99.88% | 99.98% | 99.60% | 104 ms |

**Limit 25 m, the same roads, after repair** (one repair round leaves a few points up to 1.6 m over)

| | km tested | Bytes per km | Middle error | 95 % | Largest | Joined | Class right | Number right | Slowest cell |
|---|---|---|---|---|---|---|---|---|---|
| Uttar Pradesh (dense, flat) | 74,642 | 1.92 | 6.8 m | 19.8 m | 24.9 m | 99.87% | 99.99% | 99.64% | 15 ms |
| Netherlands (very dense) | 45,241 | 2.86 | 4.3 m | 17.1 m | 25.5 m | 99.44% | 99.97% | 99.49% | 83 ms |
| Switzerland (mountains) | 68,827 | 3.52 | 5.3 m | 19.2 m | 25.7 m | 99.76% | 99.96% | 99.60% | 55 ms |
| Namibia (empty) | 37,025 | 0.97 | 8.1 m | 19.9 m | 24.6 m | 100.00% | 100.00% | 99.98% | 1 ms |
| **World sample, 48 cells** | 329,166 | 2.31 | 6.5 m | 19.5 m | 26.6 m | 99.76% | 99.99% | 99.44% | 118 ms |

- "Joined": two random points that are connected in the real map are connected in ours. The rest are mostly short links. The build must reach 99.9 % (section 6).
- Unpacking an average cell takes about 7 ms. The worst one, Tokyo, takes about 100 ms. Only four cells in the world have more than 30,000 km of road.
- Roads of 10 m or so can shrink to a dot. In the 48 cells this happened to 6 pieces, 54 m in total, that are not covered by a neighbour road.
- **Water:** 18,000 packed points were tested on the app's own water. The packed road is wet where the real one is not at 0.08 % of points in the Netherlands and 0 % in Uttar Pradesh and Switzerland. But **9.5 % of the real Dutch roads lie on the app's water**: our water map is wrong there, not the roads. The build must lift the ground under roads.
- **Where two cells meet** (`seams.py`): each cell is packed alone, so the two ends can differ by some metres. Rule tested: ends that are each other's nearest and have the same class are joined in the middle. All 674 pairs made this way were right, at most 46 m off. But 9 % (Uttar Pradesh) to 30 % (Netherlands) of ends found no partner. The likely reason: a divided road was folded on one side of the cut and not on the other. The build must clean the map *before* cutting it.
- **Search:** "Rampur, Uttar Pradesh" gives the same 6 places as GeoNames. So did 25,000 random questions of the form "name, state or district or country".

**From 48 cells to the world** (`world.py`). The cells were drawn at random, in proportion to their km of road. They hold 329,166 km, 3.5 % of the world. Sizes are scaled by the real km. The range is the 95 % range from redrawing the sample 4,000 times. It assumes the rest of the world is like the sample; it does not cover later changes of the format.

| Roads | Limit | World, before repair | World, after repair |
|---|---|---|---|
| to primary (5.56 million km) | 50 m | 6.5 MB (5.9 to 7.2) | about 6.8 MB (scaled) |
| to primary | 25 m | 9.6 MB (8.5 to 10.7) | about 10.0 MB (scaled) |
| **to secondary (9.35 million km)** | **50 m** | 13.5 MB (12.3 to 14.6) | **14.0 MB (12.7 to 15.3)** |
| to secondary | 25 m, secondary 50 m | 17.5 MB (15.8 to 19.2) | not run |
| to secondary | 25 m | 19.9 MB (17.9 to 22.1) | 20.8 MB (18.7 to 23.1) |

Two more, on the 8 training cells only, so rough: a 10 m limit takes 2.1 times the bytes of 50 m (about 29 MB for the world); adding tertiary roads at 50 m gives about 30 MB.

## 6. Checks by program, before anything is accepted

Written first, run after every step. No fixing by looking at single pictures. If a check fails, the general rule is changed and the whole world is built again.

| Check | How | Must reach |
|---|---|---|
| Position | 2 million random points on the real map before cleaning, by country and class, at least 400 for each | none over 50.5 m (rounding); middle ≤ 15 m; 95 % ≤ 42 m |
| Independent map | the same for 6 regions against raw OpenStreetMap from another server | 99.5 % within 55 m |
| Missing road | real points with no road of ours within 100 m | 0.01 % of km in every country |
| Extra road | our points with no real road within 100 m | 0.01 % |
| Joined | pairs of points connected in the real cell | 99.9 % |
| Cell borders | real crossings that meet on both sides | 99.9 %, no wrong pair |
| Class | right class within the limit | 99.9 % |
| Road number | against raw OpenStreetMap, where it has one | 99 % |
| Water | road on the app's water where the real road is not | 0.1 %; after lifting the ground, no road under water except tunnels |
| Same everywhere | checksum of unpacked roads in Node, Chrome, Firefox | equal |
| Speed | unpack a cell on your PC | typical ≤ 20 ms, worst ≤ 150 ms |
| Parents | every named place against GeoNames | 100 % equal; no parent where GeoNames and the accepted outlines have none |
| Filled districts | hide known ones and fill them again, by country | ≥ 95 %, or the country is not filled |
| Search | 25,000 random "name, state/district" questions, and "Rampur, Uttar Pradesh" | exactly the right set |
| Size | all of `web/` | < 100,000,000 bytes, checked in a test |
| Old tests | all 99 (`tests/places.test.mjs` alone, it measures time) | pass |

## 7. Size budget

| | MB |
|---|---|
| Now | 98.6 |
| Old roads out | −2.8 |
| Railways packed better | −3.7 |
| New roads, motorway to secondary, 50 m | +14.0 (12.7 to 15.3) |
| Road numbers | +0.3 (estimate) |
| Long bridges, tunnels, list of cells | +0.6 (estimate) |
| Tree of places | +0.6 |
| Filled districts, new code | +0.1 (estimate) |
| Colour pictures at quality 82 | −10.3 |
| **After** | **97.4 (96.1 to 98.7)** |

**Options**

| | Roads | Pictures | App size, MB |
|---|---|---|---|
| **A, recommended** | to secondary, 50 m | quality 82 | **97.4** (96.1 to 98.7) |
| B | to primary only, 50 m | quality 92 | 98.7 (98.0 to 99.4) |
| C | to primary only, 25 m | quality 88 | 97.0 (95.9 to 98.2) |
| D | to secondary, 25 m | quality 75 | 101.7 (99.6 to 104.0): **likely over** |
| E | to secondary, 50 m | as now | 107.7 (106.4 to 109.0): needs a limit of 110 MB |
| F | to tertiary, 50 m | quality 82 | about 113, rough: needs a much higher limit |

Why A: secondary roads are 40 % of all these km. In India they are what links the towns. A road that is 13 m off looks right from the air and on the ground. A missing road does not. The colour pictures show the ground from high up at 1.9 km per pixel, and near the ground other functions draw the colour.

Note: `docs/PLAN.md` says that when room is short, names of the smallest places go first, then colour. This plan changes that order. You asked for villages with their district, so names should stay. The same document already has a job to make the colour maps half the size.

If the real size comes out at the high end, reserves are: stronger packing of `base.bin` and grids (about 0.9 MB), then quality 78.

### Colour check in the real app

Sheet: [research/colour-quality.jpg](research/colour-quality.jpg). 14 places on all continents, seen from 2, 20 and 200 km up, with today's pictures, quality 88 and quality 82. The last picture of each group shows the difference of 82, made **eight times stronger**. Each crop is taken where 82 differs most. Nothing in `web/` was changed. Programs: `colour_packs.py`, `colour_views.mjs`, `colour_sheet.py`.

Mean change of a colour (of 255), over 14 views at each height:

| Seen from | Today, drawn a second time | Quality 88 | Quality 82 |
|---|---|---|---|
| 2 km | 1.0 | 1.9 | 1.8 |
| 20 km | 0.5 | 0.8 | 1.0 |
| 200 km | 0.5 | 1.0 | 1.3 |

- The second column is chance: the app never draws exactly the same picture twice here.
- From 2 and 20 km I could see no loss. Fields, streets and trees come from functions, not from the pictures.
- From 200 km, quality 82 is slightly softer in the finest spots if one looks closely (Sahara, Utah). No blocks, stripes or false colours were seen.
- The worst single view is the Netherlands from 2 km, but it differs as much when today's app is drawn twice.
- Limits: drawn without a graphics card, 640 x 400 pixels, one hour of the day, no clouds. Whoever decides should look at the sheet, best also in the app on a real screen.

**If the pictures may not lose quality**

| Pictures | To secondary | What must go to stay under 100 MB |
|---|---|---|
| Quality 82 | 97.2 MB | nothing |
| Quality 88 | 100.8 MB | about a quarter of the secondary roads (then about 99 MB) |
| As now | 107.7 MB | **all** secondary roads, and that is still about 100.2 MB. The stronger packing of `base.bin` and the grids (0.9 MB) is needed too |

These are estimates with the same range as above, about 1.3 MB up or down for roads to secondary. Rule for leaving secondary roads out: by program, first those without a road number in the cells with the most road, so that no country loses its only links. This rule is not tested.

## 8. Steps, in order

Each step is one commit on `real-map`, with its tests. `next` and `main` are not touched.

| | Step | Files |
|---|---|---|
| 1 | Checks first: the programs of section 6, with the limits as numbers | new `pipeline/check_roads.py`, `pipeline/check_tree.py`; new `tests/roads.test.mjs`, `tests/tree.test.mjs` |
| 2 | Tree of places | new `pipeline/build_tree.py`; `pipeline/build_places.py` (keep the codes); new `web/assets/tree.bin`; `web/src/places.js` (read, search "name, state"); `web/src/engine.js`, `web/src/app.js` (show "Rampur district, Uttar Pradesh, India"); `tools/build-tree.mjs:68`; `tests/places.json` |
| 3 | Fill districts from accepted outlines | `pipeline/build_tree.py`; list of accepted countries in `docs/DATA.md` |
| 4 | Roads of the whole world: fetch, clean before cutting, pack, repair, check | new `pipeline/build_roads.py`, `pipeline/roads.c`; new `web/assets/roads/X_Y.bin`, same 22.5 degree squares as the packs, so only what is near is loaded |
| 5 | Old roads out, railways in steps, pictures at quality 82 | new `pipeline/repack.py`; `pipeline/land.py`, `build_rasters.py`, `build_rivers.py`; all of `web/assets/packs`; `web/src/raster.js` |
| 6 | The app reads the new roads | new `web/src/roads.js`; `web/src/raster.js`, `web/src/worker.js` (load the cells near a tile), `web/src/terrain.js` (no noise, ground lifted under roads, bridges, tunnels), `web/src/street.js` (width by class, divided roads, no noise), `towns.js`, `settle.js`, `props.js`, `plants.js`, `mapdata.js` as needed; tests `street`, `terrain`, `rivers`, `towns`, `offline` |
| 7 | Road numbers on signs, credits, documents | `web/src/street.js`, `web/index.html:56`, `web/credits.txt`, `docs/DATA.md`, `docs/PLAN.md`, `README.md` |
| 8 | All checks on the whole world, then speed on your PC | report in `docs/MAP-PLAN.md` |

The places tree comes first because it is small, safe and useful alone.

Computing the roads of the whole world should take about 2 to 4 hours on this machine. That is scaled from the 48 cells. It runs in the cloud. Your PC later gets about 97 MB once.

## 9. Risks

| Risk | What we do |
|---|---|
| Roads come out larger than 15.3 MB | reserves in section 7; then a looser limit for secondary roads only |
| Colour looks worse at quality 82 | first check in section 7: hardly visible; `tools/geoguess.mjs` before and after; the pictures now are already compressed once, so the loss adds up |
| Slower loading: a map tile covers 16 road cells, together about 100 ms of work | unpack only cells near the viewer, in the workers, and keep them; measure on your PC. This touches your loading-time work, so please commit that first |
| Roads and invented streets do not fit together | invented streets now start from true roads; tests in `street` and `towns` cover the joins |
| Wrong water under real roads (Netherlands) | lift the ground under roads; list the places in the report |
| Mountain roads cut into rough ground | the ground is known to about 460 m only, so some cuts will look steep; limit the slope along the road by program |
| Errors in the maps themselves | we copy them. OpenStreetMap is thinner in some countries |
| Licence of the road file | separate files and visible credit; ask a lawyer if you ever sell this |

## 10. What was not verified

- Nothing was tested in a browser or on your PC.
- The world size is an estimate from 3.5 % of the roads. Bridges, tunnels, road numbers from raw OpenStreetMap and filled districts are estimated or only partly tested.
- Only Uttar Pradesh and Namibia were compared with raw OpenStreetMap. Geofabrik, the usual server, did not answer from this machine.
- The joining at cell borders after the planned change (clean first, then cut).
- The 99 existing tests pass: 92 together, and the 7 of `tests/places.test.mjs` alone. When all run at once, its speed test can fail from the load. Nothing in `web/` was changed.

## 11. What was built

25 December 2026, branch `real-map`. Roads: motorway to secondary, whole world, 50 m limit. Ground pictures at quality 82.

**Sizes, measured**

| Part | Before | Now |
|---|---|---|
| Real roads (`web/assets/roads`, 89 files and an index) | - | 15,701,663 bytes, 9.35 million km (each side of a divided road counted) |
| Packs (`web/assets/packs`) | 61,793,866 bytes | 44,805,725 bytes |
| State and district (`web/assets/tree.bin`) | - | 608,182 bytes |
| All of `web/` | 98,577,925 bytes | **97,930,190 bytes** |

**Every check of section 6**

| Check | Result | Limit | |
|---|---|---|---|
| Position, largest error | 50.19 m at 406,393,413 points on all roads of the world | 50.5 m | met |
| Position, middle and 95 % of the whole world | 14.25 m and 39.5 m | 15 and 42 m | met for the world |
| Position, middle and 95 % in every country and class | 387 of 742 groups have a middle over 15 m (worst 23 m, secondary roads of Micronesia); 34 have a 95 % value over 42 m (worst 43.5 m, primary roads of Western Sahara) | 15 and 42 m | **not met** |
| Independent map | Laos 99.99 %, Namibia 99.998 %, Paraguay 99.92 %, Switzerland 100 %, Uttar Pradesh 99.997 % within 55 m; **Colorado 98.6 %** | 99.5 % | 5 of 6 met |
| Missing road | 0 in every country at the test points; 27 m of road in cells without a file | 0.01 % | met |
| Extra road | 0.00002 % | 0.01 % | met |
| Joined | 99.95 % of 1,163,120 pairs | 99.9 % | met |
| Cell borders | 99.93 % of ends have a partner, 99.95 % of the real crossings are drawn. "No wrong pair" was not counted by itself | 99.9 % | met |
| Class | 99.99 % | 99.9 % | met |
| Road number | 99.85 % | 99 % | met |
| Water | only our road in the water: 0.016 % of 99,278 spots; drawn road under water after lifting: 0 of 241,183 points | 0.1 %, none | met |
| Same everywhere | 120 cells: Node, Chromium 159 and Firefox 162 give the same numbers | equal | met |
| Speed, cloud machine | typical 0.5 ms, slowest 96 ms a cell | 20 and 150 ms | met here, **not measured on your PC** |
| Parents | 5,173,487 places, none wrong, none invented | 100 % | met |
| Filled districts | 215,049 places, only in the 88 countries that pass | 95 % | met |
| Search | 25,000 random questions: all exactly right (rebuilt by program from the finished files, not typed into the search box); "Rampur, Uttar Pradesh": the right 480 | all | met |
| Size | see above | < 100,000,000 bytes | met |
| Old tests | all 99 pass, and 9 new ones | all 99 | met |

What was not met:

- **Middle and 95 % in every country.** The method allows 50 m everywhere, so winding roads sit nearer to that limit than straight ones. A limit of 40 m for them would cost more bytes than are free.
- **Colorado.** The two copies of OpenStreetMap differ there. Of 15,000 points on its main roads, 1.3 % are only a smaller road in the copy we build from, and 0.4 % are not in it at all (mostly county roads, "CR"). Our file follows its source.

**Programs changed after a check failed** (always the rule, never single places)

- Railway steps to the west wrapped around in 16 bits. Now the largest move is 40.0 m, and everything else in the packs is byte for byte as before.
- Where a divided road became one line, some roads that met the other side ended in nothing. They are tied to the line that stays.
- Pieces put back by the repair are joined to the network.
- Road bits shorter than one step vanished; they are drawn 60 m long.
- The limit is tested every half metre, not every 15 m.
- Every road that reaches the border of a cell is asked for on the other side.
- Unpacking the fullest cells was slow (463 ms). Open junctions are kept in a grid now; 3,471 cells give the same numbers as before.
- Ground lifted out of the water under a road grew trees. It does not any more.
- **A piece of ground never got finished** where a second carriageway had two points in one place: a loop without end in `mapRoads`. All number checks had passed; it showed only when the app was looked at. Fixed, with a test that fails on the old code, and 530 random places at real roads were built without a stop or a broken number.

**Where district names come from:** countries whose missing districts are filled from outlines (88): AF, AL, AR, AT, AU, AX, BD, BE, BF, BG, BI, CA, CD, CF, CI, CL, CN, CO, CR, CV, CZ, DE, DK, DO, DZ, EC, EE, ER, ES, FI, FJ, FR, GB, GF, GH, GR, HN, HR, HT, ID, IN, IT, JP, KH, KR, LK, LT, LU, MA, MG, ML, MM, MR, MW, MX, MY, NC, NG, NL, NO, NP, NZ, PA, PE, PF, PH, PL, PT, RO, RS, RU, RW, SB, SE, SK, SL, TH, TL, TN, TR, TZ, UA, UG, US, UY, VE, XK, ZA. Outlines that disagreed with GeoNames, so not used (15): AM, BJ, CH, CM, CU, GN, GT, IQ, IR, NE, NI, PK, PY, SN, ST.

**Functions touched in files that you also changed on your PC**

`web/src/planet.js` and `web/src/shaders/*` were not touched, and `terrain.js` in `shaders/` needs no change for this.

| File | Functions |
|---|---|
| `web/src/terrain.js` | imports; `road` (no undoing of the old bend, no tunnels), `chunk` (ground lifted under roads, line before `H[i] = h` and `W[i] =`), `streets` (one more argument for `mapRoads`), new `banks`, `carve` (roads do not bend; tunnels and near bridges left out) |
| `web/src/street.js` | imports; `frame` (new `height`), `mapRoads` (no bend; bridge, carriageway, number), `street` (one-way, decks, number on the sign) |
| `web/src/props.js` | `face`, only the direction sign |
| `web/src/raster.js` | `Tile`: the line that reads railways, new `readRails` |
| `web/src/worker.js` | import, `need`, `run`, the start message |
| `web/src/engine.js` | loading of `tree.bin`, `settlements` |
| `web/src/app.js` | new `WORD`, `region`; `line`, `nearest` |
| `web/src/places.js` | new `join`, `unit`; `search`, `open`, `answer` in the worker |
| `tools/build-tree.mjs` | the list of files that make the version number |
| new files | `web/src/roads.js`, `units.js`, `bridge.js` |

`settle.js`, `towns.js`, `plants.js`, `stand.js`, `textures.js`, `look.js`, `local.js` and `house.js` were not touched. Your own changes to `terrain.js`, `street.js`, `props.js` and `tools/build-tree.mjs` have to be merged with these.

**Seen in the app** (Chromium without a graphics card, 640 x 400): the bridges and roads of the Ganges near Prayagraj from 1.5 km and from close by ([picture](research/real-road-prayagraj.png)). A bridge over open water there from 900 m ([picture](research/real-bridge-prayagraj.png)); the Netherlands near Arnhem from 3 km. Time to build the ground at five places (levels 9 to 17, Node): 0.63 to 0.94 s, the old app 0.60 to 0.91 s; roads add 0 to 0.2 s once when a new cell is needed.

**Not verified**

- Nothing ran on your PC: speed, memory and the look on a real screen.
- Few places were looked at. Junctions with ramps, tunnel mouths and motorway bridges in mountains were not.
- Invented streets in towns meet the real roads by the old rules; only the tests `street` and `towns` cover that.
- Smaller roads than secondary stay invented. From 20 km up the app draws no roads, as before.

The sheet that compares picture qualities is `docs/research/colour-quality.jpg`.

## 12. Brought into the app

26 December 2026, together with the speed work that was done meanwhile. What changed against section 11:

- **Corners are arcs.** The stored lines are straight steps, so hairpins looked like zigzags. Each corner is now an arc that begins 50 m before it (`arcs` in `web/src/roads.js`). Measured against 1,500 points of the real map: middle 15 m, worst 48 m, the same as the steps. Smooth curves through the corners were up to 300 m off, so they were not used.
- **Mountain roads keep a gentle climb.** A real road stays on its line and gets a height profile (`real` in `web/src/routes.js`). Only railways, whose lines are still coarse, look for a way around steep ground.
- **Bridges are seen.** Road surfaces are painted without depth, so water covered the decks. Decks are now drawn as free standing things, also from far away, and their sides and piers are concrete.
- **A bridge needs something to cross.** Where our heights know no valley and there is no water, it is an ordinary road (`spans` in `web/src/routes.js`).
- **No cut corners between pieces of a road.** Distances along a road were counted in two ways, and points were lost where pieces met. This was also wrong for the mountain roads before.
- Ground built on the graphics card lifts roads out of the water like ground built by the processor.

- **Roads end exactly at the rim of their piece of ground** (`rim` in `web/src/street.js`), so no grass shows in a line across the road where two pieces meet.
- **Nothing stands in water, on a real road or between its carriageways** (`put` in `web/src/street.js`, `fits` in `web/src/terrain.js`): the whole outline of a house is looked at, not one corner, and its yard too. Bollards, rails, signs and lamps may stand between carriageways.
- **Bridges carry traffic**, and lamps where both banks are town.

Not done: cables and towers of famous bridges; streets in towns are still invented and do not follow the real roads.
