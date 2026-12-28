# Engine

Plain WebGL2 and ES modules. No framework, no build step, no tile server of its own.

```
data/*.yaml --tools/build-tree.mjs--> earth.bin ---+
open geodata --pipeline/--> base.bin, packs/*.bin -+--> worker.js x2-4 --chunks--> planet.js --> engine.js --> screen
```

- **math.js**: WGS84, cube sphere, hashing. Double precision; only camera-relative floats reach the GPU.
- **terrain.js**: the terrain function. Pure: `(position, tree, map, epoch) -> height, colour, plants`. Same code in workers, `earth.query()` and tests.
- **planet.js**: 6 quadtrees, 65x65 vertices and three 129x129 textures per chunk, a fixed GPU pool, one instanced draw call for all terrain. Finest vertex spacing is 1.2 m at high quality. If the pool fills, detail relaxes instead of thrashing.
- **gpuground.js, gpukit.js**: the same terrain function on the graphics card for levels 5 to 13, only with `?gpu=1`. See research/gpu-ground.md; a changed formula must be changed there too.
- **objects.js, things.js, things/\*.js**: every single thing on Earth (house, tower, tree, car, animal, pylon ...) from one tree of kinds, `data/objects/*.yaml`. See OBJECTS.md.
- **thin.js, far.js**: things too far away for their own shape, 16 bytes each, to the horizon, in one draw call.
- **budget.js**: what every class of things may cost, by quality.
- **shaders.js**: logarithmic depth (centimetres to space in one pass), three nested shadow maps, Rayleigh, Mie and ozone scattering, half-resolution volumetric clouds.
- **land.js, landcolor.js, cover.js**: the colour of land from facts: plant cover x colour of each surface (from soil, rock, climate, greenness), then snow. One tile at 1/60 degree for the chunk workers, and rows of the whole globe, from which `pipeline/colour/globe` makes the four small season pictures seen from space (`globe_N.webp`, 0.7 MB). No satellite picture is stored.
- **plants.js**: grows meshes, bakes 8-sided pictures for distance, instanced drawing.
- **places.js, towns.js**: the 5.17 million settlements of `places.bin`. One worker (places.js) reads the file for the page and all chunk workers. `towns.js` gives each settlement its true position and a size that follows the built-up share seen by satellites (GHSL), so the ground drawn as town matches the ground measured. If the file cannot be read, the coarse town map of the packs colours the ground, without streets and houses, and such chunks are not kept on disk. The farm plan invents lone farms only, no villages.
- **patterns.js, townplan.js, city.js**: the streets and houses of towns. `patterns.bin` (2.1 MB) says for each square of 1.2 km which kind of streets and houses it has; `townplan.js` grows them and joins them to the real main roads; `city.js` remembers squares already grown and hands them to the ground painter (`terrain.js`, `gpukit.js`), the street builder and the house builder. How it was measured: `town_patterns/README.md`.
- **net.js, realstreets.js**: the real streets, only fetched where the extra "Real streets" is on. `realstreets.js` unpacks a cell of 0.47° in the worker, a quarter at a time; `net.js` keeps at most 48 MB of them and gives `city.js` its streets in the form of `townplan.js`, and the ground from level 13 on its main roads in the form of `roads.js`. A cell that is late, missing or damaged: invented streets for now, nothing kept, built anew when it comes. Decisions and numbers: `docs/cloud/streets-in-app.md`.
- **settle.js**: street width, greenery and roofs of a country's towns, and how near the middle of a city a point is.
- **controls.js**: mouse, touch and keyboard. Runs once per frame on `earth.on('move')`, before the picture is drawn; the ground point that was grabbed is kept under the cursor.
- **movie.js**: the tour. The camera keeps circling a place until the next one, and the path the camera takes through it, has loaded (`planet.stats.due`: chunks each view in `earth.ahead` still lacks). A still picture covers only the cut itself, or the loading if the graphics card has no room for two places. `view.base` fixes the height the camera turns about, so that it does not bob over ridges. `earth.ahead` lists views that will be needed soon; `planet.update()` loads those after the present view and only into free room.
- **ground.js**: finished chunks, kept in private files on the device (up to 10 GB, 2 GB on Low, and at most nine tenths of what the browser grants; when the disk is full the older half is given back; one pair of files per worker, named after the app version). `planet.home()` sends a chunk to the worker that has it, else to its neighbours' worker unless that one is busier.
- **store.js**: keeps the app's own map files on the device. **mapdata.js**: road and water painter and building meshes for vector map data. The app supplies none; `terrain.chunk()` still accepts measured height, pictures and outlines as reference input.
- **sun.js**: sun, moon and sidereal time for any date.

## Static and dynamic

Static things are functions of place. Dynamic things are functions of place *and time*: sun, moon, stars, clouds, storms, snow, sea ice, leaves, night lights, waves. Nothing is accumulated frame by frame, so any instant can be jumped to, and every client at the same time sees the same sky.

## The past

An epoch (`data/chronosphere/epochs.yaml`) carries sea level, temperature offset, a scale for people and which base maps to use. Sea level, temperature and people are passed to the generators today; only `present` ships. A recent past needs a new node. Deep time also needs its own base maps, and loading a second map set by epoch is not written yet.
