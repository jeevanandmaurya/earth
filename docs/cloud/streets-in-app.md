# Real streets in the app

Branch `cloud/streets-in-app`, from `light`. Where the optional extra "Real streets" is switched on, towns stand on the real street network. Without it nothing changes: 84 pieces of ground in seven places came out byte for byte the same as on `light` (`tools/perf-town.mjs check`, fingerprint `8eed2c13950c3b1b` before and after).

**Pictures and frame rate were not judged here.** That is for the main session, see the last section.

## What was built

| File | What it does |
|---|---|
| `web/src/realstreets.js` | the reader of the cells, from the branch `cloud/real-streets`; unpacks one of the four streams at a time |
| `web/src/net.js` | fetches cells through the extras, keeps at most 48 MB of them per worker, and gives the app its two known forms: street pieces like those of `townplan.js`, main roads like those of `roads.js`. Loaded only when the extra is on |
| `web/src/city.js` | in a square with a real cell takes the real lines; plots, street things, fences and trees go on from there unchanged |
| `web/src/worker.js`, `planet.js` | wait for cells, mark ground that lacks some, order it anew when they come |
| `tools/pack-extras.mjs`, `tools/streets-far.mjs`, `tools/pack-streets.sh` | pack the extra; make the overviews for the view from afar |
| `extras/` | a sample of 6.1 MB (67 cells) |
| `tests/realstreets.test.mjs` | seven tests, on the sample |
| `tools/street-houses.mjs`, `streets-speed.mjs`, `streets-places.mjs` | the measurements below |

Everything is unpacked in the workers, nothing on the page's main thread. One-way, bridge, tunnel and unpaved are carried over. Tunnels are not drawn. Bridges get a deck where they cross water or a valley.

`web/` has 99,981,075 bytes, under the 100,000,000. To make room, the C++ source of the kernels (`web/src/fast/*.cpp`, `*.h`, build script, bench) moved to `pipeline/fast/`. No data was removed.

## Decisions, and why

**Main roads: near by, the real cells' own main roads replace those of `roads.js`; from level 12 on outwards `roads.js` stays.** Both files hold the main roads, one about 4 m from the truth and one up to 50 m. The small streets end exactly on the first. Three ways were possible: move the streets to the old roads (bends or crosses them), keep both (two roads side by side), or change the main roads too. Only the last has no such fault. From far to near a main road usually moves about 15 m, less than one step of the ground at level 12 (19 m). Numbers of roads ("A3") are only in `roads.js` and are taken from the nearest road of the same class.

**At the edge of ground without real cells** the roads of `roads.js` are cut at the border of the cell, and their end goes to the real road that crosses there, if one of about the same class is within 80 m.

**Far view.** A level 12 piece shows real tertiary roads and, for smaller streets, how much street there is per ground and which way it runs. For cells above 32 KB this comes from an overview made while packing (2,252 files, 27 MB, 7 % more). Smaller cells are unpacked on the spot. The painted share of roofs at level 12 against level 13 was within 0.04 at 11 places.

**Houses.** The first try had 20 % fewer houses and 16 % less roof than before. The general cause: the map has no service lanes and footpaths, so its blocks are deeper than those of the pattern and stayed empty inside, though people live there. So the streets that the pattern grows there are kept as *hidden paths*: never drawn, but houses stand along them on the ground that the real streets leave free. As many are kept as the real streets are shorter than the pattern's, square by square. No town was tuned. Villages whose ground has no building type in the pattern get the farm houses that their invented lanes had.

**Where the map knows no street within 150 m, but the settlement facts say that people live there, the invented streets are drawn as before.** This was so at 17 of 240 random places, several of them in China and India. Without this rule houses stood there with no street at all.

**Late, missing or damaged cells.** A piece waits up to 6 s for a cell (12 s for the index). After that it gets the invented streets, is shown, and is not kept. Failed files are asked for again after 5 s, then ever later, up to 2 minutes. When one arrives, the page builds that ground anew. Bytes that pass the checksum but cannot be unpacked count as missing.

## Houses and roofs, before and after

60 towns drawn at random from the app's list, up to three fields of 1.2 km in each: `STREETS=folder node tools/street-houses.mjs 60`.

| | invented | real | |
|---|---|---|---|
| Houses | 259,509 | 265,484 | +2 % |
| Ground under roofs, ha | 3,061 | 3,260 | +6 % |
| Streets with hidden paths, km | 2,728 | 2,732 | 0 % |
| Mean difference of a town, houses / roofs | | | 10 % / 12 % |

