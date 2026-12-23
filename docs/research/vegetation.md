# Vegetation: what varies, and the numbers used

Realm > biome > community > layer > species. Climate picks the biome, `provinces.yaml` picks the community, the community fills up to six layers. Files: `data/biosphere/`; code: `web/src/flora.js` (what and when), `grow.js` (shape), `plants.js` (drawing).

| Branch | Holds |
|---|---|
| provinces | floristic provinces in 7 realms: outline, community per biome, street trees, plantations |
| communities | canopy, emergents, lower layer, shrubs, field, dead wood, shore kinds |
| plants | over 100 species or growth forms: shape, bark, leaf reflectance, calendar, flowering |
| plantations | grids, rows and tree lines with spacing and a coldest-month range |
| growth | proportions, leaf optics, calendars |

## Numbers from sources

| Fact | Value | Source |
|---|---|---|
| Crown radius against height | exponent 0.695 (metabolic theory says 1) | [Tallo case study](https://edepot.wur.nl/575378) |
| Height against stem diameter | exponent 0.581 | same |
| Leaf reflectance / transmittance, visible | needle .08/.04, deciduous .08/.06, C3 grass .05/.34 | [Majasalmi and Bright 2019](https://gmd.copernicus.org/articles/12/3923/2019/gmd-12-3923-2019.html) |
| Bark reflectance, visible | conifer .12, deciduous .21 | same |
| Old-growth temperate stands | about 501 stems per ha, 151 m3 per ha dead wood (mature: 536 and 68) | [Burrascano et al. 2013](https://uvm.edu/giee/pubpdfs/Burrascano_2013_Forest_Ecology_and_Management.pdf) |
| African woodland leaf flush | 29 days before the rains in the north, 36 in the south | [Adole et al. 2018](https://eprints.soton.ac.uk/421142/1/Adole_et_al_2018_Global_Change_Biology.pdf) |
| Spring leaf-out in Europe | mean day 111; +2.3 days per 100 km north, +3.1 per 100 m up | [2001 European study](https://www.int-res.com/articles/cr2001/18/c018p249.pdf) |
| Leaf fall in Europe | mean day 303, -1.0 day per 100 m | same |
| Amazon leaf area | rises 5 to 8% going into the dry season, so rainforest stays evergreen here | [lidar study](https://pmc.ncbi.nlm.nih.gov/articles/PMC5347545) |
| Oil palm trials | triangular, 7.5 to 9.5 m, 128 to 205 per ha | [OCL 2014](https://www.ocl-journal.org/articles/ocl/full_html/2014/04/ocl140009/ocl140009.html) |
| 3 x 3 m planting | 1,111 per ha | [FAO](https://www.fao.org/4/T0122E/t0122e08.htm) |
| Tree totals by biome | 749 billion boreal, 799 billion tropical moist | [Crowther et al. 2015](https://cdanfort.w3.uvm.edu/csc-reading-group/crowther-nature-2015.pdf) |

## Rules derived from them
- Temperate leaves follow the running monthly mean at that height: out between 7.5 and 12 C, turning from 13 to 8, down from 8.5 to 3.5. Latitude, altitude and hemisphere then need no rules of their own. The thresholds are estimates chosen to land near the European dates above; they were not fitted.
- Dry-season trees shed after the rains and flush 32 days before the next. The rain dates by latitude are estimates and ignore local monsoons.
- Flowering (jacaranda, cherry, flame tree, ipe, wattle, heather) is given as a northern day; the south is half a year away.

## Estimated, not measured
- Province outlines are hand-drawn, good to perhaps 50 to 150 km. They follow the idea of the [RESOLVE ecoregions](https://developers.google.com/earth-engine/datasets/catalog/RESOLVE_ECOREGIONS_2017) (CC BY 4.0) but use none of its data. Swapping in the real polygons is the best next step.
- Species mixes, plants per hectare, canopy spacing, crown shapes, individual leaf colours, plantation shares and frost limits come from general knowledge.
- Per-biome tree densities could not be read from the Crowther paper (the table was missing), so spacing is not calibrated to it.

## How it is drawn
- Skeletons: space colonisation for broad crowns, whorls for conifers, forks for rosette trees. Limbs thicken by a pipe rule.
- Foliage: about 300 to 1,100 sprays per tree, each a painted picture of many leaves with its own slopes. Smaller picture levels keep the covered share, so crowns do not thin out.
- Distance: fewer, larger sprays, then a picture lit when drawn (6 bearings x 3 eye heights, colour + facing). [Hashed alpha testing](https://research.nvidia.com/labs/rtr/publication/wyman2017hashed) inspired the stable per-texel edge noise.
- Grass repeats the ground shader's colour sum per patch, then shrinks away with distance instead of dithering.
