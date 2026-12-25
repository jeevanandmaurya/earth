# Brief for Claude Duet: build the ground on the graphics card

Paste this whole file.

**Repository** `jeevanandmaurya/earth`, branch `speed`. Make your own branch `speed-gpu-ground` from it. Read `docs/SPEED.md` (numbers, rules) and `docs/ARCHITECTURE.md` first. Do not push to `main` or `next`.

**First** run `nproc; free -h; df -h; nvidia-smi` and write the result in your report. Without a graphics card, use headless Chromium with SwiftShader: it proves the result is right, not that it is fast. The owner's computer then does the timing.

**The app** is a real-scale procedural Earth: plain WebGL2, ES modules, no framework, no build step, offline only. The ground is made of pieces ("chunks") of a cube sphere. `Terrain.chunk(f, l, x, y, tile, ...)` in `web/src/terrain.js` makes one: 65x65 positions, textures of 129x129, 257x257 and 129x129, plus the lists of trees, houses and streets on levels 14 and up. It runs in six workers and takes about 70 ms alone and over 200 ms in the busy app. A new place needs 440 to 770 pieces, so it takes 14 s.

**Your job**: let the graphics card make the parts that are the same formula for every point.

1. Write down which parts of `chunk()` are per point and pure (height from the maps, `noise.js`, the landforms in `landform.js`, normals, colours) and which must stay on the processor (rivers and roads as lines, houses, plants, all that needs lists). Measure each part's share with `node tools/perf-cpu.mjs profile`.
2. Build `web/src/gpuground.js` for WebGL2: fragment shaders that render straight into the layers of the existing texture arrays (`planet.pos`, `planet.t[0..2]`), many pieces per frame, with a time budget. The maps go to the card as textures. 32-bit floats are not enough for Earth-sized positions: compute relative to the piece's centre, and pass the hashed lattice cells as integers.
3. The page still needs heights on the processor (camera, trees, houses). Either keep a coarse processor height, or read back without stalling (`fenceSync` and a pixel buffer).
4. Start with level 5 to 13 pieces (no trees or houses): they are most of the pieces, and that alone is worth it.
5. Prove it: a test page or script that compares graphics-card and processor pieces at 20 places on all continents: height difference under 0.1 m near and under a hundredth of the piece's vertex spacing further off, no steps between neighbours, colours within 3/255.
6. Keep it behind `?gpu=1` until the owner has timed it. Do not change `terrain.js`, `landform.js`, `noise.js`, `planet.js` or `worker.js` more than a hook of a few lines: others are working in them.

**Done means**: branch pushed, tests green, a short report in `docs/research/gpu-ground.md` with what runs on the card, the errors measured, the time per piece, and what is left.
