# Low-level work: where memory and time go, and what is worth doing

Branch `claude/low-level-75fe94`, made from `light` at 8c35741, 29 December 2026. Laptop: Ryzen 5 5600H, 7.5 GB, RTX 3050, Windows 11, Edge, quality High, 1920 x 1080. Measured with `node tools/perf-mem.mjs`.

## Where the memory is

After Paris, Tokyo and New York:

| | MB |
|---|---|
| one ground worker: in use, after clearing away | 100 numbers and objects + 200 arrays |
| the same worker as it runs, with what waits to be cleared away | 210 to 280 + 280 to 310 |
| **four workers together** | **about 2200** |
| the page itself | 110 + 390 (300 after clearing away) |
| textures | 950 to 1170 |

What the graphics process reports (2.4 to 3.5 GB) is not what it takes. With everything deleted, one kind after another, in the running app:

| | reported MB | really in memory MB | free memory of the computer MB |
|---|---|---|---|
| Paris, running | 2472 | 606 | 796 |
| workers ended | 2402 | 289 | 1390 |
| textures deleted | 1808 | 279 | 2020 |
| buffers deleted | 1555 | 270 | 2035 |
| all 43 programs deleted | 1543 | 266 | 2035 |

1.5 GB are only reserved by the driver. **Workers and textures are what counts**, about 600 MB each in one city; buffers and programs are nothing.

In use in one worker (heap snapshot, Paris and Tokyo): the maps of the world 57 MB, map of countries 6.5, plans of town squares sent by other workers 15, colours of land for tiles that may come 11, opened map tiles about 20, roads as 140 000 tiny arrays about 30, streets and houses of towns about 25, one work table of the landforms 7.5, world.bin 9.

Ground pieces a place really needs (on the screen + soon), of the 832 there is always room for: Tokyo 243 + 115, Amazon 250 + 77, Alps 538 + 236. Tree pictures in use, of 24: Tokyo 5, Alps 6, Amazon 21.

## The list, checked against the code

| technique | state found | verdict |
|---|---|---|
| 1 ground on the graphics card | there, off: 88 s to prepare | no memory gain; WebGPU would be a second way beside WebGL2. Not now |
| 2 smaller vertices | done where it counts: houses are records of 16 bytes, far things 16 bytes, plants 36, street shapes 28 bytes a corner. All buffers together are 20 to 90 MB, and deleting them freed 15 MB of real memory | not worth it |
| 3 flat arrays in town planning | objects and tiny arrays, about 55 MB in a worker with the roads | worth it for the roads; the town files wait for `cloud/streets-in-app` |
| 4 reused memory | mostly done: a piece makes 0.9 MB of arrays, nearly half of it the result itself; clearing away takes 4 % of the time | little left |
| 5 grid instead of testing all | plots against roads: 5 % of the time in all | small; same files as `cloud/streets-in-app` |
| 6 WebAssembly | **not used by the app**, and out of date: landform.js works on rows since, `bench.mjs` no longer runs. What the kernels could take over is about a quarter of a piece, of which they save half | at most 12 %. Not now |

## Ranked plan

| | what | expected |
|---|---|---|
| A | maps of the world in the workers: equal blocks of 8 x 8 cells are stored once (`sheet.js`). Nothing is lost | 57 + 6.5 -> about 20 MB, four times: 180 MB |
| B | room for ground pieces grows when a place needs it, instead of 832 always | cities 200 MB of textures, and what the page keeps for old pieces |
| C | seven full-screen pictures of the ground -> five: two of them can live in last frame's pictures, which nobody reads any more at that point | 66 MB |
| D | tree pictures: room for 8 kinds, more when needed | cities 50 MB |
| E | roads as few large arrays instead of 140 000 tiny ones | 20 MB, four times |

## Result

A to E are built; the table is in `SPEED.md` ("Less memory"). Besides: workers let go of places left behind, the page keeps neither the pictures of the ground materials nor collision grids nobody asked for, and roads and plots are ruled out by their boxes first.

Tried and dropped: all pieces of ground in one large flat picture instead of layers. Alone it was fast, in the running app it held the picture up for as long as 4.8 s.

A trap: a `Sheet` is not a list. `map[i]` gives undefined without a word. `local.js` still read the climate so, and the haze over land was gone; `tests/sky.test.mjs` found it. Use `get(i)` or `cell(x, y)`.

Open: the long waits after a jump, there before this work too; giving room back after mountains; the towns' plans as flat arrays once `cloud/streets-in-app` is in; `kernels.wasm` (103 KB), which the app does not use.
