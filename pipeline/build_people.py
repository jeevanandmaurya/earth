"""Night lights reduced to a 720x360 'how lived-in is this land' grid (gzip uint8). usage: build_people.py RAW OUT"""
import sys, gzip, cv2, numpy as np
n = cv2.imread(sys.argv[1] + '/night.jpg').astype(np.float32).max(2); n = np.maximum(n - 14, 0)
a = cv2.resize(n, (720, 360), interpolation=cv2.INTER_AREA); a = cv2.GaussianBlur(a, (0, 0), .9)
open(sys.argv[2] + '/people.bin', 'wb').write(gzip.compress((np.clip(a / 14, 0, 1) ** .45 * 255).astype(np.uint8).tobytes(), 9, mtime=0))
for k, la, lo in [('Luzon', 15.7, 121), ('Amazon', -5, -63), ('Ganges', 26.5, 81), ('Kansas', 38, -98), ('France', 46.3, 4.2), ('Congo', 0, 22), ('Ha Tinh', 18.3, 105.8)]: v = a[int((90 - la) * 2), int((lo + 180) * 2)]; print(k, round(float(np.clip(v / 14, 0, 1) ** .45), 2))
