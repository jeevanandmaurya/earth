# One connected Earth

Aim: a few root facts, and everything you see follows from them.

```
root facts   income per person, people, share living in towns          (web/src/model.js ROOTS)
   -> facts  jobs, births, age, household, electricity, cars, slums     12 links
   -> places people in town and country, height, ground under roofs, lamp light
   -> things vehicles, streets, stalls, animals, wear, towers           48 links
```

- `tools/fit-model.mjs` learns the links from the differences between 217 countries **within** their regions and writes `data/facts/links.json`. Run it after changing country data, then `tools/build-tree.mjs`.
- A link stays only if it foretells countries it has not seen better than 99 of 100 sets of numbers dealt out by chance (skill above .133, from 1500 deals; 300 deals gave anything from .12 to .15). Lamp light is tested on 81 countries (1 in 2000 by chance).
- `grown(tree, changes)` rewrites the country numbers before anything is built, so nothing downstream asks whether there was a change. Without a change the measured tree itself is used.
- Address: `?if=IND.income*3,world.pop*1.2,CHN.urban+10`. Desktop: left panel, "What if". What it builds is not kept on the device.

## What it is not
- Not a forecast. It shows what usually goes together today, not what causes what.
- The country facts are measured (World Bank and others). Most street, vehicle and house settings are our own estimates per country, so those links are only as good as the estimates.
- 159 of the 207 settings tried did not pass. They stay as they are per country: among them street lamps (height, spacing), overhead line styles, most yard and garden settings, solar panels, air conditioning.
- Dress, faith, signs, road markings and roof shapes are left to culture on purpose. Money does not decide them.
- Unemployment and motorcycles per person have no link. Motorcycles were tried and failed.
- Country numbers only: rich and poor quarters of one city differ by density and height, not by their own income.
- The town plan (streets) stays where it is. Towns get denser, higher and a little fuller; they do not get new streets.

## Things that follow from the model since 28 December 2026
| Thing | How many, and how it looks, follows from | Limits |
|---|---|---|
| Railways: ballast, sleepers, rails, wires, barriers, platforms | country tables; double tracks also from cars per head; the towns they pass | the lines are Natural Earth 1:10m, some hundred metres to a kilometre off the real ones |
| Tunnel mouths | real tunnels of the main roads, where the hill rises over them | the ground is not cut open, so a mouth can stand a little free |
| Burial grounds | how many Christians and Muslims live there | other beliefs have none yet |
| Playgrounds, pitches | children, people, cars per head | not at their real spots |
| Building sites | people, births | not at their real spots |
| Waterfalls and rapids | the measured height of the river | only where the river data knows the drop; Niagara and the Angel Falls are not in it |
| Wear of walls and roofs | decade of building, income, climate | the decade is known for 1980 to 2020; older is one class |
| Empty houses (boards, broken panes, ivy, no light) | births, share of old people, people per km² | shares are estimates |
| Industrial areas (halls, tanks, chimneys, containers) | share of workplaces on the ground and height of buildings (satellite), jobs in industry | one yard is one hall or two |
| Rooms behind windows | chance, kind of facade | not yet by income |
| Tram lines | size of the city, country | in main streets of towns only; which street is chance |
| Cycle lanes and paths | country | shares are estimates |

## What is still missing from the world
Standing things come first, moving things after them.

| Group | Not there at all | Follows from |
|---|---|---|
| Transport | airports | income, people per km² |
| Land use | quarries and mines | rock |
| Age and decay | ruins without a roof | growth, income |
| Water | puddles, icebergs | rain, cold |
| Time | the world of 1975 or 2050 | people and income by year |
| Moving: traffic, walkers, trains, planes | all of it | cars, jobs, hour |
| Moving: weather | falling snow, lightning, dust storms, rainbows, tides | climate, moon |
| Moving: air | smoke and steam from kitchens, chimneys and works | electricity, jobs, cold |
| Moving: sound | all of it | everything above |

## Checked against 249 measured places (28 December 2026)

`data/facts/density.json` counts buildings and roofs on squares of 500 m (Overture). 249 of its 310 squares have no large holes in the source. Our number of buildings over the real one, where the map of roofs says more than 16 %:

| Region | before | now |
|---|---|---|
| USA, Canada, Australia | 1.50 | 1.28 (USA alone 1.71 -> 1.44) |
| South Asia | 1.23 | 1.19 |
| Latin America | 1.23 | 1.14 |
| Europe | 1.23 | 1.17 |
| Arab world | 1.19 | 1.12 |
| Japan, Korea, Taiwan | 1.21 | 1.12 |
| South-east Asia | 1.18 | 1.15 |
| Africa | 1.08 | 0.95 |
| Eastern Europe, Central Asia | 0.99 | 0.91 |

All places together: 1.01 before, 0.99 now. A single place is still off by a factor of 1.5 (middle value). Where the map of roofs says less than 16 % we have a fifth to a quarter too few houses; the measured squares were chosen where people live, so part of that is the choice.

- Compare by what the app knows (its own height, roofs, region), never by the measured value: sorted by the truth every estimate looks wrong at both ends.
- The square "chicago_sub" of building_counts.json lies on Midway airport. It says nothing about suburbs.
- `Terrain.work`: the share of workplaces is known for 1.2 km; inside, work and homes lie in quarters of some 500 m. `Terrain.quay`: within reach of a harbour with cranes, bulk or oil, where satellites see workplaces, nobody lives.
- People are not worked out from the roofs of halls (`settled` gets the roofs of homes only).
- Offices against halls follow the height of the houses: as many of both at 9 m, ten times more offices at 17 m.
- Sizes of houses by region (`in` of building_types.yaml) are used for choosing a type. They do not change the plots: the street patterns carry that already, a second correction showed no gain.
- Schools and supermarkets have ground of their own (grounds.yaml), except where more than some 20 000 people live on a km2.

Open: great inland works (Duisburg) still have flats among them; US suburbs 1.4 times too many houses.
