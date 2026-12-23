"""Reduce the 43200x21600 GLOBE land mask to land quarters (0..4) on the 21600x10800 grid. usage: build_landmask.py RAW_DIR"""
import sys, numpy as np
z = np.load(sys.argv[1] + '/global_land_mask/globe_combined_mask_compressed.npz')['mask']   # True = ocean
o = np.empty((10800, 21600), np.uint8)
for i in range(0, 10800, 600):
    a = (~z[i * 2:i * 2 + 1200]).view(np.uint8); o[i:i + 600] = a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]
np.save(sys.argv[1] + '/land4.npy', o)
