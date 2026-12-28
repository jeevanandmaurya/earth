# Real streets of the whole world

**53.4 million km of streets, 203.8 million lines between junctions, 55,596 cells, 358.7 MB. Source: Overture Maps transportation, release 2026-12-16.0.** The data are on the branch `data/real-streets`.

**What was not met:**

| Aim | Result |
|---|---|
| World at most 150 MB, 250 MB if 15 m does not fit | **358.7 MB**, at 15 m. In the tar files it is 403 MB, because tar fills every small file up to 512 bytes |
| No point more than 10 m off | the limit is **15 m**; the largest measured is 15.1 m |
| Typical error under 4 m | **4.2 m** in the middle |
| Fullest cell under 100 ms | **about 340 ms** in one go. In four steps, as such files allow, the slowest step takes about 140 ms there and 210 ms in Cairo. The middle file takes under 1 ms |

Why the size does not fit: a coarser limit hardly helps. On eight cells a trial with 30 m still took 76 % of the bytes of 15 m, which would be about 270 MB for the world (an estimate). Most of the bytes say which junctions exist and how they are joined, not how streets bend. Only leaving out streets would reach 250 MB. That was not done, because the task was the streets of the whole world. As the limit was missed anyway: 10 m would cost about 14 % more by the 40 cells below (about 410 MB, an estimate).

**What was met:** every file unpacks without an error; all junctions stay joined, except where a street is shorter than the limit (below); all 20,435 checked border crossings meet in the very same number; the same bytes give the same result in Node and Chromium; no file is over 600 kB.

## How the files are built

Cells of 0.46875 degrees, X from 180 W eastwards, Y from 90 N southwards, one file each: `streets/X_Y.bin`. A cell without streets has no file. `streets/index.bin` says which cells exist and how big they are, and holds the settings and the starting chances. All numbers are little endian.

**`index.bin`** (208,263 bytes): `STR1`; nine u16: limit in centimetres, number of chance sets (1), number of chances (20016), and the settings `ql q0 qa qs root` and the learning limit; u32 height of a cell in units, u32 places on a west or east border; 384 x u32 width of a cell in units by row; 385 x u32 places on the border line at each row; 20016 x u16 starting chances (10 bits chance, 6 bits how sure); u32 number of cells, then for each a varint gap to the cell before (Y * 768 + X) and a varint size in bytes; the rest is the licence notice. One unit is a sixteenth of the limit, about 0.94 m.

**A cell** starts with one byte. 255: four streams follow, the quarters north west, north east, south west, south east (three u24 lengths, then the streams; the last one takes the rest). Otherwise it is one stream; the high four bits say which quarter (0 = the whole cell). No cell came near 600 kB, so no cell is split into several files. The four streams are there for time: a stream over 150 kB is cut in four, so that the app can unpack a big city in four short steps.

**A stream** is range coded with chances that learn, like the app's roads. In order:

1. The points where streets cross the four borders, on a fixed grid of about 9 m along the border. Both neighbours work out the same place, so lines meet in the very same number.
2. One starting point for every part of the network that touches no border.
3. The walk. From each junction the walk takes the next open street: straight on, left, right or back (seen from the way it came, or from the street opposite); the kind of street; then steps. A step is a curve point (16 lengths, a sideways number), a new junction (length and sideways number), or "this street ends at a junction we already have". The reader works out which open junction fits best, so most of these joins cost less than a bit. A new junction says how many streets leave it.
4. After each line its bridges and tunnels, as from and to along the line in steps of 15 m.

Everything is whole numbers, or `+ - * /` and square roots of whole numbers, which every browser rounds the same way.

**What the packer may change.** A line may move, but nowhere by more than the limit; the packer measures each line both ways after drawing it, and tries again with a tighter limit if it is over. Pieces that fit into a circle about 9 m wide shrink to one point (their ends stay joined). Points where nothing changes are no junctions. The same line twice in the source is stored once. A street closed in both directions counts as not one-way. Nothing else is left out: no street is dropped for size.

## Using the reader

```js
import { open, lines } from './streets.js';
const S = open(indexBytes);
if (S.has(x, y)) {
  const d = S.decode(cellBytes, x, y);          // d.count, d.first, d.points (lon, lat, ...), d.class, d.flags
  for (const l of lines(d)) { /* l.class, l.points, l.bridge, l.tunnel, l.unpaved, l.oneway, l.ramp */ }
}
```

`parts(bytes)` is 1 or 4; `S.decode(bytes, x, y, i)` unpacks one of the four. A one-way line runs in the direction of traffic. A line with a bridge comes out as several lines that share their points. Divided roads are two one-way lines, as in the source. Test: `node --test web_reader/streets.test.mjs`.

## Size against error, 40 cells

376,310 km in 40 very different cells. Error: distance from the source line to the packed line, as the packer measured it.

