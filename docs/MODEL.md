# One connected Earth

Aim: a few root facts, and everything you see follows from them.

```
root facts   income per person, people, share living in towns          (web/src/model.js ROOTS)
   -> facts  jobs, births, age, household, electricity, cars, slums     12 links
   -> places people in town and country, height, ground under roofs, lamp light
   -> things vehicles, streets, stalls, animals, wear, towers           53 links
```

- `tools/fit-model.mjs` learns the links from the differences between 217 countries **within** their regions and writes `data/facts/links.json`. Run it after changing country data, then `tools/build-tree.mjs`.
- A link stays only if it foretells countries it has not seen better than 99 of 100 sets of numbers dealt out by chance (skill above .121). Lamp light is tested on 81 countries (1 in 2000 by chance).
- `grown(tree, changes)` rewrites the country numbers before anything is built, so nothing downstream asks whether there was a change. Without a change the measured tree itself is used.
- Address: `?if=IND.income*3,world.pop*1.2,CHN.urban+10`. Desktop: left panel, "What if". What it builds is not kept on the device.

## What it is not
- Not a forecast. It shows what usually goes together today, not what causes what.
- The country facts are measured (World Bank and others). Most street, vehicle and house settings are our own estimates per country, so those links are only as good as the estimates.
- 146 of the 199 settings tried did not pass. They stay as they are per country: among them street lamps (height, spacing), overhead line styles, most yard and garden settings, solar panels, air conditioning.
- Dress, faith, signs, road markings and roof shapes are left to culture on purpose. Money does not decide them.
- Unemployment and motorcycles per person have no link. Motorcycles were tried and failed.
- Country numbers only: rich and poor quarters of one city differ by density and height, not by their own income.
- The town plan (streets) stays where it is. Towns get denser, higher and a little fuller; they do not get new streets.

## What is still missing from the world
Checked in the code on 28 December 2026.

| Group | Not there at all | Follows from |
|---|---|---|
| Movement | traffic that drives, people who walk, trains, planes | cars, jobs, hour |
| Transport | rails and stations (a railway is a coloured strip), trams, airports, cycle lanes, zebra crossings, tunnel mouths | income, people per km² |
| Weather you can see | wet streets and puddles, falling snow, lightning, dust storms, rainbows | climate, hour |
| Age and decay | buildings that age by their own year, abandoned houses, ruins, building sites | year built, income, growth |
| Land use | cemeteries, playgrounds, quarries and mines, industrial areas | people, jobs, rock |
| Water | waterfalls, rapids, tides, icebergs | slope, flow, moon |
| Air | smoke and steam from kitchens, chimneys and works | electricity, jobs, cold |
| Senses | sound, rooms behind windows | everything above |
| Time | the world of 1975 or 2050 | people and income by year |
