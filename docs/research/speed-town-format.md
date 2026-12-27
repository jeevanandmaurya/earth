# Houses as records

A house has no mesh of its own. What all houses share (four walls, a roof with its boards, a yard, the lumps of a crown) is made by the shader; a house only stores how it differs.
Workers build records (`form.js`), the page keeps them in large textures and draws all houses in sight with one call a shape and texture (`homes.js`), and `cells.js` works out which tiles are in sight and how fine each class has to be.

`small(true, false)` at the top of `worker.js` turns it on for houses. `small(true)` also packs street vertices; that is **not** used by the app, since `street.js` reads the old layout.

## What a piece hands over

`chunk().build` is `{ count, small }`. All numbers are little endian. Places are in axes of the piece: x east, y north, z up, from the centre of the piece.

| field | type | content |
|---|---|---|
| `basis` | Float32Array(9) | east, north, up as three vectors in the axes of the globe |
| `unit` | Float32Array(3) | metres a step across and up (1/256, doubled where a piece would not fit), and the height that is zero |
| `tiles` | Float32Array(8 a tile) | number of the tile; middle x y z; half size x y z; 0 |
| `boxes`, `sheets`, `faces`, `grounds`, `crowns` | Uint32Array | the records |
| `at[list]` | Uint32Array(classes x tiles + 1) | the first record of a class and tile is `at[class * tiles + tile]`, the next entry is the end |

A tile is 75 m. Its number is column + 16 x row, the centre of the piece lying between the 8th and 9th; tiles are stored row after row, there and back, so that neighbours follow each other. Places across are counted from the middle of the tile. Every record carries the number of its tile, so a run of records may cross tiles.

| list | bytes | classes in stored order |
|---|---|---|
| boxes | 48 | pitched roof, lid or none, shed, crate |
| sheets | 32 | walls of houses that are no rectangle, yard walls, posts |
| faces | 48 | other flat pieces: roofs of those houses, verandas |
| grounds | 48 | yards, street strips |
| crowns | 16 | crowns of trees and bushes with their trunk |

### Box, 48 bytes

| byte | type | content |
|---|---|---|
| 0, 2, 4 | i16, i16, u16 | first corner, and height of its foot |
| 6, 8 | i16 x 2 | second corner |
| 10 | u16 | depth, square to the first wall |
| 12, 14 | u16, i16 | height of the walls; the pattern at their foot, 1/256 m |
| 16 to 18, 19 | u8 | colour of the walls; facade (5 bits), bit 7: no windows |
| 20, 21, 22, 23 | u8 | seed; bays of walls 0 and 2; bays of walls 1 and 3; tile |
| 24 | u32 | storey style (5 bits), 3 marks for each of 4 walls (12), kind (6), tilt of a lid in cm (8) |
| 28 to 30, 31 | u8 | colour of the roof; material |
| 32, 34 | u16 x 2 | height of eaves or lid above the foot; rise of the roof |
| 36, 38 | u16 x 2 | half length and half width of the roof with its overhang |
| 40, 42 | i16 x 2 | pattern of a lid at the first corner, 1/64 m |
| 44 to 46, 47 | u8 | colour of gutters and boards; rust |

Kind: 0 bare, 1 lid, 2 gable, 3 hip; +4 the ridge runs along the second wall; +8 has gutters or boards; +16 has no walls (a second roof on a house of several parts); +32 corners run clockwise.
Corners in the shader: 0 to 15 walls, 16 to 23 slopes (16 to 19 also the lid), 24 to 29 ends, 30 to 53 gutters and barge boards. The far shape simply stops before the boards.

### Sheet, 32 bytes

As in the table below; facing is `(dy, -dx, 0)`, pattern grows by length and height.

| byte | type | content |
|---|---|---|
| 0, 2, 4 / 6, 8, 10 | i16, i16, u16 | near foot / far foot |
| 12 / 14, 16 | u16 / i16 x 2 | height / pattern at the near foot, 1/256 m |
| 18, 19 | u8 x 2 | style z, style w |
| 20 to 22, 23 | u8 | colour; material, bit 7: not a house wall |
| 24, 25 | u8 x 2 | seed, tile |

### Face, 48 bytes

| byte | type | content |
|---|---|---|
| 10k + 0, 2, 4, 6, 8 | i16, i16, u16, i16, i16 | corner k = 0 to 3: x y z, pattern in 1/64 m |
| 40 to 42, 43 | u8 | colour; material (5 bits), facing (2 bits), bit 7: roof |
| 44 to 46, 47 | u8 | style y z w; tile |

Cut from corner 0 to 2; corner 3 lies on 2 in a triangle. Facing: 0 square to both diagonals and upwards, 1 straight up, 2 a veranda roof.

### Ground, 48 bytes

Yard: three corners (i16 x 6), nine heights (u16 x 9), pattern at the first corner (i16 x 2, 1/64 m), colour, then seed, paved, green, and the tile in byte 47.
Strip: six points of x y z (middle, seam, edge at both ends), along at both ends (i16 x 2, 1/8 m), two colours, seed in byte 43, tile in byte 47. Bare earth is told by its two colours being the same.

### Crown, 16 bytes

