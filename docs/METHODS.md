# How others build worlds from rules, and what we take over

Read on 28 December 2026. "Read" says how much of the source could be read; nothing here is filled in from memory.

| System | Read | Method | Against ours |
|---|---|---|---|
| osm2city (FlightGear) https://osm2city.readthedocs.io/en/latest/how_it_works.html | overview; not the parameters | Settlement rings round the town's middle: centre up to people^(1/2) m, blocks ^(5/8), dense ^(2/3). Walks along the streets, left and right, and sets a house where one fits. Its authors say the radii have no scientific basis | Same walk along streets. Our density comes from the map of people, heights and roofs and is compared with 249 measured places |
| Horizon Zero Dawn, Guerrilla (GDC 2017) https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn | search summary of the slides only | Maps -> density of each kind -> positions, in layers, the later ones avoid the earlier. Fully driven by data, the same every time, stable while the player moves. An "ecotope" sets plants, colours, weather and sound together | Same idea: facts -> density -> places. Our `place` (country, region, biome, climate) is their ecotope |
| Zhang et al. 2021, cities from global data https://par.nsf.gov/biblio/10286871 | abstract | Works out parcels and houses, then corrects them with the known mean footprint and number of houses. Judged by the distribution of sizes and the arrangement; mean error of areas 5.8 % | We compare numbers and mean sizes, but tune the rules by hand. We do not compare the spread of sizes or the arrangement |
| Niese et al. 2020, Procedural Urban Forestry https://arxiv.org/abs/2008.05567 | paper, partly | Five zones (homes, shops, industry, street, other); six ways to plant (at random, along the edge, in groups, along the middle line, single, in a grid) with parameters learned from coverage maps. Judged by the distance between planted and real trees on 28 lots: 0.16, at random 0.27 | Trees in our towns follow streets, yards and cover, but no rule by zone, and their arrangement was never measured |
| World Explorer https://github.com/axieyangb/world-explorer, Streets GL https://github.com/strandedkitty/streets-gl | project pages | Stream map tiles; real shapes, 18 regional facade styles in World Explorer. MIT | They need tiles from the net, which we do not want |
| OSM2World https://github.com/tordanik/OSM2World | project page | Map tags to 3D objects. Licence unclear (LGPL on the wiki, MIT on GitHub) | List of objects to compare with; defaults not found |

## What we take over

1. **What is asked for must be drawn.** Density in the data is worth nothing if things are dropped on the way. In ten real towns only 37 to 80 % of the things at the kerb and 16 to 55 % of those before house fronts were set down; they gave up after four tries within 5 m. Now they look up to 30 m along the street and across it: kerb 77 to 99 %, fronts 46 to 75 %. `tests/drawn.test.mjs` checks it in real towns. To do for people, animals, vehicles, trees and farm things.
2. **Fit the rules by program, judge them on places they have not seen.** `tools/fit-model.mjs` does so for countries; the rules for houses (society.js, terrain.js) are still tuned by hand against data/facts/density.json.
3. **Compare the spread and the arrangement, not only the mean**: sizes of houses (share under and over given sizes), distance to the nearest neighbour, for trees too.
4. **Trees by zone**: homes, shops, works, street, park each with its own ways to plant. Needs measured trees: cloud/thing-facts brings kinds and numbers.
5. **Correct the sum at the end** with the known count, as Zhang et al. do, where a region is off in one direction (houses in the USA: 1.4 times too many).
