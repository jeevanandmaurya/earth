# The whole Earth in 100 MB

Goal: stand anywhere, and what you see is what that place looks like: its own land shape, river, village, name, script, houses, trees, crops, light. Everything offline. Real data is used while building the app and is shipped only as small tables and functions, never as map tiles or photographs of places.

The change from before: until now real data stopped at about 2 km and the rest was made up from about 7,000 towns. From here on **settlements come from real positions**: named ones from a place file, and the ones that file lacks from satellite maps of built-up land. Then the rules in `docs/features/` (648 features, 223 countries and territories) decide what each one looks like.

M = measured on 24 December 2026, E = estimated, to be replaced by a measurement before anything is built on it.

## 1. Where the megabytes go

| Layer | Now | Target | What it buys |
|---|---|---|---|
| Shape of the land | 8.5 M | 25 E | heights every 460 m instead of 1,850 m, so 16 times as many points; single rocks and gorges stop vanishing |
| Colour from space | 19.8 M | 10 E | same colours, coded better; close up the ground rules take over |
| Every town and village: position | under 0.1 M | 6 E | about 5 million real places instead of 7,342 |
| Every town and village: name | under 0.1 M | 17 E | real names on road signs, stations and the search box |
| Climate, roads, rivers, town outlines | 10.5 M | 14 E | true river widths, more roads |
| How much is built, and how high | 0 | 3 E | hamlet, village, suburb and high-rise in the right places |
| Scanned ground surfaces | 0 | 8 E | sand, soil, gravel and rock that hold up at 1 m |
| Fonts for all scripts | 0 | 1.6 M | real writing everywhere |
| Base map, seasons, night, stars, code | 10.7 M | 10.7 | unchanged |
| **Total** | **49.6 M** | **about 95 E** | limit 100 |

If a layer comes out larger than its target, names of the smallest places go first, then colour. Land shape goes last, because every picture shows it.

### What was measured about places
- India: 546,347 places, positions and names, 2.24 MB (repeated, same result).
- The readable 43 % of the world file: 2,826,759 places in 106 countries, 11.75 MB, 4.16 bytes each. For about 5 million places that gives about 21 MB, or about 23 MB when split so that the app reads only the area it needs (splitting cost 5 to 12 %).
- Positions are stored to about 150 m. In the source 7 % are rounded to whole arc minutes, so they can be over 1 km off (India 0 %, Bolivia and Angola 34 %). Move those to the nearest road or built-up ground.
- Population is known for 6 % of places, in India 1.3 %. Size must come from the built-up layer.
- Only 1,167 of India's 549,064 places carry a name in an Indian script in this file. Names in local letters need another source, or careful transliteration that is marked as such.
- **The file has holes.** In India whole map squares are nearly empty: much of Rajasthan, Gujarat, Maharashtra, Odisha, West Bengal and the northeast (picture: left the 356 places in the app today, right the 549,064 in the file). Other countries have not been looked at yet and may have the same. A total alone does not show this, so every country needs a coverage map.
- Holes are filled from built-up land (job D5): each separate patch of buildings without a place becomes a settlement at its true position. Its name is made from the name parts common in that region and marked as made up, so it is never shown as a search result.
- GeoNames is CC BY 4.0: credit it in the app.

![Places in India: the app today and GeoNames](research/india-places.png)

## 2. From the sky to a grain of sand

Each step hands over to the next without a visible change; the average colour and roughness of the finer step are always the values of the coarser one.

| Seen from | Smallest thing shown | From data | From rules | Feature definitions to start with |
|---|---|---|---|---|
| space, 10,000 km | 10 km | colour, seasons, night lights | clouds by month, haze | `regional_haze`, `horizon_glow`, `twilight_blue` |
| airliner, 10 km | 50 m | heights, rivers, roads, places, built-up | fields, forest patches, river bends | `field_plan`, `river_width`, `street_pattern`, `valley_network` |
| hill, 1 km | 5 m | place size and height class | street plan, house types, tree rows, cliffs | `town_size_class`, `house_types`, `plant_road_rows`, `rock_on_steep_ground` |
| street, 50 m | 5 cm | name of the place, script | shops, poles, vehicles, people, crops by month | `script_by_place`, `shop_board`, `street_people`, `field_state_by_month` |
| standing, 2 m | 1 mm | - | road age, soil, litter, bark, brick | `road_asphalt_age`, `ground_detail_bands`, `ground_wetness` |
| kneeling, 20 cm | 0.1 mm | - | grains, cracks, dust | `ground_grain_noise` |

## 3. How one village is made

1. Position, name and rank from the place table; country, state and climate from the maps.
2. Built-up share and height say how large it is; the nearest road, river and slope say which way it grows.
3. The region picks a village form, house types with shares, walls, roofs and colours (`house_mix`), and a place of worship (`worship`).
4. Street plan, plots and houses grow from a number made from the place's own position: the same village every time, no two alike.
5. Trees along roads and in yards, crops by month, animals, poles, vehicles, stalls and people come from the tables of the same region.
6. The name goes on the entry sign and on direction signs of the roads around it, in the right script; shops get words of the local language.

Nothing here is drawn by hand for one place, so India's half million villages need no more work than one.

## 4. Data work (large downloads, no graphics card needed: do it in the cloud)