| byte | type | content |
|---|---|---|
| 0, 2, 4, 6 | i16, i16, u16, u16 | middle; radius in 1/8192 m |
| 8 to 10, 11, 12 | u8 | colour; tile; seed, low 8 bits |
| 13 | u8 | bit 0 seed bit 8; bit 1 has a trunk; bit 2 .70 as high as wide instead of .72; bits 4, 5 seed less the seed of the house |
| 14 | u16 | height of the middle above the ground, 1/4096 m |

The lumps follow from the seed by the hash of `math.js`, in the shader as in the builder. Three shapes: three icosahedra and a trunk (64 triangles), three octahedra 1.27 times as large (24), one octahedron 1.58 times as large (8).

## On the page

Textures of 1920 x 256 texels of 16 bytes (7.9 MB), cut into pages of 480 texels; a piece takes whole pages for each list, and a texture that empties is given back. An instance is two numbers: the first texel, and how many records follow (at most 8 to 32) with the row of the piece in a table of 512 pieces (place seen from the camera, axes, steps, which doors are usual).
The shader takes record and corner from `gl_VertexID` (record x 64 + corner). No value is `flat`: that is slow on Windows.

Fineness follows the size on the screen: `s` = metres that .55 pixels cover there. Gutters are left out from s = .3, posts .25, crates .8, yard walls 1.6, sheds 2.4, yards 5; crowns change shape at .1 and .6. When a view costs more triangles than `budget.houses`, all of it is made coarser by one factor (`fit()`), which depends on the view alone. There is a floor: walls and roofs of houses have no plainer shape than 10 to 14 triangles, so the coarsest step saves only about a fifth (Tokyo from 1500 m: .77 million triangles, .60 at the coarsest).

## Streets

`street.v` has 16 bytes a vertex instead of 28, `street.i` is a Uint16Array (Uint32Array only from 65 536 vertices on). Neighbouring stretches of one street share the row of vertices at a bend, and paths no longer carry the two side rows no triangle used. Triangles are the same in number and order.

| byte | type | content |
|---|---|---|
| 0, 2, 4 | u16 × 3 | place: `small.org + value * small.step`, then through `small.basis` (east, north, up) |
| 6 | i16 | across, 1/1024 m |
| 8 to 10 | u24 | along: `(value − 8388608) * 7200 / 8388608` metres |
| 11 to 15 | u8 × 5 | bytes 20 to 24 of the old vertex, unchanged; the old bytes 25 to 27 were not used |

As attributes: `0: 3 × UNSIGNED_SHORT at 0`, `1: 1 × SHORT at 6`, `2: 4 × UNSIGNED_BYTE at 8` (along in xyz, first code in w), `3: 4 × UNSIGNED_BYTE at 12`, stride 16.

## Sizes

What one piece of level 14 hands over for its houses (`tools/perf-town.mjs`, with and without `SMALL=1`), and the time its houses take to build. The two runs were not made at the same moment; read the times as "no slower".

| | houses | old kB | records kB | | old ms | records ms |
|---|---|---|---|---|---|---|
| Tokyo | 763 | 2563 | 170 | 15 x | 36.9 | 30.4 |
| Florence | 638 | 1949 | 121 | 16 x | 17.8 | 18.6 |
| Havana | 563 | 1718 | 142 | 12 x | 21.9 | 15.6 |
| Lagos | 1221 | 5406 | 290 | 19 x | 36.3 | 18.1 |
| Java | 619 | 3539 | 156 | 23 x | 8.2 | 13.4 |

Memory of the graphics card for all houses held, quality High. The new numbers count whole textures of 7.9 MB, full or not.

| | houses | old MB | textures MB | |
|---|---|---|---|---|
| Tokyo, street | 54 179 | 190 | 15.7 | 12 x |
| Tokyo, 1500 m | 73 284 | 257 | 23.6 | 11 x |
| Lagos, 800 m | 104 933 | 413 | 31.5 | 13 x |
| Delhi, 700 m | 121 253 | 428 | 31.5 | 14 x |
| Paris, 700 m | 125 098 | 585 | 31.5 | 19 x |

## Proof that it is the same

- `tests/form.test.mjs`: every triangle of the old form is found again, in Tokyo, Java, Florence, Havana, Lagos and Delhi: corners within 10.4 mm, pattern within 17 mm, colour within 1 of 255.
- `node tools/town-form.mjs` runs the shader and compares every corner with `expand()`: .06 mm. (Leaves whose old facing overflowed a byte are not compared in facing.)
- `tests/cells.test.mjs`: every record is drawn once, walls hide only what a ray from the eye cannot reach, further away never costs more.

## Wishes for files that belong to others

- `engine.js`: tell the places reader the address before the file is there: `readers.postMessage({ open: new URL(this.root + 'places.bin?v=' + this.build, location.href).href })`, and keep the line that sends the Blob. The reader then fetches only the parts it needs (162 kB in 6 requests for one town, instead of 25 MB first) and takes the Blob over when it arrives. Until then nothing changes: the reader waits for the Blob as before.
- `terrain.js`: `near()` tests every road against every house, plot and tree. A grid of 64 m would take most of the 15 ms (England) and 10 ms (Java) that a piece of level 14 still spends there.
- `props.js`: far versions of poles and cars, nothing out of view in the main pass, nothing far away in the 60 m shadow pass.
