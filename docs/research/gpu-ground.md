# Ground built by the graphics card

Branch `speed-gpu-ground`, made from `speed` at cb2abf7, 2026-12-25. Switched on with `?gpu=1`; without it no line of this is loaded.

**In short**: the card builds nearly all pieces of level 5 to 13. The processor's share of such a piece falls from 54 ms to 4.6 ms (one thread, Node, mean of 177 pieces at 20 places). At the 20 places the largest height error is 0.12 m where 6 m are allowed, and 0.05 m on the two finest levels. Colours are within 3/255 except at 5 texels of one piece. **How fast it is on a real graphics card is not known yet**: the machine used here has none.

## The machine

`nproc` 4; `free -h` 15 GB; `df -h` 60 GB free; `nvidia-smi`: not found. So all of this ran on SwiftShader, a graphics card in software. It proves that the result is right, not that it is fast.

One step differs from the brief: it asks for headless Chromium. The session may not install or start a browser, so everything ran in Node on the npm package `gl` 10.0.0-rc.3, which contains ANGLE and SwiftShader, the same two layers that headless Chromium draws with. `tools/dev/headless-app.mjs` runs the whole app that way, workers included, and saves a picture. **It has not been opened in a real browser yet.**

Fingerprint of `tools/perf-cpu.mjs`: `f7e201392821fa15`, before and after, the same as on Windows.

## What runs where

Share of `Terrain.chunk()` by own time, from `node tools/perf-cpu.mjs profile`, levels 5 to 16 together:

| part | share | where now |
|---|---|---|
| the loop over all points: climate, colours, fields, normals, positions | 17 % + helpers 9 % | card |
| noise and stripes | 18 % | card, except the wobble of rivers and roads |
| landforms: `octaves`, `finish`, `node`, `forms`, `sharpen` | 18 % | card |
| reading the maps: `cubic`, `height`, `bilin`, relief, warmth | 6 % | card, from small windows the processor cuts out |
| rivers and roads as lines: `carve`, `seg`, `ways` | 7 % | processor: distance, width and height of the nearest line go over as a grid |
| settlements and town streets: `Ground.paint`, `Settlement.street` | 5 % | processor, as a grid |
| trees, houses, streets, level 14 and deeper | the rest | processor, untouched |

The processor keeps a whole piece, as today, when it lies near a pole, over a coral reef or a famous rock drawn from rings, or where a mapped tile meets one that is not mapped the same way (mostly large pieces at coasts and near 60 degrees). That was 10 of 360 pieces at the 20 places and 24 of 520 random ones.

## How

- **gpukit.js** (in the workers) cuts windows out of the maps and fills one table per piece. A 32-bit float is good to half a metre at the size of the Earth, so every position, map coordinate and noise lattice goes over as a whole number and a rest, counted from the middle of the piece.
- **shaders/gpuground.js** is the terrain function again: facts, numbers and weights of the landform nodes, the long waves, then every point, roads, mesh, textures. The hashes are whole numbers and equal bit for bit. The tables come from `earth.json`, so a changed number in the data needs no change here. **A changed formula in terrain.js, landform.js, noise.js, farm.js or settle.js does**: the test below then fails.
- **gpuground.js** puts up to 8 pieces side by side through the passes, copies the finished layers into `planet.pos` and `planet.t`, and reads the heights back through a pixel buffer behind a `fenceSync`, so nothing waits. The time budget is 8 ms a frame where the browser has a timer for the card, else it follows how many frames the card needs. It uses about 85 MB of memory on the card.
- Shaders compile in the background. Until they are ready, and if they fail, the workers build whole pieces as before.
- The hook: a few lines each in `planet.js` and `worker.js`. `terrain.js`, `landform.js` and `noise.js` are unchanged. With `?gpu=1` the planet may upload 32 pieces a frame instead of 4 to 10, still within its 6 ms.

## Errors measured

`node tools/check-gpu.mjs`: 20 places on all seven continents, levels 5 to 13, two neighbours each. Metres. The limit is the brief's: a hundredth of the vertex spacing, or 0.1 m.

