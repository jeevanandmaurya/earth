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
- `node tools/perf-mem.mjs [cities|alps|one|two|wild|mixed|all]`: memory of every process and worker, textures, long waits; SRC= measures another copy of the program, OUT= takes pictures.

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

## Even pictures, no hangs (29 December 2026)

Same flights, old and new in turns, two rounds, High, 1920 x 1080, no limit on pictures a second. Milliseconds between two pictures: 99 of 100 are below / the longest.

| Flight | before | after |
|---|---|---|
| Paris | 178 / 224, 181 / 671 | 52 / 502, 86 / 293 |
| From 60 km down to New York | 110 / 1420, 175 / 924 | 74 / 124, 75 / 140 |
| Tokyo | 51 / 227, 230 / 437 | 42 / 57, 74 / 122 |
| London street | 36 / 194, 57 / 247 | 33 / 93, 64 / 112 |
| Alps | 160 / 473, 101 / 388 | 23 / 102, 65 / 119 |

The usual time between two pictures is about the same as before (9 to 25 ms); the card then draws a moving picture at .6 to .9 of the size. The long waits in Paris were at least partly a read-back (below), which was mended after this table was made. After that, a trip with three jumps between big cities: longest pictures 450, 288 and 277 ms, before 1806, 1763 and 1528 ms.

What held the picture up, and what was done:

- **Asking the graphics card for numbers.** getBufferSubData waits until the browser has worked off all that was ordered, however long the numbers have been ready: up to 5.6 s. The light of the sky now comes bit by bit through occlusion queries, which never wait (`probe.js`). Rule: no readPixels, getBufferSubData, getError or checkFramebufferStatus in a running picture.
- **Big pieces of work.** All new things (ground, houses, shapes, plants) share one budget a picture (`spare` in budget.js) and come in steps. Plants and street shapes are made in a worker (`maker.js`).
- **Many calls.** The browser's graphics process was the narrowest place. Street things lie in one pair of buffers (`pool.js`), values are sent only when they change (`sent` in gl.js): 4200 -> 1900 calls a picture in Paris.
- **First use of a shader.** Each is drawn with once, unseen, before the start is over (`warm.js`). The weather shader takes .8 instead of 3.6 s to prepare: its loops are no longer written out by the compiler.
- **Too many pictures under way:** no new one is begun while three are open.
- **Memory.** On a computer with 8 GB less than .4 GB stayed free, and Windows moved memory to the disk (127,000 pages a second) while the picture stood still. Each ground worker now lets the opened land go (79 MB) when it has nothing to draw.

Three ground workers instead of four where the browser reports 8 GB or less: a jump into a city takes about 1 s longer (20 and 19 s instead of 19 and 18), and the workers together hold a fourth less.

Open: the memory in all has not become less than before this work. After three jumps between cities the page and its workers hold 2.1 to 2.6 GB, the graphics process 2.7 to 2.9 GB; on 7.5 GB Windows still moves some to the disk (longest wait then 252 ms, before 945 ms, one run each). 1 MB of texture costs about 1.3 MB of real memory, whichever way it is filled. The Alps use 735 of the 832 pieces of ground at once, so that room is needed.
Measuring: close every other page with the Earth in it first. Runs differ a lot, for the card changes its clock between 210 and 1780 MHz; only old and new in turns can be compared.

## Less memory (29 December 2026)

Paris, then Tokyo, then New York; High, 1920 x 1080, a computer with 7.5 GB. Old is commit c159e19. Three rounds in turns, means; `GC=1 STAY=8 node tools/perf-mem.mjs cities high`. How it was found and what was left alone: `research/low-level.md`.

| | before | after |
|---|---|---|
| in use by the page after clearing away, MB | 328 | 161 |
| in use by each of the three ground workers, MB | 341 | 220 |
| **page and ground workers together, MB** | **1351** | **822** |
| textures at the start, MB | 1146 | 851 |
| textures after three cities, MB | 1072 | 802 |
| most the graphics process asked for, MB | 3358 | 2773 |
| most the page process asked for, with rubbish, MB | 2982 | 2710 |
| complete in Paris / Tokyo / New York, s | 17.4 / 15.2 / 15.0 | 17.1 / 14.1 / 13.0 |
| 99 of 100 pictures below, Tokyo, ms | 76 | 63 |
| 99 of 100 pictures below, New York, ms | 106 | 72 |
| one piece of ground, mean of `perf-cpu.mjs` / Tokyo, ms | 38.6 / 97.5 | 37.5 / 90.2 |

The least memory left free on the computer did not change clearly (40 to 178 MB before, 149 to 277 after): other programs take part in it.

What it costs:

- (Until the job "The whole app" below.) In high mountains the room for ground grows once, from 448 to 832 pieces: about four waits of .2 s. It does not shrink again, so after mountains the textures take as much as before.
- With 8 GB or less a city left behind is no longer kept whole on the card; going back reads it from the device again. Browsers that report more than 8 GB get the full room at once, and so save less.

