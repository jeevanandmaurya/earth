"""Step 2a. Pictures of the first towns: python look_draw.py OUT.jpg"""
import sys
from multiprocessing import Pool
from draw import *; from look_towns import TOWNS
def f(t): return draw(lines(t[1],t[2],700),700,300)
if __name__=='__main__':
    index()
    with Pool(3) as p: I=p.map(f,TOWNS,1)
    for i in range(2): sheet(I[i*32:i*32+32],[t[0]+' - '+t[3] for t in TOWNS[i*32:i*32+32]],8,sys.argv[1].replace('.jpg',f'_{i+1}.jpg'))
