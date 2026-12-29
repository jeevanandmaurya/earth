// The solid world: what can be stood on and what blocks, and on which level. Every piece of ground brings its own floors (bridge decks, ramps)
// and walls (parapets, piers, houses, fences) in its own axes; the walker is moved against all pieces around him. Pure: no page, no card.
//   floor: 13 numbers: four corners x y z, in order round, and how thick it is below its surface
//   wall:   9 numbers: x0 y0 x1 y1, the lower and upper end of the face at the first point, and at the second; 1: blocks only who comes from its
//           right (the outside of a house, so that nobody is ever shut in one), 0: from both sides; below 0: a post, that thick around its first point
import { normal, place, dot, sub, RAD } from './math.js';
export const MERGE = 1.3; // two decks that run into each other may differ by this much: from one onto the other one simply goes on
export const STEP = .4, TALL = 1.75, RADIUS = .3;                      // a step one climbs without thinking; height and half width of a person
const LOW = .45, HIGH = 1.6, CELL = 4, M = 111320, HOP = .25, FLOOR = 13, WALL = 9, NONE = -1e9;

/** collects the floors and walls of one piece in its own axes. basis: east, north, up of the piece; points are offsets from its middle */
export class Build {
  constructor(basis) { this.B = basis; this.f = []; this.w = []; this.edges = []; }
  local(p) { const [e, n, u] = this.B; return [dot(p, e), dot(p, n), dot(p, u)]; }
  floor(a, b, c, d, thick) { for (const p of [a, b, c, d]) this.f.push(...this.local(p)); this.f.push(thick); }
  /** a face under and over the line a - b: down and up are metres below and above each end */
  wall(a, b, down0, up0, down1 = down0, up1 = up0) { const p = this.local(a), q = this.local(b); this.w.push(p[0], p[1], q[0], q[1], p[2] - down0, p[2] + up0, q[2] - down1, q[2] + up1, 0); }
  /** the edge of a deck: a wall, unless the deck of another road goes on there (see open) */
  edge(a, b, ...h) { this.edges.push([this.w.length, this.local(a)[2], this.local(b)[2]]); this.wall(a, b, ...h); }
  /** nothing stands between two decks that meet: an edge that lies well within a floor of about its own height goes */
  open() {
    if (!this.edges.length) return; const f = this.f, w = this.w, S = 8, cells = new Map(), gone = new Set();
    for (let o = 0; o < f.length; o += FLOOR) { const X = [f[o], f[o + 3], f[o + 6], f[o + 9]], Y = [f[o + 1], f[o + 4], f[o + 7], f[o + 10]]; for (let x = Math.floor(Math.min(...X) / S); x <= Math.max(...X) / S; x++) for (let y = Math.floor(Math.min(...Y) / S); y <= Math.max(...Y) / S; y++) { const k = x + ',' + y; (cells.get(k) || cells.set(k, []).get(k)).push(o); } }
    const within = (o, x, y) => { let way = 0; for (let k = 0; k < 4; k++) { const a = o + k * 3, b = o + (k + 1) % 4 * 3, dx = f[b] - f[a], dy = f[b + 1] - f[a + 1], d = (dx * (y - f[a + 1]) - dy * (x - f[a])) / (Math.hypot(dx, dy) || 1); way ||= Math.sign(d); if (d * way < (k & 1 ? .3 : 0)) return false; } return true; }; // sides 1 and 3 are the edges of the deck, see floor() in bridge.js
    for (const [e, za, zb] of this.edges) for (const t of [.1, .5, .9]) { const x = w[e] + (w[e + 2] - w[e]) * t, y = w[e + 1] + (w[e + 3] - w[e + 1]) * t, z = za + (zb - za) * t; if (cells.get(Math.floor(x / S) + ',' + Math.floor(y / S))?.some(o => Math.abs((f[o + 2] + f[o + 5] + f[o + 8] + f[o + 11]) / 4 - z) < MERGE && within(o, x, y))) { gone.add(e); break; } }
    if (gone.size) this.w = w.filter((v, i) => !gone.has(i - i % WALL)); this.edges = [];
  }
  done() { this.open(); return this.f.length || this.w.length ? { basis: Float32Array.from(this.B.flat()), floors: Float32Array.from(this.f), walls: Float32Array.from(this.w) } : null; }
}

