// Reader of the real streets (streets/index.bin, streets/X_Y.bin). Format: docs/cloud/real-streets.md; writer: pipeline/streets.
// Data © OpenStreetMap contributors, ODbL 1.0, through Overture Maps. No libraries; whole numbers and exact arithmetic only, so every browser draws the same lines.
//   const S = open(indexBytes); if (S.has(x, y)) const d = S.decode(cellBytes, x, y); for (const l of lines(d)) l.points, l.class, l.bridge ...
export const CELL = 0.46875, CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian'];
export const BRIDGE = 1, TUNNEL = 2, UNPAVED = 4, ONEWAY = 8, RAMP = 16;            // d.flags. One way: traffic runs from the first point to the last
const COLS = 768, ROWS = 384, TURN = 4096, SHAPES = 16, NUM = 28;
const AX = 0, AXM = AX + 28 * 3 * 4, SAME = AXM + 5 * 17 * 4, CLS = SAME + 960, WAY = CLS + 200 * 16, ROUGH = WAY + 54 * 4, RAMPS = ROUGH + 36, JOIN = RAMPS + 18, SHAPE = JOIN + 120 * 14, OTHER = SHAPE + 2 * 3 * 7 * 17, RANK = OTHER + 4,
  SLEN = RANK + NUM, NLEN = SLEN + 17 * 3 * 16, NOFF = NLEN + 2 * 14 * 3 * 32, SOFF = NOFF + 5 * 14 * NUM, DEG = SOFF + SHAPES * 6 * NUM, SPAN = DEG + 3 * 4 * 5 * 4 * 8, SPOS = SPAN + 64, KD = SPOS + 3 * NUM, KDN = KD + 34 * 64, BDEG = KDN + 2 * NUM, NA = BDEG + 32;
const ALONG = 128, AGAINST = 256, LINK = 512, ROUGHLY = 64;                         // bits of a kind of street while decoding (0-3: class)
const LL = Int32Array.of(9, 14, 20, 28, 40, 56, 80, 112, 160, 224, 320, 448, 640, 896, 1280, 1792), MB = [24, 32, 48, 80, 144, 400, 912, 2960], MK = [3, 4, 5, 6, 8, 9, 11, 13];
const CO = new Int32Array(TURN), SI = new Int32Array(TURN), HALF = new Uint8Array(4096);
{ let c = 1, s = 0; const a = 2 * 3.14159265358979323846 / TURN, a2 = a * a, cd = 1 - a2 / 2 + a2 * a2 / 24 - a2 * a2 * a2 / 720, sd = a * (1 - a2 / 6 + a2 * a2 / 120);      // only + and *: the same everywhere
  for (let i = 0; i < TURN; i++) { CO[i] = Math.floor(c * 65536 + .5); SI[i] = Math.floor(s * 65536 + .5); const x = c * cd - s * sd; s = s * cd + c * sd; c = x; }
  for (let i = 0; i < 4096; i++) { let k = 0; while (k < 13 && i >= (k & 1 ? 45 << (k >> 1) : 32 << (k >> 1))) k++; HALF[i] = k; } }
const half = L => L > 4095 ? 13 : HALF[L];                                         // length in half octaves
const angle = (x, y) => { const a = Math.abs(x), b = Math.abs(y), t = a > b ? b / a : a > 0 || b > 0 ? a / b : 0; let h = Math.floor(t * (512 + (1 - t) * (159.5 + 43.2 * t)) + .5); if (a <= b) h = 1024 - h; if (x < 0) h = 2048 - h; if (y < 0) h = 4096 - h; return h & 4095; };
const group = c => c < 5 ? 0 : c === 5 ? 1 : 2, turned = w => w & ~(ALONG | AGAINST) | (w & ALONG) << 1 | (w & AGAINST) >> 1, clamp = (v, m) => v < 0 ? 0 : v >= m ? m - 1 : v;
// ---- the coder: chances that learn. State is kept in the module; decode() is never entered twice at once
let B, at, end, code, range, LIMIT = 60; const P = new Int32Array(NA), DT = new Int32Array(256);
function bit(c) { const v = P[c], q = v >>> 16, n = v & 65535; let p = q >> 4; if (p < 1) p = 1; const m = (range >>> 12) * p; let y, t;
  if (code < m) { range = m; y = 1; t = q + ((65535 - q) * DT[n] >> 15); } else { code -= m; range -= m; y = 0; t = q + (-q * DT[n] >> 15); }
  P[c] = t << 16 | (n < LIMIT ? n + 1 : n); while (range < 8388608) { range <<= 8; code = code << 8 | (at < end ? B[at] : 0); at++; } return y; }