**Long waits after a jump, as they were.** Before and after, the first city holds the picture up for 1 to 4 s in most runs. All waits over .15 s in Paris and Tokyo together: 3.2 s a run before (7 runs), 2.9 s after (9 runs). After, one of 1.2 to 2 s fell on Tokyo in 3 of 9 runs, before in none of 7; mended since, see "The first jump to the ground".

Pictures of Tokyo, the Alps and the Amazon, clouds off, clock stopped: .18, .76 to .96 and .05 % of the points differ by more than 24 of 255. Two runs of the old program differ by up to .36, 1.28 and .04 %.

## C++ for the ground, one worker for the land (29 December 2026)

What a jump into a city waits for is the processor: 28 to 35 s of work for Tokyo, shared by three workers. The time is spread over hundreds of small functions; noise and landforms are the largest part that is plain arithmetic.

- **Noise and landforms in C++** (`pipeline/fast/`, `web/src/fast/kernels.wasm`), loaded by every ground worker, single precision, four points at a time. JavaScript goes on alone where the kernels cannot run, and for single points. `tests/fast.test.mjs` builds whole pieces both ways: the same to the last bit in double precision; in single a corner moves by 1.7 mm at most. **A formula changed in `landform.js` or `noise.js` must be changed in the C++ too**, and built with `pipeline/fast/build.sh` (clang 18 with lld).
- **One worker opens the land colours for all** (`landworker.js`). It takes .9 s and 79 MB, and all three did it, again after every jump. If it is missing the ground workers do it as before.

One piece, `N=2 FAST=0|1|2 node tools/perf-cpu.mjs`:

| ms | all places | Tokyo |
|---|---|---|
| JavaScript | 42.2 | 100.2 |
| C++, double | 38.3 | 95.6 |
| C++, single (used) | 35.4 | 93.4 |

Complete after a jump, seconds, High, 1920 x 1080, with the usual limit on pictures a second, in turns:

| | before (2 runs) | after (3 runs) |
|---|---|---|
| Tokyo | 17.3, 15.0 | 16.1, 12.4, 13.7 |
| New York | 23.3, 22.6 | 21.5, 20.6, 16.4 |

Without that limit (`--disable-frame-rate-limit`) there is hardly a difference: the pictures then take the processor that the workers need. Measure loading with the limit.

Six workers instead of three gave nothing for Tokyo (17 s; each piece took 178 instead of 115 ms). This laptop has one memory module, and threads that read memory at random together get 1.7 times the speed of one. Cities are mostly town planning and lists of houses: that is where the next gain is, by doing less work and touching less memory, not by another language.

## Planning towns with less work (29 December 2026)

After a jump into a city planning the town was about a quarter of what the workers did. Nothing about the towns changed: both fingerprints (`tools/perf-cpu.mjs`, `tools/perf-towns.mjs`) are the same as before.

- **A field of houses** (600 m, `plots()` in `townplan.js`) took 32 ms in the app. The numbers of a house now lie side by side and in the order of the squares they stand in, so a look at the neighbours is one step in memory; before they were in a dozen lists. What becomes of a house is worked out when somebody asks, not for whole rings around the field.
- **A hamlet** only wants to know whether two streets of the pattern pass through it. It grows its own few hundred metres for that, not whole squares of 1.2 km that another worker was growing too.
- **Churches, schools and halls** of a settlement are placed once a worker; before, every piece placed them again (832 times for 177 places).
- **Main roads** near a square are looked up in squares of 3 km; before, all 30,000 of the city were compared each time.
- **Roads over roads** (`rules/levels.js`): junctions have numbers for names, and roads that pass no bridge are passed over at once.

| ms a field, `tools/perf-towns.mjs` | before | now |
|---|---|---|
| Tokyo | 17.2 | 8.8 |
| Paris | 22.3 | 12.3 |
| New York | 17.0 | 8.0 |
| Lagos | 7.9 | 6.2 |
| Delhi | 14.2 | 9.4 |

Work of the three workers for one jump to Tokyo, seconds: fields 5.4 to 3.0, streets 4.2 to 2.7, landmarks 1.4 to .5, roads over roads 1.1 to .5, looking up main roads 1.0 to nearly none.

Ground complete after a jump, old and new in turns: New York 16.5 to 14.6 s (4 runs each), Tokyo 12.9 to 12.2 s (5 old and 3 new runs with the same pieces). When nothing is missing the workers already build what the next step of the zoom will need; the faster version comes to that earlier, and "complete" counts those pieces too. In three more runs for Tokyo it built 38 to 93 of them and took 12.2 to 14.2 s.

## The first jump to the ground (29 December 2026)

From space into a city the picture stood still for .3 to 2.4 s. The page did nothing meanwhile; the graphics driver did.

