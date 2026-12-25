// Settlements per quarter degree, from places.bin, for build_people.py. usage: node pipeline/count_places.mjs web/assets/places.bin OUT.f32
import {readFileSync,writeFileSync} from 'node:fs'; const {Places}=await import('../web/src/places.js');
const p=await Places.open(new Uint8Array(readFileSync(process.argv[2]))),g=new Float32Array(1440*720); 
for(let i=0;i<p.areas.length;i++){const a=await p.area(i);for(let j=0;j<a.n;j++){const y=Math.min(719,(90-Places.lat(a.y[j]))*4|0),x=((Places.lon(a.x[j])+180)*4|0)%1440;g[y*1440+x]+=1;} if(p.done&&p.done.size>40)p.done.clear();}
writeFileSync(process.argv[3],new Uint8Array(g.buffer));