| level | pieces | limit | largest height error | 99 % are under | largest step to the neighbour | largest colour error of 255 |
|---|---|---|---|---|---|---|
| 5 | 34 | 48.92 | 0.059 (Alps) | 0.035 | 0.051 | 1 |
| 6 | 37 | 24.46 | 0.030 (Alps) | 0.016 | 0.035 | 1 |
| 7 | 39 | 12.23 | 0.030 (Alps) | 0.009 | 0.024 | 1 |
| 8 | 40 | 6.11 | 0.123 (Norway) | 0.004 | 0.009 | 1 |
| 9 | 40 | 3.06 | 0.042 (Patagonia) | 0.003 | 0.194 (Amazon) | 129 (Namibia), else 1 |
| 10 | 40 | 1.53 | 0.111 (Norway) | 0.002 | 0.157 (Amazon) | 1 |
| 11 | 40 | 0.76 | 0.011 (Grand Canyon) | 0.001 | 0.002 | 1 |
| 12 | 40 | 0.38 | 0.054 (Patagonia) | 0.001 | 0.001 | 3 |
| 13 | 40 | 0.19 | 0.027 (Patagonia) | 0.002 | 0.015 | 1 |

- **Outside the limit: 1 piece of 350**, Namibia level 9 (0/9/344/110): 5 texels of the hollow-and-ridge channel, up to 129 of 255. It is one spot in the dunes where the formula itself jumps. The processor's own result changes there by as much when the point is moved by a centimetre.
- The two steps in the Amazon are in the processor's ground too (0.195 and 0.157 m).
- **520 random pieces** of land and shore (`check-gpu.mjs random`), 496 of them built by the card: every height within the limit. Two pieces had colours over 3: 6 texels exactly on the zero meridian (0/5/15/19), where both farm systems are right, and 1 texel of sand at a water's edge near 31.1 N 36.6 E.
- The pictures of the maps are WebP, which Node cannot read. The numbers above use a made-up colour with as much detail. In the whole app with the real pictures, `check()` found at most 2 of 255 in 12 pieces around Tokyo.
- Whole pictures with and without `?gpu=1`, 640 x 360, clouds off: mean difference 0.005 to 0.007 of 255 in the Alps, Sahara and Tokyo, 0.19 at a Norwegian fjord.

All 126 tests pass. `js-yaml` was not installed here, so the farm and feature tests ran with a stand-in for it that reads the same files.

## Time per piece

| | processor alone | with the card: the processor's share |
|---|---|---|
| level 5 / 6 / 7 | 22 / 108 / 54 ms | 1.3 / 0.5 / 4.6 ms |
| level 8 / 9 / 10 | 35 / 44 / 48 ms | 3.8 / 4.8 / 4.4 ms |
| level 11 / 12 / 13 | 54 / 61 / 59 ms | 6.0 / 7.9 / 8.0 ms |
| **mean** | **54 ms** | **4.6 ms** |

`node tools/perf-kit.mjs`, one thread. The card's own time per piece is unknown until it is measured on the owner's computer. (SwiftShader needs about 115 ms a piece, which says nothing about a real card.)

## To time it on the owner's computer

```
git fetch
git checkout speed-gpu-ground
node tools/perf-app.mjs load high
node tools/perf-app.mjs load high gpu=1
```

Both print the seconds until a new place is sharp. The second also prints a line `CARD`: `card_ms` is the card's time per piece, `kit_ms` the worker's, `compile_ms` how long the shaders took, `height_m`, `colour` and `over3` the errors on that very card (40 pieces built again by the processor). The same by hand: `npm start`, open `http://localhost:8080/?gpu=1`, go somewhere, and type `await earth.planet.gpu.check()` in the console.

What to look at first: `compile_ms`. On Windows the browser translates the shaders for Direct3D, and the largest one may take many seconds the first time.

## What is left

1. Timing on a real card, and a look in a real browser.
2. Rivers, roads and settlements drawn by the card as well. They are most of the 4.6 ms.
3. Level 14 and deeper: their ground could come from the same shaders, but trees and houses need the textures on the processor.
4. Reefs and famous rocks on the card.
5. Pieces from the card are not kept on the device. Going back to a place builds them again.

Wish for `terrain.js`: `land.onReef` keeps its last value when a piece has no volcano, summit or reef near it, and is undefined before the first one. Ground under water then gets no sand, or sand it should not have, depending on what the worker built before.