const tile = t => [((t & 15) - 7.5) * 75, ((t >> 4) - 7.5) * 75]; // middle of a tile of the house records (form.js)
/** the walls of the houses of one piece, from the records the workers make (form.js, `small`): the four sides of every box, and the upright sheets of walls and yard walls */
export function homeWalls(m) {
  const [ux, uz, base] = m.unit, nt = m.tiles.length / 8, w = [], V = [], H = new Int16Array(m.boxes.buffer, m.boxes.byteOffset, m.boxes.length * 2), Z = new Uint16Array(H.buffer, H.byteOffset, H.length), W = m.boxes;
  const side = (ax, ay, bx, by, z0, z1, one) => w.push(ax, ay, bx, by, z0, z1, z0, z1, one);
  for (let i = 0; i < W.length / 12; i++) {
    const p = i * 24, kind = W[i * 12 + 6] >>> 17 & 63, h = Z[p + 6] * uz; if (h < .5) continue;
    const [X, Y] = tile(W[i * 12 + 5] >>> 24), x = H[p] * ux + X, y = H[p + 1] * ux + Y, ex = H[p + 3] * ux + X - x, ey = H[p + 4] * ux + Y - y, l = Math.hypot(ex, ey); if (l < .1) continue;
    const flip = kind & 32, d = Z[p + 5] * ux, qx = (flip ? ey : -ey) / l * d, qy = (flip ? -ex : ex) / l * d, z0 = base + Z[p + 2] * uz, z1 = z0 + h;
    V.push(x, y, ex / l, ey / l, l, qx / (d || 1), qy / (d || 1), d, z0, z1); if (kind & 16) continue; // a roof alone has no walls
    const C = [[x, y], [x + ex, y + ey], [x + ex + qx, y + ey + qy], [x + qx, y + qy]]; if (flip) C.reverse(); // anticlockwise, so that outside is on the right
    for (let k = 0; k < 4; k++) side(...C[k], ...C[(k + 1) % 4], z0, z1, 1);
  }
  const S = new Int16Array(m.sheets.buffer, m.sheets.byteOffset, m.sheets.length * 2), T = new Uint16Array(S.buffer, S.byteOffset, S.length), Y8 = new Uint8Array(S.buffer, S.byteOffset, S.length * 2);
  for (let i = 0, n = m.at.sheets[2 * nt]; i < n; i++) {
    const p = i * 16, [X, Y] = tile(Y8[i * 32 + 25]), h = T[p + 6] * uz, x = S[p] * ux + X, y = S[p + 1] * ux + Y, x1 = S[p + 3] * ux + X, y1 = S[p + 4] * ux + Y; if (h < .5 || Math.hypot(x1 - x, y1 - y) < .5) continue;
    const z = base + T[p + 2] * uz, z1 = base + T[p + 5] * uz; w.push(x, y, x1, y1, z, z + h, z1, z1 + h, 0);
  }
  return { basis: m.basis, floors: new Float32Array(0), walls: Float32Array.from(w), vols: Float32Array.from(V) };
}
/** east, north and up of the piece of ground whose middle lies in direction d, as the builders take them (street.js frame) */
export const axes = d => { const lon = Math.atan2(d[1], d[0]), e = [-Math.sin(lon), Math.cos(lon), 0]; return [e, [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], d]; };
/** fences, garden walls, hedges and guard rails among the things of a piece (8 numbers each: place, turn, size, colour). Their shapes are one metre long, a guard rail four */
export function fenceWalls(props, basis) {
  const to = new Build(basis);
  for (const id in props) {
    const rail = id.startsWith('rail|'); if (!rail && !id.startsWith('fence|')) continue; const a = props[id];
    for (let i = 0; i < a.length; i += 8) { const p = to.local([a[i], a[i + 1], a[i + 2]]), c = Math.cos(a[i + 3]), s = Math.sin(a[i + 3]), k = (rail ? 2 : .5) * a[i + 4], h = rail ? .75 : a[i + 6]; to.w.push(p[0] - c * k, p[1] - s * k, p[0] + c * k, p[1] + s * k, p[2] - .3, p[2] + h, p[2] - .3, p[2] + h, 0); }
  }
  return to.done();
}

