# Facts about things: what stands along streets, in towns and outside them

Two files of facts for a real-scale Earth, for another session to connect:

- `data/facts/things.json`: how dense about 100 kinds of things are in every country, what shapes and materials they have, and how buildings look. Counted from Overture Maps 2026-12-16.0 and the OpenStreetMap planet of 21 December 2026.
- `data/facts/statistics.json`: published statistics by country, newest year of each (animals, crops, vehicles, household goods, walls and floors, religion, railways, ships, road traffic, parking).

Nothing is estimated by us. What no open source gives is missing and listed under [Gaps](#gaps) and in `gaps` of the statistics file.

Test: `python pipeline/thing_facts/check.py` (needs only the repository).

## How the densities are made

The world is cut into squares of 1 km (the equal-area grid of the Global Human Settlement Layer).

| list | square | which squares | density |
|---|---|---|---|
| `along_streets` | 1 km | in towns (degree of urbanisation 21 or more), at least 500 m of street | per km of street (primary to living street, both sides together) |
| `by_people` | 5 km | at least 5,000 people | per 10,000 people |
| `outside_towns` | 10 km | at least 25 km² of land outside towns | per 100 km² of that land |

**Different from the brief:** lists b and c use larger squares than 1 km. Schools, stadiums and lighthouses are so rare that a square of 1 km holds none or one, and the density of "squares that hold one" would then say nothing but "one".

A square speaks for a kind if it holds that kind **and at least three other kinds** of the same list. Lines, trees and sub-kinds are not counted as proof. For these squares the file gives the number, 25, 50 and 75 % of the density, and the km of street, people or km² in them. Next to it stands the plain total of the country. Under 20 squares the line is marked `thin` and names the smallest region of `countries.yaml` with enough squares; the value is the line of that region in the same list.

### How to read a line

```
"FRA": [squares, 25 %, 50 %, 75 %, total, street km (or 1000 people, or km2), careful squares, mean there, % of them that have it, density that 5 % of the squares pass]
"XXX": [squares, 25 %, 50 %, 75 %, total, "thin", region]
"YYY": [0, total, "thin", region]
```

`kinds_within` and `buildings` keep their words once in `names`; a line is then number tagged, place in `names`, %, place, %, and so on. Colours have the middle hex colour after each %.

### Which number to use

**Do not spread the middle density over every street.** It is the density where the thing exists. Use one of these (and for common things the tenth number, see the tests below):

1. *The mean of the careful squares* (8th number) for how many there are on an average town street. Careful squares hold many other kinds (8 for streets and people, 5 outside towns), with or without this one, so squares without it count as zero.
2. *The share* (9th number) to decide whether a square has the thing at all, then 25 to 75 % for how dense it is there.

## What bias is left

1. **Too dense for rare kinds.** The rule "holds the kind" leaves out squares that were mapped with care and really have none. The careful mean corrects this.
2. **Too thin for common kinds.** A square with four kinds mapped is not a square with everything mapped. One bench proves that somebody mapped a bench, not all benches. Tests below.
3. **Centres before suburbs.** Mapped squares are more often city centres, tourist places and rich countries.
4. **Habits of mapping.** Hydrants, street lamps, trees and cabinets come in local waves or from imports of city lists. The country total depends on that more than on the streets.
5. **Shares are of tagged things.** Most towers, benches and roofs carry no such tag, and odd things are tagged more readily than plain ones. Shares are more reliable than densities, but not a sample.

### Tested on three cities with their own lists

`bias.py` compares squares wholly inside the city. "Mapped" is OpenStreetMap against the city's list.

| city | kind | on the city's list | mapped | list, per km (middle square) | method 25 / 50 / 75 % | careful mean | passed by 5 % of squares |
|---|---|--:|--:|--:|--:|--:|--:|
| Paris | tree | 167,266 | 84 % | 123 | 70.63 / 96.07 / 139.31 | 104.68 | 243.28 |
| Paris | street_lamp | 144,181 | 20 % | 87.4 | 2.67 / 9.25 / 36.29 | 21.86 | 69.68 |
| Paris | drinking_water | 1,045 | 91 % | 0.8 | 0.41 / 0.73 / 1.03 | 0.7 | 1.72 |
| New York | tree_street | 590,032 | 5 % | 64.79 | 0.68 / 2.12 / 5.21 | 3.33 | 19.38 |
| New York | fire_hydrant | 97,584 | 8 % | 10.55 | 0.24 / 0.62 / 1.31 | 0.94 | 3.77 |
| New York | bus_stop_shelter | 3,065 | 90 % | 0.25 | 0.17 / 0.3 / 0.49 | 0.32 | 1.05 |
| New York | waste_basket | 18,605 | 26 % | 0.89 | 0.13 / 0.38 / 1.32 | 0.57 | 4.2 |
| New York | bicycle_parking | 36,340 | 24 % | 1.94 | 0.16 / 0.41 / 1.17 | 1.02 | 4.95 |
| Vancouver | tree | 166,770 | 22 % | 119.61 | 9.71 / 17.64 / 35.72 | 27.04 | 131.61 |
| Vancouver | street_lamp | 52,592 | 7 % | 37.13 | 0.88 / 2.09 / 4.36 | 2.68 | 7.66 |
| Vancouver | fire_hydrant | 5,857 | 33 % | 4.22 | 0.46 / 1.04 / 2.27 | 1.46 | 5.91 |
| Vancouver | drinking_water | 246 | 91 % | 0.14 | 0.12 / 0.18 / 0.36 | 0.17 | 1.17 |

Sources: [Paris](https://opendata.paris.fr) (ODbL), [New York](https://opendata.cityofnewyork.us) (street trees of 2015), [Vancouver](https://opendata.vancouver.ca) (Open Government Licence).

- **Where people look for a thing, it is mapped**: drinking water and bus shelters are about 90 % complete, and the method lands near the truth.
- **What is everywhere is hardly mapped**: lamps 7 to 20 %, hydrants 8 to 33 %, street trees of New York 5 %. Here the middle density is **4 to 30 times too low** and the careful mean also too low, even in cities full of mappers. Only an import (trees of Paris) makes them right.
- That is why lines of `along_streets` with 100 squares or more have a tenth number: **the density that 5 % of the squares pass**, the best mapped ones. For lamps it is 28 per km in Germany, 30 in France, 42 in Great Britain; the lists say 37 (Vancouver) and 87 (Paris). For hydrants it is 10 in Germany and 5 in the USA; the lists say 4 and 11.
- In the table the 5 % number is right to within a factor of 3 for lamps and hydrants, except lamps in Vancouver, where hardly any are mapped. For street trees of New York it is still three times too low. For drinking water, shelters, baskets and bicycle stands it is **too high**, by 2 to 8 times.

**So:** use the tenth number for lamps, hydrants, trees, utility poles, cabinets, bollards, fences, walls and hedges; the careful mean for everything else. In countries with little mapping (most of Africa and Asia) both are floors, not truths. The benches of New York's list were not compared, as it has only those of the transport department.

## What there is, by kind

*Own value*: 20 squares or more. *Thin*: 1 to 19 squares, the value of the region is named too. *Only region*: the country has some, but no square that counts. *No value*: nothing mapped, or no region has enough either.

Of 223 countries and territories in `countries.yaml`:

| list | kind | own value | thin | only region | no value | things in the world (m for lines, ha for areas) |
|---|---|--:|--:|--:|--:|--:|
| along_streets | bench | 103 | 84 | 25 | 11 | 3,479,514 |
| along_streets | waste_basket | 96 | 86 | 8 | 33 | 1,281,538 |
| along_streets | recycling | 78 | 83 | 31 | 31 | 596,195 |
| along_streets | fire_hydrant | 78 | 71 | 19 | 55 | 2,585,319 |
| along_streets | bus_stop | 152 | 51 | 11 | 9 | 4,226,507 |
| along_streets | bus_stop_shelter | 121 | 60 | 7 | 35 | 920,243 |
| along_streets | bus_stop_no_shelter | 111 | 66 | 8 | 38 | 950,699 |
| along_streets | traffic_signals | 132 | 60 | 5 | 26 | 2,037,979 |
| along_streets | crossing | 153 | 54 | 10 | 6 | 13,835,289 |
| along_streets | speed_hump | 120 | 61 | 18 | 24 | 1,344,994 |
| along_streets | bicycle_parking | 84 | 71 | 33 | 35 | 963,664 |
| along_streets | street_lamp | 103 | 68 | 22 | 30 | 6,875,557 |
| along_streets | post_box | 71 | 97 | 17 | 38 | 415,653 |
| along_streets | telephone | 65 | 106 | 25 | 27 | 74,014 |
| along_streets | vending_machine | 69 | 80 | 24 | 50 | 376,523 |
| along_streets | kiosk | 97 | 80 | 16 | 30 | 104,717 |
| along_streets | cafe_outdoor | 88 | 85 | 19 | 31 | 91,775 |
| along_streets | restaurant_outdoor | 101 | 91 | 14 | 17 | 240,779 |
| along_streets | street_cabinet | 53 | 72 | 23 | 75 | 340,141 |
| along_streets | bollard | 83 | 78 | 20 | 42 | 1,044,671 |
| along_streets | tree | 146 | 65 | 9 | 3 | 35,197,336 |
| along_streets | tree_street | 139 | 69 | 5 | 10 | 10,609,158 |
| along_streets | tree_row | 112 | 71 | 27 | 13 | 305,707,274 |
| along_streets | utility_pole | 86 | 73 | 34 | 30 | 21,399,531 |
| along_streets | power_pole | 98 | 70 | 25 | 30 | 21,085,696 |
| along_streets | billboard | 72 | 73 | 18 | 60 | 122,591 |
| along_streets | advertising_column | 26 | 47 | 5 | 145 | 31,550 |
| along_streets | fountain | 105 | 80 | 17 | 21 | 202,983 |
| along_streets | drinking_water | 95 | 81 | 25 | 22 | 367,705 |
| along_streets | guard_rail | 56 | 65 | 30 | 72 | 43,500,655 |
| along_streets | fence | 143 | 64 | 14 | 2 | 1,432,109,155 |
| along_streets | wall | 156 | 52 | 13 | 2 | 557,507,543 |
| along_streets | hedge | 87 | 86 | 35 | 15 | 526,732,422 |
| along_streets | flagpole | 67 | 109 | 16 | 31 | 215,756 |
| along_streets | clock | 52 | 85 | 7 | 79 | 36,407 |
| along_streets | surveillance | 78 | 81 | 12 | 52 | 599,812 |
| by_people | school | 155 | 59 | 5 | 4 | 813,357 |
| by_people | kindergarten | 85 | 99 | 5 | 34 | 148,258 |
| by_people | hospital | 136 | 75 | 6 | 6 | 84,755 |
| by_people | worship | 159 | 57 | 5 | 2 | 1,630,529 |
| by_people | worship:christian | 139 | 72 | 6 | 6 | 988,255 |
| by_people | worship:muslim | 97 | 87 | 5 | 34 | 295,340 |
| by_people | worship:buddhist | 28 | 64 | 9 | 122 | 112,908 |
| by_people | worship:hindu | 19 | 75 | 3 | 126 | 57,579 |
| by_people | worship:jewish | 20 | 96 | 6 | 101 | 8,110 |
| by_people | worship:shinto | 1 | 39 | 3 | 180 | 41,437 |
| by_people | worship:sikh | 6 | 47 | 2 | 168 | 1,976 |
| by_people | worship:taoist | 6 | 20 | 0 | 197 | 8,910 |
| by_people | worship:confucian | 2 | 9 | 1 | 211 | 324 |
| by_people | worship:jain | 1 | 13 | 0 | 209 | 691 |
| by_people | worship:bahai | 1 | 46 | 1 | 175 | 197 |
| by_people | worship:spiritist | 0 | 1 | 0 | 222 | 4 |
| by_people | worship:animist | 0 | 14 | 0 | 209 | 138 |
| by_people | worship:caodaism | 1 | 4 | 0 | 218 | 222 |
| by_people | worship:tenrikyo | 1 | 3 | 0 | 219 | 515 |
| by_people | cemetery | 141 | 70 | 9 | 3 | 710,083 |
| by_people | playground | 102 | 102 | 7 | 12 | 803,509 |
| by_people | pitch | 159 | 56 | 6 | 2 | 2,748,799 |
| by_people | pitch:soccer | 155 | 58 | 6 | 4 | 658,816 |
| by_people | pitch:tennis | 113 | 99 | 3 | 8 | 586,653 |
| by_people | pitch:basketball | 125 | 86 | 4 | 8 | 353,370 |
| by_people | pitch:baseball | 36 | 105 | 11 | 71 | 172,967 |
| by_people | pitch:volleyball | 73 | 108 | 6 | 36 | 38,950 |
| by_people | pitch:beachvolleyball | 39 | 97 | 19 | 68 | 39,686 |
| by_people | pitch:american_football | 9 | 77 | 1 | 136 | 24,756 |
| by_people | pitch:cricket | 12 | 85 | 9 | 117 | 16,635 |
| by_people | pitch:rugby | 14 | 57 | 3 | 149 | 3,278 |
| by_people | pitch:skateboard | 56 | 77 | 2 | 88 | 27,278 |
| by_people | pitch:equestrian | 35 | 93 | 8 | 87 | 91,041 |
| by_people | pitch:athletics | 43 | 97 | 8 | 75 | 35,438 |
| by_people | pitch:handball | 34 | 95 | 4 | 90 | 10,541 |
| by_people | stadium | 112 | 92 | 7 | 12 | 44,419 |
| by_people | supermarket | 144 | 70 | 5 | 4 | 498,417 |
| by_people | fuel | 153 | 63 | 4 | 3 | 570,612 |
| by_people | marketplace | 137 | 71 | 4 | 11 | 100,197 |
| by_people | construction | 115 | 86 | 11 | 11 | 274,847 |
| by_people | industrial | 145 | 71 | 4 | 3 | 14,969,390 |
| by_people | water_tower | 106 | 82 | 12 | 23 | 168,521 |
| by_people | castle | 70 | 118 | 16 | 19 | 59,869 |
| by_people | ruins | 77 | 113 | 24 | 9 | 189,777 |
| by_people | monument | 103 | 101 | 11 | 8 | 71,920 |
| by_people | memorial | 101 | 105 | 8 | 9 | 526,981 |
| by_people | townhall | 117 | 80 | 10 | 16 | 178,409 |
| by_people | railway_station | 93 | 57 | 4 | 69 | 120,015 |
| outside_towns | wind_turbine | 40 | 66 | 43 | 74 | 461,061 |
| outside_towns | comm_mast | 68 | 101 | 45 | 9 | 323,248 |
| outside_towns | comm_tower | 77 | 111 | 34 | 1 | 307,030 |
| outside_towns | mobile_phone_tower | 58 | 87 | 46 | 32 | 266,211 |
| outside_towns | water_well | 53 | 100 | 44 | 26 | 434,517 |
| outside_towns | windmill | 25 | 35 | 23 | 140 | 12,615 |
| outside_towns | windpump | 8 | 23 | 7 | 185 | 4,891 |
| outside_towns | silo | 48 | 98 | 45 | 32 | 374,685 |
| outside_towns | storage_tank | 66 | 110 | 45 | 2 | 896,612 |
| outside_towns | greenhouse | 43 | 76 | 43 | 61 | 234,884 |
| outside_towns | solar_field | 45 | 95 | 64 | 19 | 1,883,679 |
| outside_towns | oil_pump | 22 | 47 | 13 | 141 | 340,185 |
| outside_towns | chimney | 49 | 89 | 55 | 30 | 119,773 |
| outside_towns | cooling_tower | 4 | 53 | 10 | 156 | 4,344 |
| outside_towns | lighthouse | 21 | 70 | 52 | 80 | 14,510 |
| outside_towns | wayside_cross | 40 | 52 | 20 | 111 | 282,219 |
| outside_towns | wayside_shrine | 33 | 48 | 26 | 116 | 176,791 |
| outside_towns | beehive | 28 | 47 | 22 | 126 | 69,886 |
| outside_towns | hunting_stand | 32 | 36 | 9 | 146 | 314,815 |
| outside_towns | power_tower | 89 | 84 | 20 | 30 | 18,705,608 |
| outside_towns | greenhouse_building | 62 | 85 | 53 | 23 | 145,282 |

| shares | countries with 300 or more | thin (30 to 299) | none |
|---|--:|--:|--:|
| power_tower/design | 115 | 23 | 85 |
| power_tower/structure | 92 | 23 | 108 |
| power_tower/material | 76 | 37 | 110 |
| power_pole/design | 37 | 27 | 159 |
| power_pole/structure | 19 | 21 | 183 |
| power_pole/material | 71 | 44 | 108 |
| utility_pole/material | 29 | 26 | 168 |
| traffic_signals/traffic_signals | 80 | 65 | 78 |
| crossing/crossing | 129 | 62 | 32 |
| crossing/crossing:markings | 107 | 59 | 57 |
| crossing/crossing:island | 79 | 43 | 101 |
| bench/material | 67 | 43 | 113 |
| street_lamp/lamp_mount | 66 | 39 | 118 |
| fence/fence_type | 80 | 70 | 73 |
| wall/wall | 61 | 59 | 103 |
| wall/material | 57 | 60 | 106 |
| bollard/bollard | 46 | 23 | 154 |
| bollard/material | 36 | 30 | 157 |
| bus_stop/shelter | 95 | 60 | 68 |
| fire_hydrant/fire_hydrant:type | 56 | 34 | 133 |
| fire_hydrant/colour | 30 | 27 | 166 |
| post_box/post_box:type | 15 | 15 | 193 |
| post_box/colour | 11 | 14 | 198 |
| bicycle_parking/bicycle_parking | 51 | 36 | 136 |
| waste_basket/material | 37 | 31 | 155 |
| vending_machine/vending | 45 | 35 | 143 |
| communication_tower/man_made | 93 | 83 | 47 |
| mobile_phone_tower/tower:construction | 28 | 40 | 155 |
| storage_tank/content | 71 | 83 | 69 |
| advertising/advertising | 51 | 43 | 129 |
| surveillance/camera:mount | 46 | 34 | 143 |
| street_cabinet/street_cabinet | 16 | 28 | 179 |
| worship/religion | 154 | 51 | 18 |
| worship/denomination | 116 | 73 | 34 |
| castle/castle_type | 14 | 42 | 167 |
| memorial/memorial | 59 | 42 | 122 |
| wayside_shrine/material | 3 | 8 | 212 |
| wayside_cross/material | 13 | 18 | 192 |
| chimney/material | 7 | 23 | 193 |
| pitch/surface | 85 | 73 | 65 |
| tree/leaf_type/towns | 112 | 45 | 66 |
| tree/leaf_type/elsewhere | 94 | 41 | 88 |
| tree/genus/towns | 48 | 36 | 139 |
| tree/genus/elsewhere | 41 | 25 | 157 |
| tree/species/towns | 52 | 41 | 130 |
| tree/species/elsewhere | 39 | 34 | 150 |
| buildings: roof_shape | 128 | 56 | 39 |
| buildings: roof_material | 85 | 39 | 99 |
| buildings: facade_material | 114 | 40 | 69 |
| buildings: roof_color | 94 | 52 | 77 |
| buildings: facade_color | 72 | 42 | 109 |
| buildings: num_floors | 189 | 26 | 8 |


Counted but left out of the file to keep it under 1.5 MB, as nobody asked for them: `advertising`, `artwork`, `atm`, `bicycle_rental`, `charging_station`, `farmyard`, `gate`, `information`, `park`, `parking`, `pitch:badminton`, `pitch:boules`, `pitch:bowls`, `pitch:field_hockey`, `pitch:fitness`, `pitch:futsal`, `pitch:gaelic_games`, `pitch:golf`, `pitch:hockey`, `pitch:ice_hockey`, `pitch:multi`, `pitch:netball`, `pitch:padel`, `pitch:running`, `pitch:shooting`, `pitch:softball`, `pitch:table_tennis`, `quarry`, `toilets`, `traffic_calming`, `waste_disposal`, `watchtower`. `write.py` puts them back if its list is shortened.

## Published statistics

| table | rows | newest year | source | licence |
|---|--:|--:|---|---|
| `livestock`: Live animals, beehives, and the land they have | 195 | 2024 | FAO, FAOSTAT: Crops and livestock products; Land use, <https://www.fao.org/faostat/en/#data/QCL> | CC BY 4.0 |
| `crops`: The twelve crops with the largest harvested area | 197 | 2024 | FAO, FAOSTAT: Crops and livestock products, <https://www.fao.org/faostat/en/#data/QCL> | CC BY 4.0 |
| `vehicles_asia`: Registered motor vehicles by type, Asia and the Pacific | 42 | 2025 | Asian Transport Observatory, National Database, from national statistics, <https://asiantransportoutlook.com/snd/> | CC BY 4.0 |
| `vehicles_europe`: Registered passenger cars, motorcycles, mopeds and buses, Europe | 42 | 2024 | Eurostat: road_eqs_carpda, road_eqs_mopeds, road_eqs_busveh, <https://ec.europa.eu/eurostat/databrowser/view/road_eqs_carpda> | CC BY 4.0 |
| `vehicles_per_1000`: Vehicles in use per 1000 inhabitants by type | 54 | 2024 | OECD / International Transport Forum: Transport equipment indicators, <https://data-explorer.oecd.org/?df[id]=DSD_INDICATORS%40DF_EQUIPMENT> | CC BY 4.0 |
| `household_goods`: Households that own a bicycle, motorcycle, car, cart, ... | 77 | 2024 | The DHS Program Indicator Data API, The Demographic and Health Surveys (DHS) Program. ICF. Originally funded by USAID, <https://api.dhsprogram.com> | free with this citation (terms of the API) |
| `floors`: Households by floor material | 77 | 2024 | The DHS Program Indicator Data API, The Demographic and Health Surveys (DHS) Program. ICF. Originally funded by USAID, <https://api.dhsprogram.com> | free with this citation (terms of the API) |
| `piped_water_surveys`: Households with piped water, surveys | 77 | 2024 | The DHS Program Indicator Data API, The Demographic and Health Surveys (DHS) Program. ICF. Originally funded by USAID, <https://api.dhsprogram.com> | free with this citation (terms of the API) |
| `electricity`: People with electricity | 213 | 2024 | World Bank, World Development Indicators EG.ELC.ACCS.ZS (SDG 7 tracking), <https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS> | CC BY 4.0 |
| `religion`: Religions | 201 | 2026 | CIA, The World Factbook, as JSON by factbook.json, <https://github.com/factbook/factbook.json> | public domain |
| `merchant_fleet`: Merchant ships by type and flag | 183 | 2024 | CIA, The World Factbook, as JSON by factbook.json, <https://github.com/factbook/factbook.json> | public domain |
| `railways`: Railway lines and how much of them is electrified | 135 | 2024 | CIA, The World Factbook, as JSON by factbook.json; Eurostat rail_if_line_tr where newer; Asian Transport Observatory INF-TTI-024 for electrified km in Asia, <https://github.com/factbook/factbook.json> , <https://ec.europa.eu/eurostat/databrowser/view/rail_if_line_tr> | public domain; CC BY 4.0 |
| `walls`: Homes by material of the outer walls | 79 | 2024 | United Nations Statistics Division, UNdata, Demographic Statistics Database (national censuses), <https://data.un.org/Data.aspx?d=POP&f=tableCode%3a298> | free to copy and pass on if UNdata is cited (conditions of use) |
| `piped_water_census`: Homes by water supply | 94 | 2024 | United Nations Statistics Division, UNdata, Demographic Statistics Database (national censuses), <https://data.un.org/Data.aspx?d=POP&f=tableCode%3a282> | free to copy and pass on if UNdata is cited (conditions of use) |
| `dwellings`: Households by type of housing unit | 87 | 2024 | United Nations Statistics Division, UNdata, Demographic Statistics Database (national censuses), <https://data.un.org/Data.aspx?d=POP&f=tableCode%3a302> | free to copy and pass on if UNdata is cited (conditions of use) |
| `dwellings_europe`: People by type of home | 34 | 2024 | Eurostat: ilc_lvho01 (EU-SILC), <https://ec.europa.eu/eurostat/databrowser/view/ilc_lvho01> | CC BY 4.0 |
| `vehicle_km_europe`: Vehicle-kilometres on the roads of a country by type | 24 | 2024 | Eurostat: road_tf_vehmov, <https://ec.europa.eu/eurostat/databrowser/view/road_tf_vehmov> | CC BY 4.0 |
| `km_per_vehicle`: Average km a road motor vehicle drives a year, all types together | 28 | 2024 | OECD / International Transport Forum: Transport traffic indicators, <https://data-explorer.oecd.org/?df[id]=DSD_INDICATORS%40DF_TRAFFIC> | CC BY 4.0 |
| `vehicle_miles_gb`: Vehicle-miles by type, Great Britain | 1 | 2025 | Department for Transport, Road traffic statistics, <https://roadtraffic.dft.gov.uk/downloads> | Open Government Licence v3.0 |
| `car_colours`: Passenger cars by colour | 5 | 2026 | Vehicle registers: RDW (NLD, CC0), Traficom (FIN, CC BY 4.0), NZ Transport Agency (NZL, CC BY 4.0), South Australia (AUS, CC BY 4.0), New York State DMV (USA, Open NY terms of use), <https://opendata.rdw.nl/d/m9d7-ebf2> , <https://tieto.traficom.fi/fi/tietotraficom/avoin-data> , <https://opendata-nzta.opendata.arcgis.com> , <https://data.sa.gov.au/data/dataset/registered-vehicles-by-colour> , <https://data.ny.gov/d/w4pv-hbkt> | see source |
| `car_bodies`: Passenger cars by body | 5 | 2026 | Vehicle registers: RDW (NLD, CC0), Traficom (FIN, CC BY 4.0), NZ Transport Agency (NZL, CC BY 4.0), South Australia (AUS, CC BY 4.0), New York State DMV (USA, Open NY terms of use), <https://opendata.rdw.nl/d/m9d7-ebf2> , <https://tieto.traficom.fi/fi/tietotraficom/avoin-data> , <https://opendata-nzta.opendata.arcgis.com> , <https://data.sa.gov.au/data/dataset/registered-vehicles-by-colour> , <https://data.ny.gov/d/w4pv-hbkt> | see source |
| `fishing_fleet`: Fishing vessels by length | 42 | 2022 | OECD: Fishing fleet, <https://data-explorer.oecd.org/?df[id]=DSD_FISH_FLEET%40DF_FISH_FLEET> | CC BY 4.0 |
| `vehicle_km_thailand`: Vehicle-kilometres by type on the national highways of Thailand | 1 | 2018 | Ministry of Transport of Thailand, Transport Statistics 2018, table 1.3.1 (Department of Highways, Bureau of Traffic Safety), <https://datagov.mot.go.th/dataset/7c3d8945-fcb5-4f74-a69f-e757dd981bc1> | Open Data Common |
| `traffic_counts`: Classified traffic counts, share of each type of vehicle | 3 | see each row | see each row | see each row |
| `parking_occupancy`: Share of on-street parking places in use | 1 | 2026 | City of Seattle, Paid Parking Occupancy (Last 30 Days), <https://cos-data.seattle.gov/d/rke9-rsvs> | Public Domain |
| `own_parking`: Households or car users with a garage or an own parking place | 2 | see each row | see each row | see each row |
| `use_of_own_vehicles`: How much a private car or motorcycle is used | 1 | 2024 | Ministry of Transportation and Communications of Taiwan, survey on the use of private cars and motorcycles, <https://www.motc.gov.tw> | Open Government Data License |
| `stray_animals`: Animals without an owner on the streets | 1 | 2019 | Government of India, Department of Animal Husbandry and Dairying: 20th Livestock Census, by the Press Information Bureau, <https://pib.gov.in/PressReleasePage.aspx?PRID=1813802> | Free to reproduce with credit (Press Information Bureau) |

Left out because their licence forbids it or is not stated: WHO (registered vehicles by type; non-commercial), International Energy Agency (air conditioners), JICA and African Development Bank reports (traffic counts, no licence stated).

## Gaps

In the published statistics:

- Registered vehicles by type for Africa, Latin America, the Middle East and North America: the only collection for the world is of the WHO, whose data may not be used commercially. Only vehicles per 1000 people is given where the OECD, Eurostat or the Asian Transport Outlook has it.
- Cars by colour and body: only five open registers (Netherlands, Finland, New Zealand, South Australia, New York State). They are samples of rich countries; nothing for Asia, Africa, Latin America.
- Bicycles: only the share of households with one, from DHS surveys; no open source for Europe, North America, China or Japan.
- Air conditioners: the table by country is of the International Energy Agency, which does not allow it to be passed on. Left out.
- Satellite dishes, solar water heaters and roof tanks: no open source by country found.
- Roof material of homes: the DHS interface has walls only in part and roofs not at all; the census tables of the UN have no roofs. For shapes and materials seen from outside see roof_material in things.json.
- Fishing fleet: 42 countries report to the OECD; most of Africa, South Asia and the Pacific is missing, and so are boats without a register.
- Stray dogs: only the count of India (2019). Other numbers in circulation are guesses and were left out.
- Vehicle-kilometres by type: Europe, Great Britain and the highways of Thailand only. Nothing open for the United States (the table of the FHWA could not be loaded), China, India, Africa, Latin America.
- Classified traffic counts: three open ones (Mbarara, Nashik, New York). No open count of a rural road, and none with bicycles, cycle rickshaws and animal carts each apart. Counts of JICA, the World Bank and the African Development Bank exist in reports that do not state an open licence (Ouagadougou, Yaounde, Kigali, Kampala, Dhaka, Phnom Penh).
- Average km a year: the OECD number is for all motor vehicles together. No open number by type of vehicle by country; it can be worked out only where both vehicle-km and vehicles by type are given.
- Occupancy of on-street parking: Seattle only, and from payments.
- Households with a garage or own parking place: United States and Taiwan only.

In the counts:

- Countries with no value at all are in the table above, by kind.
- Relations of OpenStreetMap are read by Overture but not by `osm.py`, so a few large castles and marketplaces are missing.
- Water towers, silos and tanks inside towns are in no density of `outside_towns`, only in the total.
- `greenhouse` is mapped greenhouse land, `greenhouse_building` buildings that are greenhouses; the two can overlap and must not be added.
- Traffic signals per junction: a junction is a point where three street ends meet, so a crossing of two divided roads counts as four, and the share with signals is lower than people would count it.
- Colours are what mappers typed. Most are plain names (`red` is `#ff0000`), so the middle colour is often the pure one and should be softened for a picture.

## Making it again

All programs are in `pipeline/thing_facts/`; `THINGS_RAW` names a folder with 15 GB free, outside the repository. Times with 4 cores and 15 GB of memory.

| step | program | time |
|---|---|---|
| 1 | `grid.py`: countries, towns, people, land | 5 min |
| 2 | `overture.py infrastructure`, `land_use`, `land` | 7 min each |
| 3 | `osm.py`: what Overture leaves out (reads 96 GB) | 10 min |
| 4 | `gather.py` | 2 min |
| 5 | `streets.py`: street length, junctions, trees beside streets | 20 min |
| 6 | `buildings.py`: roofs, walls, floors, greenhouses | 30 min |
| 7 | `things.py`: densities and shares, then `write.py` writes `things.json` | 3 min |
| – | `published.py` with `by_hand.yaml`: `statistics.json` | 5 min |
| – | `bias.py` (cities), `summary.py` (table above), `check.py` (test) | 2 min |

Needs `pyarrow pandas numpy pyyaml rasterio fiona openpyxl` and gcc.

## Credits to show

© OpenStreetMap contributors and Overture Maps Foundation (ODbL). Global Human Settlement Layer, European Commission JRC (CC BY 4.0). Natural Earth. For the statistics: the source of each table that is used.
