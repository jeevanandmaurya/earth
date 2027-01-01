//! The land of a tile out of its causes: a small net that looks at the landscape around every cell (learned by pipeline/land/learn.py), and what the causes cannot tell: a few whole numbers for every 4 x 4 cells, stored.
//! The causes also foresee those numbers, so only the surprise costs bytes. Reading them needs the same numbers to the last bit on every machine: only + - * / and square roots are used here, in a fixed order.
use crate::{facts::*, *};
pub const P: usize = 456; const P1: usize = P / 2; const P2: usize = P / 4; const P3: usize = P / 8;
/// causes as the net sees them: single causes without the climate class and the class of rock, then sixteen kinds of rock
const ROCK: usize = 27; const CLIM: usize = 17; const KINDS: usize = 16;
pub struct Lin { n: usize, m: usize, w: Vec<f32>, b: Vec<f32> } // w: for each of n inputs a row of m
pub struct Block { c: usize, d: Vec<f32>, db: Vec<f32>, a: Lin, b: Lin }
pub struct Net { pub ch: usize, lo: Vec<f32>, k: Vec<f32>, unit: Vec<f32>, lin: Vec<Lin>, blocks: Vec<Block> }
struct Read<'a> { b: &'a [u8], o: usize }
impl<'a> Read<'a> {
    fn i(&mut self) -> usize { let v = i32::from_le_bytes(self.b[self.o..self.o + 4].try_into().unwrap()); self.o += 4; v as usize }
    fn f(&mut self, n: usize) -> Vec<f32> { let v = self.b[self.o..self.o + n * 4].chunks(4).map(|q| f32::from_le_bytes(q.try_into().unwrap())).collect(); self.o += n * 4; v }
    /// n x m numbers of a byte, a unit for each of the m outputs
    fn w(&mut self, n: usize, m: usize) -> Vec<f32> { let s = self.f(m); let v = (0..n * m).map(|i| self.b[self.o + i] as i8 as f32 * s[i % m]).collect(); self.o += (n * m + 3) / 4 * 4; v }
    fn lin(&mut self) -> Lin { let (n, m) = (self.i(), self.i()); let w = self.w(n, m); Lin { n, m, w, b: self.f(m) } }
    fn block(&mut self) -> Block { let c = self.i(); let d = self.w(25, c); Block { c, d, db: self.f(c), a: self.lin(), b: self.lin() } } }
/// o += eight rows of weights x v
#[inline(always)] fn add8(o: &mut [f32], r: &[f32], m: usize, v: &[f32]) { let (a, t) = r.split_at(m); let (b, t) = t.split_at(m); let (c, t) = t.split_at(m); let (d, t) = t.split_at(m); let (e, t) = t.split_at(m); let (f, t) = t.split_at(m); let (g, h) = t.split_at(m); let h = &h[..m]; let o = &mut o[..m]; let v: &[f32; 8] = v.try_into().unwrap();
    for i in 0..m { o[i] += ((a[i] * v[0] + b[i] * v[1]) + (c[i] * v[2] + d[i] * v[3])) + ((e[i] * v[4] + f[i] * v[5]) + (g[i] * v[6] + h[i] * v[7])); } }
