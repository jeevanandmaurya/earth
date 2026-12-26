# Land colour from facts

The colour of land is computed from what is there: plant cover, soil, rock, sand, rain, warmth, greenness, snow. No satellite colour is an input. The satellites only teach the rules on training areas and examine the result on areas never used for training.

Second version, 26 December 2026. Work in a folder that holds `facts/*.npz` (branch `facts`, `facts/v1`) and `col/*` (branch `colours`, `colours/v1`), then run `world2.py` (facts as a table), `fit2.py 3e-4 60` (rules), `final2.py` (snow, scores, maps). `table.py` scores a plain climate table, `size.py` measures how small the facts pack.

One rule per surface (tree, shrub, grass, crop, built, bare, wetland, mangrove, moss, water): log colour = base + effects of facts (`rules.npz`: A learned from measured pure surfaces only, B corrected on training blocks of the map). A cell is the mixture of its surfaces by share, then snow and ice (`snow_rule.npz`).

Middle colour difference (Lab) to true colour on unseen blocks:

| | January | April | July | October |
|---|---|---|---|---|
| all land, generated | 3.9 | 3.7 | 2.6 | 3.3 |
| all land, satellite picture in the app | 9.8 | 9.2 | 10.0 | 10.2 |
| snow-free, rules from pure surfaces only | 4.3 | 4.3 | 3.9 | 4.1 |
| snow-free, rules corrected on the map | 3.2 | 3.2 | 2.5 | 3.2 |
| snow-free, the same without any greenness map | 3.7 | 4.0 | 3.3 | 4.0 |
| snow-free, one mean colour per climate zone | 6.3 | 5.8 | 5.4 | 5.6 |

Weak: patterns inside deserts (kind of sand and iron are not in the facts), Horn of Africa, snow in Siberia, Alaska and mountains, salt pans. Winter: 12 % of the land is off by more than 10. `greenness` is itself measured by satellite.

Size: 11.5 MB at 11 km, 3.7 MB at 22 km (the four season pictures are 3.6 MB). The score at 22 km has not been measured. Not in the app yet.