- **Programs used for the first time.** A driver finishes a program at its first use. Six had theirs in the first jump, among them the two largest (fields and soil, 61,000 characters). Now each is used once behind the loading screen: the small ones in `warm.js`, fields and soil in `lay.js`, one a picture. Nobody reads what they draw there.
- **In the state they are used in.** With other blending, depth or kind of triangles the driver begins anew, so `warm.js` now draws every program in its real state.
- **The loading screen waits** until those are used and 15 pictures have come evenly (`settled()`), 4 s at most.
- **Sharpness is held for 1.5 s after a jump** (`Sharpness.jumped`). It used to go down three or four steps at once there, and each step makes some 15 new pictures to draw into.

Space to Paris, 1920x1080, old and new in turns, 9 s after the jump:

| | longest wait, mean (worst) | all waits over .15 s, mean | start until ready, mean |
|---|---|---|---|
| driver has never seen the programs, old (3 runs) | 561 (598) ms | 1986 ms | 13.1 s |
| same, new (3) | 196 (295) ms | 224 ms | 15.1 s |
| everyday, old (5) | 582 (1938) ms | 891 ms | 12.4 s |
| everyday, new (6) | 255 (373) ms | 431 ms | 14.1 s |

The start takes 1.5 to 2 s longer for it. (The everyday runs of the new version were partly made with a limit of 8 s for the loading screen instead of 4.) The worst old run, 1938 ms, came while the computer had 0 MB of memory free; that is not mended here and can still happen with 8 GB and other programs open. **A new program, or an old one with a new state, belongs into the list in `warm.js`.**

## The whole app (29 December 2026)

Old (4de0614) and new in turns, 1920x1080, High, three rounds each, medians. Sharpness is free, so a gain shows as more pictures, more lines, or both. Flight, drive and street were measured one commit before the last (which changes only how sharp a place is while it fills).

| | old | new |
|---|---|---|
| jump space to Paris: pictures a second | 49 (821 lines) | 61 (648 lines) |
| the same: all waits over .1 s together; longest in each round | 660 ms; 229, 224, 429 | 198 ms; 88, 638, 198 |
| the same: everything there, finest ground too | 18.4 s | 15.8 s |
| flight over Paris at 350 m | 49 at 648 lines | 55 at 648 lines |
| the same: longest wait in each round | 256, 216, 70 ms | 186, 540, 185 ms |
| standing after the flight | 58 at 907 lines | 81 at 1080 lines |
| driving | 77 at 648 lines, longest wait 105 ms | 70 at 1080 lines, longest wait 39 ms |
| start, Paris / space | 12.2 / 8.7 s | 12.1 / 8.6 s |
| page memory after the jump, workers | 198, 1024 MB | 220, 1057 MB |

What was done:

- **Ground workers**: tests that cost much come last, rivers and roads keep what they worked out. 520 real pieces 67.0 -> 64.6 ms each.
- **The world map is opened once** and handed from worker to worker: farm map 340 -> 130 ms, land sheets 104 -> 32 ms.
- **Card**: haze in fewer steps close by (5.0 -> 2.9 ms), depth of all houses first (whole picture 12.1 -> 10.6 ms), standing shadows kept while only trees and cars move.
- **A start waits neither for the disk nor for one silent worker**: 2 of 13 starts used to hang for good, none of 34 since.
- **A change of sharpness** makes its 19 pictures ahead (`Stock` in `gl.js`): 36-66 -> 20-28 ms. The control waits until a step is done before it judges it. Full sharpness only once a place is filled.
- **The ground store** is made whole behind the loading screen where the card has its own memory (`ownMemory`): to make its large textures held the driver up four times for 80 to 140 ms, in the middle of the first jump. This takes 178 MB more on the card from the start, which every jump into a city took before too. Cards that share the main memory still grow, earlier and in portions.

What limits the rest:

- **60 a second in flight** is just missed. The driver keeps this card at 780 to 1000 of 1800 MHz and about 20 of 70 W while it is fully used. When it changes its clock, single pictures take 200 ms and more; the old version has the same waits. A page cannot change that; the setting "prefer maximum performance" for the browser in the driver can.
- **The first start** is the driver compiling 42 programs, 15 s of work, two at a time.
- **Memory** did not go down: nothing left gives 5 % without costing quality.

Not done, with the reason: planning towns or choosing things in C++ (at most a tenth of a jump, much risk); softer shadows on houses (8 %, seen); a split of the shader for things (no gain).

The tab froze once that morning when the page was left right after a first start. It could not be brought back: about 160 exits of old and new, also with a busy processor, none frozen, so the cause is not known. Neither growing nor writing a file freezes a tab when the page goes (a small page did nothing else, 60 exits). Mended on the way: workers went on opening files after the goodbye (`Ground.gone`). For tests: after the storage of a site was wiped the browser may hold its files locked, then nothing is kept until it is started anew.

**How the waits were found**: `Tracing.start` of the browser with the categories `gpu` and `toplevel`, and a `performance.mark` with `gl.flush()` after each command. Match both sides by `put_offset` and time; matched by order alone it names the wrong command.
