# Engine

Plain WebGL2 and ES modules. No framework, no build step, no tile server of its own.

```
data/*.yaml --tools/build-tree.mjs--> earth.json --+
open geodata --pipeline/--> base.bin, packs/*.bin -+--> worker.js x2-4 --chunks--> planet.js --> engine.js --> screen
```

- **math.js**: WGS84, cube sphere, hashing. Double precision; only camera-relative floats reach the GPU.
- **terrain.js**: the terrain function. Pure: `(position, tree, map, epoch) -> height, colour, plants`. Same code in workers, `earth.query()` and tests.
- **planet.js**: 6 quadtrees, 65x65 vertices and three 129x129 textures per chunk, a fixed GPU pool, one instanced draw call for all terrain. Finest vertex spacing is 1.2 m at high quality. If the pool fills, detail relaxes instead of thrashing.
- **shaders.js**: logarithmic depth (centimetres to space in one pass), three nested shadow maps, Rayleigh, Mie and ozone scattering, half-resolution volumetric clouds.
- **plants.js**: grows meshes, bakes 8-sided pictures for distance, instanced drawing.
- **settle.js**: street plans as a function of latitude and longitude, shared by the ground painter and the house builder.
- **stream.js**: live tiles, persistent cache, failure handling. **mapdata.js**: vector tile reader, road and water painter, building meshes.
- **sun.js**: sun, moon and sidereal time for any date.

## Static and dynamic

Static things are functions of place. Dynamic things are functions of place *and time*: sun, moon, stars, clouds, storms, snow, sea ice, leaves, night lights, waves. Nothing is accumulated frame by frame, so any instant can be jumped to, and every client at the same time sees the same sky.

## The past

An epoch (`data/chronosphere/epochs.yaml`) carries sea level, temperature offset, a scale for people and which base maps to use. Sea level, temperature and people are passed to the generators today; only `present` ships. A recent past needs a new node. Deep time also needs its own base maps, and loading a second map set by epoch is not written yet.
