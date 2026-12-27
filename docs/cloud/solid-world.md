# Solid world (branch `cloud/solid-world`)

## Causes found (line numbers on `main`)

- **Walking through everything:** `web/src/controls.js:41` `go()` only adds metres to latitude and longitude; nothing was asked whether something stands there.
- **Bridges not walkable:** `web/src/engine.js:55-56` takes the eye height from the ground mesh alone. Decks existed only as drawing data made in the workers (`web/src/bridge.js:12`).
- **Bridge road on top of the ground road:** `web/src/routes.js:43` removed the bridge flag from every bridge without water or a deep valley under it, so flyovers were laid flat on the road below, and `web/src/street.js:45` then made a junction of the two.
- **Ramps far too steep, piers in the road below:** `bridge.js:12` rose within 25 m of each end; `bridge.js:19` set a pier every 40 m whatever lay there.

## The rule

- `web/src/solid.js`: every piece of ground hands over floors (deck, ramp) and walls (parapet, pier, house, fence). One stands on the highest of them that is at most 0.4 m above the feet; a wall in the way of the body pushes one out sideways, so one slides along it. A house blocks only from outside.
- `web/src/rules/levels.js`: a bridge over a road clears it by 5.3 m, over a railway by 5.8 m (deck 1.2 m thick). Every road joined to it climbs no steeper than 5, 6 or 8 % by its width (12 % where a slip road has no room). What passes under stays on the ground.

## Fixed, with tests (`tests/solid.test.mjs`, `tests/levels.test.mjs`)

- Walk over a bridge and under it; the parapet holds one on the deck.
- Walls, houses and fences stop a walker (64 generated houses, never indoors).
- On the real road data of five cities the climbing takes 80-210 ms per map tile (once), steepest slope 12 %.

## Not fixed

- `web/version.json` does not list `solid.js` and `rules/levels.js` (not committed, as asked): `tests/offline.test.mjs` fails on that until `npm run data` is run when merging.
- The **flying camera** still passes through walls, roofs and decks; so does walking through trees, poles and parked cars. No stairs, quays or water depth.
- Two bridges crossing each other stay on one level (the map has no layer number here). A climbing road that crosses another road without a shared point does not clear it.
- About one raised bridge end in twenty finds no road to carry on to and comes down within the bridge itself.
- Kerbs inside other roads and streets that end nowhere were not worked on.
- **Disappearing buildings** were not looked into.

## To check on a real graphics card

1. Walk (on foot mode) up a flyover, along it, and under it; look for steps where bridge and approach meet.
2. Raised approaches: the sides go down to the ground, but the ground paint of the road still lies under them.
3. At junctions on raised roads the parapet is left out; check nobody is held up there.
4. Walk along house fronts and garden walls: no invisible walls, no getting stuck in corners.
5. Time to build a street piece and the first frame after new roads arrive.