#[inline(always)] fn add1(o: &mut [f32], r: &[f32], v: f32) { for (o, r) in o.iter_mut().zip(r) { *o += r * v; } }
impl Lin { /// many places, one after the other. Eight rows of weights serve sixteen places before the next are fetched: they stay in the nearest memory of the processor
    fn go(&self, x: &[f32], o: &mut [f32]) { let (n, m) = (self.n, self.m); for (x, o) in x.chunks(16 * n).zip(o.chunks_mut(16 * m)) { for o in o.chunks_mut(m) { o.copy_from_slice(&self.b); } let mut i = 0; while i + 8 <= n { let w = &self.w[i * m..i * m + 8 * m]; for (x, o) in x.chunks(n).zip(o.chunks_mut(m)) { add8(o, w, m, &x[i..i + 8]); } i += 8; } while i < n { let w = &self.w[i * m..i * m + m]; for (x, o) in x.chunks(n).zip(o.chunks_mut(m)) { add1(o, w, x[i]); } i += 1; } } }
    fn all(&self, x: &[f32]) -> Vec<f32> { let mut o = vec![0f32; x.len() / self.n * self.m]; self.go(x, &mut o); o }
    /// q x q places become one; the inputs come place after place
    fn fold(&self, x: &[f32], p: usize, q: usize) -> Vec<f32> { let n = self.n; let c = n / (q * q); let r = p / q; let mut o = vec![0f32; r * r * self.m]; let mut v = vec![0f32; n * r]; for y in 0..r { for z in 0..r { for b in 0..q { let a = ((y * q + b) * p + z * q) * c; v[z * n + b * q * c..][..q * c].copy_from_slice(&x[a..a + q * c]); } } self.go(&v, &mut o[y * r * self.m..][..r * self.m]); } o } }
impl Block { /// x += b(relu(a(near(x) / its size)))
    fn go(&self, x: &mut [f32], p: usize) { let c = self.c; let l = p * c; let mut rows = vec![0f32; 3 * l]; let (mut t, mut u) = (vec![0f32; l], vec![0f32; p * self.a.m]);
        // a row can only be changed once the two below have been worked out: three results wait in `rows`
        for y in 0..p + 3 { let s = y % 3; if y >= 3 { let j = (y - 3) * l; for (x, r) in x[j..j + l].iter_mut().zip(&rows[s * l..s * l + l]) { *x += r; } } if y >= p { continue; }
            for t in t.chunks_mut(c) { t.copy_from_slice(&self.db); } for j in 0..5 { let w = y + j; if w < 2 || w - 2 >= p { continue; } let x = &x[(w - 2) * l..(w - 1) * l]; for k in 0..5 { let d = &self.d[(j * 5 + k) * c..][..c]; let (from, to) = if k < 2 { (0, 2 - k) } else { (k - 2, 0) }; for (x, t) in x[from * c..].chunks(c).zip(t[to * c..].chunks_mut(c)) { for g in 0..c { t[g] += x[g] * d[g]; } } } }
            for t in t.chunks_mut(c) { let mut n = [0f32; 4]; for q in t.chunks(4) { for g in 0..q.len() { n[g] += q[g] * q[g]; } } let n = 1. / (((n[0] + n[1]) + (n[2] + n[3])) / c as f32 + 1e-4).sqrt(); for v in t.iter_mut() { *v *= n; } }
            self.a.go(&t, &mut u); for v in u.iter_mut() { *v = v.max(0.); } self.b.go(&u, &mut rows[s * l..s * l + l]); } } }
/// twice as many points, drawn smoothly, added to o
fn wider(x: &[f32], p: usize, c: usize, o: &mut [f32]) { let q = 2 * p; let at = |i: usize| -> (usize, usize, f32) { let u = (i as f32 + 0.5) / 2. - 0.5; if u < 0. { return (0, 0, 0.); } let a = u as usize; (a, (a + 1).min(p - 1), u - a as f32) };
    for y in 0..q { let (a, b, f) = at(y); for z in 0..q { let (i, j, g) = at(z); let (k0, k1, k2, k3) = ((1. - f) * (1. - g), (1. - f) * g, f * (1. - g), f * g); let (r, s, t, u) = (&x[(a * p + i) * c..][..c], &x[(a * p + j) * c..][..c], &x[(b * p + i) * c..][..c], &x[(b * p + j) * c..][..c]); let o = &mut o[(y * q + z) * c..][..c]; for e in 0..c { o[e] += (r[e] * k0 + s[e] * k1) + (t[e] * k2 + u[e] * k3); } } } }
