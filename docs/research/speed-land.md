# The land, built faster

Branch `speed-land`, against `speed` at `cb2abf7`. Measured on a cloud machine with 4 cores (Xeon 2.1 GHz, Node 22). The fingerprint is still `f7e201392821fa15`.

| ms a piece | before | after |
|---|---|---|
| `perf-cpu.mjs`, all pieces | 81.6 | 32.6 (2.5 times) |
| without houses, plants, streets and settlement paint | 67.5 | about 22 (3.1 times) |
| six threads on four cores, together | 42.2 | 12.8 to 14.8 (3 times) |
| garbage a piece | 79 MB | about 10 MB |

The aim of 4 times is **not** reached.

| level | 5 | 8 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|
| before | 27.0 | 51.2 | 60.9 | 70.1 | 79.5 | 82.7 | 123.3 | 104.2 | 91.9 |
| after | 10.1 | 18.2 | 22.5 | 24.4 | 28.3 | 27.7 | 58.7 | 42.8 | 34.3 |

| place | nigeria | burgundy | java | iowa | alps | amazon | china | tokyo | tianshan | sahara |
|---|---|---|---|---|---|---|---|---|---|---|
| before | 89.4 | 63.6 | 149.4 | 73.5 | 69.9 | 72.8 | 58.9 | 98.9 | 72.4 | 65.2 |
| after | 44.4 | 23.1 | 57.3 | 29.5 | 26.3 | 24.4 | 23.4 | 50.4 | 25.1 | 21.7 |

What gave how much is in the commits: rows in place of points 81.6 -> 44.0, `chunk()` in passes 37.8, kernels without boxed numbers 36.4, maps read once a row 35.7, the rest 33.6 and below.

## How the code works now
- Points are done in rows of 131 over arrays that are used again (`RS`, `RM`, `RU`, `O` ... in `landform.js`). Inside one lattice cell the noise is a polynomial; its numbers are kept (`cell()` in `noise.js`).
- `Tile.height()` keeps the samples around a cell: `look` must be a **new function** whenever other tiles were loaded. The worker does that for every piece.
- `noise()` works out its slope `N` only when it is read.

## The WebAssembly kernels
Versions taking turns, one thread, ms a piece: JavaScript 34.4, `grid` 35.4, `normals` 33.9, `twice` 34.6, all in double precision 35.1, **single precision 30.9**. Their old lead (43.8 against 60.4) was over the point-by-point JavaScript. So:
- Double precision gains nothing now. `heights`, `values`, `noises`, `normals` and `twice` are not used.
- `terrain.js` uses `octaves` and `grid` when `terrain.fast` is set. Nothing sets it yet.
- Single precision moves a vertex by 1.7 mm at most in the 100 pieces (99.9 % below 0.3 mm) and 0.04 % of the bytes of `t0` by 1. `speed-land-worker.patch` switches it on (`worker.js`, `build-tree.mjs`). It has **not** been run in a browser. The fingerprint would change. It takes the place of `speed-wasm.patch`, which no longer fits.
- `tests/fast.test.mjs` now compares with the rows, to 1e-8 instead of bit by bit, because the rows add up in another order.

## Six workers
- Garbage was the part we could change: collecting it took 21 ms a piece with six threads, now 4.
- The rest is the machine. With four cores busy, plain sums take 1.2 times as long and reading memory 1.7 times. Six threads on four cores also wait for each other.
- The first pass is about 1.7 times as slow as the later ones: about 10 ms a piece for compiling, 12 ms for unpacking maps. Every worker does both for itself.

## Left, in other files
- `settle.js`: `warp()` takes most of the noise at levels 14 to 16 (5 ms a piece); the same points are asked for again and again.
- `towns.js` `paint()`: 2 to 4 ms at levels 10 to 16. `house.js`: 18 ms at level 14, most of what is left there.
- Neighbours do not meet at 32 of 12,740 edge points, nearly all at Java, where a map tile ends. It was so before (same points in `cb2abf7`).
