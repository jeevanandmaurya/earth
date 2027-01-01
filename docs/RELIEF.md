# Ground carved by water

The app stores heights every 460 m and the real courses of rivers. Everything finer used to be noise shaped like gullies. Now water does it: rain runs downhill on the stored heights, gathers, cuts, and slopes that have become too steep slide. What comes out is the same for everybody, because nothing in it depends on chance that is not fixed by the place.

| Step | What | Where |
|---|---|---|
| 1 | The known heights of a block (18 km, and 3.7 km around it) are refined to cells of 230, 115, 58 and 29 m, one after the other | `pipeline/erode/src/lib.rs` |
| 2 | On each size six rounds: hollows are filled, every cell finds where it drains to, water adds up, and cuts the deeper the more there is and the steeper it falls | the same |
| 3 | Real rivers bring their water in from outside the block, keep their real course and cut down to their real water level, no deeper | `web/src/relief.js` |
| 4 | Slopes slide where they are steeper than the bed holds. How hard the beds are at each height is read from the known slopes: cliffs stand where the map is already steep at that height | `lib.rs` |
| 5 | The mean of every known cell is held near what was measured | `hold`, `slack` |
| 6 | Streams end at the surface of the sea, and nothing below it is cut: on ten coasts 0.05 % of the land lies under water by mistake, before 1.9 % | `sea` in `lib.rs` |
| 7 | Blocks are blended over two known cells | `fine()` in `relief.js` |

## Different landscapes

How fast water cuts follows two causes, worked out for every block from the maps of the whole Earth (`Blocks.causes` in `relief.js`, means over 20 km):

| Cause | What it is | Cutting |
|---|---|---|
| None | It rains all year, no ice | 76 |
| Dry (0 to 1) | Dryness of the climates around | up to 3.3 times as fast |
| Ice (0 to 1) | Under the great ice sheets of the last ice age (map of rock, 16 added), or the warmest month is colder than 10 to 14 °C today | down to a quarter |

All other settings are the same everywhere (`Land::of` in `lib.rs`). A likely reason: plants hold the ground where it is wet, and bare ground is cut faster; ice has ground valley sides smooth, and there has been little time since.

Neighbouring blocks in hilly land differ little: half of them by less than 3 % in cutting, 1 in 100 by more than 2.8 times. At the greatest difference found (8 times, in the Andes) the ground at the seam is no steeper than beside it.

Where water does not shape the land it does not work here either: sea, lakes, glaciers and the ground beside them, sand seas.

## Near the camera: from 29 m to 1.8 m

The same solver runs once more on blocks of 1.2 km, with the carved ground of 29 m as its known heights. Every stream that crosses the edge of a block brings in the water the coarser ground had gathered for it, so a gully does not end where a block does. It has the same settings everywhere: how the land differs is already in the 29 m ground, and using the two causes once more made gentle Icelandic ground too smooth. Two things differ from the coarser stage: beds of 2, 6 and 27 m are hard or soft by turns and make ledges, and the numbers are chosen so that small shapes continue the trend of the larger real ones. It only works on slopes (from about 4 degrees, fully from 12): flat land, fields and towns keep their ground.

No real heights finer than 30 m were at hand, so this stage is only compared with a trend: what the real shapes of 40 and 80 m at the same spots (nine blocks each) lead one to expect. In metres, before → now (trend):

| Place | 5 m | 10 m | 20 m | 40 m |
|---|---|---|---|---|
| `iceland_steep` | 0.16 → 0.15 (0.10) | 0.30 → 0.27 (0.21) | 0.50 → 0.43 (0.42) | 0.98 → 0.68 (0.85) |
| `iceland_middle` | 0.09 → 0.06 (0.07) | 0.17 → 0.11 (0.13) | 0.32 → 0.15 (0.24) | 0.79 → 0.28 (0.45) |
| `canyon_a` | 0.85 → 0.65 (0.24) | 1.25 → 1.00 (0.52) | 1.66 → 1.43 (1.16) | 2.39 → 2.46 (2.57) |
| `alps_middle` | 0.42 → 0.33 (0.23) | 0.73 → 0.63 (0.45) | 1.17 → 1.01 (0.91) | 2.37 → 1.66 (1.82) |
| `ethiopia_steep` | 0.29 → 0.26 (0.19) | 0.53 → 0.51 (0.40) | 0.91 → 0.90 (0.84) | 1.76 → 1.65 (1.77) |
| `ethiopia_middle` | 0.14 → 0.15 (0.15) | 0.28 → 0.30 (0.32) | 0.48 → 0.52 (0.70) | 0.91 → 1.06 (1.52) |

