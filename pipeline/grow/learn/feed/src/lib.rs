//! causes and the real land of a tile, for the learner in Python
use grow::{cover, facts::*, *};
/// b: packet of n bytes (on a multiple of 4). x: NN x count() causes, last 2 C: mixture of the block, of 4 x 4 blocks. y: NN x C real shares, w: NN land of the real map, l: NN land of ours. Returns the number of causes
#[no_mangle] pub unsafe extern "C" fn feed(b: *const u8, n: usize, x: *mut f32, y: *mut f32, w: *mut f32, l: *mut f32) -> usize {
    let p = Packet(std::slice::from_raw_parts(b, n)); let f = Facts::new(&p); let k = f.count(); let x = std::slice::from_raw_parts_mut(x, NN * k); for i in 0..NN { f.at(i, &mut x[i * k..i * k + k]); }
    let y = std::slice::from_raw_parts_mut(y, NN * C); let w = std::slice::from_raw_parts_mut(w, NN); std::slice::from_raw_parts_mut(l, NN).copy_from_slice(&f.land);
    let (s, _) = cover::decode(p.f32(0)[2] as i32, p.bytes(15), p.bytes(13), 0); for i in 0..NN { let a = ONE - s[i * K + WATER] as i32; w[i] = 0.; for c in 0..C { y[i * C + c] = 0.; } if a < 1000 { continue; } w[i] = a as f32 / ONE as f32; for c in 0..C { y[i * C + c] = s[i * K + FROM[c]] as f32 / a as f32; } } k }
