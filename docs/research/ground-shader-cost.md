# What the ground costs

RTX 3050 Laptop, High, 1280x720, ms. The card was shared and hot: numbers vary by a third between runs.

- No overdraw (1.01 shaded pixels per screen pixel), so a depth pass first gains nothing. Early depth rejection already worked.
- The old single shader cost was mostly tiny triangles (2.9 M in the Alps), which make the card work pixels out several times.
- `texture()` inside a branch made the Windows compiler run the block always. Reads with explicit slopes (`textureGrad`) can be skipped.
- Reads in `crag()` always used the finest level (a loop with `continue`). Kept, now written out, so the picture is the same.

| ground, whole | before | fewer triangles (lay.js) | shape, look, light apart |
|---|---|---|---|
| Tokyo | 22.2-25 | 14.5 | 14.7 |
| Alps | 31.4-38 | 31.1 | 20.1 |
| Iowa | 24.5-32 | 13.2 | 12.1 |
| Havana | 25.2-31 | 11.3 | 11.6 |
| Namib | 23.6-30 | 22.9 | 14.6 |

Columns come from different runs. With the lean SHAPE_VS, parts alone (each includes about 0.6 of measuring):

| | shape | look, 1 block in 4 fresh | look, all fresh | look, none fresh | light |
|---|---|---|---|---|---|
| Alps | 3.3 | 5.8 | 6.6 | 4.8 | 1.4 |
| Namib | 3.0 | 3.3 | 3.6 | 2.6 | 0.8 |
| Tokyo | 2.7 | 4.2 | 5.9 | 1.7 | 0.7 |
| Iowa | 1.4 | 4.5 | 5.7 | 3.3 | 1.3 |

## Time to prepare (compile), 2026-12-25

One shader: 9 to 12 s alone. With one part left out at a time (about 9 s for the whole, runs differ by 2 s): without farmland 4.5 to 6, without rock shapes 8, without the material tiles 8, without any other part no clear difference; without all of them 0.7. Farmland alone 3.8. So the parts cost far more together than apart. Loops the compiler cannot unroll, and texture reads without gradients, changed nothing clear.

## Reuse

Fetching from the last picture saves little: "none fresh" should be near 1, so many pixels probably fail the check. Not explained yet. Costs per block of the new shader were not measured; the per-block run of the old one drifted too much to use.
