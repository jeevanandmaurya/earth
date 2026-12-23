import cv2,numpy as np,sys
n=int(sys.argv[1]);c=int(sys.argv[2]) if len(sys.argv)>2 else 2
a=[cv2.imread(f'/tmp/a{i+1}.jpg') for i in range(n)]
h,w=a[0].shape[:2];a=[cv2.resize(x,(w,h)) if x is not None else np.zeros((h,w,3),np.uint8) for x in a]
while len(a)%c:a.append(np.zeros((h,w,3),np.uint8))
cv2.imwrite('/tmp/s.jpg',np.vstack([np.hstack(a[i:i+c]) for i in range(0,len(a),c)]))
