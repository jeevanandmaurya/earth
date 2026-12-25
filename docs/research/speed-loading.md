# Loading speed: what to do, in order

2026-12-25. From reading the code and web sources. **Nothing was run or measured**: every "expected" is an estimate from SPEED.md's numbers unless a source is linked. "Unconfirmed" means no source was found or checked.

**100x is not supported by anything found.** 600 pieces x 70 ms / 6 workers is 7 s even with perfect scaling. Realistic: back to a seen place 10-30x, new place 3-10x (only with the GPU).

## Ranked by gain per effort

### 1. Unchain loading from frames
- **Found:** `planet.update()` uploads at most 10 pieces a frame within 6 ms, and sends requests only once a frame. 600 pieces / 10 x 65 ms = **3.9 s at least**, though nothing is built. `deep < 3` also walks the tree a few levels per round trip.
- **Do:** while the view is missing pieces, upload by a time budget alone (e.g. 25-30 ms; the picture is unsharp anyway), no count; dispatch the next job when a result arrives; drop shadows or resolution meanwhile so frames come faster.
- **Expected:** kept place 8.4 s → 2-4 s; new place somewhat less. **Effort** hours. **Risk** stutter if applied while flying: only after a jump or in the movie's covered cut. Time one `texSubImage3D` set first (unconfirmed cost).

### 2. Hold more places on the card
- **Found:** a place is 440-770 pieces, the High pool 832, so the last place is evicted. A piece is about 460 KB; 832 are about 380 MB.
- **Do:** pool 1600-2048 where the card allows (the layer limit caps it), or keep evicted pieces in a RAM LRU.
- **Expected:** back to the previous place about **0 s** (beats the 0.3 s aim); no help after many places. **Effort** hours. **Risk** 0.95 GB video memory at 2048; `gl.getError` after allocation and fall back.