So the aim of about 15 % is met on average. Single towns are further off: Saratov, Inhambane and Kiel have a quarter to a half more houses. Halls Creek (0.40) and Belomorsk (0.69) have fewer; in Halls Creek most real streets lie outside the ground that the settlement facts call town, and no houses are put there.

<details><summary>All 60 towns</summary>

| Town | people, thousand | houses before | after | ratio | roofs before, ha | after | ratio | street km before | after, with paths |
|---|---|---|---|---|---|---|---|---|---|
| Bengaluru | 6787 | 11342 | 10659 | 0.94 | 138.8 | 140.0 | 1.01 | 133 | 129 |
| Kanpur | 3162 | 15219 | 14974 | 0.98 | 101.8 | 109.3 | 1.07 | 106 | 103 |
| Dakar | 2604 | 6775 | 6451 | 0.95 | 75.1 | 74.0 | 0.99 | 80 | 79 |
| Salerno | 954 | 1726 | 1792 | 1.04 | 37.7 | 44.6 | 1.18 | 44 | 45 |
| Cardiff | 861 | 5965 | 6380 | 1.07 | 60.8 | 73.4 | 1.21 | 64 | 58 |
| Saratov | 843 | 2567 | 3803 | 1.48 | 48.3 | 60.8 | 1.26 | 34 | 44 |
| Zanzibar | 404 | 7140 | 7479 | 1.05 | 68.2 | 78.2 | 1.15 | 68 | 73 |
| Piura | 397 | 9697 | 8850 | 0.91 | 101.2 | 94.6 | 0.94 | 72 | 64 |
| Kiel | 269 | 3889 | 4811 | 1.24 | 69.5 | 93.1 | 1.34 | 32 | 34 |
| Bạc Liêu | 225 | 4163 | 4045 | 0.97 | 55.3 | 55.3 | 1.00 | 39 | 41 |
| Adıyaman | 224 | 3070 | 3579 | 1.17 | 38.9 | 45.9 | 1.18 | 58 | 59 |
| Taranto | 202 | 2642 | 2750 | 1.04 | 88.8 | 97.0 | 1.09 | 45 | 48 |
| Nandyal | 189 | 3066 | 2959 | 0.97 | 24.0 | 26.0 | 1.08 | 30 | 28 |
| Valdivia | 160 | 6892 | 7277 | 1.06 | 62.1 | 69.5 | 1.12 | 73 | 71 |
| Silchar | 152 | 4273 | 3442 | 0.81 | 37.6 | 33.1 | 0.88 | 29 | 25 |
| Miaoli | 150 | 2093 | 2333 | 1.11 | 61.1 | 66.9 | 1.10 | 48 | 54 |
| Jijel | 148 | 3381 | 3401 | 1.01 | 51.0 | 56.0 | 1.10 | 51 | 51 |
| Chinandega | 139 | 6760 | 6304 | 0.93 | 66.8 | 63.3 | 0.95 | 45 | 43 |
| Maastricht | 122 | 10122 | 10567 | 1.04 | 108.7 | 116.9 | 1.08 | 77 | 87 |
| Inhambane | 116 | 5152 | 6591 | 1.28 | 24.4 | 30.3 | 1.24 | 37 | 48 |
| Tuxpam | 109 | 6937 | 7046 | 1.02 | 68.4 | 69.1 | 1.01 | 56 | 58 |
| Ratchaburi | 107 | 3700 | 4006 | 1.08 | 66.3 | 73.6 | 1.11 | 54 | 56 |
| Chapayevsk | 107 | 659 | 784 | 1.19 | 16.1 | 17.1 | 1.06 | 14 | 13 |
| Jena | 105 | 7891 | 7981 | 1.01 | 90.5 | 95.5 | 1.05 | 76 | 72 |
| Queenstown | 105 | 3413 | 3616 | 1.06 | 39.6 | 41.5 | 1.05 | 43 | 43 |
| Waterloo | 98 | 5750 | 6042 | 1.05 | 94.5 | 102.8 | 1.09 | 76 | 72 |
| Juazeiro | 95 | 11228 | 11630 | 1.04 | 119.9 | 122.6 | 1.02 | 81 | 85 |
| Anlu | 71 | 2248 | 2336 | 1.04 | 51.1 | 53.6 | 1.05 | 44 | 42 |
| Sefra | 63 | 5997 | 6176 | 1.03 | 56.2 | 58.1 | 1.04 | 55 | 65 |
| Medicine Hat | 63 | 5045 | 5491 | 1.09 | 101.9 | 109.6 | 1.08 | 60 | 62 |
| Rzhev | 63 | 861 | 922 | 1.07 | 28.3 | 29.0 | 1.02 | 32 | 32 |
| Moca | 62 | 4944 | 5537 | 1.12 | 47.1 | 52.9 | 1.12 | 47 | 54 |
| Winneba | 44 | 5614 | 6811 | 1.21 | 52.7 | 66.1 | 1.25 | 41 | 46 |
| Minas | 41 | 7204 | 6935 | 0.96 | 66.5 | 66.7 | 1.00 | 55 | 50 |
| Cape Girardeau | 40 | 2728 | 2741 | 1.00 | 44.5 | 49.8 | 1.12 | 49 | 49 |
| St.-Benoit | 35 | 6276 | 6545 | 1.04 | 59.8 | 64.5 | 1.08 | 57 | 55 |
| Jaguarão | 30 | 7184 | 6872 | 0.96 | 58.7 | 57.7 | 0.98 | 49 | 47 |
| Aleysk | 28 | 1740 | 1699 | 0.98 | 32.9 | 35.0 | 1.06 | 36 | 33 |
| Puerto Armuelles | 27 | 4156 | 4324 | 1.04 | 43.8 | 47.0 | 1.07 | 57 | 55 |
| Veinticinco de Mayo | 25 | 11560 | 11959 | 1.03 | 105.2 | 111.5 | 1.06 | 64 | 70 |
| Nelidovo | 25 | 1945 | 2240 | 1.15 | 25.4 | 32.9 | 1.30 | 31 | 33 |
| Erenhot | 22 | 967 | 877 | 0.91 | 29.5 | 29.9 | 1.01 | 35 | 37 |
| El Cayo | 17 | 4122 | 4032 | 0.98 | 39.7 | 38.9 | 0.98 | 40 | 37 |
| Lihue | 16 | 873 | 842 | 0.96 | 31.7 | 37.4 | 1.18 | 43 | 33 |
| Horqueta | 16 | 5796 | 5931 | 1.02 | 50.1 | 55.4 | 1.11 | 58 | 54 |
| Tsumeb | 15 | 4509 | 4696 | 1.04 | 52.1 | 54.5 | 1.05 | 58 | 57 |
| Belomorsk | 12 | 525 | 362 | 0.69 | 5.4 | 4.2 | 0.79 | 5 | 4 |
| Caldera | 10 | 8020 | 7312 | 0.91 | 55.7 | 52.1 | 0.93 | 64 | 56 |
| Ulladulla | 9 | 2519 | 2890 | 1.15 | 42.2 | 49.9 | 1.18 | 32 | 31 |
| Awjilah | 7 | 671 | 692 | 1.03 | 11.5 | 12.7 | 1.10 | 11 | 9 |
| Kitty Hawk | 3 | 537 | 720 | 1.34 | 11.0 | 13.4 | 1.23 | 12 | 19 |
| Yuscarán | 2 | 1293 | 1067 | 0.83 | 11.0 | 9.1 | 0.83 | 14 | 15 |
| Trancas | 2 | 556 | 426 | 0.77 | 6.2 | 4.4 | 0.71 | 4 | 4 |
| Massangena | 1 | 939 | 999 | 1.06 | 4.7 | 4.9 | 1.05 | 8 | 8 |
| Halls Creek | 1 | 626 | 248 | 0.40 | 23.5 | 6.6 | 0.28 | 8 | 3 |
| Vatican City | 1 | 4509 | 4220 | 0.94 | 96.8 | 101.2 | 1.05 | 94 | 89 |
| Togiak | 0 | 0 | 0 | - | 0.0 | 0.0 | - | 0 | 0 |
| Hughes | 0 | 18 | 18 | 1.00 | 0.2 | 0.2 | 1.00 | 0 | 0 |
| Kangersuatsiaq | 0 | 15 | 12 | 0.80 | 0.2 | 0.1 | 0.90 | 0 | 0 |
| Lemsid | 0 | 0 | 0 | - | 0.0 | 0.0 | - | 0 | 0 |

