//! Grows what covers the land from what causes it. One source: `wasm.rs` makes web/src/fast/grow.wasm for the app, `main.rs` the program that learns the rules and examines them.
//! A tile is 452 x 452 cells of 1/60 degree, the outer ring belongs to its neighbours. What goes in is one packet, written by web/src/growth.js for both, so app and learner see the same.
pub mod cover; pub mod facts; pub mod rules; pub mod land; pub mod world;
pub const N: usize = 452; pub const NN: usize = N * N; pub const ONE: i32 = 16384;
/// classes of the cover map; water (7) is not grown: coasts, lakes and rivers are real
pub const K: usize = 11; pub const WATER: usize = 7; pub const C: usize = 10; pub const FROM: [usize; C] = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10];
/// the mixture of cover is a stored fact for blocks of 2^L cells
pub const L: usize = 3; pub const BL: usize = 1 << L; pub const NB: usize = (N + BL - 1) / BL;
pub struct Packet<'a>(pub &'a [u8]);
impl<'a> Packet<'a> {
    pub fn bytes(&self, k: usize) -> &'a [u8] { let u = |o: usize| u32::from_le_bytes(self.0[o..o + 4].try_into().unwrap()) as usize; &self.0[u(4 + 8 * k)..u(4 + 8 * k) + u(8 + 8 * k)] }
    /// the packet lies on a multiple of four, and so do its parts
    pub fn f32(&self, k: usize) -> &'a [f32] { let b = self.bytes(k); assert!(b.as_ptr() as usize % 4 == 0); unsafe { std::slice::from_raw_parts(b.as_ptr() as *const f32, b.len() / 4) } }
    pub fn i16(&self, k: usize) -> &'a [i16] { let b = self.bytes(k); assert!(b.as_ptr() as usize % 2 == 0); unsafe { std::slice::from_raw_parts(b.as_ptr() as *const i16, b.len() / 2) } }
}
