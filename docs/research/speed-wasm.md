# WebAssembly SIMD for noise, landforms and heights

Branch `speed-wasm`, measured 2026-12-25 on a cloud machine (Xeon 2.3 GHz, **4 cores**, Node 22, Chromium), against `speed` at `cb2abf7`.
The kernels are in `web/src/fast/`. **The app uses the landform kernel since 29 December 2026** (`worker.js`, single precision; SPEED.md, "C++ for the ground"). `bench.mjs`, named below, is gone: `FAST=0|1|2 node tools/perf-cpu.mjs` compares.

## Result

| whole pieces, hook applied | JavaScript | double | single |
|---|---|---|---|
| `perf-cpu.mjs`, mean of all its pieces | 60.4 ms | 43.8 ms | 39.4 ms |
| fingerprint | `f7e201392821fa15` | **the same** | `6ed4d207e6f655df` |
| levels 5 to 13, versions taking turns, one thread | 41.5 | 28.8 | 25.8 |
| levels 14 to 16, versions taking turns, one thread | 64.5 | 44.0 | 40.4 |
| levels 8, 11, 13, six threads at once on 4 cores (each waits for a core part of the time) | 108.6 | 69.3 | 65.1 |
| Chromium, levels 8, 11, 13, warm | 40.9 | 27.0 | 24.2 |
| Chromium, the first 18 pieces after loading, two runs | 2.0, 2.2 s | 1.5, 1.3 s | 1.5, 1.3 s |

- **Double precision gives the same bits**: same fingerprint, same bytes in Chromium, and all 129 tests also pass in a copy where every `Terrain` uses the kernels.
- About 30 % less time a piece, not the 7 times of the aim. With the kernels in, they take a third of a piece; the rest is JavaScript that they do not touch (see "What is left").
- `kernels.wasm` is 103 KB (32 KB zipped). Opening it takes 3 to 5 ms.

## Each kernel against the JavaScript it replaces

`node web/src/fast/bench.mjs [threads]`, on what 24 real pieces ask for. ms a piece, one thread (six threads in brackets).

| kernel | JavaScript | double | single | verdict |
|---|---|---|---|---|
| between nodes + octaves + finish + coast (`grid`) | 18.5 (20.9) | 8.2 (9.2) x2.3 | 5.0 (5.5) x3.7 | the big one |
| heights of the grid (`heights`) | 2.7 (2.7) | 0.8 (0.8) x3.3 | - | keep |
| heights around the nodes (`heights`) | 2.0 (2.0) | 0.7 (0.7) x3.0 | - | keep |
| `noise()` over a grid (`noises`) | 0.96 (1.22) | 0.34 (0.40) x2.8 | 0.23 (0.27) x4.3 | keep; river wobble asks for four |
| `value()` over a grid (`values`) | 0.67 (0.88) | 0.33 (0.40) x2.0 | 0.21 (0.26) x3.2 | keep; asked for three times |
| normals and slope (`normals`) | 1.02 (1.04) | 0.42 (0.42) x2.4 | - | keep, small |
| texture at twice the grid (`twice`) | 0.61 (0.78) | 0.04 (0.04) x17 | - | keep |
| octaves at the nodes (`octaves`) | 0.62 (0.51) | 0.35 (0.27) x1.8 | 0.23 (0.19) x2.7 | small, but comes with `grid` |

Why not more: a SIMD register holds 2 doubles, so double precision cannot do much better than 2 times; single holds 4.

**Tried and dropped, or not built**
- Sharing the hash products between the corners in `stripes` and `feature`: no gain (31.1 against 31.4 ms), taken out.
- Directions (`faceDir`, `asin`, `atan2`): 0.6 ms in all. `Math.tan` depends only on the row or the column, so JavaScript can save most of `faceDir` by itself.
- Mesh positions: 0.15 ms.
- `t0.w`, `t1s`, `t2`: they need the per-point lists (`tiles[i]`, `veg`) of the main loop first.

## Found on the way: pieces on the edge of a map tile

**A piece that touches the edge of a map tile spends 9 to 29 ms on heights alone**, instead of 2. `Tile.half()` asks `block()` for each of 16 samples a point, and two blocks taking turns move each other about in the `FINE` map every time. This is a good part of why "java" (7.5 S is exactly such an edge) is twice as slow as the rest. The `heights` kernel reads every sample once: 28.9 -> 1.5 ms, same bits. If the kernels are not taken, `raster.js` deserves the same cure in JavaScript.

## Single precision

Places stay double until the lattice cell is taken off; only the rest is single. Compared over 16 places on all kinds of ground, levels 8, 11, 13, 15:

- largest shift of a vertex **3.2 mm**; half of them below 0.002 mm
- texture bytes: fewer than 0.1 % change, never by more than 1 of 255
- a test with made-up extreme ground: 99.9 % below 1 mm, largest 7 mm. Where a step of rock or a fork of a gully falls the other way a single point can move further: 0.75 m was seen with absurd amplitudes (up to 90 times the relief), never on real ground.

**Neighbours still match exactly** in both: a point's result does not depend on the piece, the lane or its partner (tested with pieces moved by 1, 2, 4 and 128 samples at levels 6, 7 and 12). All pieces on a computer must use the same kind, so choose once at the start.

