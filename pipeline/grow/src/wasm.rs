//! What the app calls. room(n): n bytes for the page to fill. learn(): takes the rules. tile(): grows a packet; then out() is where the shares lie, 452 x 452 x 11 numbers
use grow::{cover, land::*, rules::Rules, *};
static mut RULES: Option<(Rules, Unrest)> = None; static mut OUT: Vec<u16> = Vec::new(); static mut IN: Vec<u32> = Vec::new(); static mut LEAN: [f32; NB * NB * 2] = [0.; NB * NB * 2];
#[no_mangle] pub extern "C" fn room(n: usize) -> *mut u8 { unsafe { let v = &mut *std::ptr::addr_of_mut!(IN); v.clear(); v.resize(n / 4 + 1, 0); v.as_mut_ptr() as *mut u8 } }
fn given(n: usize) -> &'static [u8] { unsafe { let v = &*std::ptr::addr_of!(IN); std::slice::from_raw_parts(v.as_ptr() as *const u8, n) } }
/// f32 x 4: how strong the unrest is; then the rules
#[no_mangle] pub extern "C" fn learn(n: usize) -> usize { let b = given(n); let f = |k: usize| f32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()); let r = Rules::read(&b[16..]); let t = r.t; unsafe { RULES = Some((r, Unrest([f(0), f(1), f(2), f(3)]))); } t }
#[no_mangle] pub extern "C" fn tile(n: usize) -> *const u16 { unsafe { let (r, u) = (*std::ptr::addr_of!(RULES)).as_ref().unwrap(); let o = &mut *std::ptr::addr_of_mut!(OUT); o.resize(NN * K, 0); grow(&Packet(given(n)), r, u, o, &mut *std::ptr::addr_of_mut!(LEAN)); o.as_ptr() } }
/// after tile(): how wood and tilled land lean in blocks of 8 x 8 cells, 57 x 57 x 2
#[no_mangle] pub extern "C" fn lean() -> *const f32 { std::ptr::addr_of!(LEAN) as *const f32 }
/// the stored mixtures alone, as in cover.js: i32 step, i32 stop, 816 bytes of start, the data. Gives the shares; wide() cells are in a row
static mut WIDE: usize = 0;
#[no_mangle] pub extern "C" fn mixtures(n: usize) -> *const u16 { let b = given(n); let i = |k: usize| i32::from_le_bytes(b[k * 4..k * 4 + 4].try_into().unwrap()); let (s, w) = cover::decode(i(0), &b[824..], &b[8..824], i(1) as usize); unsafe { WIDE = w; let o = &mut *std::ptr::addr_of_mut!(OUT); *o = s; o.as_ptr() } }
#[no_mangle] pub extern "C" fn wide() -> usize { unsafe { WIDE } }
fn main() {}
