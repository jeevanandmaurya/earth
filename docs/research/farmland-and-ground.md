# Farmland and ground

Question: what makes the ground of one region look unlike another, and how little must be stored to say so?

## What varies

| Property | Range | Where it lives |
|---|---|---|
| Field size | 0.05 ha (terraces) to 170 ha (Cerrado), over three orders of magnitude | `farmland.yaml` `field_ha`, `spread` |
| Shape | squares, 1:16 strips, trapezoids, circles, contour bands | `aspect`, `jitter`, `pivot`, `terrace_m` |
| Direction | compass grid, one per parish, or fixed | `parish_m`, `turn_deg` |
| Boundary | hedge, bund, ditch, wall, shelterbelt, path, nothing | `edge`, `track` |
| Calendar | one to three crops a year, sown and cut in local months | `crops` in each system, stages in `crops.yaml` |
| Bare soil | Munsell value 3 (chernozem) to 7 (Sahara sand); hue 1 (10R-2.5YR) to 11.5 (2.5Y) | `geosphere/soils.yaml` |

## Numbers found in sources

- Global field-size classes: very small < 0.64 ha, small 0.64-2.56, medium 2.56-16, large 16-100, very large > 100. The smallest class covers 23% and the next 14% of farmland by the cited study. Ethiopia, Nigeria, India, China and Indonesia are dominated by the smallest; Kazakhstan, Australia, the USA and Brazil by the largest; western Europe is medium. [Lesiv et al. 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC7379266)
- US fields peak at four sizes, all cuts of a square mile: about 16, 32, 65 and 130 ha. [Yan and Roy 2016](https://openprairie.sdstate.edu/gsce_pubs/38). `us_sections` halves a mile square, so the same peaks come out (measured p10/50/90: 16/32/65 ha).
- Quebec long lots: 180-240 m wide, 1.9-2.4 km deep, running back from the river. [Canadian Encyclopedia](https://thecanadianencyclopedia.ca/en/article/rang-canadien)
- Punjab: the killa is 198 x 220 ft (one acre); 25 make a murabba. A square of 25 acres would be about 318 m a side. [Measurement of land in Punjab](https://en.wikipedia.org/wiki/Measurement_of_land_in_Punjab). The tree uses 335 m (1,100 ft, five times 220) in both directions, a simplification.
- Centre pivots: the usual machine is 400 m long and waters about 50 ha. [Center-pivot irrigation](https://en.wikipedia.org/wiki/Center-pivot_irrigation)
- Brittany keeps 16 to 94 m of hedge per hectare. [AGFORWARD](https://www.agforward.eu/documents/WP2_F_Bocage_system_description.pdf)
- Reformed Japanese paddies should be at most 3-4 times as long as wide. [FAO](https://www.fao.org/4/w8101t/w8101t10.htm)
- Visible reflectance of wheat falls until heading and rises again as it ripens; wet soil is darker at every wavelength. [Purdue LARS](https://www.lars.purdue.edu/home/references/LTR_071380.pdf)
- Humus darkens soil (4-5% is enough for near black), hematite reddens it, goethite yellows it, lime and salt whiten it. [Soil colour](https://dig-soilman.github.io/soil-reader/includes/soil_color.html)

## Estimated, not measured

Crop calendars (the USDA and SAGE tables could not be read from here), crop colours by stage, Munsell values by region, crop mixes, parish sizes, tree gaps, farm density and region boxes come from general agronomy and geography. They are plausible to a month or a class, no better. Correcting them needs no code.

## How it is built

1. **Lookup.** At start-up the boxes and climate codes are drawn into a half-degree map: one byte for the system, two for soil colour. It shares a texture with monthly temperature, and the parameters and today's crop colours sit in that texture's Antarctic rows, so no sampler was added.
2. **Plan.** Tract (24 miles) -> township -> parish (Voronoi cell with its own direction) -> block between tracks -> repeated uneven halving until the field is small enough. Integer hashes and byte parameters are identical in `farm.js` and `shaders/farm.js`, so real trees stand on painted hedges.
3. **Season.** Each system has 16 field states, each a crop sequence with its own delay of up to a week or so. `cropState` turns the date into colour, cover, water, height and loose soil.
4. **Filtering.** The pixel footprint is measured along the field's own axes. Rows, wheelings, edges and whole fields each fade to their average before they reach pixel size; from 100 km the ground is the satellite colour alone.
5. **Standing in it.** `stand.js` places real crop plants on the painted rows within about 40 m.
6. **Ground.** Material tiles are cross-faded between two shifted copies (after the idea in [Heitz and Neyret 2018](https://hal.archives-ouvertes.fr/LJK/hal-01824773v1), without its histogram step), blended by height, with hollows shaded when the sun is low.
7. **Photographs.** Where imagery streams in, no field is invented. Materials add relief once a photo texel passes about two pixels, and their own colour only well after.

## Known limits

Regions are boxes, so some edges are crude. Field plans do not follow real rivers or roads. Terraces are painted, not cut into the mesh, and look muddled on rough synthetic slopes. Long lots use a fixed direction, not the river's.