| Limit | Bytes | Bytes per km | Middle | 95 % | Largest |
|---|---|---|---|---|---|
| 6 m | 5,333,520 | 14.17 | 1.8 m | 4.5 m | 6.0 m |
| 10 m | 4,500,811 | 11.96 | 3.0 m | 7.5 m | 10.0 m |
| 15 m | 3,951,475 | 10.50 | 4.5 m | 11.4 m | 15.0 m |

These cells are fuller than the average; the whole world came out at 6.7 bytes per km.

| Place | Cell | km | kB at 6 m | 10 m | 15 m |
|---|---|---|---|---|---|
| Dhaka | 576_141 | 10264 | 144 | 118 | 101 |
| Delhi | 548_130 | 22215 | 320 | 280 | 255 |
| Jakarta | 611_205 | 33101 | 682 | 571 | 499 |
| Manila | 642_160 | 14047 | 226 | 192 | 169 |
| Osaka | 673_117 | 21348 | 388 | 327 | 287 |
| Chengdu | 606_126 | 12339 | 117 | 99 | 87 |
| Karachi | 527_138 | 13392 | 168 | 146 | 132 |
| Hanoi | 609_147 | 16831 | 231 | 193 | 167 |
| Cologne | 398_83 | 7032 | 99 | 84 | 74 |
| Paris | 389_87 | 10721 | 168 | 144 | 127 |
| Milan | 403_94 | 12240 | 213 | 182 | 161 |
| Warsaw | 428_80 | 8199 | 98 | 84 | 75 |
| Naples | 414_104 | 10158 | 149 | 126 | 110 |
| Birmingham | 379_80 | 6572 | 108 | 89 | 76 |
| Lagos | 391_178 | 5224 | 67 | 57 | 50 |
| Nairobi | 462_194 | 14863 | 183 | 153 | 133 |
| Kinshasa | 416_201 | 10799 | 131 | 110 | 97 |
| Addis_Ababa | 466_172 | 9939 | 144 | 121 | 106 |
| Johannesburg | 443_247 | 14401 | 193 | 165 | 146 |
| Atlanta_suburbs | 204_119 | 15121 | 211 | 175 | 151 |
| Dallas_suburbs | 177_121 | 20577 | 229 | 196 | 174 |
| Phoenix | 144_120 | 16165 | 177 | 152 | 134 |
| New_Jersey | 225_106 | 7942 | 86 | 72 | 63 |
| Lima | 219_217 | 15513 | 225 | 196 | 177 |
| Sao_Paulo_west | 283_242 | 8301 | 117 | 96 | 82 |
| Village_UP | 560_136 | 4916 | 60 | 47 | 39 |
| Village_Bihar | 567_136 | 7322 | 94 | 74 | 61 |
| Village_MP | 549_142 | 6503 | 103 | 88 | 77 |
| Village_Rajasthan | 541_135 | 1649 | 11 | 8 | 7 |
| Village_Karnataka | 545_159 | 2938 | 28 | 23 | 20 |
| Village_Odisha | 564_148 | 709 | 6 | 5 | 4 |
| Rural_France | 388_94 | 3274 | 38 | 30 | 25 |
| Alps | 405_92 | 542 | 7 | 6 | 5 |
| Iowa | 183_101 | 2720 | 10 | 9 | 8 |
| Rural_Ethiopia | 463_168 | 752 | 6 | 5 | 4 |
| Java_villages | 621_207 | 7439 | 95 | 78 | 67 |
| Sahara | 395_137 | 128 | 0 | 0 | 0 |
| Outback | 668_246 | 85 | 0 | 0 | 0 |
| Siberia | 593_63 | 5 | 0 | 0 | 0 |
| Amazon | 254_201 | 25 | 0 | 0 | 0 |

## The finished world

| | |
|---|---|
| Files | 55,596, together 358,691,457 bytes |
| Largest file | 499,170 bytes (`611_205`, Jakarta) |
| Middle file | 1,379 bytes; 95 % are under 28,608 |
| Files with four streams | 64 |
| Index | 208,263 bytes |
| Unpacking every file once | 55,596 of 55,596 without an error, and each with the length of lines the packer had drawn |

The first full run found 12 files that could not be read. The packer remembered something the format cannot store: streets that are closed in both directions. Such streets occur in 30 cells of the world; they were packed again with the mistake fixed, and the run after that was clean. They now count as not one-way.

km by class, whole world. "Source" is after cutting at the cells and removing lines that are there twice:

