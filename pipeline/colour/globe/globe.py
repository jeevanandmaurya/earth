"""python pipeline/colour/globe/globe.py   web/assets/globe_0..3.webp: the whole Earth in January, April, July and October, worked out from the land facts (rows.mjs), not taken from pictures. Shipped, so that no device has to work it out at its first start.
Run it again whenever facts.bin, rules.json, cover.bin or land.js change; tests/landcolour.test.mjs says so if it was forgotten."""
import os,subprocess,tempfile
from PIL import Image
here=os.path.dirname(os.path.abspath(__file__))
with tempfile.TemporaryDirectory() as t:
    subprocess.run(['node',os.path.join(here,'rows.mjs'),t],check=True)
    for i in range(4):
        p=os.path.join(here,f'../../../web/assets/globe_{i}.webp'); Image.frombytes('RGBA',(4096,2048),open(f'{t}/{i}.rgba','rb').read()).convert('RGB').save(p,'WEBP',quality=80,method=6); print(i,os.path.getsize(p)//1000,'KB')