function raw(bits) { let v = 0; while (bits--) { const m = (range >>> 12) * 2048; if (code < m) { range = m; v = v * 2 + 1; } else { code -= m; range -= m; v *= 2; } while (range < 8388608) { range <<= 8; code = code << 8 | (at < end ? B[at] : 0); at++; } } return v; }
function tree(c, bits) { let nd = 1, C = code, R = range; const top = 1 << bits; while (nd < top) { const i = c + nd, v = P[i], q = v >>> 16, n = v & 65535; let p = q >> 4; if (p < 1) p = 1; const m = (R >>> 12) * p, d = DT[n]; let t;      // bit(), written out for speed
    if (C < m) { R = m; nd = nd * 2 + 1; t = q + ((65535 - q) * d >> 15); } else { C -= m; R -= m; nd *= 2; t = q + (-q * d >> 15); } P[i] = t << 16 | (n < LIMIT ? n + 1 : n); while (R < 8388608) { R <<= 8; C = C << 8 | (at < end ? B[at] : 0); at++; } } code = C; range = R; return nd - top; }
function num(c, sg) { if (!bit(c)) return 0; const neg = bit(c + 1 + sg); let k = 0; while (bit(c + 4 + (k < 11 ? k : 11))) if (++k > 24) throw new Error('streets: broken file'); let u = 1; if (k) { u = 2 + bit(c + 16 + (k < 11 ? k : 11)); if (k > 1) u = u * (1 << k - 1) + raw(k - 1); } return neg ? -u : u; }
// ---- tables that grow
let cap = 0, nx, ny, nh, no, next, bnext, sh, sw, lon, lat, stack; const grow = (a, n, T) => { const b = new T(n); if (a) b.set(a); return b; };
function room(n) { if (n <= cap) return; cap = Math.max(n, cap * 2, 4096); nx = grow(nx, cap, Int32Array); ny = grow(ny, cap, Int32Array); nh = grow(nh, cap, Int32Array); no = grow(no, cap, Int32Array); next = grow(next, cap, Int32Array); bnext = grow(bnext, cap, Int32Array); sh = grow(sh, cap * 4, Int32Array); sw = grow(sw, cap * 4, Int32Array); lon = grow(lon, cap, Float64Array); lat = grow(lat, cap, Float64Array); stack = grow(stack, cap, Int32Array); }
const G = 128, GB = 1024; let grid = new Int32Array(0), big = new Int32Array(0), gw, gh, bw, bh; const len = new Int32Array(8); let N, fit, mean; const FAR = 300;
/** the open junction that lies best in direction h from x, y; fit: how well */
function look(g, nxt, S, w, hh, x, y, h, self) { const c = CO[h], s = SI[h], cx = clamp(Math.trunc(x / S), w), cy = clamp(Math.trunc(y / S), hh), l = h - 512 & 4095, r = h + 512 & 4095, cl = CO[l], cr = CO[r], sl = SI[l], sr = SI[r],
    y0 = Math.max(0, cy - (sl < 0 || sr < 0 ? 1 : 0)), y1 = Math.min(cy + (sl > 0 || sr > 0 ? 1 : 0), hh - 1), x0 = Math.max(0, cx - (cl < 0 || cr < 0 ? 1 : 0)), x1 = Math.min(cx + (cl > 0 || cr > 0 ? 1 : 0), w - 1); let best = Infinity, ba = 0, bl = 0, bi = -1, bf = 0;
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { let i = g[gy * w + gx], from = -1; while (i >= 0) { const j = nxt[i]; if (!no[i]) { if (from < 0) g[gy * w + gx] = j; else nxt[from] = j; i = j; continue; }
    if (i !== self) { const dx = nx[i] - x, dy = ny[i] - y, al = dx * c + dy * s; if (al > 0) { const la = Math.abs(dy * c - dx * s); if (la <= al && al + 2 * la <= best) { const rc = CO[nh[i]], rs = SI[nh[i]], u = -(dx * rc + dy * rs), v = -(dy * rc - dx * rs), k = Math.abs(u) >= Math.abs(v) ? (u >= 0 ? 0 : 2) : (v >= 0 ? 1 : 3), f = sw[i * 4 + k] < 0 ? 1 : 0, m = al + 2 * la + (f ? 0 : al + la); if (m < best || (m === best && i < bi)) { best = m; bi = i; ba = al; bl = la; bf = f; } } } }
    from = i; i = j; } }
  if (bi >= 0) { const E = len[(h + 128 >> 8) & 7] * 65536, r = bl / ba, R = ba < E * .5 ? 0 : ba < E * .85 ? 1 : ba < E * 1.18 ? 2 : ba < E * 2 ? 3 : 4, L = r < .03 ? 0 : r < .08 ? 1 : r < .16 ? 2 : r < .3 ? 3 : r < .6 ? 4 : 5; fit = ((bf * 5 + R) * 6 + L) * 14 + half(Math.floor(ba / 65536)); }
  return bi; }