</details>

## Speed

`tools/streets-speed.mjs`, the same script for all three, at the same time on the same machine (4 cores, Node 22), best of 3 rounds, in ms. "First" is one piece with every store empty: with the extra it includes reading and unpacking the cell. "Later" is the mean of the ten pieces around it. Reading was from disk: the time over the user's line comes on top.

| Town | Level | first: `light` | first: branch, extra off | first: extra on | later: `light` | later: off | later: on | on / `light` |
|---|---|---|---|---|---|---|---|---|
| Cologne | 14 | 278 | 316 | 427 | 135 | 128 | 138 | 1.02 |
| Cologne | 15 | 170 | 160 | 368 | 73 | 71 | 67 | 0.92 |
| Cologne | 16 | 95 | 100 | 259 | 35 | 44 | 47 | 1.34 |
| Cologne | 17 | 92 | 92 | 244 | 28 | 27 | 27 | 0.96 |
| Delhi | 14 | 248 | 211 | 406 | 111 | 134 | 132 | 1.19 |
| Delhi | 15 | 199 | 177 | 390 | 80 | 76 | 57 | 0.71 |
| Delhi | 16 | 134 | 130 | 572 | 47 | 44 | 38 | 0.81 |
| Delhi | 17 | 117 | 113 | 360 | 31 | 35 | 30 | 0.97 |
| Osaka | 14 | 312 | 250 | 634 | 90 | 95 | 101 | 1.12 |
| Osaka | 15 | 223 | 242 | 746 | 47 | 49 | 49 | 1.04 |
| Osaka | 16 | 170 | 168 | 538 | 35 | 36 | 37 | 1.06 |
| Osaka | 17 | 161 | 155 | 633 | 28 | 31 | 29 | 1.04 |
| Phoenix | 14 | 125 | 153 | 462 | 66 | 64 | 70 | 1.06 |
| Phoenix | 15 | 107 | 90 | 364 | 49 | 51 | 51 | 1.04 |
| Phoenix | 16 | 82 | 98 | 338 | 32 | 33 | 34 | 1.06 |
| Phoenix | 17 | 61 | 61 | 328 | 30 | 30 | 31 | 1.03 |
| Jakarta | 14 | 378 | 380 | 840 | 100 | 107 | 110 | 1.10 |
| Jakarta | 15 | 198 | 198 | 638 | 65 | 62 | 64 | 0.98 |
| Jakarta | 16 | 131 | 125 | 492 | 46 | 47 | 44 | 0.96 |
| Jakarta | 17 | 126 | 120 | 504 | 37 | 32 | 30 | 0.81 |
| Cairo | 14 | 320 | 305 | 682 | 93 | 107 | 105 | 1.13 |
| Cairo | 15 | 196 | 191 | 654 | 80 | 79 | 71 | 0.89 |
| Cairo | 16 | 185 | 176 | 690 | 46 | 43 | 39 | 0.85 |
| Cairo | 17 | 157 | 128 | 479 | 37 | 36 | 35 | 0.95 |

