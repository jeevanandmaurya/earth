# Ordinary buildings: the tree, the choosing rule, the new roofs

Branch `cloud/building-tree`. **The app does not look any different yet**: the rule and the new roofs are built and tested, but nothing calls them.

## What is there

- **107 kinds.** 72 homes in `data/objects/houses.yaml`: farmhouses, huts and compounds, yard houses, rows, detached houses, stilt houses, shophouses, blocks of flats, self-built. 35 others in the second half of `data/objects/towers.yaml`: workshops, warehouses, shops, filling station, offices, hotel, schools, clinic, council house, station, churches, mosques, temples, barns, silo, greenhouse. They are in `towers.yaml` only because a tree file holds 90 kinds at most and a new family needs a line in `web/src/things.js`.
- Each kind: size, storeys, roof families, wall and roof materials and colours, window share, plinth or stilts, porch, balcony, stair, fence, chimney, tank, AC, solar, dish, how common where.
- **The rule**, `web/src/rules/building.js`: `building(tree, facts, hash, rowHash)` gives `{ kind, floors, height, roof, wall, window, base, porch, balcony, stair, fence, things, wear }`. Facts: place and setting (farm, village, edge, town, core); optional income, year, rain, snow, coldest, hottest, forest, clay, rock, flood, cyclone.
  - Roof pitch: the least a covering stays tight at, plus rain and snow. Earth roofs only where dry, thatch fading with income.
  - Walls thicker and windows smaller in cold; windows also smaller in dry heat. Deeper eaves where it rains.
  - Houses against flats follows a share per country; storeys rise towards the centre.
  - A row built as one shares roof, storeys and walls; plots built one by one do not.
- **Roofs** in `web/src/house.js`: `crown(outline, holes, pitch, family)` and `fromPlan(house, en)`. `add()` uses them only when given `pitch`, so existing towns are unchanged.

## Triangles per roof

| Roof | Triangles (flat lid it replaces) |
|---|---|
| ring round a court, 4 corners | 16 (8) |
| hip on a crooked 4-corner plot | 6 (2) |
| pyramid | 4 to 12, one per side |
| half-hip, gablet, gambrel, mansard on a rectangle | 36 |
| swept, swept hip | 52 |
| vault | 68 |

## How far to trust it

- Opened and used: FAO roof pitches, Eurostat 2023 houses against flats for Europe (`ilc_lvho01`), India's 2011 census and US 2023 new-house walls. Each is named at the kinds or the line it supports.
- **Everything else is an estimate**, including every share of a single kind, sizes, colours and the shares of flats outside Europe.
- The test holds 64 places on all continents. What is "really common" at each was written from general knowledge, and shares and a few expectations were adjusted until it passed. It shows the rule is sensible there, not that it is right.

## Missing

- Parts the rule names but the shape code does not draw from it: window families, shutters, bars, verandahs, galleries, stilts, outside stairs, cones and domes on round huts, sawtooth and shed roofs. `add()` still takes porches, balconies and roof things from the country kits.
- The middle and far form (`distant()`) knows nothing of the new roofs.
- `loft`, `ring`, `round`, `roofAt` in `house.js` are helpers for closed solids that nothing calls yet, apart from `ring` and `round` inside them.
- Crooked plots that are not convex, and courts whose corner count differs from the outline's, keep a flat roof.
- Cyclone, clay and rock change little; no quake or wind rule.

## For the main session to connect

1. Add `src/rules` to the folder lists in `tools/build-tree.mjs` (version.json) and `tests/offline.test.mjs`.
2. In `terrain.js`, work out facts once per piece (`weights()`), then `building()` per house, and pass `floors`, `pitch`, `family`, `colour` and `roofColour` to `add()`. The colours are `[r, g, b]` 0 to 255; the rule gives `#rrggbb`.
3. With `cloud/city-form`: `packHouses` in `plans.js` must keep `p`, `hole`, `floors`, `height`; call `add({ ...fromPlan(h, toEN), ... })`.
4. Facts not available in the app today: rain per place and snow depth. Without them the rule guesses from the climate code.
5. Look at court roofs and hipped crooked plots on screen. Nothing was rendered here.
6. Materials the kinds name (`wall_mat`, `roof_mat`) need matching entries from the materials session.
