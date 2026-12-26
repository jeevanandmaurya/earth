# Packing the facts and fitting the rules on them

Run in the data folder (`world.npz`, `col/`); make `raw/` (the members of `world.npz` unzipped) and `work/` first.

```
python sample.py; python layers.py; node encode.mjs DATA
node dump.mjs DATA; python refit.py; copy work/rules.json to out/
python reference.py; node test.mjs DATA; python score.py prepare; node score.mjs DATA; python score.py
```

True colours are the plain satellite bands (`bands.py`). `gn.py` fits with Gauss-Newton: same scores as the 60 s of `fit2.py`, in about 10 s.

## Size against difference

Middle Lab difference, snow-free test land, mean of January, April, July and October. Sample of 45,000 test cells, sizes from the entropy, without snow, height, relief and temperature (0.6 MB more).

| Facts | MB | Difference |
|---|---|---|
| all 42 + 4, not packed | | 2.93 |
| 0.2 degree, 6 greenness courses, soil and rock at 0.2 | 1.71 | 2.97 |
| **0.2 degree, 4 courses, soil and rock at 0.4** | 1.05 | 2.99 |
| the same, soil and rock at 0.8 | 0.86 | 3.00 |
| greenness 0.1 degree, no soil or rock | 1.90 | 3.10 |
| greenness 0.2 degree, no soil or rock | 0.76 | 3.16 |
| greenness 0.4 degree, no soil or rock | 0.46 | 3.23 |

The file uses the bold line with 5 courses and without the facts that did nothing: stones, pH, needle and deciduous share, salt, river ground, loess, glacial ground, Histosols, Luvisols, Lixisols, Acrisols, and five small rock kinds. In exchange the rules got effects that cost nothing, made from rain, temperature and latitude (`MADE` in the reader). Without them the loss is larger. Leaving out the monthly greenness costs 0.64; no other group costs more than 0.26.

## Final scores

Whole path (reader, interpolation between nodes, mix, snow) at all 306,000 test cells, area weighted.

| | Jan | Apr | Jul | Oct |
|---|---|---|---|---|
| all land | 3.73 | 3.64 | 2.60 | 3.36 |
| snow-free | 3.14 | 3.02 | 2.54 | 3.15 |
| snowy | 5.07 | 5.43 | 5.58 | 4.03 |
| A tropical | 2.61 | 2.29 | 2.24 | 2.90 |
| B dry | 4.19 | 3.87 | 3.81 | 3.91 |
| C mild | 2.64 | 2.88 | 2.22 | 2.52 |
| D cold | 5.42 | 5.17 | 1.99 | 3.37 |
| E polar | 6.80 | 6.49 | 3.78 | 6.50 |
| land off by more than 10 | 11 % | 10 % | 2 % | 8 % |
| not packed, sample cells: all land | 3.77 | 3.78 | 2.51 | 3.19 |
| not packed: snow-free | 3.12 | 3.09 | 2.45 | 3.08 |
| not packed: snowy | 5.09 | 5.61 | 5.43 | 3.50 |

Red/green in July, made minus true, middle: tree +0.012, crop +0.002, grass -0.006.

Scored with the 0.1 degree shares, not with the app's 1/60 degree map.