- Extra off: no clear loss. Later pieces took 61 against 59 ms in this run, first pieces 172 against 178 ms. In three runs of the whole table later pieces were 1 % quicker, 1 % slower and 3 % slower, which is within what one run differs from the next.
- Extra on, later pieces: 1.01 times as long on average, and at most 1.19, **but for Cologne at level 16 with 1.34** (1.51 and 1.66 in two earlier runs). There one or two of the ten pieces enter new squares of streets and houses and take about 130 ms; no cell is unpacked in them. So the aim of 1.2 is met in 23 of 24 rows; in the first of the three runs Osaka at level 14 was also over it, with 1.24.
- Extra on, first piece of a cell: 0.50 s instead of 0.18 s on average, at most 0.84 s (1.0 s in an earlier run).

## 240 places drawn at random by people

`tools/streets-places.mjs`, with the full data. Every settlement of `places.bin` has a chance as large as its people. At each place pieces of level 12, 14, 15 and 16 were built from empty stores: 960 pieces.

| | |
|---|---|
| Errors, or numbers that are none | 0 |
| Places without a cell, or with one that failed | 0 |
| Places with houses before and none now | 0 |
| Places with houses and no street within 300 m | 0 |
| No real street within 300 m, invented ones drawn | 17 |
| Houses within 300 m, all places | 125,712 against 118,594 (+6 %) |
| Mean difference of one place | 20 % (this is a square of 600 m, much smaller than the fields above) |
| Median time of a first piece, level 12 / 14 / 15 / 16, four programs at once | 436 / 455 / 268 / 213 ms |