function find(x, y, h, self) { const i = look(grid, next, G, gw, gh, x, y, h, self); return i >= 0 || mean < FAR * 16 ? i : look(big, bnext, GB, bw, bh, x, y, h, self); }   // where streets are short, nothing further off is worth a look
/** the open junction with r open ones nearer to x, y */
function ranked(x, y, self, cand, r) { const cx = clamp(Math.trunc(x / G), gw), cy = clamp(Math.trunc(y / G), gh); for (let R = 1; ; R *= 2) { let n = 0; const d2 = R * G * R * G; for (let gy = Math.max(0, cy - R); gy <= cy + R && gy < gh; gy++) for (let gx = Math.max(0, cx - R); gx <= cx + R && gx < gw; gx++) for (let i = grid[gy * gw + gx]; i >= 0; i = next[i]) if (no[i] && i !== self && i !== cand) { const e = (nx[i] - x) * (nx[i] - x) + (ny[i] - y) * (ny[i] - y); if (e <= d2) { if (n >= rd.length) { rd = grow(rd, n * 2, Float64Array); ri = grow(ri, n * 2, Int32Array); } rd[n] = e; ri[n++] = i; } }
    if (n > r) for (let k = 0; ; k++) { let b = k; for (let i = k + 1; i < n; i++) if (rd[i] < rd[b] || (rd[i] === rd[b] && ri[i] < ri[b])) b = i; if (k === r) return ri[b]; rd[b] = rd[k]; ri[b] = ri[k]; }
    if (R > gw + gh) throw new Error('streets: broken file'); } }
