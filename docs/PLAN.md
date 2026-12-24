# The whole Earth in 100 MB

Goal: stand anywhere, and what you see is what that place looks like: its own land shape, river, village, name, script, houses, trees, crops, light. Everything offline. Real data is used while building the app and is shipped only as small tables and functions, never as map tiles or photographs of places.

The change from before: until now real data stopped at about 2 km and the rest was made up from about 7,000 towns. From here on **settlements come from real positions**: named ones from a place file, and the ones that file lacks from satellite maps of built-up land. Then the rules in `docs/features/` (648 features, 223 countries and territories) decide what each one looks like.

M = measured on 24 December 2026, E = estimated, to be replaced by a measurement before anything is built on it.

## 1. Where the megabytes go

| Layer | Now | Target | What it buys |
|---|---|---|---|
| Shape of the land | 8.5 M | 25 E | heights every 460 m instead of 1,850 m, so 16 times as many points; single rocks and gorges stop vanishing |
| Colour from space | 19.8 M | 10 E | same colours, coded better; close up the ground rules take over |
| Every town and village: position, kind, size | under 0.1 M | 8.3 M | about 5 million real places instead of 7,342 |
| Every town and village: name | under 0.1 M | 15.7 M | real names on road signs, stations and the search box |
| Climate, roads, rivers, town outlines | 10.5 M | 14 E | true river widths, more roads |
| How much is built, and how high | 0 | 2.0 M | hamlet, village, suburb and high-rise in the right places |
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
| D2 land shape | GMTED2010 15 arc seconds, 862.1 MB (confirm the licence first) | finer height level in the packs | error in metres reported for 30 test places; size against error for three settings before choosing one |
| D3 rivers | GRWL widths 43.2 MB (CC BY 4.0), HydroRIVERS 544.4 MB | true widths per river point | Paris 30 to 200 m, Seoul over 1,000 m; no river runs uphill |
| D4 famous rocks | `named_shapes` in `land.yaml` | outlines added to the heights | Uluru, Sugarloaf, Sigiriya and Devils Tower within 10 % of their true height |
| D5 built-up | GHSL built-up surface and height (size and address to be confirmed) | share and height class | the 223 capitals and 1,000 random villages have the right size class; settlements added in the holes of D1, so that no inhabited map square in India is empty |
| D6 roads | GRIP4, about 2.3 GB; catalogues disagree on its licence, so settle that first | more roads per area | licence proven; connected network |
| D7 colour | the app's own maps | same picture, half the size | no visible difference in 20 test views |

Rules: raw files never enter the repository. Every job is a script in `pipeline/` that can be run again. Terms and credits go into `docs/DATA.md`. Decoding must match on every machine (whole numbers only, no floating point in the coder).

### State of D1 and D5 (24 December 2026, branch `data-places`)

Done, not yet used by the drawing code. Measured unless marked otherwise.

| | |
|---|---|
| Places with a name | 5,173,487 (61,949 abandoned, destroyed or historical ones left out) |
| Settlements without a known name, from buildings | 349,167, kind 15 |
| `places.bin` | **25,990,471 bytes** (target 23 to 26 MB, D5 included; 9.5 kB of room left) |
| - names / positions / kinds and sizes / built-up grid / head | 15,695,952 / 6,675,601 / 1,619,248 / 1,956,326 / 43,344 |
| Opening one of the 1,133 areas, with the key area it depends on | median 35 to 38 ms, slowest of 15 areas 43 to 48 ms (best of 5 each, 2.3 GHz server core) |
| - the same, every run counted | median 42 to 47 ms, one in ten over about 51 to 53 ms |
| - the very first area after starting, code not yet compiled | 75 to 110 ms |

- **The time target is met for the typical area, not for each one.** One run in ten and the very first area take longer than 50 ms. Not measured on the PC or in a browser.
- **Reading back:** checksums of all areas and of all 784 built-up tiles agree; so do the counts per country (`tests/places.test.mjs`, 13 s).
- **Countries:** all 223 have named places. 31 further codes come from GeoNames (Reunion, Jersey, ...); four of them have no named places.
- **Size classes:** where the population is known (490,477 places) the class comes from it, so the capitals and the 1,000 villages of the test are right by construction. Elsewhere it is an **estimate** from buildings. Checked against known populations: same class 52 %, within one 89 %; on the 1,000 villages 52 % and 92 %. For big cities buildings alone are far too low (London class 4 instead of 9), because the parts of a city are places of their own; it does not show, as those populations are known.
- **Rounded positions:** 464,400 places stand on whole arc minutes, 2,520 more on 0.01 degree; 229,461 were moved to buildings (state 1), 237,459 are marked imprecise (state 2). Moving is an estimate: of 100,000 exact places rounded on purpose, the moved ones within 300 m of the truth rose from 11 to 47 %, but those within 1 km fell from 93 to 84 %.
- **Known villages:** 15 lie within 1 km of positions written down by hand. Khajuraho failed: GeoNames has its temples, airport and station, but not the town.

