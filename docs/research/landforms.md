# Landforms

What the ground looks like below the resolution of the real map, by rock, climate, ice and history. Code: `web/src/landform.js`. Numbers: `data/geosphere/{landforms/,rocks.yaml,zones.yaml}`, `data/cryosphere/ice.yaml`.

## How a point is made
1. **Which form.** A 0.1 degree atlas gives rock class (10), zone (named sand seas, karst, domes, lava, salt pans), last-ice-age ice and glacier share. With relief, dryness and warmth it gives every form a weight; numbers blend, forms with sharp edges fade in.
2. **Drainage.** Octaves from 4.2 km down. Each is split between noise and stripes that run down the slope found so far, so small gullies fork off larger ones. V cross-sections for rivers, U with sharp crests for ice. Creep smooths what is shorter than the hillslope length.
3. **Sharp forms.** Beds of rock, towers, domes, sinkholes, cones, lava lobes, dunes, drumlins, cirques, polygons, crevasses, lakes in shield hollows.
4. **Known objects.** 1,192 volcanoes and 1,043 reef outlines at their real places.
5. **Coast.** Beach, cliff, ria, fjord wall, skerries or delta where the 2 km map only ramps through sea level.

With streamed heights, only shapes the height grid cannot show are added: octaves start at 3 grid cells, and each form fades out as its size passes 3 to 8 cells. Satellite heights count as 30 m data up to zoom 14; finer tiles count at their own spacing.

## Measured numbers used
| What | Value | Source |
|---|---|---|
| First-order valley spacing, five sites | 30, 54, 128, 163, 321 m | [Perron et al. 2009](https://planetarygeoscience.uchicago.edu/doc/Perron_et_al_2009.pdf) |
| Drainage density, east edge of Tibet | 1.5 to 2.1 km/km2 by region | [Frontiers 2021](https://www.frontiersin.org/articles/10.3389/feart.2021.755197) |
| Guilin: ground per karst unit | 0.18 km2 mean, so ~420 m apart | [Remote Sensing 11, 1950](https://www.mdpi.com/2072-4292/11/16/1950/html) |
| Guilin: mean height of cluster peaks / hollows | 467 m / 312 m | same |
| Cirque length, width, height (regional means) | 744, 749, 309 m | [Barr & Spagnolo 2015](https://e-space.mmu.ac.uk/619051/1/Barr%20and%20Spagnolo%20%25282015%2529%20(1).pdf) |
| Drumlin length, width | 629, 209 m | [Clark et al. 2009](https://nora.nerc.ac.uk/id/eprint/6960/) |
| Rub al Khali dune spacing, height | 3.05 km, 144 m | [Al-Masrahy & Mountney](https://eprints.whiterose.ac.uk/80266/1/Remote%20sensing%20of%20spatial%20variability%20in%20aeolian%20dune%20and%20interdune%20morphology.pdf) |
| Namib simple linear dunes | 972 m apart, 22 m high | [citing Bullard et al. 2011](https://core.ac.uk/download/189218765.pdf) |
| Redwall cliff, Grand Canyon | 400 to 500 ft | [HyperPhysics](https://hyperphysics.gsu.edu/hbase/geophys/grandstair.html) |

## Estimates, not measurements
- The rock map and zones: drawn by hand on Natural Earth regions and boxes, good to tens of kilometres. The Global Lithological Map (Hartmann & Moosdorf 2012, CC BY) would be better; its host could not be reached from the build machine. Class shares in `rocks.yaml` are quoted from memory of that paper.
- Ice-age margins: hand-drawn, about 100 km.
- Thickness and steepness of the Grand Canyon beds other than the Redwall; every other bed stack.
- Dune numbers outside the two sand seas above; wind directions; volcano flank shapes; cinder cone ratios; polygon sizes; sinkhole, inselberg and dome sizes; cliff heights.
- The `want` ranges in the calibration report, apart from the threshold slope of steep ranges (30 to 35 degrees, see RESEARCH.md).

## Calibration
`node tools/slopes.mjs` prints slope, relief per km and valley spacing for 22 places beside the real ground, measured on Copernicus GLO-30 heights.

## Data licences
Natural Earth (regions, playas, reefs, glaciers): public domain. Volcano list: NOAA / Smithsonian Global Volcanism Program, through the plotly/datasets repository; credit both.

## Known limits
- Glacier outlines are real only as a share of each ~10 km cell; tongues are placed by height and hollows.
- Drainage follows slope but does not route water, so some valleys end blind, and rivers from the map can cut across invented spurs.
- No arches, overhangs or columns: the ground is one height per point.