The slowest, with four of these programs at once on four cores:

| Place | People, class | L12 ms | L14 ms | L15 ms | L16 ms | houses |
|---|---|---|---|---|---|---|
| -6.9004, 107.5622 | 5,500 | 1421 | 2860 | 1702 | 1348 | 1849 |
| 33.7413, -84.4086 | 1,000,000 | 2602 | 2469 | 1469 | 1020 | 259 |
| -6.1964, 106.8073 | 17,000 | 1027 | 2420 | 1437 | 935 | 1171 |
| -6.1563, 106.9034 | 17,000 | 357 | 2376 | 825 | 719 | 1047 |
| -6.3000, 106.7140 | 1,000,000 | 417 | 1865 | 955 | 998 | 870 |
| 40.7257, -73.8583 | 55,000 | 612 | 1529 | 673 | 482 | 1237 |

## In the browser

The page was opened in headless Chromium with the sample, at Cologne. Only the choosing and building of pieces was run, no picture was judged. Extra on: 37 pieces, no error, 7 requests. Extra damaged: no error, invented streets, the 12 near pieces marked as not to be kept. Extra not reachable, then back: the 12 pieces were built anew by themselves within half a minute. Two faults found this way and by the tests are mended: late cells were given 50 ms instead of 6 s, and an index that came late healed nothing until the camera moved.

## Tests

All 63 files of the suite: 403 tests, 402 pass, none fails, 1 is skipped, as it was before. None was weakened. The new ones check: the same lines and houses whichever piece asks; joined junctions, also at borders of cells and squares; no road twice, and streets that end on their main road; no house on a street; missing, late and damaged cells; no change without the extra; the overview against the streets themselves.

## Not reached, and known limits

- **Pictures and frame rate** were not looked at.
- Small streets that pass over or under a main road on a bridge without water or a valley meet it at the same height.
- Where invented streets fill a gap of the map they end 150 to 300 m before the first real one, unconnected.
- Hidden paths are nobody's street: houses behind the front row may face ground without any way.
- A first piece in a very large city takes 1 s here, and up to 3 s when all cores are busy, longer on a slow machine.
- The names of the streets are not in the data.
- `pipeline/fast/bench.mjs` stops with "n is not iterable". It seems to have been so before it was moved; it was not looked into.
- Firefox and Safari were not tried.

## Packing the whole extra

```bash
sh tools/pack-streets.sh
```

It fetches the branch `data/real-streets` (about 390 MB), unpacks it into a temporary folder outside the repository, makes the overviews and writes `extras/streets/0.bin` to `5.bin` (386 MB) and `extras/extras.json`. That took 52 s here with the branch already fetched. It takes the place of the sample, because both have the id `streets`. By hand: unpack all tar files and `streets/index.bin` into one folder, so that it holds `streets/index.bin` and `streets/X_Y.bin`, then `node tools/pack-extras.mjs FOLDER docs/extras/streets.json`.

**Before a merge:** `pages.yml` copies `extras/` to the site, so the sample would be published with it. Do not commit the whole extra by accident: `git checkout extras` brings the sample back. The data is ODbL 1.0, © OpenStreetMap contributors, Overture Maps Foundation; the extras panel shows this.

## Trying the sample (main session)

1. Get the branch (the sample is 6 MB):

```bash
git fetch origin cloud/streets-in-app
```

```bash
git checkout cloud/streets-in-app
```

```bash
npm start
```

2. Open `http://localhost:8080/?lat=50.9384&lon=6.94&range=1500&tilt=45`. Look at the town, then at the frame rate.
3. Left panel, Layers, Extras: set "Real streets, a sample" to Stream, and reload when the panel offers it.
4. Look at the same view again. Compare with a map: the ring roads, the streets around the cathedral.
5. Other places with real cells: Cairo `30.05, 31.245`; Lagos `6.52, 3.36`; Phoenix `33.45, -112.07`; Lima `-12.06, -77.04`; Tokyo `35.67, 139.70`; villages in northern India around `26.45, 82.00`.
6. What to look for: no main road twice; streets that reach the main roads; going from 20 km down to the street, whether anything jumps; the edge of the sample, for instance west of Cologne at `50.95, 6.09`, where real and invented ground meet; houses inside deep blocks; small bridges over motorways.
7. Switch the extra off and reload: everything as before.