let rd = new Float64Array(256), ri = new Int32Array(256);
function node(x, y, h, open, out) { if (N >= cap) room(N + 1); const i = N++; nx[i] = x; ny[i] = y; nh[i] = h; no[i] = open; const k = i * 4; sw[k] = sw[k + 1] = sw[k + 3] = -1; sw[k + 2] = out; sh[k + 2] = h + 2048 & 4095; const g = clamp(Math.trunc(y / G), gh) * gw + clamp(Math.trunc(x / G), gw), b = clamp(Math.trunc(y / GB), bh) * bw + clamp(Math.trunc(x / GB), bw); next[i] = grid[g]; grid[g] = i; bnext[i] = big[b]; big[b] = i; return i; }
/** places sent as counts in halves of halves */
function places(n, x0, x1, y0, y1, out) { if (!n) return; if (n < 0 || n > 1e6) throw new Error('streets: broken file'); if (x1 - x0 === 1 && y1 - y0 === 1) { while (n--) out.push(x0, y0); return; } const hx = x1 - x0 >= y1 - y0, m = hx ? x0 + x1 >> 1 : y0 + y1 >> 1, small = (hx ? x1 - x0 : y1 - y0) < 128 ? 1 : 0; const a = n === 1 ? raw(1) : n < 16 ? tree(KD + ((n - 2) * 2 + small) * 16, 32 - Math.clz32(n)) : (n >> 1) + num(KDN + small * NUM, 0); if (a < 0 || a > n) throw new Error('streets: broken file');
  if (hx) { places(a, x0, m, y0, y1, out); places(n - a, m, x1, y0, y1, out); } else { places(a, x0, x1, y0, m, out); places(n - a, x0, x1, m, y1, out); } }
let pts = new Float64Array(0), np, first = new Uint32Array(0), nl, kinds = new Uint8Array(0), flags = new Uint8Array(0), px = new Int32Array(64), py = new Int32Array(64);
function put(a, b) { if (np + 2 > pts.length) pts = grow(pts, Math.max(8192, pts.length * 2), Float64Array); pts[np++] = a; pts[np++] = b; }
function begin(w, over) { if (nl + 2 > first.length) { const n = Math.max(4096, first.length * 2); first = grow(first, n, Uint32Array); kinds = grow(kinds, n, Uint8Array); flags = grow(flags, n, Uint8Array); } first[nl] = np / 2; kinds[nl] = w & 15; flags[nl++] = over | (w & ROUGHLY ? UNPAVED : 0) | (w & (ALONG | AGAINST) ? ONEWAY : 0) | (w & LINK ? RAMP : 0); }

/** reads streets/index.bin. -> { has(x, y), size(x, y), file(x, y), decode(bytes, x, y), cells, limit (metres), licence, unit(y): the smallest step in degrees east and south } */
export function open(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), v = new DataView(u.buffer, u.byteOffset, u.byteLength); if (v.getUint32(0, true) !== 0x31525453) throw new Error('streets: not an index file'); let p = 4; const u16 = () => (p += 2, v.getUint16(p - 2, true)), u32 = () => (p += 4, v.getUint32(p - 4, true)), vi = () => { let r = 0, s = 1, b; do { b = u[p++]; r += (b & 127) * s; s *= 128; } while (b & 128); return r; };
  const T = { limit: u16() / 100, sets: u16(), chances: u16(), ql: u16(), q0: u16(), qa: u16(), qs: u16(), root: u16(), learn: u16(), H: u32(), Kv: u32() }; if (T.chances !== NA) throw new Error('streets: index of another version'); const W = [], K = []; for (let i = 0; i < ROWS; i++) W.push(u32()); for (let i = 0; i <= ROWS; i++) K.push(u32());
  const sets = []; for (let k = 0; k < T.sets; k++) { const a = new Int32Array(NA); for (let i = 0; i < NA; i++) { const q = u16(); a[i] = (q >> 6) << 22 | q & 63; } sets.push(a); }
  const cells = new Map(); for (let n = u32(), c = -1; n--;) { c += vi() + 1; const s = vi(); cells.set(c, s); }     // sizes in bytes
  const id = (x, y) => y * COLS + x, licence = new TextDecoder().decode(u.subarray(p));
  return { limit: T.limit, licence, cells, unit: y => [CELL / W[y], CELL / T.H], has: (x, y) => cells.has(id(x, y)), size: (x, y) => cells.get(id(x, y)) || 0, file: (x, y) => `streets/${x}_${y}.bin`,
    decode: (b, x, y, part = -1) => { b = b instanceof Uint8Array ? b : new Uint8Array(b); const n = parts(b); if (n === 1) return decode(T, W, K, sets, b, x, y); const z = []; for (let i = 0, p = 10; i < 4; i++) { const l = i < 3 ? b[1 + 3 * i] | b[2 + 3 * i] << 8 | b[3 + 3 * i] << 16 : b.length - p; z.push(b.subarray(p, p + l)); p += l; } const one = i => z[i].length ? decode(T, W, K, sets, z[i], x, y) : { count: 0, first: new Uint32Array(1), points: new Float64Array(0), class: new Uint8Array(0), flags: new Uint8Array(0) }; return part >= 0 ? one(part) : join([0, 1, 2, 3].map(one)); } }; }