/** What is drawn at body height is solid: the outline of a mesh there, in its own axes. Slender: a post. Else the lines where it is cut at the knee and at the chest; `box` (vehicles), or too
 *  many lines: the four sides around it. v: its corners, 7 numbers each, three to a triangle. Returns { post: [x, y, r] } or { lines: [x0, y0, x1, y1, ...] } with its top, or null */
export function outline(v, box = false) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, top = -1e9; const take = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }, cut = (o, z) => { const P = []; for (let k = 0; k < 3; k++) { const a = o + k * 7, b = o + (k + 1) % 3 * 7, d = v[b + 2] - v[a + 2]; if ((v[a + 2] < z) !== (v[b + 2] < z)) { const t = (z - v[a + 2]) / d; P.push(v[a] + (v[b] - v[a]) * t, v[a + 1] + (v[b + 1] - v[a + 1]) * t); } } return P.length === 4 ? P : null; }, S = [], seen = new Set();
  for (let o = 0; o + 20 < v.length; o += 21) { const lo = Math.min(v[o + 2], v[o + 9], v[o + 16]), hi = Math.max(v[o + 2], v[o + 9], v[o + 16]); top = Math.max(top, hi); if (hi < LOW || lo > HIGH) continue;
    for (let k = 0; k < 3; k++) if (v[o + k * 7 + 2] >= LOW && v[o + k * 7 + 2] <= HIGH) take(v[o + k * 7], v[o + k * 7 + 1]); for (const z of [LOW, .75, 1.2, HIGH]) { const p = cut(o, z); if (!p) continue; take(p[0], p[1]); take(p[2], p[3]); if (z === LOW || z === HIGH || Math.hypot(p[2] - p[0], p[3] - p[1]) < .08) continue; const key = p.map(q => Math.round(q * 10)).join(); if (!seen.has(key)) { seen.add(key); S.push(...p); } } }
  if (x1 < x0) return null; const w = x1 - x0, d = y1 - y0; if (Math.max(w, d) < .9) return { post: [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(w, d) / 2], top };
  return { lines: box || !S.length || S.length > 240 ? [x0, y0, x1, y0, x1, y0, x1, y1, x1, y1, x0, y1, x0, y1, x0, y0] : S, ring: box || !S.length || S.length > 240, top };
}
/** a thing that stands somewhere, with its outline, as walls. to: a Build; p: its place in the axes of the piece; yaw: its heading; s: its size along, across, up */
export function stamp(to, o, p, yaw, s) {
  const c = Math.cos(yaw), q = Math.sin(yaw), z0 = p[2] - .3, z1 = p[2] + o.top * s[2], at = (x, y) => [p[0] + x * s[0] * c - y * s[1] * q, p[1] + x * s[0] * q + y * s[1] * c];
  if (o.post) { const [x, y] = at(o.post[0], o.post[1]); to.w.push(x, y, x, y, z0, z1, z0, z1, -Math.max(.03, o.post[2] * Math.max(s[0], s[1]))); return; }
  for (let i = 0; i < o.lines.length; i += 4) to.w.push(...at(o.lines[i], o.lines[i + 1]), ...at(o.lines[i + 2], o.lines[i + 3]), z0, z1, z0, z1, o.ring ? 1 : 0);
}