Still too rough at 5 and 10 m in the Canyon, and too smooth at 20 and 40 m on gentle ground in Iceland and Ethiopia.

## Colours of the layers

Each landform with beds (`data/geosphere/landforms/10_rock.yaml`) lists them with thickness, steepness and colour. The column stands on the lowest ground around (`foot()` in `landform.js`), because rivers have cut down to the oldest bed. On carved ground the beds give only their colours; the steps are in the heights. The colours are told against the mean of the column, and a class of rock gives only its brightness: its hue is already in the colour of the soil that came from it. Checked against the space station photo [ISS074-E-208838](https://eol.jsc.nasa.gov/SearchPhotos/) of the Grand Canyon: red to green of lit ground 1.38 in the photo, 1.87 before, 1.52 now.

Each piece of ground asks only for what it can show: cells up to 3.3 m go down to 1.8 m, up to 6.5 m to 3.6 m, up to 13 m to 7.2 m, up to 26 m to 29 m, up to 52 m to 58 m, up to 210 m to 115 m, and coarser ones use the stored heights. The ground workers share the blocks. On computers with six cores or more up to four small workers do nothing but carve (`web/src/carve.js`): a ground worker puts together what has to be known, every block belongs to one carver, and the result goes to all. If they do not answer, the ground workers carve themselves.

## How good is it?

Measured on 18 squares of 22 km in six landscapes, with real heights every 30 m (Copernicus DEM GLO-30, used only for measuring; nothing of it is in the app). "Before" had settings fitted to `canyon_a` alone. Each cell shows before → now (real). Shapes: their height in metres (standard deviation). Steepest: the slope that 2 % of the ground exceeds.

| Square | 40 m | 80 m | 160 m | 320 m | 640 m | Steepest | Off |
|---|---|---|---|---|---|---|---|
| `alps_steep` | 2.0 → 0.9 (1.6) | 4.4 → 2.1 (3.1) | 10.5 → 5.9 (7.2) | 19.4 → 15.0 (16.1) | 34.8 → 33.8 (35.3) | 1.12 → 1.02 (1.20) | 25 % → 25 % |
| `alps_middle` | 2.7 → 1.7 (1.6) | 5.7 → 3.8 (3.2) | 12.7 → 9.0 (7.4) | 22.1 → 18.4 (16.4) | 36.5 → 35.1 (33.9) | 1.14 → 0.96 (1.04) | 42 % → 12 % |
| `alps_flat` | 0.6 → 0.5 (1.1) | 1.1 → 1.1 (1.8) | 2.1 → 2.0 (3.4) | 2.9 → 2.9 (5.4) | 4.0 → 4.0 (7.6) | 0.20 → 0.20 (0.35) | 0 % → 0 % |
| `smokies_steep` | 1.8 → 1.4 (1.5) | 4.1 → 3.2 (3.2) | 9.4 → 7.7 (7.6) | 16.8 → 15.1 (15.4) | 26.2 → 25.7 (26.2) | 0.90 → 0.80 (0.65) | 25 % → 16 % |
| `smokies_middle` | 1.6 → 1.2 (1.3) | 3.6 → 2.8 (2.7) | 8.0 → 6.5 (6.3) | 13.6 → 12.0 (12.3) | 20.5 → 20.1 (20.9) | 0.82 → 0.70 (0.55) | 26 % → 17 % |
| `smokies_flat` | 0.4 → 0.3 (1.1) | 0.8 → 0.7 (1.9) | 1.9 → 1.7 (3.4) | 2.9 → 2.6 (5.2) | 3.9 → 3.8 (6.8) | 0.23 → 0.23 (0.33) | 0 % → 0 % |
| `java_steep` | 1.6 → 1.3 (1.7) | 3.7 → 3.0 (3.6) | 9.1 → 7.7 (7.9) | 17.9 → 15.9 (14.4) | 26.9 → 25.8 (23.4) | 1.14 → 1.04 (0.92) | 14 % → 7 % |
| `java_middle` | 0.2 → 0.1 (0.5) | 0.6 → 0.2 (0.8) | 1.5 → 0.6 (1.3) | 2.5 → 0.9 (1.8) | 2.0 → 1.0 (2.6) | 0.12 → 0.06 (0.12) | 14 % → 0 % |
| `java_flat` | 0.2 → 0.0 (0.3) | 0.4 → 0.1 (0.3) | 0.9 → 0.2 (0.4) | 1.5 → 0.3 (0.4) | 1.2 → 0.3 (0.4) | 0.12 → 0.02 (0.08) | not judged |
| `ethiopia_steep` | 1.8 → 1.7 (1.8) | 4.1 → 3.9 (3.8) | 9.6 → 9.2 (8.4) | 18.0 → 17.3 (15.8) | 29.0 → 28.1 (26.8) | 1.31 → 1.16 (1.00) | 16 % → 10 % |
| `ethiopia_middle` | 1.2 → 1.4 (1.5) | 2.7 → 3.1 (3.3) | 6.0 → 6.7 (7.6) | 10.8 → 11.0 (14.1) | 18.0 → 17.4 (21.2) | 0.86 → 0.81 (0.79) | 28 % → 19 % |
| `ethiopia_flat` | 0.6 → 0.8 (1.0) | 1.5 → 1.8 (2.2) | 3.2 → 3.9 (4.8) | 5.2 → 5.9 (8.2) | 7.3 → 7.3 (11.2) | 0.45 → 0.53 (0.58) | 48 % → 31 % |
| `iceland_steep` | 1.1 → 0.5 (0.7) | 2.2 → 1.1 (1.4) | 4.5 → 2.9 (3.3) | 7.5 → 6.3 (6.9) | 11.4 → 11.1 (12.4) | 0.81 → 0.59 (0.62) | 28 % → 18 % |
| `iceland_middle` | 1.1 → 0.4 (0.5) | 1.9 → 0.9 (0.9) | 3.5 → 2.0 (1.9) | 4.7 → 3.1 (3.8) | 6.7 → 6.1 (7.2) | 0.64 → 0.39 (0.43) | 49 % → 17 % |
| `iceland_flat` | 0.4 → 0.2 (0.2) | 0.8 → 0.4 (0.4) | 1.6 → 1.1 (1.0) | 2.5 → 2.1 (2.2) | 4.1 → 3.8 (4.6) | 0.23 → 0.19 (0.23) | 28 % → 10 % |
| `canyon_a` | 2.1 → 2.4 (2.4) | 4.9 → 5.2 (5.3) | 12.6 → 12.6 (12.5) | 28.6 → 27.5 (25.8) | 51.1 → 49.4 (45.7) | 1.98 → 1.79 (1.93) | 10 % → 6 % |
| `canyon_b` | 2.1 → 2.1 (2.0) | 4.4 → 4.3 (4.3) | 10.3 → 9.8 (9.9) | 21.7 → 20.0 (20.2) | 40.0 → 37.3 (37.5) | 1.61 → 1.38 (1.82) | 7 % → 8 % |
| `canyon_c` | 2.0 → 2.3 (1.9) | 4.5 → 4.9 (4.3) | 11.3 → 11.5 (10.1) | 24.8 → 23.8 (21.0) | 42.8 → 40.7 (37.6) | 2.04 → 2.00 (1.90) | 19 % → 20 % |

"Off" says how far sizes and slopes are wrong on the average, before → now. Mean of the six places: **21.8 % → 12.2 %**; without the squares that count only as an upper limit or hardly at all (`alps_steep`, and the flat ones named below) 26 % → 14 %.

**Trees and houses.** The real heights are those of treetops and roofs. In the Alps, the Smoky Mountains and Java they are therefore an upper limit for shapes of 40 and 80 m: carved ground may be smoother there, and counts as wrong only when it is rougher. Slopes are compared after smoothing over 130 m there. In flat wooded or farmed land (`alps_flat`, `smokies_flat`, `java_middle`) a forest's edge is as high as the hills, so every number is only an upper limit and "0 %" means no more than "not too rough". `java_flat` (villages and rice on 1° of slope) is not judged. In `alps_steep` only the 5 % of the ground away from glaciers could be compared; it was not used for fitting.

### On places it has not seen

With 18 squares a rule is quickly made to fit. So each place was predicted by a law learned from the five others, and really carved (here one square grid instead of the app's blocks, and real river levels in both columns):

| Place left out | Settings of the Canyon | Law learned without it |
|---|---|---|
| Alps (`middle`) | 45 % | 16 % |
| Smoky Mountains (`steep`, `middle`) | 24, 25 % | 17, 17 % |
| Java (`steep`) | 18 % | 8 % |
| Ethiopia (`steep`, `middle`, `flat`) | 17, 32, 49 % | 11, 27, 42 % |
| Iceland (`steep`, `middle`, `flat`) | 18, 28, 55 % | 9, 30, 35 % |
| Canyon (`a`, `b`, `c`) | 9, 11, 17 % (fitted there) | 7, 10, 23 % |
| Mean of the places | 21.9 % | 14.6 % |
| The same without the flat squares that are only an upper limit | 28 % | 18 % |

Tried and dropped, because they did worse on places left out (error as sum of squares, the best of three ways to use each cause; the settings of the Canyon have 0.184, dry and ice 0.100; adding relief to these two gave 0.099, no gain worth a number):

| Causes | Error |
|---|---|
| none, one setting for all, fitted anew | 0.230 |
| dry | 0.181 |
| ice | 0.137 |
| cold (instead of ice) | 0.149 |
| relief | 0.272 |
| layered rock (sandstone, basalt) | 0.276 |
| basalt | 0.314 |
| volcano within 25 km | 0.209 |
| layered rock (sandstone, basalt) and ice | 0.140 |
| dry and relief | 0.207 |
| ice and relief | 0.171 |
| dry and ice and relief | 0.099 |

### What got worse, and what is not good yet

- `canyon_b` and `canyon_c` are 1 % further off than with settings made for the Canyon; the highest cliffs of `canyon_b` are less steep (1.38 instead of 1.61, really 1.82).
- `java_middle` is now too smooth (shapes of 160 m: 0.6 m, really 1.3 with trees and houses; before 1.5). `alps_steep` too, in shapes of 40 and 80 m: bare rock faces above the glaciers are craggier than the law for icy ground makes them.
- Low hills in warm countries (`ethiopia_flat`, `smokies_flat`, `alps_flat`) stay too smooth in large shapes as well. The main cause is the map, not the water: its heights are 15 to 20 m off there and have lost whole ridges, such as the long ones in Tennessee.
- A gully has the right size and density but is not the real gully: heights at the same place agree by 0.3 to 0.7 in hills and mountains, best in the Canyon and the Alps, and by about 0.1 in flat land (1 would be the same).
- Mountains that had glaciers but have warm summers today, such as Yosemite, count as free of ice. Ice carves no valleys of its own here: the trough is in the known heights, only its sides are left smoother.
- The young cone in Java needed nothing of its own. Other volcanoes were not measured.
- Dunes, volcanoes and coasts still follow the older rules in `landform.js`.

A block takes as long as before or a little less: 609 instead of 645 ms here (median of 42 blocks of 29 m, by turns on the same machine).

## Measuring it again

All in `pipeline/erode/fit`. WORK is a folder for what comes out.

| Step | Command |
|---|---|
| What the app knows of each square | `node squares.mjs WORK` |
| 256 combinations of settings on each square (20 min) | `python sweep.py WORK sweep.npz 256 7` |
| The law, the causes tried, places left out | `python law.py WORK sweep.npz` |
| The same judgement by really carving | `python unseen.py WORK sweep.npz` |
| The finished app beside the real ground | `node app.mjs FOLDER`, then `python report.py WORK now=FOLDER` |

It needs Python with numpy, scipy and opencv, and `cargo build --release --bin erode` first. The real squares and where they come from: `samples/README.md`. The older scripts (`truth.py`, `fit.py`, `score.py`, `seam.py`, `near.py`, `nfit.py`) show how the first settings were found in the Canyon.

Sources: Copernicus DEM GLO-30 (ESA, Airbus; for measuring only). Photo: Earth Science and Remote Sensing Unit, NASA Johnson Space Center.