### 3. Stop allocating inside `Terrain.chunk`
- **Found:** per sample (17,161 a piece) it makes an array `n=[...]`, a closure `mix`, and a `tiles[i]=[...]`; per piece several MB of new typed arrays, times six workers sharing memory bandwidth.
- **Do:** module-level scratch typed arrays, flat arrays for `tiles`, hoisted functions, stable object shapes ([elements kinds](https://v8.dev/blog/elements-kinds)). Transferred outputs must stay fresh, or be transferred back after upload.
- **Expected:** 10-30 % in the app (unconfirmed; profile GC share with `--cpu-prof` first). Fingerprint keeps. **Effort** 1 day. **Risk** stale scratch values: clear what the code assumes zero.

### 4. Measure worker count 3/4/5/6
- **Found:** 6 cores, 12 threads; six workers, the page and the GPU process compete. Three times slower per piece suggests sharing of cores, clock and memory bandwidth, not proven. Each worker also warms its own JIT and holds its own maps and 24 tiles.
- **Do:** a `?workers=` switch in `perf-app`. **Expected** 0-20 % (unconfirmed). **Effort** 1 hour. **Risk** none. Thermal limits: watch a long run; unconfirmed.

### 5. Short worker queues, cancel stale work
- **Found:** up to 7 jobs sit in each worker, first in first out: up to 42 stale builds (over 1 s of work) after a jump. Coarse-first sorting and `ahead` prefetch exist already.
- **Do:** 2 jobs per worker (works with item 1), a cancel message, predict `ahead` from camera motion, skip every other level on a jump.
- **Expected:** first sharp view sooner after jumps; up to ~20 % fewer pieces by skipping levels (estimate). **Effort** 1 day. **Risk** holes if parents are skipped: keep a drawable ancestor.

### 6. Start again: do not repaint textures every time
- **Found:** `load()` paints materials (512 px per layer), noise, waves, clouds and stars on the main thread on each start.
- **Do:** profile; then keep the bytes in Cache Storage keyed by build, or paint in workers in parallel.
- **Expected:** start again 5.1 s → perhaps 2-3 s (unmeasured); first start too if parallel. **Effort** 1 day. **Risk** low.

### 7. First picture before everything is ready
- **Do:** draw the globe once base maps and core shaders are ready; then plants, night lights, stars, street shaders. Enable [KHR_parallel_shader_compile](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/) and poll; [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) says link-status queries otherwise block. `load()` calls `done()` on all programs at once.
- **Expected:** first picture 1-2 s earlier (unconfirmed). **Effort** 1-2 days. **Risk** drawing with an unfinished program blocks. ANGLE/D3D11 may still compile at first draw ([list reports](https://www.khronos.org/webgl/public-mailing-list/public_webgl/1904/msg00029.php)): draw each once while the loader shows.

### 8. GPU builds level 5-13 pieces (largest gain, most work)
- **Do:** fragment shaders into the array layers (`SPEED-DUET.md`). WebGL2 has 32-bit integers, so the `imul` lattice hash ports exactly; floats are 32-bit, so work relative to the piece centre. Read heights back with `fenceSync` and a pixel buffer ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)). Better GPU hashes exist ([Jarzynski and Olano](https://jcgt.org/published/0009/03/02/), page not readable here) but would change the world.
- **Expected:** new place 14 s → 2-5 s; SPEED.md's "under 1 ms a piece" is **unconfirmed**: no published per-tile figure found. Levels 14+ and rivers/roads stay on the processor.
- **WebGPU compute:** a second renderer or cross-API copies; no published terrain figure found. Not now.
- **Effort** weeks. **Risk** high: seams, driver differences, D3D11 compile time of big shaders, GPU already busy drawing.

### 9. WebAssembly SIMD kernels
- **Found:** noise 13 % + `landform.octaves` 8 % = 21 %. Making those 3x faster saves 14 % (**1.16x**). Only porting most of `chunk()` pays.
- Figures elsewhere: SIMD over scalar Wasm 1.7-4.5x in [TensorFlow.js](https://blog.tensorflow.org/2020/09/supercharging-tensorflowjs-webassembly.html); over JS 1.5-3x on [image filters](https://dev.to/sendotltd/how-much-faster-is-rustwasm-than-js-for-image-filters-i-ran-both-side-by-side-and-measured-3k8m). No noise benchmark found.
- **How:** commit `.wasm`, source and command (clang `-msimd128`, AssemblyScript); JS fallback. Call it per row or grid, never per point; vectorise 4 points (Float32x4) or 2 (Float64x2). Gradient lookups are gathers, which SIMD does poorly.
- **Relaxed SIMD:** results may differ by machine, breaking determinism; [support](https://caniuse.com/wf-wasm-simd-relaxed) is newer. Avoid. **Effort** 1 week (kernels) to many (whole chunk).

### 10. Smaller JS numeric wins
Integer lattice via `Math.imul` is already good. Reuse `value()` where slopes are unused; inline `g()` only if the profile says; Float64 scratch; row-major loops; avoid `Math.pow`/`hypot` in hot loops (changes fingerprint). **Expected** 10-20 % (unconfirmed). **Effort** 1-2 days.

## Low value now
- **SharedArrayBuffer:** pieces are already transferred without copying; it would only share maps between workers. On GitHub Pages it needs [coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker): a service worker adding COOP/COEP, one reload on first visit, own-origin file, HTTPS. [`credentialless`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy) is not needed offline; use `require-corp`. Do only if Wasm threads come.
- **OPFS reads:** sync handles are already used. A place is ~280 MB; one read per piece instead of one per array is cheap to do. [RxDB, Chrome 128](https://rxdb.info/articles/localstorage-indexeddb-cookies-opfs-sqlite-wasm.html): 100 one-file documents read in 26 ms (not our layout). Measure `Ground.get` before more; prefetching belongs in item 5.
- **Compressing kept pieces:** 16-bit heights and half floats shrink files and uploads, but keep exact floats for `surface()` or accept centimetre error. [lz4-wasm](https://www.npmjs.com/package/lz4-wasm) claims ~1.4 GB/s decompression in Chrome, so it pays only if the disk is slower. Disk reach, not speed.
- **BC1/BC7 at run time:** 4-8x less texture memory and upload; [spark.js](https://github.com/Ludicon/spark.js) has a WebGL path, its author calls it convoluted. Loses quality (rule 3). Later, to enlarge the pool.
- **Pixel-buffer uploads:** may move the copy off the draw call; gain on ANGLE/D3D11 unconfirmed. `bufferData` + `texSubImage3D` from a buffer is a half-day experiment.
- **Code cache:** Chrome caches module scripts from the second load and fills on a later one; a changed URL or a 200 reply drops it ([V8](https://v8.dev/blog/code-caching-for-devs)). Our code is small: tens of ms (estimate). Same for `modulepreload` and a service-worker cache; maps are already in Cache Storage. Worker behaviour: unconfirmed.
- **Streaming decompression:** native `DecompressionStream` is fine; start fetches in parallel (already mostly so).