| Job | Source, download | Result | Done when |
|---|---|---|---|
| D1 places | GeoNames `allCountries.zip` 422.6 MB, `alternateNamesV2.zip` 205.2 MB | `places.bin`, reader in `web/src/places.js` | all countries present; a coverage map per country with the holes listed; every name and position reads back the same; one area opens in under 50 ms; real size reported |
| D2 land shape (heights and summits done, mending of steep mountains open; see docs/DATA.md) | GMTED2010 15 arc seconds, 862.1 MB (confirm the licence first) | finer height level in the packs | error in metres reported for 30 test places; size against error for three settings before choosing one |
| D3 rivers (script written, not in the packs) | GRWL widths 43.2 MB (CC BY 4.0), HydroRIVERS 544.4 MB | true widths per river point | Paris 30 to 200 m, Seoul over 1,000 m; no river runs uphill |
| D4 famous rocks (script written, never run) | `named_shapes` in `land.yaml` | outlines added to the heights | Uluru, Sugarloaf, Sigiriya and Devils Tower within 10 % of their true height |
| D5 built-up | GHSL built-up surface and height (size and address to be confirmed) | share and height class | the 223 capitals and 1,000 random villages have the right size class; settlements added in the holes of D1, so that no inhabited map square in India is empty |
| D6 roads | GRIP4, about 2.3 GB; catalogues disagree on its licence, so settle that first | more roads per area | licence proven; connected network |
| D7 colour | the app's own maps | same picture, half the size | no visible difference in 20 test views |

Rules: raw files never enter the repository. Every job is a script in `pipeline/` that can be run again. Terms and credits go into `docs/DATA.md`. Decoding must match on every machine (whole numbers only, no floating point in the coder).

### State of D1 and D5 (24 December 2026, work in progress, branch `data-places`)

Measured: 5,173,487 named places (61,949 abandoned, destroyed or historical ones left out) and 349,167 settlements without a known name in 14,495 hole squares. `places.bin` is 25,892,525 bytes: names 15.61 MB, positions 6.67, kinds and sizes 1.62, grid of built-up land 1.96 (2.4 km cells, 8 share and 4 height classes), head 0.04; 1,024 areas.

- A hole is a map square of a quarter degree where under a quarter of the building patches have a named place near them. India: about 170,000 patches lie in such squares.
- 464,400 places stand on whole arc minutes, 2,520 more on 0.01 degree; 229,461 were moved to buildings (state 1), 237,459 are marked imprecise (state 2). Moving is an estimate: of 100,000 exact places rounded on purpose, those moved came from 11 % to 47 % within 300 m of the truth, but from 93 % to 84 % within 1 km.
- Size class from buildings against 490,477 known populations: same class 52 %, within one 89 %.
- **Missed so far: the time.** An area with its key area opens in about 58 to 65 ms (median, 2.3 GHz server core), an area whose key is loaded in about 30 to 40 ms; target 50.
- All 1,024 areas read back in JavaScript exactly as written (checksums). The grid of built-up land has not been checked that way.
- **Not done:** coverage map and hole list per country; report of local-script names (code there, never run); `tests/places.test.mjs`; check of the 223 capitals and of known villages; the grid in the reader.

## 5. Drawing work (needs the graphics card: on the PC)

1. **Ground on the graphics card.** Detail finer than the 1.2 m mesh is computed per pixel, not built and stored per tile. This is what should cut memory and loading, and it carries the detail to a sand grain. *First version built on 24 December 2026: humps, stones, grain, rough light, wet ground and true soil colour; mesh cells 2.4 m instead of 1.2 m and the tile pool a third smaller. What is left is under `now` in `docs/features/ground.yaml`.*
2. **Writing.** Fonts, word lists, sign boards, place names, number plates. The random strokes go.
3. **Villages and towns** from the place table, with house types, city centres, landmarks and places of worship.
4. **Plants.** Real branching, 6 to 10 shapes per kind, roadside rows, verge plants, the missing kinds (tamarind first).
5. **Fields** by month, with animals.
6. **Roads.** The 155 corrections, surface age, poles by state, ditches, bridges, railways.
7. **Life.** People, riders, moving traffic by country, stalls.
8. **Sky.** Haze, cloud and wind by month and place, fog, rain, dusk colours.

Targets on the PC (RTX 3050 Laptop): 60 frames a second in every test place, under 1 GB of memory in all, sharp within 3 seconds of arriving.

## 6. How we know it is right without looking at all of it

- **Rules:** `tests/features.test.mjs` checks the definitions.
- **Generated places:** build 1,000 random places plus one town and one village in every country, without a picture, and count what was made: script on signs, house types, trees, driving side, crops for the month, river width, slopes. Compare with the definitions.
- **Pictures:** 30 fixed views compared with open-licence photographs of the same kind of place, at every step, before calling it done.
- **Blind GeoGuessr:** pictures judged by an agent that has never seen the code or the definitions. Last score: 6 of 10 countries, median 508 km, by a player who knew the app. Target: 9 of 10 countries, median under 200 km.

## 7. Open questions

- 55 % of the feature definitions are estimates.
- The land-shape target of 25 MB is the least certain number here. D2 must measure it first.
- Local-script names for most villages have no source yet.
- How many settlements the holes hide, in India and elsewhere, is unknown until D1 and D5 are compared. The 23 MB for places may grow.
