# Land colours, version 1: INTERIM

**Not finished.** At this commit `samples.csv.gz` holds 3969 points, 21746 readings of 9,369 chosen points; it and `definitions.csv`, `bare_ground.csv`, `explained.json`, `patches.png`, `sensors_check.json` come from that part and will be replaced. Do not fit to them yet.

Ready to use: `v1/target_01`, `_04`, `_07`, `_10.npz` (true land colour), `v1/blue_marble_check.json`, `v1/test_blocks.csv` (blocks marked `test` must never be used for fitting), `v1/bands_to_srgb.json`.

    import numpy as np
    z = np.load('colours/v1/target_07.npz'); rgb = z['rgb'].astype('f4') / z['scale']; rgb[z['rgb'] == 65535] = np.nan   # linear sRGB reflectance, 1800 x 3600 x 3
    snow = z['snow']                                                                                                   # per cent of readings with snow, 255 no data
