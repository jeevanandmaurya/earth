# How Earth is defined procedurally

The question: which facts about a place must be stored, and which can be grown? The answer used here has three layers.

| Layer | Stored | Grown |
|---|---|---|
| Where things are | elevation (1.85 km), coast, lakes, rivers, climate zone, monthly temperature, satellite colour, towns, roads | - |
| What kind of thing | the YAML tree in `data/` | - |
| What it looks like up close | - | everything finer than ~2 km |

## Decision chain for one point on the ground

1. **Height**: bicubic map height, plus noise octaves from 4.2 km down to twice the sample spacing.
2. **Landform**: measured relief picks two neighbouring nodes in `geosphere/landforms.yaml` and blends them on a log scale. Roughness follows relief felt within 1.3 km, so a plateau stays flat beside a canyon.
3. **Climate**: a Koppen-Geiger code (30 classes) selects one of 19 biomes. Codes blend across cell edges.
4. **Treeline**: where the warmest month averages under about 10 C, trees disappear, whatever the climate code says.
5. **Region**: evolution, not climate, decides species. `regions.yaml` swaps acacia for eucalyptus in Australia, thorn scrub for saguaro in the Sonoran desert, and so on.
6. **Plant**: each species is grown from numbers: form, height, crown, limb count, bark pattern, leaf shape, seasonal colour.
7. **Season**: date and hemisphere set leaf colour, leaf fall and dead grass; monthly temperature at that height sets snow and sea ice.
8. **People**: real urban outlines and populations decide where and how tall; the regional style decides street plan, plots, roofs and walls.

## Calibration

Terrain roughness was tuned until mean slope on a 90 m grid came near published values (`node tools/slopes.mjs`):

| Region | Map alone | Finished terrain |
|---|---|---|
| High Himalaya | 12.5 | 31.5 |
| Swiss Alps | 11.5 | 27.6 |
| Appalachians | 8.5 | 21.3 |
| Colorado Rockies | 6.0 | 14.8 |
| Kansas | 0.2 | 0.8 |

The target for active mountains is the "threshold hillslope" of about 30 to 35 degrees.

## Compression

Elevation is stored as the difference between a 1.85 km grid and an upsampled 11 km grid, in a square-root scale that keeps about 1 m near sea level and 16 m at 4,000 m. That difference goes through a reversible CDF 5/3 integer wavelet, a dead-zone quantiser per scale and an adaptive range coder. It took the tiles from 37 MB (delta + deflate) to 19 MB, *including* roads and railways added at the same time. Being integer-only, it decodes to the same bits in every browser, so all players in a game stand on the same ground.

## Sources

- Beck et al. 2023, 1 km Koppen-Geiger maps, doi:10.1038/s41597-023-02549-6 (method and class definitions)
- MacFerrin et al. 2025, ETOPO 2022, doi:10.5194/essd-17-1835-2025 (global relief background)
- DiBiase et al. 2012, hillslope gradients and rock exposure (threshold slopes near 30 degrees)
- Crowther et al. 2015, tree density by biome, doi:10.1038/nature14967 (canopy cover guidance)
- Hillaire 2020, scalable sky and atmosphere rendering, doi:10.1111/cgf.14050 (scattering model; this engine uses a simplified form)
- Whittaker 1975 biome scheme

Canopy cover, tree spacing, farm share, rainfall and building figures in `data/` are informed estimates, not measurements. Improving them needs no code.