Advice: take double first, because the fingerprint proves it. Single saves about 3 ms more and then needs `6ed4d207e6f655df` as the new fingerprint.

## The hook

`git apply docs/research/speed-wasm.patch` (only `terrain.js`; made against `cb2abf7`; `landform.js` and `noise.js` stay as they are). What it does, for whoever has to fit it to a changed `terrain.js`:

1. `chunk()`: `const fast = this.fast && !live ? this.fast : null`. `P` is `fast.P`. The first loop only notes `lat, lon, who` (which tile); then `fast.heights(...)` fills `BS`, then `sharpen()` runs if something is near.
2. `forms()`: `O` and `S` are the kernels' own arrays. For each row of nodes the nine places that `place()` and `slopes()` read are asked for in one call. `octaves()` at the nodes runs once, after the loop.
3. Before the main loop a short loop fills `fast.base, level (NaN for none), fine, damp, own`; `fast.grid(cell, split, step, ns, all)` does `seek`, `at`, `octaves`, `finish` for all points; the main loop reads `fast.out('h')`, `'sand'`, `'paint'`, `'tr'` and so on instead of `q`.
4. `values()` gives `pn` and the noise of `sand()`, `noises()` the wobble in `carve()`.
5. `fast.normals(cell)` gives three bytes of `t0` and the slope; `fast.twice()` makes `t1`.

`out()` is valid until the next call. Pieces with streamed heights or pictures (`live`), and `point()`, stay in JavaScript: a query and a piece agree because the bits are the same (with single, to millimetres).

Outside `terrain.js`:
- `worker.js`, at `init`: `const k = await fetch(new URL('./fast/kernels.wasm', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); terrain.fast = k && open(k); terrain.fast?.forms(terrain.land);` with `open` from `./fast/fast.js`. Without SIMD `open()` gives `null` and everything runs as today.
- `tools/build-tree.mjs`: add `src/fast/fast.js` and `src/fast/kernels.wasm` to the list for `version.json`; hash the `.wasm` as bytes, not as text. Kept pieces depend on that id.
- Memory: 32 MB reserved for each worker; 13 of them are touched only by levels 6 and 7, where every sample is a node.
- **If a formula in `landform.js` or `noise.js` changes, the kernels must change too.** `tests/fast.test.mjs` compares every landform and fails on the first bit.

## Building the kernels

```
apt-get install clang lld      # version 18 was used; no other library
sh pipeline/fast/build.sh       # -> web/src/fast/kernels.wasm, the same bytes every time
```

`lanes.h` lanes, `noise.h` noise.js, `land.cpp` octaves and stripes, `finish.h` finish, dunes, coast and the grid loop, `grid.h` normals, texture, heights. One source for both precisions. `exp` and `hypot` are written as V8 has them; rare `sin`, `cos`, `atan2`, `pow` call JavaScript. Another browser may round `Math.exp` differently in the last bit; that matters only if JavaScript and kernels were mixed on one computer. Only V8 was tried, not Firefox or Safari.

The tests were tested: 23 wrong constants were put into the kernels one at a time, and all 23 were caught (3 only after the test had been widened).

## The same kernels on the graphics card (judgement, nothing built or timed)

- **Size of the work**: roughly 10,000 to 15,000 operations a point, 17,161 points: about 0.2 thousand million a piece. That should be well under 1 ms on an RTX 3050 and a few ms on a weak built-in chip. It is the way to the aim of 1 ms; WebAssembly is not.
- **No doubles**, in WebGL2 or WebGPU. The single kernels show that this is enough *if* the lattice cell is taken off in double first. On the card: for each of the 14 rungs and each of the about 40 wavelengths in `finish`, JavaScript passes the cell (integer) and the rest at the middle of the piece; the shader adds the small way from the middle. The hash needs 32-bit integer multiplication, which both have.
- **Edges** would then no longer match bit for bit, since each piece counts from its own middle. The error should be of the order of millimetres. The shared edge can be forced equal or hidden.
- **WebGL2**: the nodes (26 numbers and the weights) as a float texture read with `texelFetch`, results into three or four 32-bit float targets (`EXT_color_buffer_float`, not on every phone). One shader with all forms is long and slow to compile, so better one per group of forms.
- **WebGPU**: the same sums as a compute shader, buffers in place of targets, simpler reading back, but a second way next to WebGL2 and missing in some browsers.
- **Both** need heights back on the processor for camera, houses and plants. The kernels fit there: they give the same ground to millimetres, and are the fallback and the reference to test against.

## What is left

In a hooked piece of levels 8 to 13 (double), share of the time: `terrain.js` 31 %, kernels 34 %, `landform.js` 8 % (`node`, `sharpen`), `farm.js` 8 %, `raster.js` 5 %, collecting garbage 4 %, `math.js` 3 %, `noise.js` 2 %.

- The main loop of `chunk()` is the largest piece: 16 %, plus 4 % for its climate `mix`. It makes several small arrays for every point.
- `seg` in `carve()`: 8 %. Plain arithmetic over a box of the grid, so a good next kernel, once the build-land part has settled its shape.
- `node()`: 5 %, and `value()` in it could be asked for by the row.
- To do for whoever joins the parts: apply the hook, `worker.js`, `version.json`, then time it in the app on the owner's computer. **Not measured here**: the real app, a Ryzen, and six workers on six real cores.
