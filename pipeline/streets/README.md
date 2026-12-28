# Real streets of the whole world

Programs that turn the streets of Overture Maps (made from OpenStreetMap) into one small file per map cell. What comes out, how good it is and how the files are built: [docs/cloud/real-streets.md](../../docs/cloud/real-streets.md). The reader is `web_reader/streets.js`. Nothing here writes into `web/`.

You need Linux, Python 3 with `pip install pyarrow numpy shapely scipy opencv-python-headless`, g++ 13 or newer, Node 22, 16 GB of memory and about 50 GB of free disk. `STREETS` is a work folder outside the repository.

```
export STREETS=/some/empty/folder
```

| Step | Command | What it does | Time here (4 cores) |
|---|---|---|---|
| 1 | `python list.py [release]` | lists the files of the newest release | 1 s |
| 2 | `python fetch.py` | reads only the needed columns from S3, keeps nine classes, writes whole numbers to `raw/` | 12 min |
| 3 | `./build.sh`, `$STREETS/bin/cut $STREETS` | cuts all lines at the cell borders into `cut/`; after this the `.pts` and `.at` files of `raw/` can go | 20 s |
| 4 | `$STREETS/bin/stats $STREETS 128` | what there is to pack: `stats.tsv` and world sums | 1 min |
| 5 | `python cells.py`, `$STREETS/bin/trial $STREETS 128 $STREETS/learn.txt 15 rounds=2 save=$STREETS/chances15.bin` | draws the cells to learn from and learns the starting chances | 10 min |
| 6 | `$STREETS/bin/pack $STREETS 15 $STREETS/chances15.bin $STREETS/out`, then the same with `index` at the end | packs the world; can be stopped and started again | see the report |
| 7 | `node unpack.mjs ...`, `$STREETS/bin/check $STREETS drawn cells.txt 15` | the reader's lines against the source, before any cleaning | 3 min |
| 8 | `node all.mjs $STREETS/out $STREETS/out.log` | unpacks every file once | see the report |
| 9 | `python countries.py $STREETS/ne/c.geojson` | km by country; needs the [Natural Earth countries](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson) as `$STREETS/ne/c.geojson` | |
| 10 | `python sample.py $STREETS/out sample/streets`, `node browser.mjs sample/streets X_Y ...` | the sample for the test; the same cells in Node and in Chromium | 1 min |
| 11 | `python bundle.py $STREETS/out branch-folder` | the tar files with their lists | |

`trial` with a list of cells also measures size against error: it learns on every second cell of the list and packs the others (`load=file` uses chances learned before). All settings are in `struct Tune` in `codec.hpp`.

| File | |
|---|---|
| `cells.hpp`, `net.hpp` | the cell grid, the cut files, the network of one cell |
| `codec.hpp` | the format: what is predicted, what is stored |
| `encode.hpp` | cleaning, the search for the cheapest steps inside the limit, the stream |
