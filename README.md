# Real streets of the whole world

Only data: 53.4 million km of streets, 55,596 map cells, made from Overture Maps 2026-12-16.0. No line is more than about 15 m from the source. The reader (`web_reader/streets.js`), the programs that made this, the description of the format and all measurements are on the branch `cloud/real-streets`, in `docs/cloud/real-streets.md`.

| File | |
|---|---|
| `streets/index.bin` | needed first: which cells exist, how big they are, and what all cells share |
| `streets/*.tar` | the cells `streets/X_Y.bin`, by part of the world, in plain tar files that are not compressed. X counts cells of 0.46875 degrees from 180 W eastwards, Y from 90 N southwards |
| `cells.tsv` | which tar holds a cell and from which byte on, so that single cells can be read without the whole tar |
| `files.tsv` | size and SHA-256 of every file |
| `LICENCE.md` | OpenStreetMap contributors, ODbL 1.0; Overture Maps |

Unpack every part you want in the same folder: `tar xf streets/europe.tar`. A street that crosses into another part meets it in the very same point.