/** how many pieces a file has: 1, or 4 (the quarters north west, north east, south west, south east of a full cell). decode(bytes, x, y, i) unpacks one of the four, to share the work over several moments */
export const parts = b => (b instanceof Uint8Array ? b : new Uint8Array(b, 0, 1))[0] === 255 ? 4 : 1;
function join(D) { const n = D.reduce((s, d) => s + d.count, 0), m = D.reduce((s, d) => s + d.points.length, 0), r = { count: n, first: new Uint32Array(n + 1), points: new Float64Array(m), class: new Uint8Array(n), flags: new Uint8Array(n) }; let i = 0, p = 0; for (const d of D) { for (let k = 0; k <= d.count; k++) r.first[i + k] = d.first[k] + p / 2; r.points.set(d.points, p); r.class.set(d.class, i); r.flags.set(d.flags, i); i += d.count; p += d.points.length; } return r; }

/** one stream -> { count, first (first point of every line, and the end), points (lon, lat, lon, lat ... in degrees), class, flags } */
function decode(T, Ws, Ks, sets, bytes, X, Y) {
  const { ql, q0, qa, qs, root } = T; for (let i = 0; i < 256; i++) DT[i] = Math.floor(327680 / (10 * i + 12)); LIMIT = T.learn; const head = bytes[0]; P.set(sets[head & 15]); B = bytes; end = bytes.length; at = 5; code = bytes[1] << 24 | bytes[2] << 16 | bytes[3] << 8 | bytes[4]; range = 0x7FFFFFFF;
  const part = head >> 4, q = part ? 2 : 1, ox = part ? part - 1 & 1 : 0, oy = part ? part - 1 >> 1 : 0, W = Ws[Y] / q, H = T.H / q, Kv = T.Kv / q, Kn = oy ? Ks[Y] / q : Ks[Y] / q, Ksouth = part && !oy ? Ks[Y] / q : Ks[Y + 1] / q, S = CELL / q, west = -180 + X * CELL + ox * S, north = 90 - Y * CELL - oy * S;
  gw = Math.trunc(W / G) + 1; gh = Math.trunc(H / G) + 1; bw = Math.trunc(W / GB) + 1; bh = Math.trunc(H / GB) + 1; if (grid.length < gw * gh) grid = new Int32Array(gw * gh); if (big.length < bw * bh) big = new Int32Array(bw * bh); grid.fill(-1); big.fill(-1); len.fill(160); N = np = nl = 0; mean = 3200; let side = 6, last = 6;
  const step = (L, a) => { const s = Math.trunc((a * 652 + (L >> 1)) / L); return s < 1 ? 1 : s; }, usual = () => Math.min(6, Math.max(0, half(mean >> 4) - 2) >> 1), xy = i => { lon[i] = west + nx[i] / W * S; lat[i] = north - ny[i] / H * S; };
  const roots = []; for (let s = 0; s < 4; s++) { const n = num(KDN, 0), K = s < 2 ? Kv : s === 2 ? Kn : Ksouth, a = []; places(n, 0, K + 1, 0, 1, a); for (let i = 0; i < a.length; i += 2) roots.push(s, a[i], K); }
  for (let r = 0; r < roots.length; r += 3) { const s = roots[r], k = roots[r + 1], K = roots[r + 2]; let d = tree(BDEG, 3); if (d === 7) d = raw(8); const i = node(s === 0 ? 0 : s === 1 ? W : Math.floor(k * W / K + .5), s === 2 ? 0 : s === 3 ? H : Math.floor(k * H / K + .5), s === 0 ? 0 : s === 1 ? 2048 : s === 2 ? 1024 : 3072, d, 6); 
    lon[i] = s === 0 ? west : s === 1 ? west + S : -180 + X * CELL + (k + ox * K) / (K * q) * CELL; lat[i] = s === 2 ? north : s === 3 ? north - S : 90 - Y * CELL - (k + oy * K) / (K * q) * CELL; }   // worked out for the whole cell, so both sides of a border get the very same number
  const borders = N, inner = []; places(num(KDN + NUM, 0), 0, Math.trunc(W / root) + 1, 0, Math.trunc(H / root) + 1, inner);
  const walk = i => { let sp = 0; stack[sp++] = i; while (sp) { const v = stack[sp - 1]; if (!no[v]) { sp--; continue; } no[v]--; const u = draw(v); if (u >= 0) stack[sp++] = u; } };
  const draw = v => {
    if (at > end + 64) throw new Error('streets: broken file'); const V = v * 4, op = no[v] < 2 ? no[v] : 2, f0 = sw[V] >= 0 ? 1 : 0, f1 = sw[V + 1] >= 0 ? 1 : 0, f2 = sw[V + 2], f3 = sw[V + 3] >= 0 ? 1 : 0; const a0 = tree(AX + ((f2 < 0 ? 24 + Math.min(3, f0 + f1 + f3) : (f0 | f1 << 1 | f3 << 2) * 3 + op) * 3 + (f2 < 0 ? 0 : group(f2 & 15))) * 4, 2);
    /* the kind of street */
    const o = a0 + 2 & 3, ow = sw[V + o], ty = a0 === 0 ? 0 : a0 === 2 ? 3 : ow >= 0 ? 1 : 2, p = ow >= 0 ? turned(ow) : a0 === 0 ? last : side, pc = p & 15; let w = p;
    if (!bit(SAME + ((((ty * 10 + pc) * 2 + (p & (ALONG | AGAINST) ? 1 : 0)) * 2 + (side === p ? 1 : 0)) * 2 + f0) * 3 + op)) { const c = tree(CLS + (((ty ? 1 : 0) * 10 + pc) * 10 + ((f2 >= 0 ? f2 : last) & 15)) * 16, 4), eq = c === pc ? 1 : 0; w = c; if (c < 5 && bit(RAMPS + c * 2 + (p & LINK ? 1 : 0))) w |= LINK; const y = tree(WAY + ((c * 3 + (p & ALONG ? 1 : p & AGAINST ? 2 : 0)) * 2 + eq) * 4, 2); w |= y === 1 ? ALONG : y === 2 ? AGAINST : 0; if (bit(ROUGH + (c * 2 + (p & ROUGHLY ? 1 : 0)) * 2 + eq)) w |= ROUGHLY; }
    const g = group(w & 15); let x = nx[v], y = ny[v], h = 0, h0 = 0, ps = 5, pj = 16, a = a0, u = -1, L = 0, total = 0, n = 1, mid = 0; px[0] = x; py[0] = y;
    for (;;) { const hd = mid ? h + a * 1024 & 4095 : (ow >= 0 ? sh[V + o] + 2048 : nh[v] + a * 1024) & 4095, self = mid ? -1 : v, cand = find(x, y, hd, self), has = cand >= 0 ? 1 : 0; let done = 0;
      if (has && bit(JOIN + mid * 840 + fit)) { u = cand; done = 1; }
      else { const E = half(len[(hd + 128 >> 8) & 7]), sg = ps === 1 || ps === 3 ? 1 : ps === 2 || ps === 4 ? 2 : 0; let t = 0;
        if (bit(SHAPE + ((mid * 3 + g) * 7 + usual()) * 17 + (mid ? pj : E))) { const j = tree(SLEN + ((mid ? pj : 16) * 3 + g) * 16, 4); t = num(SOFF + (j * 6 + ps) * NUM, sg); pj = j; L = LL[j]; h = hd + t * step(L, qs) & 4095; }
        else if (bit(OTHER + mid * 2 + has)) { u = ranked(x, y, self, cand, num(RANK, 0)); done = 1; }
        else { done = 1; let m = tree(NLEN + ((mid * 14 + E) * 3 + g) * 32, 5) + 1; if (m === 32) { const k = raw(3), c = 4 << 2 * k, dx = raw(2 * k + 3) - c, dy = raw(2 * k + 3) - c; h = angle(dx, dy); L = -Math.floor(Math.sqrt(16 * dx * dx + 16 * dy * dy)); x += 4 * dx; y += 4 * dy; } else { if (m >= 24) { const i = m - 24; m = MB[i] + raw(MK[i]); } L = q0 + (m - 1) * ql; t = num(NOFF + ((mid ? 4 : ty) * 14 + half(L)) * NUM, sg); h = hd + t * step(L, qa) & 4095; } }
        if (u < 0) { if (L > 0) { x += Math.floor((L * CO[h] + 32768) / 65536); y += Math.floor((L * SI[h] + 32768) / 65536); ps = t === 0 ? 0 : t === 1 ? 1 : t === -1 ? 2 : t > 0 ? 3 : 4; } else L = -L; } }
      if (u >= 0) { const dx = nx[u] - x, dy = ny[u] - y; h = angle(dx, dy); L = Math.floor(Math.sqrt(dx * dx + dy * dy)); x = nx[u]; y = ny[u]; }
      if (!mid) h0 = h; total += L; if (n >= px.length) { px = grow(px, n * 2, Int32Array); py = grow(py, n * 2, Int32Array); } px[n] = x; py[n++] = y; if (done) break; mid = 1; if (at > end + 64) throw new Error('streets: broken file'); a = tree(AXM + (ps * 17 + pj) * 4, 2); }
    /* what both ends now know */
    mean += (total << 4) - mean >> 4; if (sw[V + a0] < 0) { sw[V + a0] = w; sh[V + a0] = h0; } len[(h + 128 >> 8) & 7] = L > 1 ? L : 1; last = w; if (a0) side = w; let made = -1; const r = h + 2048 & 4095;
    if (u >= 0) { no[u]--; const k = u * 4 + ((r - nh[u] + 512 & 4095) >> 10); if (sw[k] < 0) { sw[k] = turned(w); sh[k] = r; } }
    else { let dg = no[v] - 1; for (let k = 0; k < 4; k++) if (sw[V + k] >= 0) dg++; dg = Math.min(3, Math.max(0, dg)); let d = tree(DEG + (((g * 4 + dg) * 5 + Math.min(4, Math.max(0, half(L) - 2) >> 1)) * 4 + ty) * 8, 3); if (d === 7) d = raw(8); u = made = node(x, y, h, d, turned(w)); xy(made); }
    /* bridges and tunnels, then the line itself */
    const c = Math.min(w & 15, 8), lb = total < 128 ? 0 : total < 400 ? 1 : 2, back = w & AGAINST ? 1 : 0, from = np, l0 = nl;
    if (!bit(SPAN + c * 3 + lb)) { begin(w, 0); put(lon[v], lat[v]); for (let i = 1; i < n - 1; i++) put(west + px[i] / W * S, north - py[i] / H * S); put(lon[u], lat[u]); }
    else spans(v, u, n, w, lb, total, west, north, W, H, S);
    if (back) { let i = from, j = np - 2; while (i < j) { const a = pts[i], b = pts[i + 1]; pts[i] = pts[j]; pts[i + 1] = pts[j + 1]; pts[j] = a; pts[j + 1] = b; i += 2; j -= 2; } if (nl - l0 > 1) turn(l0); }
    return made; };
  for (let i = 0; i < borders; i++) if (no[i]) walk(i);
  for (let i = 0; i < inner.length; i += 2) { let d = tree(BDEG + 8, 3); if (d === 7) d = raw(8); const k = node(inner[i] * root + (root >> 1), inner[i + 1] * root + (root >> 1), 0, d, -1); xy(k); walk(k); }
  if (nl + 1 > first.length) first = grow(first, nl + 1, Uint32Array); first[nl] = np / 2; return { count: nl, first: first.slice(0, nl + 1), points: pts.slice(0, np), class: kinds.slice(0, nl), flags: flags.slice(0, nl) }; }
