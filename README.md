# Earth

A real-scale Earth in the browser: orbit to grass in one continuous zoom, running on real time. The app is about 50 MB and works on its own. Online, it also streams real terrain (about 30 m), Sentinel-2 imagery (10 m) and OpenStreetMap roads, water and buildings, and keeps them on the device. Everything finer is grown from a small YAML description of the planet.

**Status: 0.2, early.** Not a replacement for satellite imagery or Street View: fine detail is plausible, not photographed.

## Run

```
npm install && npm run data && npm start     # http://localhost:8080
npm test
```

Any static host works: serve the `web/` folder. A GitHub Pages workflow is included.

## Use it as a game map

```js
import { Earth } from './src/engine.js';
const earth = new Earth(canvas, { quality: 'medium', view: { lat: 27.98, lon: 86.92, range: 20000, tilt: 70 } });
await earth.load(); earth.start();

await earth.query(27.98, 86.92);      // height, water, landform, climate, biome, species, ground
earth.flyTo({ lat: 19.07, lon: 72.88, range: 3000, tilt: 60 });
earth.setTime(Date.UTC(2026, 9, 8)); earth.rate = 3600;   // one hour per second
earth.project(lat, lon, height);      // world to screen
earth.pick(x, y);                     // screen to world
earth.on('frame', ({ cam, sun, time }) => {});
```

Terrain is deterministic: `web/src/terrain.js` runs in Node too, so a server can compute the same ground (see `tests/`).

## Change the planet

Everything in `data/` is editable YAML; `npm run data` checks and compiles it. Add a tree, a biome, a building style or a landform without touching the engine.

- [How Earth is defined](docs/RESEARCH.md)
- [Engine](docs/ARCHITECTURE.md)
- [Data, licences, known limits](docs/DATA.md)

Live sources and the cache size are set in `data/sources.yaml`. `new Earth(canvas, { live: false })` or `?live=0` uses only the bundled maps.

**Determinism:** with `live: false` every client computes identical ground. With live tiles, players match once the same tiles have loaded, so a multiplayer server should use one mode for collision.

URL options: `?lat=&lon=&range=&tilt=&heading=&t=2026-10-08T12:00Z&rate=&q=low|medium|high`

## Licence

Code and YAML: MIT. Map data keeps its own terms, listed in [docs/DATA.md](docs/DATA.md).