fn plus(mut a: Vec<f32>, b: &[f32]) -> Vec<f32> { for (a, b) in a.iter_mut().zip(b) { *a += b; } a }
/// e to the x
pub fn exp(x: f32) -> f32 { let x = (x as f64).clamp(-80., 80.); let k = (x * 1.4426950408889634).floor(); let r = x - k * 0.6931471805599453; let mut s = 1f64; let mut t = 1f64; for i in 1..12 { t *= r / i as f64; s += t; } (s * f64::from_bits(((1023 + k as i64) as u64) << 52)) as f32 }
pub fn ln(x: f32) -> f32 { let b = (x as f64).to_bits(); let mut e = ((b >> 52) & 2047) as i64 - 1023; let mut m = f64::from_bits((b & 0xfffffffffffff) | 0x3ff0000000000000); if m > 1.4142135623730951 { m /= 2.; e += 1; } let z = (m - 1.) / (m + 1.); let q = z * z; let mut s = 0f64; let mut t = z; let mut i = 1; while i < 22 { s += t / i as f64; t *= q; i += 2; } (2. * s + e as f64 * 0.6931471805599453) as f32 }
fn asinh(x: f32) -> f32 { let a = x.abs(); let v = ln(a + (a * a + 1.).sqrt()); if x < 0. { -v } else { v } }
// ---- the stored numbers: the spread foreseen says how likely each is
const BINS: usize = 48; const MOST: i32 = 24; const ALL: usize = 2 * MOST as usize + 2; const TOP: u32 = 1 << 15;
pub struct Odds(Vec<[u16; ALL + 1]>);
impl Odds { pub fn new() -> Self { let s = |t: f32| 1. / (1. + exp(-1.7 * t)); Odds((0..BINS).map(|b| { let g = exp(-3.4 + 6.6 * (b as f32 + 0.5) / BINS as f32); let mut o = [0u16; ALL + 1]; let room = (TOP - 2 * ALL as u32) as f32; let mut a = 0u32; for i in 0..ALL { o[i] = a as u16; let p = if i < ALL - 1 { let k = (i as i32 - MOST) as f32; s((k + 0.5) / g) - s((k - 0.5) / g) } else { 0. }; a += 1 + (p * room) as u32; } let rest = TOP - a; let m = MOST as usize; for i in m + 1..=ALL { o[i] = if i < ALL { o[i] + rest as u16 } else { TOP as u16 }; } o }).collect()) }
    fn bin(ls: f32) -> usize { (((ls + 3.4) * (BINS as f32 / 6.6)) as i32).clamp(0, BINS as i32 - 1) as usize } }
pub struct Pen { lo: u64, r: u32, held: u8, n: usize, pub o: Vec<u8> }
impl Pen { pub fn new() -> Self { Pen { lo: 0, r: u32::MAX, held: 0, n: 1, o: vec![] } } fn shift(&mut self) { if self.lo < 0xff000000 || self.lo > 0xffffffff { let c = (self.lo >> 32) as u8; let mut h = self.held; while self.n > 0 { self.o.push(h.wrapping_add(c)); h = 255; self.n -= 1; } self.held = (self.lo >> 24) as u8; } self.n += 1; self.lo = (self.lo & 0xffffff) << 8; }
    fn part(&mut self, a: u32, b: u32, bits: u32) { let u = self.r >> bits; self.lo += (u * a) as u64; self.r = u * (b - a); while self.r < 1 << 24 { self.r <<= 8; self.shift(); } } pub fn put(&mut self, t: &[u16; ALL + 1], k: i32) { let z = k.clamp(-400, 400); let i = if z.abs() <= MOST { (z + MOST) as usize } else { ALL - 1 }; self.part(t[i] as u32, t[i + 1] as u32, 15); if i == ALL - 1 { let v = (z + 512) as u32; self.part(v, v + 1, 10); } }
    pub fn end(mut self) -> Vec<u8> { for _ in 0..5 { self.shift(); } self.o.remove(0); while self.o.last() == Some(&0) { self.o.pop(); } self.o } }
