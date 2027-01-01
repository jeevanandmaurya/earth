//! What the app calls. room(n): n bytes for the page to fill. learn(): takes the rules. tile(): grows a packet; then out() is where the shares lie, 452 x 452 x 11 numbers
use grow::{cover, land::*, net::*, world::World, *};
static mut RULES: Option<(Net, Odds)> = None; static mut OUT: Vec<u16> = Vec::new(); static mut IN: Vec<u64> = Vec::new(); static mut LEAN: [f32; NB * NB * 2] = [0.; NB * NB * 2];
#[no_mangle] pub extern "C" fn room(n: usize) -> *mut u8 { unsafe { let v = &mut *std::ptr::addr_of_mut!(IN); v.clear(); v.resize(n / 8 + 2, 0); v.as_mut_ptr() as *mut u8 } }
fn given(n: usize) -> &'static [u8] { unsafe { let v = &*std::ptr::addr_of!(IN); std::slice::from_raw_parts(v.as_ptr() as *const u8, n) } }
/// what was learned, see net.rs
#[no_mangle] pub extern "C" fn learn(n: usize) -> usize { let r = Net::read(given(n)); let c = r.ch; unsafe { RULES = Some((r, Odds::new())); } c }
/// a packet; its last part are the stored numbers of the tile
#[no_mangle] pub extern "C" fn tile(n: usize) -> *const u16 { unsafe { let (r, u) = (*std::ptr::addr_of!(RULES)).as_ref().unwrap(); let o = &mut *std::ptr::addr_of_mut!(OUT); o.resize(NN * K, 0); let p = Packet(given(n)); ASTRAY = !grow(&p, r, u, p.bytes(15), o, &mut *std::ptr::addr_of_mut!(LEAN)) && p.bytes(15).len() > 0; o.as_ptr() } }
/// after tile(): 1 where the stored numbers were written with other causes
static mut ASTRAY: bool = false;
#[no_mangle] pub extern "C" fn astray() -> u32 { unsafe { ASTRAY as u32 } }
/// after tile(): how wood and tilled land lean in blocks of 8 x 8 cells, 57 x 57 x 2
#[no_mangle] pub extern "C" fn lean() -> *const f32 { std::ptr::addr_of!(LEAN) as *const f32 }
/// the stored mixtures alone, as in cover.js: i32 step, i32 stop, 816 bytes of start, the data. Gives the shares; wide() cells are in a row
static mut WIDE: usize = 0;
#[no_mangle] pub extern "C" fn mixtures(n: usize) -> *const u16 { let b = given(n); let i = |k: usize| i32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()); let (s, w) = cover::decode(i(0), &b[824..], &b[8..824], i(1) as usize); unsafe { WIDE = w; let o = &mut *std::ptr::addr_of_mut!(OUT); *o = s; o.as_ptr() } }
#[no_mangle] pub extern "C" fn wide() -> usize { unsafe { WIDE } }
// ---- the whole Earth: world() takes the facts (Globe in growth.js) and keeps them; the others answer from them and leave what they found where they point
static mut WORLD: Option<World<'static>> = None; static mut BYTES: Vec<u8> = Vec::new(); static mut KEPT: Vec<u64> = Vec::new();
fn earth() -> &'static World<'static> { unsafe { (*std::ptr::addr_of!(WORLD)).as_ref().unwrap() } }
#[no_mangle] pub extern "C" fn world(n: usize) { unsafe { let k = &mut *std::ptr::addr_of_mut!(KEPT); std::mem::swap(k, &mut *std::ptr::addr_of_mut!(IN)); let p = std::slice::from_raw_parts(k.as_ptr() as *const u8, n); WORLD = Some(World::new(&Packet(p))); } }
/// months: a bit for each. One picture after the other, 1800 x 900 x 4 bytes
#[no_mangle] pub extern "C" fn globe(months: u32) -> *const u8 { let o = unsafe { &mut *std::ptr::addr_of_mut!(BYTES) }; let m: Vec<usize> = (0..12).filter(|k| months >> k & 1 == 1).collect(); earth().globe(&m, o); o.as_ptr() }
/// the points lie in room(): n x latitude, longitude as f64. Gives n x 6 bytes
#[no_mangle] pub extern "C" fn far(n: usize, cell: f64) -> *const u8 { let o = unsafe { &mut *std::ptr::addr_of_mut!(BYTES) }; o.clear(); o.resize(n * 6, 0); let at = unsafe { std::slice::from_raw_parts(given(n * 16).as_ptr() as *const f64, n * 2) }; earth().far(at, cell, o); o.as_ptr() }
/// 33 floats, see World::surfaces
#[no_mangle] pub extern "C" fn surfaces(la: f64, lo: f64, m: f64) -> *const f32 { let o = unsafe { &mut *std::ptr::addr_of_mut!(BYTES) }; o.clear(); for v in earth().surfaces(la, lo, m) { o.extend(v.to_le_bytes()); } o.as_ptr() as *const f32 }
/// how many bytes the last answer holds
#[no_mangle] pub extern "C" fn size() -> usize { unsafe { (*std::ptr::addr_of!(BYTES)).len() } }
fn main() {}
