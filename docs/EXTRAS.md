# Extras: detail beyond the 100 MB

The app (`web/`, under 100,000,000 bytes) holds the whole Earth in its rough form and works alone. An **extra** holds a finer version of some of the same map files, or files of a new kind. Nobody needs one, and each is off until somebody switches it on: left panel, Layers, Extras.

| Choice | What happens |
|---|---|
| Off | only the app's own files |
| Stream | the pieces needed for the place looked at are fetched in blocks of 256 KB, and kept |
| Download all | the same blocks, all of them once; stopping and going on later costs nothing. After that no line is needed |

Whatever is missing, damaged (every file has a crc32) or cannot be reached comes from the app's own rough file. Ground that was built while something was missing is shown but not kept. Ground built with extras is kept apart from ground built without, by `Extras.sign`.

## Files

`extras/` lies beside `web/`, so it does not count towards the 100 MB. `extras/extras.json` is the list; `extras/ID/0.bin`, `1.bin` ... are parts of 64 MiB (GitHub takes no file over 100 MB). Layout: top of `web/src/extras.js`.

## Making one

1. Put the finer files into a folder, under the names they have in `web/assets`.
2. Write `about.json`: `{ "id", "title", "what", "source", "licence" }`.
3. `node tools/pack-extras.mjs FOLDER about.json`

What the app can take today, because the format is the same and only the content is finer:

| Name | Finer how |
|---|---|
| `roads/*` (all, with `index.bin`) | closer to the real line than 50 m |
| `world.bin` | people, height, age for every 1.2 km cell, not only in dense places |
| `facts.bin` with `rules.json` | soil, rain, greenness |
| `night.webp`, `globe_N.webp` | larger pictures |
| `streets/*` (all, with `index.bin`) | a new kind: the real small streets, on which the towns then stand (`web/src/net.js`; making it: `sh tools/pack-streets.sh`; how it works: `docs/cloud/streets-in-app.md`) |

`earth.bin`, `places.bin` and `index.bin` cannot be replaced. `packs/*` work only if the start of the plant cover in `cover.bin` stays the same. Heights every 90 m and airports are new kinds: the way they travel is ready, the code that draws them is not written.

`extras/` in this repository holds a sample of 6 MB, the real streets around seven places. The whole extra has the same `id` and takes its place.

## Limits

- A site on GitHub Pages may be 1 GB in all and about 100 GB of traffic a month. A second repository of the same owner has the same address in front, so it can hold more extras.
- How much a browser keeps for a page differs. Before a download the room is checked, and the browser is asked not to throw the files away.
- A change takes effect after a reload; the panel offers it.
