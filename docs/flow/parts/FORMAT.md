# Format of the reference numbers (docs/flow/reference.yaml and its parts)

```yaml
places:
  - id: lagos_mushin            # small_letters, unique
    name: Mushin, Lagos
    lat: 6.535                  # centre of the area in WGS84; must really lie inside the area the numbers describe
    lon: 3.349
    radius_km: 1                # the numbers hold for about this circle around the centre
    country: NGA                # ISO 3166 alpha-3
    kind: informal              # city | suburb | informal | town | village | farmland | forest | grassland | desert | mountain | coast | ice
    values:
      buildings_per_ha: { value: 45, range: [35, 60], sure: measured, sources: [1], note: "ward average, not only the circle" }
      roofs: { value: { metal: 0.82, concrete: 0.12, tile: 0.02, thatch: 0.0, other: 0.04 }, sure: measured, sources: [2], note: "state figure" }
sources:
  1: { title: "...", url: "https://...", year: 2020 }
```

Every value has: `value`, `range` [low, high] (how far the truth may lie; always, except for tables such as roofs), `sure` (measured = a published number for this place or its district; observed = read from many pictures or a map; estimated = reasoned), `sources` (numbers from the list; may be empty only when estimated), and a short `note` when the number is for a larger or slightly different area.

Measures, with the unit in the name:

| key | meaning |
|---|---|
| buildings_per_ha | buildings per hectare of all land in the area |
| built_share | share of all land covered by buildings, 0..1 |
| footprint_m2 | mean ground area of a building |
| height_m | mean height of buildings |
| levels | mean number of floors |
| street_width_m | mean width of streets, wall to wall or fence to fence (say in the note if only the carriageway) |
| street_share | share of all land that is street, 0..1 |
| block_ha | mean size of a street block |
| people_per_km2 | people |
| field_ha | mean size of one field |
| crop_share | share of land under crops, 0..1 |
| tree_cover | share of land under tree crowns, 0..1 |
| tree_height_m | mean height of the tallest layer of trees |
| roofs | shares of roof stuff: metal, tile, concrete, thatch, shingle, slate, bitumen, asbestos, other (sum 1) |
| walls | shares of wall stuff: brick, block, concrete, wood, mud, stone, metal, bamboo, other (sum 1) |
| roof_flat | share of buildings with a flat roof, 0..1 |
| elevation_m | height of the ground above the sea |
| temp_c, temp_jan_c, temp_jul_c | mean air temperature of the year, of January, of July |
| rain_mm | rain and snow of a year |