/** a line with bridges or tunnels becomes several lines that meet in the same points */
function spans(v, u, n, w, lb, total, west, north, W, H, S) {
  const cut = []; let prev = 0, whole = 0; for (let i = 0; ; i++) { const k = bit(SPAN + 28) ? TUNNEL : BRIDGE; if (!i && bit(SPAN + 29 + lb)) { whole = k; break; } const a = prev + num(SPOS, 0), b = a + num(SPOS + NUM, 0) + 1; cut.push(a * 16, b * 16, k); prev = b; if (!bit(SPAN + 32 + (i ? 1 : 0))) break; if (i > 9999) throw new Error('streets: broken file'); }
  begin(w, whole); put(lon[v], lat[v]); let s = 0, c = 0; 
  for (let i = 1; i < n; i++) { const dx = px[i] - px[i - 1], dy = py[i] - py[i - 1], l = Math.sqrt(dx * dx + dy * dy); while (c < cut.length * 2 / 3) { const t = c >> 1, on = !(c & 1), d = cut[t * 3 + (c & 1)]; if (d >= total - 4 && !on) break; if (d > s + l) break; const f = l > 0 ? Math.max(0, d - s) / l : 0, X = west + (px[i - 1] + dx * f) / W * S, Y = north - (py[i - 1] + dy * f) / H * S; if (d <= 0) { flags[nl - 1] |= cut[t * 3 + 2]; c++; continue; } put(X, Y); begin(w, on ? cut[t * 3 + 2] : 0); put(X, Y); c++; }
    if (i < n - 1) put(west + px[i] / W * S, north - py[i] / H * S); s += l; }
  put(lon[u], lat[u]); }
/** the pieces l0.. of one line now run the other way: their order and first points too */
function turn(l0) { const z = np / 2, n = nl - l0, a = [], f = []; for (let i = 0; i < n; i++) { const e = i + 1 < n ? first[l0 + i + 1] : z; a.push(first[l0] + z - e); f.push(flags[l0 + i]); } a.reverse(); f.reverse(); for (let i = 0; i < n; i++) { first[l0 + i] = a[i]; flags[l0 + i] = f[i]; } }
/** the lines one by one, easy to use but slower than the arrays */
export function* lines(d) { for (let i = 0; i < d.count; i++) { const points = [], f = d.flags[i]; for (let k = d.first[i]; k < d.first[i + 1]; k++) points.push([d.points[2 * k], d.points[2 * k + 1]]); yield { class: CLASSES[d.class[i]], points, bridge: !!(f & BRIDGE), tunnel: !!(f & TUNNEL), unpaved: !!(f & UNPAVED), oneway: !!(f & ONEWAY), ramp: !!(f & RAMP) }; } }
