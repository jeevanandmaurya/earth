# Building facts: what is measured, what is guessed

Made on 28 December 2026 on the branch `cloud/building-facts`. Nothing in the app reads these files yet: they are not listed in `data/earth.yaml`.

| file | what | how sure |
| --- | --- | --- |
| `data/anthroposphere/society.yaml` | 224 countries, 28 numbers each: people, jobs, income, homes, vehicles, religions | mostly counts; filled values are named per country in `fill` |
| `data/facts/dwelling_shares.json` | share of homes by type: 124 countries from tables, 100 guessed | tables good, guesses weak (below) |
| `data/facts/building_sizes.json` | sides, storeys, roofs, courts, shared walls of real buildings by class and region | measured, 3.2 million outlines in 144 places |
| `data/facts/building_streets.json` | distance to the road line, side to the street, gaps to the neighbour | measured, 307000 buildings in 143 places |
| `data/objects/building_types.yaml` | 60 building types as definitions, with the conditions under which they occur | sizes mostly measured, all else mostly `est` |
| `tools/building-mix.mjs` | prints the mix of a place; the plain form of the rule | `node tools/building-mix.mjs FRA urban 25000 climate=Cfb` |
| `tests/buildingfacts.test.mjs` | checks the files against each other | passes |

The scripts are in `pipeline/building_facts/`. They need the downloads again to run; the downloads are not in the repository. `building_types.yaml` is written by hand from here on: the measured numbers were copied into it once, and the test fails if they drift from the facts files.

## 1. Society

**Counted:** people, density, town share, jobs, income, slums, age, electricity, births (World Bank), household size (UN, DHS, Eurostat), religions (World Factbook).

**Filled or estimated**, number of countries of 224: motorcycles 183, cars 181, electricity use 74, household size 41, jobs 38, slums 28, religion 23, income 21, the others 8 or 9.
- Cars and motorcycles are the weakest columns. Outside Europe a total of all vehicles is split by an estimated share.
- Slum share is the number the World Bank has, also where it looks low (India 5.4 % in 2019).
- Religions: the rest up to 100 is "other" or "not said". The text for Panama is the same as for Honduras in the source.

## 2. Homes by type

124 countries have a table: 80 surveys, 22 small surveys (1200 to 2400 homes, without weights), 16 censuses, 5 surveys of towns only, 1 poll (Russia). 44 of them have town and country side apart.

**Estimated inside the tables:** in 79 of the 124 the source does not say all that we need (detached or attached; how big the block of flats is). The split is then by region, and `split_estimated` says so. The numbers for these countries look exact but are not.

**The relation for the other 100 countries is weak.** Tested on countries it had not seen (10 folds), it puts 20.0 % of the homes into the wrong type. The plain mean of the region does 20.5 %, the mean of the world 28.6 %. So income, density, slums and electricity add almost nothing to knowing the region. Mean error in points: detached 14.3, attached 8.2, small flat buildings 8.7, large 6.8, informal 1.3, other 0.7.

**Missing tables**, guessed so far: Indonesia, Thailand, Iran, Saudi Arabia, Kazakhstan, Bangladesh, Taiwan, Israel, Jordan, Algeria, Cuba, Venezuela, Uruguay and others. Informal homes are certainly too few: surveys often call a shack a house.

**Town and density.** From the 44 countries with two tables: against detached houses, attached ones grow with density to the power 0.37, small flat buildings 0.56, large ones 0.9. These are medians; countries spread widely (large: 0.63 to 1.22). 36 of the 44 are in Europe, and the two densities behind it (5000 and 80 people per km2) are estimates.

## 3. Building types

30 homes, 14 for work, 16 public; seven of these for worship.

**Measured** (48 of 60 types, `measured.fields`): short and long side, storeys, roof forms, courts, shared walls, distance to the road line, which side faces the street, gap to the neighbour. For detached houses, rows and small blocks also by region.

**Counted from sources** (`per`, only the entries for the country the source speaks of): buildings by use in the USA and India, petrol stations in Europe, the USA, India and China, clinics in India and Kenya, mosques in Indonesia and Egypt.

**Estimated:** everything else. That is bay width, window share, storey height of houses with a pitched roof, roof pitch, front garden, doors, all parts (balcony, chimney, water tank ...), all weights and conditions, the `default` and region values in `per`, and every size of these 12 types without a class in the data: `village_hut stilt_house compound tube_house joined_village_house room_rows shack stacked_brick_house market_hall petrol_station orthodox_church gurdwara`.

Known limits of the measurements:
- The 144 places were chosen by me: mostly big cities, few villages. Farm and village types stand on few outlines (farm 294, barn 412, houses with a court 438).
- Storeys, roofs and materials come only from buildings where a mapper wrote them. Towns with careful mappers (mostly Europe and North America) count more. Walls and roof cover are the least fair: elsewhere use the materials of `countries.yaml`.
- Slabs, towers, shophouses and the like have no class in the data. They were found by a rule on shape and storeys (`shape:` in the file), so their storey range follows the rule.
- Many outlines come from satellite images. Houses that touch can be drawn as one, and huts can be missing.
- The front garden is not measured: only the distance to the centre line of the road is.
- An Indian census house can be a part of a building, so shops and workshops for India are too many as buildings.
- The petrol stations of the USA and China, and the mosque counts, were read in news reports, not at the office that counted.

**The mix was looked at, not tested against counts.** For 19 places I read the result and corrected weights that were plainly wrong. A real test would compare the mix with the buildings of places that were not used here.

## For the main session

1. To use: country and town or country side give the shares; density shifts them; `weight * when` splits a class into types. `homes()` and `others()` in the tool do this in 40 lines.
2. `when.dens` is people per km2 within 1 km, not the country's density.
3. `per` counts buildings for people who live around. Offices, factories and malls stand together: the number is right for a city, not for each block.
4. `building_types.yaml` has the form of a group tree with `extends`, but not the fields of the object tree (`size_m`, `where`, families). To list it in `data/earth.yaml`, `tools/check-objects.mjs` needs a rule for it.
5. The colours and materials of one country stay in `countries.yaml` and in `house_types` of `docs/features/buildings.yaml`. The types here say what the building is.

## Licences

| source | used for | terms |
| --- | --- | --- |
| Overture Maps buildings and roads, 2026-12-16 (OpenStreetMap contributors, Microsoft, Google, Esri) | sizes, streets, measured fields of the types | ODbL 1.0: name the source; a database made from it stays under ODbL |
| World Bank Open Data | society | CC BY 4.0 |
| World Bank Microdata Library, public answer counts | homes, 41 countries | free with credit |
| Eurostat; OECD housing database HM1.5 | homes, households, vehicles | CC BY 4.0 |
| Afrobarometer; DHS Program; IBGE | homes, households, vehicles | free with credit |
| UN DESA household size 2022 | households | CC BY 3.0 IGO |
| GeoNames | country codes and areas | CC BY 4.0 |
| Statistics Canada | homes | Open Licence |
| US Census; US EIA (CBECS 2018); World Factbook | homes, buildings by use, religions | public domain |
| Wikipedia, vehicles per capita, and one table of homes | cars; homes of one country | CC BY-SA 4.0: share alike |
| Census of India 2011, other census offices, FuelsEurope, WHO, news reports | single figures with link | figures only |

`building_sizes.json` and `building_streets.json` should carry the ODbL note if they are given away; they name it in `licence`.

**Not used, because the terms forbid free reuse:** GEM exposure data (non-commercial), WHO vehicle data (CC BY-NC-SA), IPUMS (no passing on). GEM is source 1 of `docs/features/buildings.yaml` already: worth a look before that table is used further.
