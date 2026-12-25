# Earth

A real-scale Earth in the browser: orbit to grass in one continuous zoom, running on real time. Real data is the reference; what ships is under 100 MB of compressed data and the functions that grow everything else from it. Nothing is streamed: the app never contacts another site.

**Goal:** anyone, person or program, dropped at a random place should be able to tell where on Earth it is. `tools/geoguess.mjs` measures that.

**Status: 0.2, early.** Not a replacement for satellite imagery or Street View: fine detail is plausible, not photographed.

## Run

```
npm install && npm run data && npm start     # http://localhost:8080
npm test
```

Any static host works: serve the `web/` folder. A GitHub Pages workflow is included.

## Controls

| | Flying | On the ground |
|---|---|---|
| Mouse | drag moves, right-drag or Shift + drag turns and tilts, scroll zooms to the cursor, double-click flies there | click to look with the mouse (Esc frees it), or drag; scroll looks closer |
| W A S D | move, Shift is faster | walk, Shift runs |
| Q E / R F | turn / tilt | turn / look up and down |

T shows or hides date and time, H hides all buttons, N faces north, / searches, ? lists the controls, Esc goes back. The code is `web/src/controls.js`.

**Movie:** press M, or open the page with `?movie`, for a four minute film of the world: down from space to the street, along roads, and back up to the lights at night. A place is shown only once it has fully loaded; until then the camera keeps circling the one before. Space pauses, the arrows change place, Esc stops and leaves you there. The places are the list at the top of `web/src/movie.js`.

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

**Determinism:** every client computes identical ground, so a multiplayer server can use the same terrain for collision.

URL options: `?lat=&lon=&range=&tilt=&heading=&t=2026-10-08T12:00Z&rate=&q=low|medium|high`

## Licence

Code and YAML: MIT. Map data keeps its own terms, listed in [docs/DATA.md](docs/DATA.md).