#### Holes

A hole is a quarter-degree square where under a quarter of the building patches (50 people or more) have a named place within 1 km. 14,495 of 102,751 inhabited squares are holes. Maps, table and full list for every country: [coverage.md](research/coverage.md).

| Country | Patches with a name | Holes of squares | Settlements added |
|---|--:|--:|--:|
| India | 66 % | 1,383 of 4,365 | 131,973 |
| Tanzania | 18 % | 738 of 986 | 25,021 |
| China (mostly Inner Mongolia) | 75 % | 1,056 of 9,559 | 23,918 |
| United States (many may be farms) | 50 % | 1,082 of 9,033 | 19,609 |
| Uganda | 33 % | 165 of 296 | 13,493 |
| Nigeria | 52 % | 272 of 1,185 | 11,591 |
| Indonesia | 79 % | 659 of 2,605 | 10,976 |
| Zimbabwe | 18 % | 361 of 449 | 5,548 |

- India by state, patches with a name: Assam 13 %, Tripura 15, Manipur 19, Meghalaya 19, West Bengal 24, Arunachal Pradesh 26, Nagaland 27, Mizoram 27, Gujarat 28, Rajasthan 44, Maharashtra 45, Odisha 47. The holes have straight edges, as if whole map sheets were missing from GeoNames.
- No square of India with a patch of 50 people is empty any more. Two squares are, with specks of buildings under that size.
- **Not filled:** about 825,000 patches without a name outside the holes (1.2 million in all). There the named places nearby are taken as enough.

![Places with a known name](research/coverage/world.png)

#### Names in the local script

1,615,972 of 2,781,813 places in the 62 countries with another script have one in the GeoNames alternate names: China 95 %, Iran 91, Japan 92, Russia 87, Myanmar 38. Almost none in India (1,159 of 549,064), Pakistan (571), Nepal (40), Bangladesh (54), Morocco (83), Laos (22), Ethiopia (38). These names are counted, **not in `places.bin`**: there is no room for them within 26 MB. Table: [coverage.md](research/coverage.md).

Proposal, nothing downloaded yet; each step needs the owner's yes:

1. The 1.6 million names already in `alternateNamesV2.zip`: no new download. First measure their size as a file of its own.
2. India: the Local Government Directory (Ministry of Panchayati Raj), looked at on 24 December 2026; no data downloaded.
   - Licence: usable. data.gov.in publishes it under the Government Open Data License India: use, adaptation and commercial use are allowed, with credit to the provider, the source and the licence; no share-alike. Read in a copy on Wikipedia, not in the gazette. The directory's own site names no licence on its download page, so credit the data.gov.in entry.
   - Local names: **not proven.** data.gov.in lists a field `villageNameLocal`, but a project that uses the feed reports that it has no such column. That project had 11,226 official names for Telangana from the directory itself, and far fewer for Andhra Pradesh, Karnataka and Tamil Nadu (372, 60 and 1,516), so they may be patchy.
   - Getting it: the directory's download form asks for a captcha, and data.gov.in asks automated tools to stay out, so a person has to fetch the files. Wanted first: "All Villages of a State", as XLS, for Gujarat and West Bengal.
   - It has no positions. Names must be matched by state, district and spelling; only certain matches count.
3. Wikidata labels through the links GeoNames already has: small gain, 873 more in India, 1,592 in Bosnia, 1,170 in Sri Lanka.
4. OpenStreetMap has more, but its licence asks for share-alike on databases: decide that before use.
5. What is left stays in Latin letters, or gets a transliteration that is marked as made up.

## 5. Drawing work (needs the graphics card: on the PC)

1. **Ground on the graphics card.** Detail finer than the 1.2 m mesh is computed per pixel, not built and stored per tile. This is what should cut memory and loading, and it carries the detail to a sand grain.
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
- Local-script names for most Indian, Pakistani, Nepali and Bangladeshi villages: proposal under D1, needs a decision.
- `places.bin` with D5 is 26.0 MB, the top of its range. Local-script names would come on top.
