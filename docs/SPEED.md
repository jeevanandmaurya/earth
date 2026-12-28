# Speed work

Branch `speed`. The goal is an app that feels instant, with the same picture. Nobody gains speed by making the world uglier.

## Measured on 2026-12-25 (Ryzen 5 5600H, 7.5 GB, RTX 3050 Laptop, High, 1280x720, commit e55d212)

| | today | aim |
|---|---|---|
| first start, nothing kept | 17.6 s | 4 s |
| start again | 5.1 s | 1 s |
| new place, nearly sharp (mean of 5) | 14.3 s | 1.5 s |
| back to a place seen before | 8.4 s | 0.3 s |
| frame, mean of 5 views | 65.5 ms | 8 ms |
| frame, Tokyo street | 134.8 ms | 14 ms |
| one ground piece, one thread in Node | 70 ms | 10 ms on the processor, under 1 ms if the graphics card builds it |

Where a frame goes, ms:

| view | total | shadow: ground | shadow: plants+town | ground | plants+town | water | sky, clouds, post |
|---|---|---|---|---|---|---|---|
| orbit | 11.9 | | | 4.9 | | 1.8 | 5.5 |
| Tokyo street, 14.3 M triangles | 134.8 | 5.6 | 82.6 | 31.8 | 64.8 | 3.2 | 5.4 |
| Alps | 61.0 | 10.3 | 1.8 | 42.8 | 0.7 | 1.5 | 6.1 |
| Amazon, low | 58.5 | 4.6 | 6.8 | 27.6 | 12.7 | 5.7 | 5.4 |
| Havana, night | 61.2 | | | 36.2 | 12.2 | 6.0 | 7.4 |

A place needs 440 to 770 pieces. In the app a piece takes about three times as long as alone in Node, and going back to a kept place still takes 8 s although nothing is built: reading, handing over and uploading are slow, not only building. Building is spread thin: `Terrain.chunk` 17 %, noise 13 %, `landform.octaves` 8 %, nothing else above 5 %.

## Tools

- `node tools/perf-cpu.mjs [profile]`: building time and a **fingerprint** of all that was built. Needs no graphics card. Base fingerprint on Windows, Node 22 or later: `a4583c6864dbac76` (since the real roads came in, 26 December 2026; before that `f7e201392821fa15`). Another system may round `Math.pow` and the like differently: take its own base first, from commit e55d212's `web/src`.
- `node tools/perf-app.mjs [start,load,frame]`: the real app on a real graphics card. One at a time on a computer; it waits for its turn.

## Rules

1. Measure before and after, same tool, same machine. A change that does not show in the numbers is taken out again.
2. "Only faster" changes keep the fingerprint. If a result must change (single precision, another order of sums), say so and prove with pictures and tests that nobody can see it.
3. All tests stay green. No feature, detail level or distance is taken away to win time, unless it is invisible on the screen (smaller than a pixel, hidden, out of view).
4. No framework, no build step for the page, offline only, app under 100 MB. A `.wasm` file may be committed together with its source and the command that made it, and needs a JavaScript fallback.
5. Keep to your own files (below). Wishes for other files go into the report.
6. Small commits, each with its number: `ground shader 42.8 -> 19.1 ms (Alps)`.

## Who does what

| part | files | where |
|---|---|---|
| draw: town, plants and all shadows | `stand.js plants.js props.js shaders/plants.js shaders/buildings.js shaders/street.js`, `shadows()` and the shadow pass in `engine.js` | local, needs the graphics card |
| ground: ground, water, sky and post passes | `shaders/terrain.js shaders/water.js shaders/farm.js shaders/air.js shaders/weather.js shaders/post.js look.js`, the rest of `render()` in `engine.js` | local, needs the graphics card |
| load: start-up, choosing, reading, handing over, uploading | `planet.js worker.js ground.js store.js app.js gl.js textures.js`, the constructor and `boot` parts of `engine.js` | local |
| build-land: the terrain function | `terrain.js landform.js noise.js raster.js farm.js routes.js math.js` | cloud |
| build-town: streets, houses, plants, settlements | `house.js street.js settle.js towns.js city.js townplan.js patterns.js grow.js places.js local.js flora.js` | cloud |
| wasm: noise and landform kernels | new files in `web/src/fast/` | cloud |
| gpu-ground: pieces built by the graphics card | new file `web/src/gpuground.js` and its shaders | Duet, see SPEED-DUET.md |

## Result, all parts together (25 December 2026, same laptop, High, 1280x720)

| | before | after |
|---|---|---|
| first start | 17.6 s | 8.6 s, then simpler ground until the full shaders are prepared: 11 to 16 s after opening (30 to 42 s while the ground was one shader) |
| later starts | 5.1 s | 1.4 s |
| new place, nearly sharp / complete | 14.3 / 17.6 s | 4.1 / 6.7 s |
| back to a seen place (Tokyo) | 8.4 s | 2.2 s |
| one frame, mean of five places | 65.5 ms | 19 to 23 ms |
| Tokyo street, one frame | 134.8 ms | 22 to 25 ms |
| one ground piece, one thread | 70.2 ms | 21.9 ms, same fingerprint |

