# Materials: what is defined, what decides, what is left

Branch `cloud/materials`. Nothing here changes the picture yet: the only hook into the app is a shader switch that is off.

## What is defined
- **Facts** (`data/anthroposphere/building_materials.yaml`): 39 looks for walls, roofs and roads (colour and its spread, size of brick or sheet, joint, relief, roughness, wet darkening, how readily it ages), each marked measured or estimated, with the sources that were opened.
- **One pattern** for all of them (`web/src/rules/material.js`, same formulas in `web/src/shaders/material.js`): courses, joints, unit-to-unit difference, lap, wave or rounded stone, fine grain. It fades to the mean colour as a pixel grows, so it cannot flicker.
- **One ageing step**: fading, soot, run-off streaks, moss, rust, dust, splash at the foot, wet. Each stain covers exactly its share, so the colour from far equals the average from near.
- **Which material where**: `materialsAt(place)` gives shares, `house()` makes neighbours alike and picks muted paint.

## What decides
| Fact of the place | Decides |
|---|---|
| rock | kind of stone, clay for brick and tile, slate |
| rain, temperature | earth walls, thatch, flat roofs, moss, streaks, splash |
| forest | timber, wood shingle; less tile |
| income, year built | earth and thatch against block, concrete and metal; sett or asphalt streets |
| distance to a port | cement block and metal sheet |
| distance to the sea, damp air | rust |
| country | building custom and paint custom (estimated factors in the data file) |

## Tests
- `node --test tests/rules.material.test.mjs`: 9 tests. On 50 sample places the most likely wall and roof is one common there on at least 45 (3 miss at the time of writing: a Nile village, a Chinese city, a Mongolian town, walls only).
- `node --test tests/rules.material.test.gpu.mjs` (needs a browser): shader compiles with the switch off and on, GLSL output equals JavaScript. Run in software rendering only.

## Cost per pixel (counted, not timed)
Pattern: up to 4 noise lookups and 6 hashes. Ageing: up to 8 more noise lookups. No textures. Under the switch the shader holds 87 more uniform vectors, which may be too many on weak phones.

## What the main session has to connect
1. Pass `#define MATERIALS` in `homes.js` and give `uWall` (`wallTable()`), `uEnv` (`ageing()` with readiness 1, plus wet) and `uSoil`.
2. Give each place its facts (rock, rain, forest, income, year, port distance) and use `materialsAt()` and `house()` for house colours.
3. Look at it on a real graphics card, at 1 m, 50 m and 1 km, before the switch goes on.

## What is missing
- The switch covers walls only: roofs and roads keep their drawn patterns. `textures.js` and `paint.js` are untouched.
- The wall table is one material for each drawn wall kind, so the rules' choice does not reach the shader yet.
- Sources: most sizes, many colours (granite, slate, clay tile, wood, thatch, rust), all custom factors, paint shares and ageing rates other than soot and zinc are estimated. No census table was used; several pages refused the fetch.
- Plastic sheet and cloth are not covered. No `docs/features/materials.yaml`: the features test expects exactly ten files.
- Comfort limits for contrast and street palettes were not checked against research.
