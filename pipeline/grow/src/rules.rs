//! What was learned: many small decision trees, each corrects what those before it left wrong. Every level of a tree asks the same question of all cells, so many cells are answered at once.
//! File: i32 F, T, D; f32 scale[C]; f32 edge[T D]; u8 cause[T D], filled up to a multiple of four; i8 leaf[T 2^D C], in steps of scale / 127 of the class
use crate::*;
pub const ROW: usize = 192;
pub struct Rules { pub f: usize, pub t: usize, pub d: usize, cause: Vec<u8>, edge: Vec<f32>, leaf: Vec<[i16; 16]>, unit: [f32; C] }
impl Rules {
    pub fn read(b: &[u8]) -> Self { let i = |k: usize| i32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()) as usize; let (f, t, d) = (i(0), i(1), i(2)); let l = 1usize << d; let fl = |o: usize| f32::from_le_bytes(b[o..o + 4].try_into().unwrap()); let e = 12 + 4 * C; let ca = e + 4 * t * d; let lf = ca + (t * d + 3) / 4 * 4;
        let mut unit = [0f32; C]; for c in 0..C { unit[c] = fl(12 + 4 * c); } let mut leaf = vec![[0i16; 16]; t * l]; for q in 0..t * l { for c in 0..C { leaf[q][c] = b[lf + q * C + c] as i8 as i16; } } Rules { f, t, d, cause: b[ca..ca + t * d].to_vec(), edge: (0..t * d).map(|k| fl(e + 4 * k)).collect(), leaf, unit } }
    /// adds what the causes say to the shares of ROW cells. x: cause after cause, ROW cells each
    pub fn add(&self, x: &[[f32; ROW]], p: &mut [[f32; C]; ROW]) { let (d, l) = (self.d, 1usize << self.d); let mut s = [[0i16; 16]; ROW]; assert!(x.len() >= self.f && self.leaf.len() == self.t * l);
        for t in 0..self.t { let mut k = [0u8; ROW]; for q in 0..d { ask(&x[self.cause[t * d + q] as usize], self.edge[t * d + q], &mut k); } let lf = &self.leaf[t * l..t * l + l]; for i in 0..ROW { let g = &lf[k[i] as usize & (l - 1)]; let o = &mut s[i]; for c in 0..16 { o[c] = o[c].wrapping_add(g[c]); } } }
        for i in 0..ROW { for c in 0..C { p[i][c] += s[i][c] as f32 * self.unit[c]; } } }
}
/// one more binary digit for every cell: is the cause at least e?
#[cfg(not(target_arch = "wasm32"))] #[inline(always)] fn ask(c: &[f32; ROW], e: f32, k: &mut [u8; ROW]) { for i in 0..ROW { k[i] = k[i] << 1 | (c[i] >= e) as u8; } }
#[cfg(target_arch = "wasm32")] #[inline(always)] fn ask(c: &[f32; ROW], e: f32, k: &mut [u8; ROW]) { use core::arch::wasm32::*; unsafe { let e = f32x4_splat(e); let g = |i: usize| f32x4_ge(v128_load(c.as_ptr().add(i) as *const v128), e); for h in 0..ROW / 16 { let o = h * 16; let m = i8x16_narrow_i16x8(i16x8_narrow_i32x4(g(o), g(o + 4)), i16x8_narrow_i32x4(g(o + 8), g(o + 12))); let at = k.as_mut_ptr().add(o) as *mut v128; let v = v128_load(at); v128_store(at, i8x16_sub(i8x16_add(v, v), m)); } } }
