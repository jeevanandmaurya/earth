//! Reader of the stored mixtures of cover, coarse to fine: the same as web/src/cover.js, bit for bit
use crate::*;
const NF: usize = 504; const MC: usize = NF + 168; const EC: usize = MC + 112; const TINY: i32 = 32; const NC: usize = EC + 32;
#[inline(always)] fn lg(v: i32) -> usize { (32 - (v as u32).leading_zeros()) as usize }
struct Bits<'a> { quick: [u16; NC], slow: [u16; NC], r: u32, c: u32, pos: usize, d: &'a [u8] }
impl<'a> Bits<'a> {
    fn new(d: &'a [u8], start: &[u8]) -> Self { let mut q = [0u16; NC]; for i in 0..NC { q[i] = (start[i] as u16) << 8; } let mut b = Bits { quick: q, slow: q, r: u32::MAX, c: 0, pos: 1, d }; for _ in 0..4 { b.c = b.c << 8 | b.next(); } b }
    #[inline(always)] fn next(&mut self) -> u32 { let v = if self.pos < self.d.len() { self.d[self.pos] } else { 0 }; self.pos += 1; v as u32 }
    #[inline(always)] fn bit(&mut self, k: usize) -> i32 { let a = self.quick[k] as u32; let b = self.slow[k] as u32; let p = ((a + b) >> 5).clamp(1, 4095); let m = (self.r >> 12).wrapping_mul(p); let y;
        if self.c < m { self.r = m; self.quick[k] = (a + ((65535 - a) >> 4)) as u16; self.slow[k] = (b + ((65535 - b) >> 7)) as u16; y = 0; } else { self.c -= m; self.r -= m; self.quick[k] = (a - (a >> 4)) as u16; self.slow[k] = (b - (b >> 7)) as u16; y = 1; }
        while self.r < 16777216 { self.r <<= 8; self.c = self.c << 8 | self.next(); } y }
    #[inline] fn num(&mut self, z: usize, m: usize) -> i32 { if self.bit(z) == 0 { return 0; } let neg = self.bit(EC) != 0; let mut i = 1usize; while i < 9 && self.bit(m + if i < 8 { i - 1 } else { 7 }) != 0 { i += 1; } let mut v = i as i32; if i == 9 { let mut k = 0usize; while k < 30 && self.bit(EC + 1 + k.min(12)) != 0 { k += 1; } let mut q = 1i32; while k > 0 { q = q << 1 | self.bit(EC + 14); k -= 1; } v = q + 8; } if neg { -v } else { v } }
}
fn one(o: &mut [u16], t: i32, big: usize, mut has: u16) -> u16 {
    let off = ONE - t; if off <= 256 && off >= -256 && o[big] >= 256 { o[big] = (o[big] as i32 + off) as u16; return has; }
    let mut left = ONE; let mut h = has & !(1 << big); while h != 0 { let k = h.trailing_zeros() as usize; let v = o[k] as i32 * ONE / t; o[k] = v as u16; left -= v; if v == 0 { has &= !(1 << k); } h &= h - 1; } o[big] = left as u16; if left != 0 { has | 1 << big } else { has & !(1 << big) }
}
/// shares of the 11 classes, cell after cell, and how many cells are in a row. stop: 1 for cells of 2 x 2, 3 for 8 x 8
pub fn decode(step: i32, data: &[u8], start: &[u8], stop: usize) -> (Vec<u16>, usize) {
    let mut b = Bits::new(data, start); let mut size = vec![N]; while *size.last().unwrap() > 1 { size.push((size[size.len() - 1] + 1) >> 1); }
    let mut l_ = vec![0u16; K]; let mut h_ = vec![0u16; 1]; for k in 0..K { let mut v = 0u16; for _ in 0..15 { v = v << 1 | b.bit(EC + 16) as u16; } l_[k] = v; if v != 0 { h_[0] |= 1 << k; } }
    let mut wide = 1usize;
    for l in (stop..size.len() - 1).rev() {
        let m = size[l + 1]; let n = size[l]; let w = 2 * m; let mut o = vec![0u16; w * w * K]; let mut mm = vec![0u16; w * w]; let mut e_ = vec![0u8; (m + 2) * (m + 2)]; let st = (step >> l).max(8); let f = l.min(3); let up = wide * K;
        for y in 0..m { for x in 0..m {
            let p = (y * wide + x) * K; let c0 = 2 * y * w + 2 * x; let c = [c0, c0 + 1, c0 + w, c0 + w + 1]; let mut act = [0usize; K]; let mut na = 0; let mut h = h_[y * wide + x];
            while h != 0 { let k = h.trailing_zeros() as usize; let v = l_[p + k]; let mut j = na; na += 1; while j > 0 && l_[p + act[j - 1]] < v { act[j] = act[j - 1]; j -= 1; } act[j] = k; h &= h - 1; }
            let big = act[0]; if na == 1 { for q in c { o[q * K + big] = ONE as u16; mm[q] = 1 << big; } continue; }
            let xx = 2 * x + 1 < n; let yy = 2 * y + 1 < n; let we = if x > 0 { p - K } else { p }; let ea = if x + 1 < m { p + K } else { p }; let un = if y > 0 { p - up } else { p }; let dn = if y + 1 < m { p + up } else { p };
            let mut g = 0; let mut gg = [0i32; 2 * K]; let mut rr = [0i32; 3 * K]; for &k in &act[..na] { let v = l_[p + k] as i32; if xx { gg[k] = (l_[we + k] as i32 - l_[ea + k] as i32) * 5 / 64; } if yy { gg[K + k] = (l_[un + k] as i32 - l_[dn + k] as i32) * 5 / 64; } g += v * (ONE - v) >> 14; }
            let e = (y + 1) * (m + 2) + x; let nb = e_[e] as usize + e_[e - m - 1] as usize + ((e_[e - m] as usize + 1) >> 1); let gb = lg((g * 64 / st) * 4).min(13);
            if b.bit((f * 14 + gb) * 9 + if nb > 7 { 8 } else if nb > 5 { 7 } else if nb > 4 { 6 } else { nb }) != 0 {
                let a2 = if nb > 5 { 2 } else if nb > 1 { 1 } else { 0 }; let mut sum = 0; let mut zc = [0usize; K]; let mut mc = [0usize; K]; let mut rem = ONE;
                for i in 0..na { let v = l_[p + act[i]] as i32; let q = lg((v * (rem - v) / rem.max(1) * 64 / st) * 4).min(13); zc[i] = NF + (f * 14 + q) * 3 + a2; mc[i] = MC + q * 8; rem -= v; }
                for j in 0..3 { let mut s = 0i32; let mut rem = ONE; let r = j * K; for i in 0..na - 1 { let k = act[i]; let v = l_[p + k] as i32; let q = b.num(zc[i], mc[i]); let d = if s != 0 { q * st + ((-(v as i64) * s as i64) / rem as i64) as i32 } else { q * st }; sum += q.abs(); rem -= v; if d != 0 { rr[r + k] = d; s += d; } } rr[r + act[na - 1]] = -s; }
                e_[e + 1] = if sum > 3 { 4 } else { sum as u8 + 1 };
            }
            let mut t = [0i32; 4]; let mut hh = [0u16; 4];
            for &k in &act[..na] { let v = l_[p + k] as i32; let h = gg[k] + rr[k]; let u = gg[K + k] + rr[K + k]; let d = rr[2 * K + k]; let q = [v + h + u + d, v - h + u - d, v + h - u - d, v - h - u + d]; for i in 0..4 { if q[i] >= TINY { o[c[i] * K + k] = q[i] as u16; t[i] += q[i]; hh[i] |= 1 << k; } } }
            for i in 0..4 { mm[c[i]] = if t[i] == ONE { hh[i] } else { one(&mut o[c[i] * K..c[i] * K + K], t[i], big, hh[i]) }; }
        } }
        l_ = o; h_ = mm; wide = w;
    }
    (l_, wide)
}