struct Eye<'a> { b: &'a [u8], i: usize, r: u32, c: u32 }
impl<'a> Eye<'a> { fn new(b: &'a [u8]) -> Self { let mut e = Eye { b, i: 0, r: u32::MAX, c: 0 }; for _ in 0..4 { e.c = e.c << 8 | e.next(); } e } fn next(&mut self) -> u32 { let v = *self.b.get(self.i).unwrap_or(&0); self.i += 1; v as u32 }
    fn cut(&mut self, u: u32, a: u32, b: u32) { self.c -= u * a; self.r = u * (b - a); while self.r < 1 << 24 { self.r <<= 8; self.c = self.c << 8 | self.next(); } }
    fn get(&mut self, t: &[u16; ALL + 1]) -> i32 { let u = self.r >> 15; let v = (self.c / u).min(TOP - 1); let (mut a, mut b) = (0, ALL); while b - a > 1 { let m = (a + b) / 2; if t[m] as u32 <= v { a = m; } else { b = m; } } self.cut(u, t[a] as u32, t[a + 1] as u32); if a < ALL - 1 { return a as i32 - MOST; } let u = self.r >> 10; let v = (self.c / u).min(1023); self.cut(u, v, v + 1); v as i32 - 512 } }
/// what the net is given: causes at every cell (P x P x ci), those of blocks (P3 x P3 x cf), and where there is land (P2 x P2)
pub struct Seen { pub x: Vec<f32>, pub g: Vec<f32>, pub land: Vec<bool>, ci: usize, cf: usize }
impl Net {
    pub fn read(b: &[u8]) -> Net { let mut r = Read { b, o: 0 }; let (k, ch, nl, nb) = (r.i(), r.i(), r.i(), r.i()); let lo = r.f(k); let hi = r.f(k); let unit = r.f(NL); Net { ch, k: lo.iter().zip(&hi).map(|(a, b)| 255. / (b - a)).collect(), lo, unit, lin: (0..nl).map(|_| r.lin()).collect(), blocks: (0..nb).map(|_| r.block()).collect() } }
    pub fn see(&self, f: &Facts) -> Seen { let k = f.count(); let ci = NL - 2 + KINDS; let cf = k - NL; let mut x = vec![0f32; P * P * ci]; let mut g = vec![0f32; P3 * P3 * cf]; let mut land = vec![false; P2 * P2]; let mut v = vec![0f32; k];
        for y in 0..P { for z in 0..P { let i = y.min(N - 1) * N + z.min(N - 1); f.at(i, &mut v); if f.land[i] > 0. && y < N && z < N { land[(y / 4) * P2 + z / 4] = true; } for c in 0..NL { if self.unit[c] > 0. { v[c] = asinh(v[c] / self.unit[c]); } } let q = |c: usize| -> f32 { let t = (v[c] - self.lo[c]) * self.k[c] + 0.5; if t > 0. { t.min(255.).floor() } else { 0. } }; let o = &mut x[(y * P + z) * ci..][..ci]; let mut n = 0; for c in 0..NL { if c == CLIM || c == ROCK { continue; } o[n] = q(c) / 127.5 - 1.; n += 1; } o[n + (v[ROCK] as usize & 15)] = 1.;
            let b = &mut g[((y / 8) * P3 + z / 8) * cf..][..cf]; for c in 0..cf { let t = (v[NL + c] - self.lo[NL + c]) * self.k[NL + c] + 0.5; b[c] += t.clamp(0., 255.); } } }
        for v in g.iter_mut() { *v = (*v / 64. + 0.5).floor().min(255.) / 127.5 - 1.; } Seen { x, g, land, ci, cf } }
    /// what the causes foresee of the stored numbers: middle and ln of the spread
    pub fn foresee(&self, s: &Seen) -> Vec<f32> { let a = self.lin[0].fold(&s.x, P, 4); let b = self.lin[1].all(&s.g); let m = self.lin[0].m; let mut a = a; for y in 0..P2 { for z in 0..P2 { let q = &b[((y / 2) * P3 + z / 2) * m..][..m]; for (a, b) in a[(y * P2 + z) * m..][..m].iter_mut().zip(q) { *a += b; } } } self.blocks[0].go(&mut a, P2); self.blocks[1].go(&mut a, P2); self.lin[2].all(&a) }
    /// e: what the learner would like to store; gives the bytes
    pub fn write(&self, s: &Seen, o: &Odds, e: &[f32]) -> Vec<u8> { let p = self.foresee(s); let c = self.ch; let mut sum = 7u32; let mut w = Pen::new(); for i in 0..P2 * P2 { if !s.land[i] { continue; } for k in 0..c { let q = &p[i * 2 * c..]; let v = e[i * c + k]; let z = if v == v { (v - q[k] + 0.5).floor() as i32 } else { 0 }; w.put(&o.0[Odds::bin(q[c + k] * 0.5)], z); sum = Self::sum(sum, z.clamp(-400, 400)); } } let mut b = (sum as u16).to_le_bytes().to_vec(); b.extend(w.end()); b }
    fn sum(s: u32, z: i32) -> u32 { let s = s.wrapping_mul(31).wrapping_add(z as u32); s ^ s >> 16 }
    /// The first two bytes tell whether the causes were the same as when it was written. If not, all that follows is rubbish: then nothing is known, only what the causes foresee, and the answer is false
    pub fn known(&self, s: &Seen, o: &Odds, b: &[u8]) -> (Vec<f32>, bool) { let p = self.foresee(s); let c = self.ch; let mut sum = 7u32; let mut r = Eye::new(b.get(2..).unwrap_or(&[])); let mut v = vec![0f32; P2 * P2 * c]; for i in 0..P2 * P2 { if !s.land[i] { continue; } for k in 0..c { let q = &p[i * 2 * c..]; let z = r.get(&o.0[Odds::bin(q[c + k] * 0.5)]); sum = Self::sum(sum, z); v[i * c + k] = q[k] + z as f32; } } let fits = b.len() > 1 && sum as u16 == u16::from_le_bytes([b[0], b[1]]); if !fits { for i in 0..P2 * P2 { if s.land[i] { for k in 0..c { v[i * c + k] = p[i * 2 * c + k]; } } } } (v, fits) }
    /// how much more or less of every class there is than the mixture of the block says: P x P x 10
    pub fn land(&self, s: &Seen, z: &[f32]) -> Vec<f32> { let l = |i: usize| &self.lin[i + 3]; let b = |i: usize| &self.blocks[i + 2]; let _ = (s.ci, s.cf);
        let mut a0 = l(0).all(&s.x); b(0).go(&mut a0, P); let mut a1 = plus(l(4).fold(&a0, P, 2), &l(1).fold(&s.x, P, 2)); b(1).go(&mut a1, P1); b(2).go(&mut a1, P1); let mut a2 = plus(l(5).fold(&a1, P1, 2), &l(2).all(z)); b(3).go(&mut a2, P2); b(4).go(&mut a2, P2); let mut a3 = plus(l(6).fold(&a2, P2, 2), &l(3).all(&s.g)); for i in 5..8 { b(i).go(&mut a3, P3); }
        wider(&l(7).all(&a3), P3, l(7).m, &mut a2); drop(a3); b(8).go(&mut a2, P2); wider(&l(8).all(&a2), P2, l(8).m, &mut a1); drop(a2); b(9).go(&mut a1, P1); wider(&l(9).all(&a1), P1, l(9).m, &mut a0); drop(a1); b(10).go(&mut a0, P); l(10).all(&a0) }
}
/// shares of the ten classes on the land of every cell, from the causes and the stored numbers
pub fn known_land(f: &Facts, n: &Net, o: &Odds, b: &[u8]) -> (Vec<f32>, bool) { let s = n.see(f); let (z, fits) = n.known(&s, o, b); let d = n.land(&s, &z); let mut p = vec![0f32; NN * C]; for i in 0..NN { if f.land[i] <= 0. { continue; } let q = &mut p[i * C..i * C + C]; f.mixture(i, q); let e = &d[(i / N * P + i % N) * C..][..C]; let mut t = 0f32; for c in 0..C { q[c] = (q[c] + 2e-3) * exp(e[c].clamp(-30., 30.)); t += q[c]; } for v in q.iter_mut() { *v /= t; } } (p, fits) }