| Class | Source | Packed |
|---|---|---|
| motorway | 1,320,509 | 1,318,621 |
| trunk | 2,052,338 | 2,047,322 |
| primary | 2,542,164 | 2,534,595 |
| secondary | 3,812,670 | 3,795,996 |
| tertiary | 8,036,898 | 7,979,471 |
| unclassified | 17,323,775 | 17,100,711 |
| residential | 18,470,136 | 18,253,282 |
| living street | 344,561 | 338,802 |
| pedestrian | 46,231 | 45,309 |
| **all** | **53,949,283** | **53,414,109 (99.0 %)** |
| of these: bridge | 326,655 | 332,162 |
| tunnel | 79,803 | 79,907 |
| unpaved | 10,655,550 | 10,550,954 |
| one way | 4,556,388 | 4,553,491 |

The missing 1 % is mostly not missing streets: a simplified line is shorter than a winding one, and pieces under about 9 m shrink to a point. Bridges are a little too long because they are stored in steps of 15 m.

## Checked against the source

220 cells drawn at random, the chance in proportion to their km (772,547 km), with a separate program that knows nothing of the packer and reads what the reader draws. A point every 10 m.

| | Middle | 95 % | Largest |
|---|---|---|---|
| Source to packed (78.7 million points) | 4.21 m | 11.36 m | 15.11 m |
| Packed to source (76.2 million points) | 4.08 m | 11.01 m | 14.95 m |
| Source to packed, line of the same class | 4.29 m | 11.39 m | over 99 m |
| Packed to source, line of the same class | 4.17 m | 11.06 m | 14.95 m |

- Four of the 220 cells have points just over 15 m (15.02 to 15.11 m).
- 0.0007 % of the source points have no line of the same class within 15 m. There a street of another class runs in the same place: of two equal lines the higher class is kept, and tiny pieces shrink.
- Junctions: 99.76 % of 2,446,778 are still one point with at least three lines. The rest have a line shorter than 15 m at them and mostly shrank together with the junction next to them. Of the 2,025,681 junctions without such a short line, 100.0000 % are joined.
- Borders: 20,435 of 20,435 crossings are joined, with the very same numbers on both sides.

km by class in these cells: motorway 99.84 %, trunk 99.83 %, primary 99.75 %, secondary 99.58 %, tertiary 99.41 %, unclassified 98.48 %, residential 98.74 %, living street 98.50 %, pedestrian 98.19 %, all 98.93 %.

## Time to unpack

Node 22 on the cloud machine; Chromium took 1 to 25 % longer. Third best of six runs.

| Cell | Lines | In one go | The four steps |
|---|---|---|---|
| `611_205` Jakarta | 490,101 | 341 ms | 72, 140, 14, 102 ms |
| `172_150` | 429,855 | 328 ms | 73, 89, 59, 103 ms |
| `598_162` | 402,125 | 258 ms | 50, 59, 70, 71 ms |
| `681_115` west of Tokyo | 380,555 | 268 ms | 48, 69, 58, 96 ms |
| `450_127` Cairo | 367,472 | 299 ms | 39, 61, 67, 210 ms |

128 cells hold more than 100,000 lines. The app should unpack in a worker, so that the picture does not stop. The result was the same in Node and in Chromium for these five cells. Firefox and Safari could not be tried here; the reader uses only whole numbers and arithmetic that the language defines exactly.

## Coverage by country

km for all countries: [real-streets-countries.md](real-streets-countries.md). The ten with the most: United States 8.0 million, China 5.1, India 3.9, Brazil 3.6, Russia 1.8, Mexico 1.3, Japan 1.3, France 1.2, Canada 1.2, Indonesia 1.2.

Where OpenStreetMap looks thin, judged by metres of small streets per person (the middle of 150 countries with over 2 million people is 5.5):

| Country | Small streets per person |
|---|---|
| Bangladesh | 1.2 m |
| China | 1.5 m (and more km of main roads than of small streets, 3.0 to 2.1 million) |
| Eritrea | 1.5 m |
| Ethiopia, Pakistan, Haiti, Yemen | 1.8 m |
| India | 1.9 m |
| Burundi | 2.1 m |
| North Korea | 2.3 m |
| DR Congo, Afghanistan | 2.6 m |
| Egypt | 2.9 m |
| Central African Republic | 3.1 m |
| Nigeria | 3.2 m |
| South Sudan | 3.4 m |

This is a hint, not a proof: crowded countries have fewer metres per person anyway (Hong Kong, Singapore, Taiwan, South Korea and Israel are low for that reason, Bangladesh partly), and farm tracks and service roads are not counted. In these countries the app should expect towns and villages without streets.

## What is in it and what is not

- Nine classes; no service roads, tracks, footways, cycleways, steps or paths; no names.
- 0.1 % of the source entries come from TomTom instead of OpenStreetMap, also under the ODbL.
- Some rules in the source (a bridge, a one-way stretch) begin between two points of a line. This happened 256,403 times, more than 2 m from the next point; they were moved to the nearest point of the line. The checks above cannot see this, because it happens before them.
- The sample in `sample/streets/` has 67 cells around the eight places (5.3 MB) with its own small index.
