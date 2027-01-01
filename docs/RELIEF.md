# Ground carved by water

The app stores heights every 460 m and the real courses of rivers. Everything finer used to be noise shaped like gullies. Now water does it: rain runs downhill on the stored heights, gathers, cuts, and slopes that have become too steep slide. What comes out is the same for everybody, because nothing in it depends on chance that is not fixed by the place.

| Step | What | Where |
|---|---|---|
| 1 | The known heights of a block (18 km, and 3.7 km around it) are refined to cells of 230, 115, 58 and 29 m, one after the other | `pipeline/erode/src/lib.rs` |
| 2 | On each size six rounds: hollows are filled, every cell finds where it drains to, water adds up, and cuts the deeper the more there is and the steeper it falls | the same |
| 3 | Real rivers bring their water in from outside the block and keep their real course | `web/src/relief.js` |
| 4 | Slopes slide where they are steeper than the bed holds. How hard the beds are at each height is read from the known slopes: cliffs stand where the map is already steep at that height | `lib.rs` |
| 5 | The mean of every known cell is held near what was measured | `hold`, `slack` |
| 6 | Blocks are blended over two known cells | `fine()` in `relief.js` |

Where water does not shape the land it does not work here either: sea, lakes, glaciers and the ground beside them, sand seas.

## Near the camera: from 29 m to 1.8 m

The same solver runs once more on blocks of 1.2 km, with the carved ground of 29 m as its known heights. Every stream that crosses the edge of a block brings in the water the coarser ground had gathered for it, so a gully does not end where a block does. Two things differ: beds of 2, 6 and 27 m are hard or soft by turns and make ledges, and the numbers are chosen so that small shapes continue the trend of the larger real ones. It only works on slopes (from about 4 degrees, fully from 12): flat land, fields and towns keep their ground.

No real heights finer than 30 m were at hand, so this stage is fitted to a trend and not yet to measurements.

| Size of shape | 5 m | 10 m | 20 m | 40 m | 80 m |
|---|---|---|---|---|---|
| Real, or its trend (in brackets) | (0.3) | (0.5) | (1.1) | 2.3 | 5.1 |
| Carved, two places | 0.3 to 0.7 | 0.6 to 1.1 | 1.0 to 1.6 | 1.9 to 2.2 | 4.6 to 5.4 |

## Colours of the layers

Each landform with beds (`data/geosphere/landforms/10_rock.yaml`) lists them with thickness, steepness and colour. The column stands on the lowest ground around (`foot()` in `landform.js`), because rivers have cut down to the oldest bed. On carved ground the beds give only their colours; the steps are in the heights. The colours are told against the mean of the column, and a class of rock gives only its brightness: its hue is already in the colour of the soil that came from it. Checked against the space station photo [ISS074-E-208838](https://eol.jsc.nasa.gov/SearchPhotos/) of the Grand Canyon: red to green of lit ground 1.38 in the photo, 1.87 before, 1.52 now.

Each piece of ground asks only for what it can show: cells up to 3.3 m go down to 1.8 m, up to 6.5 m to 3.6 m, up to 13 m to 7.2 m, up to 26 m to 29 m, up to 52 m to 58 m, up to 210 m to 115 m, and coarser ones use the stored heights. The ground workers share the blocks: who begins one tells the others.

## How good is it?

Fitted on one square of the Grand Canyon (22 km, Copernicus DEM GLO-30, used only for measuring; nothing of it is in the app), examined on two others that were not used. Numbers are the heights of shapes of each size in metres (standard deviation).

| Size of shape | 40 m | 80 m | 160 m | 320 m | 640 m |
|---|---|---|---|---|---|
| Real, fitted square | 2.4 | 5.3 | 12.5 | 25.8 | 45.7 |
| Noise, before | 9.1 | 10.6 | 16.9 | 26.7 | 44.5 |
| Carved alone, unseen square next to it | 2.0 | 4.2 | 9.8 | 19.7 | 36.9 |
| Real, that square | 2.0 | 4.3 | 9.9 | 20.3 | 37.9 |
| The finished app, middle of the fitted square | 2.2 | 5.2 | 14.0 | 32.3 | 56.7 |
| Real, the same middle | 2.5 | 5.6 | 13.2 | 27.9 | 49.4 |

On a second unseen square the sizes were 4 to 23 % off. The rows "carved alone" are from before the known heights were held more firmly (`hold`), which changes them little.

Not good yet:

- It was fitted to one landscape. Wet hills, mountains shaped by ice and plains need their own samples before the numbers can be trusted there.
- A gully has the right size, depth and density, but is not the real gully: heights in the same place agree by about 0.6 (1 would be the same).
- The stored heights are about 45 m off in the steepest places. That comes from packing them, and the erosion cannot know it.
- Dunes, volcanoes and coasts still follow the older rules in `landform.js`.

The tools for fitting are in `pipeline/erode/fit`: `truth.py` cuts the squares, `fit.py` searches the numbers, `score.py` compares, `seam.py` checks where blocks meet, `near.py` and `nfit.py` do the same for the near stage.

Sources: Copernicus DEM GLO-30 (ESA, Airbus; for measuring only). Photo: Earth Science and Remote Sensing Unit, NASA Johnson Space Center.
