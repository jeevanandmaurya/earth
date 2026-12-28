# Real streets of the whole world

@@SUMMARY@@

## How the files are built

Cells of 0.46875 degrees, X from 180 W eastwards, Y from 90 N southwards, one file each: `streets/X_Y.bin`. A cell without streets has no file. `streets/index.bin` says which cells exist and how big they are, and holds the settings and the starting chances. All numbers are little endian.

**`index.bin`** (@@INDEX@@ bytes): `STR1`; nine u16: limit in centimetres, number of chance sets (1), number of chances (20016), and the settings `ql q0 qa qs root` and the learning limit; u32 height of a cell in units, u32 places on a west or east border; 384 x u32 width of a cell in units by row; 385 x u32 places on the border line at each row; 20016 x u16 starting chances (10 bits chance, 6 bits how sure); u32 number of cells, then for each a varint gap to the cell before (Y * 768 + X) and a varint size in bytes; the rest is the licence notice. One unit is a sixteenth of the limit, about 0.94 m.

**A cell** starts with one byte. 255: four streams follow, the quarters north west, north east, south west, south east (three u24 lengths, then the streams; the last one takes the rest). Otherwise it is one stream; the high four bits say which quarter (0 = the whole cell). No cell came near 600 kB, so no cell is split into several files. The four streams are there for time: a stream over 150 kB is cut in four, so that the app can unpack a big city in four short steps.

**A stream** is range coded with chances that learn, like the app's roads. In order:

1. The points where streets cross the four borders, on a fixed grid of about 9 m along the border. Both neighbours work out the same place, so lines meet in the very same number.
2. One starting point for every part of the network that touches no border.
3. The walk. From each junction the walk takes the next open street: straight on, left, right or back (seen from the way it came, or from the street opposite); the kind of street; then steps. A step is a curve point (16 lengths, a sideways number), a new junction (length and sideways number), or "this street ends at a junction we already have". The reader works out which open junction fits best, so most of these joins cost less than a bit. A new junction says how many streets leave it.
4. After each line its bridges and tunnels, as from and to along the line in steps of 15 m.

Everything is whole numbers, or `+ - * /` and square roots of whole numbers, which every browser rounds the same way.

**What the packer may change.** A line may move, but nowhere by more than the limit; the packer measures each line both ways after drawing it, and tries again with a tighter limit if it is over. Pieces that fit into a circle about 9 m wide shrink to one point (their ends stay joined). Points where nothing changes are no junctions. The same line twice in the source is stored once. Nothing else is left out: no street is dropped for size.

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

@@RESULTS@@