/** items sorted into squares: at[k] .. at[k + 1] of list are those of square k */
function grid(n, box, x0, y0, w, h) {
  const at = new Int32Array(w * h + 1), span = i => { const [a, b, c, d] = box(i); return [Math.max(0, (a - x0) / CELL | 0), Math.max(0, (b - y0) / CELL | 0), Math.min(w - 1, (c - x0) / CELL | 0), Math.min(h - 1, (d - y0) / CELL | 0)]; };
  const S = []; for (let i = 0; i < n; i++) { const s = span(i); S.push(s); for (let y = s[1]; y <= s[3]; y++) for (let x = s[0]; x <= s[2]; x++) at[y * w + x + 1]++; }
  for (let k = 0; k < w * h; k++) at[k + 1] += at[k]; const list = new Int32Array(at[w * h]), to = at.slice(0, w * h);
  for (let i = 0; i < n; i++) { const s = S[i]; for (let y = s[1]; y <= s[3]; y++) for (let x = s[0]; x <= s[2]; x++) list[to[y * w + x]++] = i; }
  return { at, list };
}

/** the floors and walls of one piece, sorted into squares once */
export class Piece {
  constructor({ floors = new Float32Array(0), walls = new Float32Array(0), vols = null }) {
    this.vols = vols; this.f = floors; this.w = walls; const nf = floors.length / FLOOR, nw = walls.length / WALL;
    const fb = i => { const o = i * FLOOR; return [Math.min(floors[o], floors[o + 3], floors[o + 6], floors[o + 9]), Math.min(floors[o + 1], floors[o + 4], floors[o + 7], floors[o + 10]), Math.max(floors[o], floors[o + 3], floors[o + 6], floors[o + 9]), Math.max(floors[o + 1], floors[o + 4], floors[o + 7], floors[o + 10])]; };
    const wb = i => { const o = i * WALL, t = Math.max(0, -walls[o + 8]); return [Math.min(walls[o], walls[o + 2]) - t, Math.min(walls[o + 1], walls[o + 3]) - t, Math.max(walls[o], walls[o + 2]) + t, Math.max(walls[o + 1], walls[o + 3]) + t]; };
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const take = b => { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }; for (let i = 0; i < nf; i++) take(fb(i)); for (let i = 0; i < nw; i++) take(wb(i));
    this.box = [x0, y0, x1, y1]; this.x0 = x0; this.y0 = y0; this.nx = nf || nw ? Math.floor((x1 - x0) / CELL) + 1 : 0; this.ny = nf || nw ? Math.floor((y1 - y0) / CELL) + 1 : 0;
    this.make = [() => grid(nf, fb, x0, y0, this.nx, this.ny), () => grid(nw, wb, x0, y0, this.nx, this.ny)];
  }
  /** which floors, and which walls, touch each square. Worked out when somebody comes near: of hundreds of pieces around a city hardly one is ever walked on */
  get F() { return this.floorsAt ||= this.make[0](); }
  get W() { return this.wallsAt ||= this.make[1](); }
}

/** all pieces that are loaded */
export class Solid {
  constructor() { this.pieces = new Map(); this.near = []; this.out = { de: 0, dn: 0, h: 0, on: 'ground', touched: false }; }
  /** everything of a piece of ground that came with houses, streets or things on it. n: a node of planet.js, before its lists are handed on */
  *take(n) {
    if (n.build?.small) { this.add(n.id + 'h', homeWalls(n.build.small), n.c); yield; }
    if (n.street?.solid) { this.add(n.id, n.street.solid, n.c); yield; }
    const fences = n.street?.props && fenceWalls(n.street.props, axes(n.dir)); if (fences) { this.add(n.id + 'f', fences, n.c); yield; }
    const yards = n.fit && fenceWalls(n.fit, axes(n.dir)); if (yards) this.add(n.id + 'g', yards, n.c);
  }
  forget(n) { for (const k of [n.id, n.id + 'h', n.id + 'f', n.id + 'g']) this.drop(k); }
  /** key: any name; data: { basis, floors, walls }; c: middle of the piece (metres from the centre of the Earth). The same key replaces */
  add(key, data, c) { this.count = (this.count || 0) + 1; const B = data.basis, piece = new Piece(data); if (!piece.nx) return this.drop(key); this.pieces.set(key, { piece, c, e: [B[0], B[1], B[2]], n: [B[3], B[4], B[5]], u: [B[6], B[7], B[8]] }); }
  drop(key) { this.pieces.delete(key); }

