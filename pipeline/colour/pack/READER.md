# Land colour from packed facts

`out/facts.bin` (1.48 MB) holds the facts, `out/rules.json` (12 KB) the rules, `landcolor.js` reads both. No libraries; works in a Web Worker.

```js
import { open } from './landcolor.js';
const L = open(factsBytes, rulesBytes);              // ArrayBuffer or Uint8Array; about 0.5 to 1 s, once
L.surfaces(row0, col0, rows, cols, month, out);      // Float32Array rows*cols*11*3
L.snow(row0, col0, rows, cols, month, out);          // Float32Array rows*cols*2
```

- **Grid:** `L.step` 0.2 degree, `L.rows` 900, `L.cols` 1800. Nodes are cell centres: latitude `90 - (row + 0.5) * 0.2`, longitude `-180 + (col + 0.5) * 0.2`. Columns wrap, rows clamp.
- **Month:** 0 = January ... 11 = December, taken as the middle of the month; fractions blend the facts of the two neighbours (11.5 lies between December and January).
- **Colours** are the satellite's plain red, green and blue bands, linear, 0 to 0.96. No sRGB matrix has been applied.
- **Order:** tree, shrub, grass, crop, built, bare, snow_ice, water, wetland, mangrove, moss_lichen.
- **Sea nodes** hold the values of the nearest land node. `L.mask` is 1 on land nodes.
- **Antarctica** (south of 60 S) has no facts: snow is set to full there, and the surfaces hold those of the nearest land. Give it share 1 of snow_ice.

## Mixing at a point

1. Node position: `y = (90 - lat) / 0.2 - 0.5`, `x = (lon + 180) / 0.2 - 0.5`. Interpolate the 33 colours and the two snow numbers `S`, `H` between the four nodes, linearly in linear light.
2. Ground: `c = sum over the 11 surfaces of share[k] * colour[k]`. The shares must add up to 1.
3. Snow as seen from above: `f = S * (1 - H * (share[tree] + share[mangrove]))`.
4. Result: `c * (1 - f) + f * snowColour`, with `snowColour = L.rules.snow.colour` = 0.8910, 0.9175, 0.9426.
5. Only then a 3x3 matrix, brightness or the sRGB curve.

`S = most * s^power` with `s` = share of days with snow on the ground above a threshold; `H` = part of the snow that a full tree cover hides (`hide_evergreen` and `hide_other`, by the share of evergreens). All constants are in `rules.json`. Do not multiply the fine tree share into `S` before interpolating.

## Rule of one surface

`log colour = B[0] + sum of B[i] * clamp((fact - mean) / sd, -4, 4) + effects of the month`, limited to `low..high` (the middle 99 % of what that surface shows on training land). Effects of the month: `n = (greenness - 0.4) / 0.25`, `n * n`, `(sqrt(rain mm) - 8) / 5`, `(temperature - 15) / 12`. snow_ice is one constant colour, old ice without snow; fresh snow comes from step 4.

## File

4 bytes header length (little end first), JSON header, then one adaptive range-coded stream per layer. Each layer is a grid of whole numbers (`value = lo + step * q`, cells of `k` * 0.1 degree), stored for land cells and, on coarser grids, their neighbours. Yearly courses (greenness, rain, snow, temperature) are a mean course plus 3 to 6 fixed courses, each with a map of strengths.

The facts come from sources that ask for credit: see `facts/README.md` on branch `facts`.
