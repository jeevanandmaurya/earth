import { lived, piece } from './tools/dev/town-piece.mjs';
await piece(28.65,77.23,14); const c={}; for(const s of lived.list) c[s.size+'/'+s.kind]=(c[s.size+'/'+s.kind]||0)+1; console.log(lived.list.length,c, lived.list.slice(0,3));