  /** the pieces that can matter within `reach` metres, each with where the walker stands in its axes */
  look(lat, lon, h, reach) {
    this.near.length = 0; if (!this.pieces.size) return; const p = place(normal(lat, lon), h);
    for (const q of this.pieces.values()) { const d = sub(p, q.c), x = dot(d, q.e), y = dot(d, q.n), b = q.piece.box; if (x > b[0] - reach && x < b[2] + reach && y > b[1] - reach && y < b[3] + reach) this.near.push({ piece: q.piece, x, y, z: dot(d, q.u) }); }
  }
  /** call f(floorOrWallNumber, piece, localX, localY, localZ) for what lies within r of the walker moved by u east, v north and risen by z */
  each(kind, u, v, z, r, f) {
    for (const s of this.near) {
      const p = s.piece, x = s.x + u, y = s.y + v, G = kind ? p.W : p.F; const a = Math.max(0, Math.floor((x - r - p.x0) / CELL)), b = Math.max(0, Math.floor((y - r - p.y0) / CELL)), c = Math.min(p.nx - 1, Math.floor((x + r - p.x0) / CELL)), d = Math.min(p.ny - 1, Math.floor((y + r - p.y0) / CELL));
      for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) for (let k = G.at[j * p.nx + i], e = G.at[j * p.nx + i + 1]; k < e; k++) f(G.list[k], p, x, y, s.z + z);
    }
  }
  /** height above the walker's feet of every floor at (u, v): f(dz, thickness) */
  floors(u, v, z, f) {
    this.each(0, u, v, z, 0, (i, p, x, y, pz) => {
      const F = p.f, o = i * FLOOR;
      for (let t = 0; t < 2; t++) { const a = o, b = o + 3 + t * 3, c = o + 6 + t * 3, d = (F[b + 1] - F[c + 1]) * (F[a] - F[c]) + (F[c] - F[b]) * (F[a + 1] - F[c + 1]); if (Math.abs(d) < 1e-9) continue; const s = ((F[b + 1] - F[c + 1]) * (x - F[c]) + (F[c] - F[b]) * (y - F[c + 1])) / d, r = ((F[c + 1] - F[a + 1]) * (x - F[c]) + (F[a] - F[c]) * (y - F[c + 1])) / d; if (s < -1e-4 || r < -1e-4 || s + r > 1.0001) continue; return f(s * F[a + 2] + r * F[b + 2] + (1 - s - r) * F[c + 2] - pz, F[o + 12]); }
    });
  }
  /** what one stands on at (u, v), coming from height z above the start: the highest thing not more than a step up. ground: of the land there, also from the start. Left in this.found */
  support(u, v, z, ground, rise = STEP) {
    let best = ground <= z + STEP ? ground : NONE, on = 'ground'; this.floors(u, v, z, dz => { const h = z + dz; if (dz <= rise && h > best) { best = h; on = 'floor'; } });
    this.found = on; return best > NONE ? best : ground;
  }
  /** is something in the way of a body with its feet at height z: the underside of a floor lower than the head */
  low(u, v, z, rise = STEP) { let hit = false; this.floors(u, v, z, (dz, thick) => { if (dz > rise && dz - thick < TALL) hit = true; }); return hit; }
  /** push (u, v) out of every wall that is in the body's way; came: where it was before. Returns false when a wall still lies between the two */
  clear(came, to, z, r) {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      this.each(1, to[0], to[1], z, r, (i, p, x, y, pz) => {
        const W = p.w, o = i * WALL, R = r + Math.max(0, -W[o + 8]), ax = W[o], ay = W[o + 1], ex = W[o + 2] - ax, ey = W[o + 3] - ay, L = ex * ex + ey * ey || 1e-9; const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / L));
        if (W[o + 5] + (W[o + 7] - W[o + 5]) * t <= pz + STEP || W[o + 4] + (W[o + 6] - W[o + 4]) * t >= pz + TALL) return;
        let nx = x - ax - ex * t, ny = y - ay - ey * t, d = Math.hypot(nx, ny); if (d >= R) return; if (W[o + 8] < 0) { if (d < 1e-5) { nx = 1; d = 1; } to[0] += nx / d * (R - d); to[1] += ny / d * (R - d); moved = this.out.touched = true; return; }
        const ox = x + came[0] - to[0] - ax, oy = y + came[1] - to[1] - ay, side = ox * ey - oy * ex; if (W[o + 8] > 0 && side < 0) return; // which side of the wall he came from
        if (d < 1e-5 || (nx * ey - ny * ex) * side < 0) { const l = Math.sqrt(L), s = side < 0 ? -1 : 1; nx = ey / l * s; ny = -ex / l * s; d = -((x - ax) * nx + (y - ay) * ny) + r; to[0] += nx * d; to[1] += ny * d; } else { to[0] += nx / d * (r - d); to[1] += ny / d * (r - d); } moved = true; this.out.touched = true;
      });
      if (!moved) break;
    }
    let crossed = false; this.each(1, came[0], came[1], z, Math.hypot(to[0] - came[0], to[1] - came[1]), (i, p, x, y, pz) => { // never through a wall
      const W = p.w, o = i * WALL, dx = to[0] - came[0], dy = to[1] - came[1], ex = W[o + 2] - W[o], ey = W[o + 3] - W[o + 1], D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) return; const t = ((W[o] - x) * ey - (W[o + 1] - y) * ex) / D, s = ((W[o] - x) * dy - (W[o + 1] - y) * dx) / D; if (t < 0 || t > 1 || s < 0 || s > 1 || W[o + 8] > 0 && D > 0) return; // out of a house one may always go
      if (W[o + 5] + (W[o + 7] - W[o + 5]) * s > pz + STEP && W[o + 4] + (W[o + 6] - W[o + 4]) * s < pz + TALL) crossed = true;
    });
    return !crossed;
  }
  /** how much of the way from (lat, lon, h) to the point u east, v north and z above it is free of walls, 0..1: for a camera that follows */
  sight(lat, lon, h, u, v, z) {
    const len = Math.hypot(u, v); this.look(lat, lon, h, len + 1); let best = 1; if (len < .01) return best;
    this.each(1, u / 2, v / 2, 0, len / 2 + .5, (i, p, mx, my, pz) => { const W = p.w, o = i * WALL, x = mx - u / 2, y = my - v / 2, ex = W[o + 2] - W[o], ey = W[o + 3] - W[o + 1], D = u * ey - v * ex; if (W[o + 8] < 0 || Math.abs(D) < 1e-9) return; const t = ((W[o] - x) * ey - (W[o + 1] - y) * ex) / D, s = ((W[o] - x) * v - (W[o + 1] - y) * u) / D; if (t < 0 || t >= best || s < 0 || s > 1) return; const q = pz + z * t; if (q < W[o + 5] + (W[o + 7] - W[o + 5]) * s && q > W[o + 4] + (W[o + 6] - W[o + 4]) * s) best = t; });
    return best;
  }
  /** The least distance t >= from at which a point on the line from (lat, lon, h) along (u east, v north, z up) is outside every house, with `gap` metres to spare: for an eye that flies.
   *  was: where it comes from, farther out; then no house may lie between the two either, however fast it moves */
  free(lat, lon, h, u, v, z, from, was = 0, gap = .35) {
    this.look(lat, lon, h, Math.max(from, was) + 80); const I = [];
    for (const s of this.near) { const V = s.piece.vols; if (V) for (let o = 0; o < V.length; o += 10) {
      const x = s.x - V[o], y = s.y - V[o + 1]; let a = from - 1e-3, b = 1e9; // the part of the line between two opposite sides, three times
      for (let k = 2; k >= 0 && a < b; k--) { /* the height first: it rules out nearly all of them */ const p = k < 2 ? x * V[o + 2 + k * 3] + y * V[o + 3 + k * 3] : s.z, d = k < 2 ? u * V[o + 2 + k * 3] + v * V[o + 3 + k * 3] : z, lo = (k < 2 ? 0 : V[o + 8]) - gap, hi = (k < 2 ? V[o + 4 + k * 3] : V[o + 9]) + gap; if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) b = -1; continue; } const m = (lo - p) / d, n = (hi - p) / d; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)); }
      if (a < b) I.push([a, b]);
    } }
    I.sort((p, q) => p[0] - q[0]); let t = from; for (const [a, b] of I) { if (a > t && !(b <= was + .02)) break; if (b > t) t = b + .01; } return t;
  }
  /** is a point at height h inside a house, or closer than gap metres to its walls? */
  indoors(lat, lon, h, gap = .35) {
    this.look(lat, lon, h, 1 + gap); for (const s of this.near) { const V = s.piece.vols; if (V) for (let o = 0; o < V.length; o += 10) { const x = s.x - V[o], y = s.y - V[o + 1], a = x * V[o + 2] + y * V[o + 3], b = x * V[o + 5] + y * V[o + 6]; if (a > -gap && a < V[o + 4] + gap && b > -gap && b < V[o + 7] + gap && s.z > V[o + 8] - gap && s.z < V[o + 9]) return true; } } return false;
  }
  /** the nearest place out of doors, for someone who would stand in a house: [lat, lon], or null within 60 m. first: places to try before, [[lat, lon]] */
  outdoors(lat, lon, h, first = []) {
    const free = (a, b) => !this.indoors(a, b, h + 1, .6); for (const [a, b] of first) if (free(a, b)) return [a, b]; const c = M * Math.max(.05, Math.cos(lat * RAD));
    for (let r = 1; r <= 60; r++) for (let i = 0, n = 8 + r; i < n; i++) { const w = i / n * 2 * Math.PI, a = lat + Math.sin(w) * r / M, b = lon + Math.cos(w) * r / c; if (free(a, b)) return [a, b]; } return null;
  }
  /** height of the feet at a place, coming from height h; ground: of the land there */
  stand(lat, lon, h, ground) {
    this.look(lat, lon, h, 2); const o = this.out; o.h = h + this.support(0, 0, 0, ground - h); o.on = this.found; return o;
  }
  /** walk de metres east and dn north from (lat, lon) with the feet at height h; ground(lat, lon): height of the land. Returns the metres that can be walked and the new height */
  walk(lat, lon, h, de, dn, ground, r = RADIUS) {
    const o = this.out, len = Math.hypot(de, dn), steps = Math.max(1, Math.ceil(len / HOP)), east = M * Math.max(.05, Math.cos(lat * RAD)); this.look(lat, lon, h, len + 2); o.touched = false;
    const land = (u, v) => ground(lat + v / M, lon + u / east) - h, at = [0, 0]; let z = 0;
    const go = (du, dv) => {
      const to = [at[0] + du, at[1] + dv]; if (this.near.length && !this.clear(at, to, z, r)) return false; const g = land(to[0], to[1]);
      if (this.near.length && this.low(to[0], to[1], z)) return false;
      const s = this.support(to[0], to[1], z, g); if (s > z + STEP + .01 && land(at[0], at[1]) <= z + STEP) return false; // a bank too steep to climb
      at[0] = to[0]; at[1] = to[1]; z = s; o.on = this.found; return true;
    };
    for (let i = 0; i < steps; i++) { const du = de / steps, dv = dn / steps; if (!go(du, dv)) { o.touched = true; if (!(du && go(du, 0)) && dv) go(0, dv); } }
    o.de = at[0]; o.dn = at[1]; o.h = h + z; return o;
  }
}