What was learned on the way:
- Browsers on Windows compile a shader with two output pictures a second time at its first use, with everything standing still. Long shaders therefore have one output (`pk9`, `SPLIT_FS`).
- Six workers build less than four on a computer with one memory module: they wait for memory, not for the processor. Less memory traffic (8 MB of garbage a piece) is the next step for building.
- Ground on the graphics card (`?gpu=1`) works, but its shaders take 88 s to prepare the first time, so it stays off.

- The time a compiler needs grows faster than the shader. The ground is therefore five programs prepared side by side (`CRAG_FS`, `FARM_FS`, `SOIL_FS`, `TERRAIN_FS`, `KEEP_FS`): 5.0 s in total alone, the longest 2.5 s, instead of 12.7 s. Each hands its result to the next as whole numbers. Cost: about 1 ms a frame from space, nothing measurable near the ground.
- Browsers forget prepared shaders when memory runs low (seen with a simulated signal, in the old and the new version). The next visit then prepares them again.
- Shadow edges can differ between two loads of the same view: the size of the shadow maps (`shB`) keeps the first value within 25 %.

Open: the weather shader (4 s alone, about 20 s while the app runs, once per browser); the compact town form (`form.js`) is not drawn yet.

## Phones and the first visit (27 December 2026)

Measured on a phone with 4 GB of memory (Mali-G57), where the old version lost its graphics in 2 of 4 visits to Paris.

- Graphics memory at phone size: quality `low` 393 MB at the start and 600 MB in Tokyo; the new `lite` 199 and 301 MB. The ground is painted through seven full-size layers of 16 bytes a pixel, so the number of pixels counts most. `lite` is taken on touch devices that report 4 GB or less, or do not say.
- When the graphics are lost, nothing made before can be used again. The page remembers place, time and direction, starts anew one step lighter, and after three times within three minutes leaves the decision to the visitor (`restart` in app.js).
- places.bin (26 MB) is no longer fetched whole: a region is about 20 KB, and each part is kept on the device (`from` in places.js). The server must know ranges.
- First visit: 6.9 MB until the globe is complete, 15.8 MB with Paris, instead of about 33 and 42 MB. After an update only changed program files are fetched (marks in version.json).

### Done once and kept (quality `lite` only)

Measured on a phone-sized picture on the PC (RTX 3050), not yet on a phone. Graphics time per picture in Paris 11.4 ms before, 9.7 after; open fields 4.9 before and after (within the noise).

- `rest`: 45 pictures after the last change nothing is drawn any more, until something is touched, loaded, or 30 s of sunlight have passed. Cars, water and clouds stand still meanwhile.
- `long`: ground farther than 120 m is painted anew every 16th picture instead of every 4th. The place it is fetched from must be rounded differently each time, or edges fray while moving.
- `calm`: shadow maps are kept longer, do not sway, and at most one is drawn in a picture: 2.8 to 1.1 ms in Paris.
- `fit`: the canvas has the size that is worked out and the browser enlarges it: last step 0.24 to 0.10 ms. On the phone this step was the dearest, 22 of 86 ms.
- Light while moving, sharp at rest: while the view changes the picture is worked out at half the width (`min: .5`, a quarter of the full pixels). After 10 pictures at rest it is made at full size, the first 11 out of sight (`veil`), then nothing more is drawn. Which pieces of land are wanted follows a fixed sharpness (`aim`), or streets would change at every stop. The gain could not be measured on the PC, whose card is hardly held up by pixels.

## A jump into a big city (28 December 2026)

Time from the jump until every wanted piece of ground is there. High quality, 1920 x 1080, four workers, two rounds, old and new in turns (seconds):

| Place | before | after |
|---|---|---|
| Tokyo | 21.4, 22.0 | 18.3, 17.7 |
| Delhi | 14.6, 14.6 | 9.9, 9.6 |
| Florence | 20.1 (one round; in the other the browser hardly drew) | 13.1, 12.9 |
| Paris, near the ground | 17.6, (15.6) | 13.7, 13.7 |

The bracketed Paris round is not comparable: the browser drew only 16 pictures and had not yet asked for most pieces.

- The time is work of the processor, spread over hundreds of small causes. Downloads and the graphics card take 1 to 2 s. More workers do not help, they wait for memory: 4 workers 22 to 28 s, 6 workers 26 s, 8 workers 33 s.
- Fewer pieces (`FLAT` in planet.js): flat ground seen from the side is squeezed on the screen and needs less detail. Slopes keep theirs. Tokyo 570 -> 384 pieces, Florence 1000 -> 620.
- Height and type of a house are worked out once and kept with its plot (`nature` in terrain.js); three levels used to do it each for themselves. Who lives there is now asked for a square of about 300 m (`around`), no longer for the middle of the piece, so a house is the same from near and far. A few houses therefore changed colour or type.
- `pick` in society.js: five times faster, the same answer in 120 000 of 120 000 cases.
- Tried and dropped: all fine levels of one place to the same worker. The same squares were still planned about as often.

Open: Tokyo gains least. What is left there is planning the plots and streets (`plots`, `rivals`, `streets`), the thin far houses, and the trees and things of level 14.
