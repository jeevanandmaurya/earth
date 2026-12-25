# The compact form of houses and streets

What a piece hands to the page for its buildings and its streets, in 6 to 10 times (buildings) and about 2 times (streets) fewer bytes, sorted so that the distance and the shadows need only a part of it.
It stands beside the old form and is **off** until it is switched on. Nothing in the drawing files has been changed.

![left: today's vertices, right: the same places through the compact form](speed-town-form.jpg)

## Turning it on

`import { small } from './form.js'; small(true);` once in a worker, before the first piece is built (`small(true, false)`: houses only, `small(false)`: back). It holds for that worker alone.
Then `chunk().build` is `{ count, small }` instead of `{ v, i, count }`, and `chunk().street` has the same fields as before plus `small`, with shorter `v` and `i`.

`worker.js` must hand over other buffers:
- buildings: `m.sheets, m.faces, m.crowns` and the `.buffer` of `m.basis, m.unit, m.tiles, m.sheetAt, m.faceAt, m.crownAt`, with `m = r.build.small`
- streets: `street.v` and `street.i.buffer` as before (the three short lists in `street.small` can simply be copied)

`form.js` holds every constant named here, the shader side as text (`FORM_GLSL`), the crown meshes (`crownMesh`) and `expand(m, crownMesh(ICO, FACES))`, which gives back the old `{ v, i }`: for tests, and for a page that cannot draw records yet.

## Buildings

All numbers are little endian. Places are in local axes of the piece: x east, y north, z up, from the centre of the piece (the point the old vertices were relative to).

| field | type | content |
|---|---|---|
| `basis` | Float32Array(9) | east, north, up as three vectors in the axes of the globe. As it stands it is a GLSL `mat3` (column by column) |
| `unit` | Float32Array(2) | metres per step across and up. 1/256; doubled by itself where a tile would not fit (steep ground, very long pieces) |
| `tiles` | Float32Array(8 × tiles) | per tile of 128 m: origin x, y, z, 0; middle x, y, z and radius of a ball round everything in it |
| `sheets` | ArrayBuffer | 32 bytes each: upright rectangles |
| `faces` | ArrayBuffer | 48 bytes each: other flat pieces with 3 or 4 corners |
| `crowns` | ArrayBuffer | 16 bytes each: tree and bush crowns, with their trunk |
| `sheetAt`, `faceAt` | Uint32Array(4 × tiles + 1) | record `at[class * tiles + tile]` is the first of that class and tile, the next entry is the end |
| `crownAt` | Uint32Array(tiles + 1) | the same by tile alone |

Records are ordered **by class, then by tile**. So a whole class, or the first classes together, are one range in a row, and one tile within one class is one range too.

| | class 0 | class 1 | class 2 | class 3 |
|---|---|---|---|---|
| sheets | house walls | yard and shed walls | gutters, barge boards | posts, junk |
| faces | roofs and gables | yard ground | street strips | tops of junk |

A place is `basis * (tiles[tile].xyz + vec3(x * unit.x, y * unit.x, z * unit.y))`.

### Sheet, 32 bytes

| byte | type | content |
|---|---|---|
| 0, 2, 4 | i16, i16, u16 | x, y, z of the near foot |
| 6, 8, 10 | i16, i16, u16 | x, y, z of the far foot |
| 12 | u16 | height, steps of `unit[1]` |
| 14, 16 | i16, i16 | pattern u and w at the near foot, 1/256 m |
| 18, 19 | u8, u8 | style z (bays, or rust), style w (storey, flags × 32) |
| 20 to 22 | u8 × 3 | colour |
| 23 | u8 | material (bits 0 to 6), bit 7: not a house wall (alpha 1 in the old form) |
| 24 | u8 | seed (style y) |
| 25 | u8 | tile |
| 26 to 31 | | zero, free |

Corners in turn: near foot, far foot, far top, near top; triangles 0 1 2 and 0 2 3. Pattern: `u` grows by the level distance between the feet, `w` by the height; for trim (byte 23 = 134) it runs from 0 to 1 instead. Facing: `(dy, −dx, 0)` over its length, with d from near to far foot.

### Face, 48 bytes

| byte | type | content |
|---|---|---|
| 10·k + 0, 2, 4 | i16, i16, u16 | x, y, z of corner k = 0 to 3 |
| 10·k + 6, 8 | i16, i16 | pattern u, v of corner k |
| 40 to 42 | u8 × 3 | colour |
| 43 | u8 | material (bits 0 to 4), facing (bits 5 and 6), bit 7: roof (alpha 1) |
| 44 to 46 | u8 × 3 | style y, z, w |
| 47 | u8 | tile |

Triangles 0 1 2 and 0 2 3. Where corner 3 lies on corner 2 it is a triangle; the second one then has no area.
Facing: 0 = square to both diagonals, turned upwards; 1 = straight up; 2 = that of a veranda roof: level part of the first scaled to .2, and .97 up.
Step of the pattern: without bit 7, and with materials 0, 1, 2 and 4: 1/256 m. Material 10 (street strips): 1/8 m. All others: 1/64 m.

### Crown, 16 bytes

| byte | type | content |
|---|---|---|
| 0, 2, 4 | i16, i16, u16 | x, y, z of the middle |
| 6 | u16 | radius, 1/8192 m |
| 8 to 10 | u8 × 3 | colour |
| 11 | u8 | tile |
| 12 | u8 | seed, low 8 bits |
| 13 | u8 | bit 0: seed bit 8; bit 1: has a trunk; bit 2: .70 as high as wide instead of .72; bits 4 and 5: seed less the seed of the house (for the shade of the trunk) |
| 14 | u16 | height of the middle above the ground, 1/4096 m |

The lumps of a crown are worked out from the seed by the integer hash of `math.js`, so the shader arrives at the same shape as the old builder.
`crownMesh(ICO, FACES, lod)` (`ICO` and `FACES` from `house.js`) gives `{ v: 4 floats a corner, i: Uint16Array }`. The fourth number is `lump × 12 + corner`; lump 3 is the trunk.

| lod | shape | triangles | corners |
|---|---|---|---|
| 0 | three icosahedra as today, and the trunk (last 12 indices; `crown()` returns false for the trunk of a bush: put that corner outside the view) | 60 + 4 | 44 |
| 1 | three octahedra, 1.27 times as large, no trunk | 24 | 18 |
| 2 | one octahedron, 1.58 times as large, no trunk | 8 | 6 |

The two factors are fitted so that a crown covers the same area as at lod 0.

## Streets

`street.v` has 16 bytes a vertex instead of 28, `street.i` is a Uint16Array (Uint32Array only from 65 536 vertices on). Neighbouring stretches of one street share the row of vertices at a bend, and paths no longer carry the two side rows no triangle used. Triangles are the same in number and order.

| byte | type | content |
|---|---|---|
| 0, 2, 4 | u16 × 3 | place: `small.org + value * small.step`, then through `small.basis` (east, north, up) |
| 6 | i16 | across, 1/1024 m |
| 8 to 10 | u24 | along: `(value − 8388608) * 7200 / 8388608` metres |
| 11 to 15 | u8 × 5 | bytes 20 to 24 of the old vertex, unchanged; the old bytes 25 to 27 were not used |

As attributes: `0: 3 × UNSIGNED_SHORT at 0`, `1: 1 × SHORT at 6`, `2: 4 × UNSIGNED_BYTE at 8` (along in xyz, first code in w), `3: 4 × UNSIGNED_BYTE at 12`, stride 16.

## How to draw it (a suggestion)

- One vertex shader with `FORM_GLSL`; `sheet`, `face` and `crown` fill `fP fN fC fUV fS`, which are the five attributes the building shader reads today (`fP` from the centre of the piece).
- Sheets and faces: a record is one instance, read as 2 or 3 `uvec4` attributes with divisor 1, drawn as a strip of 4 corners in the order 0 1 3 2 for sheets. For faces draw the 6 indices 0 1 2 0 2 3, since the cut must run from 0 to 2.
- Crowns: `drawElementsInstanced` with a crown mesh, the record as one `uvec4` with divisor 1. WebGL2 has no base instance, so set the offset with `vertexAttribIPointer` for each range.
- `uTile` holds 64 tiles. A piece of level 14 has at most about 40; where `tiles` is longer, draw in runs or put it into a texture.
- Cull tiles by their ball. The classes give the distance version without a second mesh:

| | sheets | faces | crowns |
|---|---|---|---|
| near, within 250 m | all | all | lod 0 to 120 m, then 1 |
| beyond 250 m | classes 0, 1 | classes 0 to 2 | lod 1, from 450 m on lod 2 |
| shadow 60 m | all | classes 0, 3 | as near |
| shadow 330 m | classes 0, 1 | class 0 | lod 1 |
| shadow 1.7 km | class 0 | class 0 | lod 2 |

What is left out beyond 250 m (gutters 12 cm, posts, junk) is under half a pixel there. The distances for the crowns are a first setting: at 260 m over Java brightness and the share of dark pixels stay the same (87.9 and 87.8 of 255; .091 and .088), but 7.7 % of the pixels differ by more than 8 levels, at the edges of leaves. They should be judged on a real screen.

## Sizes

What one piece hands over, old and compact. Buildings: vertices and indices. Streets: vertices, indices, wires and mid points.

| | houses | triangles | old kB | compact kB | |
|---|---|---|---|---|---|
| Tokyo, level 14 | 608 | 103 374 | 4426 | 687 | 6.4 × |
| Florence | 453 | 90 005 | 3656 | 463 | 7.9 × |
| Havana | 250 | 52 462 | 2138 | 273 | 7.8 × |
| Lagos | 937 | 187 330 | 8319 | 1290 | 6.4 × |
| Java, village | 661 | 212 853 | 8377 | 862 | 9.7 × |
| England, village | 31 | 9 169 | 365 | 43 | 8.5 × |

| streets | level 15 old | compact | level 16 old | compact |
|---|---|---|---|---|
| Tokyo | 181 kB | 78 | 163 kB | 81 |
| Florence | 270 | 117 | 166 | 80 |
| Havana | 160 | 64 | 161 | 78 |
| Lagos | 209 | 80 | 158 | 74 |
| Java | 120 | 50 | 136 | 65 |
| England | 29 | 11 | 68 | 33 |

Drawn in full, a piece has the same triangles (compact counts are 1 to 2 % lower before the trunks, which are part of the crown mesh). Building either form takes the same time.

Triangles of the Tokyo street view, all passes, in millions: worked out by `tools/perf-town.mjs view` from the pieces, the passes and the rules above, not read from a graphics card. Trees of the plant part are not in it.

| | old | compact |
|---|---|---|
| crowns of yard trees | 6.29 | .70 |
| walls and yard walls | .61 | .47 |
| roofs and gables | .33 | .36 |
| yards | .49 | .20 |
| street strips | .66 | .27 |
| posts, sheds, junk | .66 | .01 |
| gutters, barge boards | .55 | .00 |
| street surface | .21 | .21 |
| **buildings and streets** | **9.80** | **2.23** |
| things (poles, cars, balconies ...), unchanged | 7.39 | 7.39 |
| **all** | **17.19** | **9.63** |

The things are now the larger part: poles 2.83, cars 2.26, balconies .81, fences .39. They are `props.js`: far versions of poles and cars, and leaving out what is out of view, would take most of that.

## Proof that it is the same

- `tests/form.test.mjs`: every triangle of the old form is found again in the compact one, in Tokyo, Java, Florence and Havana: corners within 4.6 mm, pattern within 11 mm, facing within .0002, colour within 1 of 255. Streets within 3.5 mm.
- `node tools/town-form.mjs`: runs `FORM_GLSL` in Chromium and compares 125 240 corners with `expand()`: .4 mm.
- The app drawn through the compact form at full detail (picture above): mean difference 1.2 of 255 in Tokyo and .3 in Java, not to be told apart by eye. That was software drawing; a real graphics card has not been tried.

## Wishes for files that belong to others

- `engine.js`: tell the places reader the address before the file is there: `readers.postMessage({ open: new URL(this.root + 'places.bin?v=' + this.build, location.href).href })`, and keep the line that sends the Blob. The reader then fetches only the parts it needs (162 kB in 6 requests for one town, instead of 25 MB first) and takes the Blob over when it arrives. Until then nothing changes: the reader waits for the Blob as before.
- `terrain.js`: `near()` tests every road against every house, plot and tree. A grid of 64 m would take most of the 15 ms (England) and 10 ms (Java) that a piece of level 14 still spends there.
- `props.js`: far versions of poles and cars, nothing out of view in the main pass, nothing far away in the 60 m shadow pass.
