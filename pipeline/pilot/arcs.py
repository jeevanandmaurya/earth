"""PILOT. Format (b): python arcs.py 12 1|0|2 packs three cells with straight steps, points or circular arcs (mode 2). 12: size of the sideways step. Run pilot.py first: it compiles roads.so"""
import sys,os,subprocess; import pilot as p, numpy as np
sd=int(sys.argv[1]); mode=int(sys.argv[2]); p.SO=p.W+'/work/roads.so'; src=open(p.HERE+'/pilot.py').read()
import types; m=types.ModuleType('m'); m.__file__=p.HERE+'/pilot.py'; exec(compile(src.replace('L.tables(12)',f'L.tables({sd})'),'m','exec'),m.__dict__); m.SO=p.W+'/work/roads.so'
C=[(80.625,26.25,82.5,28.125),(-73.125,-15.0,-71.25,-13.125),(16.875,-22.5,18.75,-20.625)]; F=[m.net((c,4,25,1)) for c in C]; st=np.ascontiguousarray(np.load(p.W+'/work/start_1_25_4.npy')) if mode==1 else None
for t in range(3): Z=[m.pack((f,c,25,mode,st)) for f,c in zip(F,C)]; st=np.ascontiguousarray(sum(z[3] for z in Z)); 
print('side',sd,'mode',mode,'bytes',[len(z[0]) for z in Z],'per kept km',[round(len(z[0])/z[6],3) for z in Z],'steps',[z[2][2] for z in Z],'fail',[z[2][0] for z in Z],'s',[round(z[5],1) for z in Z],flush=True)
