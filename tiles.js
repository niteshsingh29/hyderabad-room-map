/* Turns the compact building and street files in data/t into vector tiles for the map, off the main thread.
   One file covers a zoom 13 tile and holds its four zoom 14 children; positions are 0..4096 inside a child. */
'use strict';
const files = new Map(); let B = new Uint8Array(1 << 21), n = 0;
const room = k => { if (n + k > B.length) { const b = new Uint8Array(B.length * 2 + k); b.set(B); B = b; } };
const vi = x => { while (x > 127) { B[n++] = x & 127 | 128; x >>>= 7; } B[n++] = x; }, zz = x => vi(x < 0 ? -2 * x - 1 : 2 * x);
const open = (tag, k) => { room(256); vi(tag << 3 | 2); n += k; return n; }, close = (at, k) => { let L = n - at; for (let i = k; i > 1; i--) { B[at - i] = L & 127 | 128; L >>>= 7; } B[at - 1] = L; }; // k bytes are kept for the length
const text = (tag, s) => { const b = new TextEncoder().encode(s); room(b.length + 10); vi(tag << 3 | 2); vi(b.length); B.set(b, n); n += b.length; };

function layer(name, keys, body) {
  const vals = new Map(), val = v => { let i = vals.get(v); if (i === undefined) vals.set(v, i = vals.size); return i; };
  const at = open(3, 4); vi(120); vi(2); text(1, name); body(val); keys.forEach(k => text(3, k));
  for (const v of vals.keys()) { const a = open(4, 2); if (typeof v === 'string') text(1, v); else { vi(40); vi(v); } close(a, 2); }
  vi(40); vi(4096); close(at, 4);
}
function ring(P, a, b, val) { // polygon feature: P = x,y,…, a = floors, b = shade
  let A = 0; const L = P.length; for (let i = 0, j = L - 2; i < L; j = i, i += 2) A += P[j] * P[i + 1] - P[i] * P[j + 1]; if (!A) return;
  const f = open(2, 3); room(L * 5 + 32); let t = open(2, 1); vi(0); vi(val(a)); vi(1); vi(val(b)); close(t, 1); vi(24); vi(3); t = open(4, 3); let x = 0, y = 0;
  for (let k = 0; k < L; k += 2) { const i = A > 0 ? k : L - 2 - k; vi(k ? k === 2 ? (L / 2 - 1) << 3 | 2 : 0 : 9); if (k > 2) n--; zz(P[i] - x); zz(P[i + 1] - y); x = P[i]; y = P[i + 1]; }
  vi(15); close(t, 3); close(f, 3);
}
function encode(z, x, y) {
  const f = files.get(z === 14 ? (x >> 1) + '-' + (y >> 1) : x + '-' + y); n = 0; if (!f) return new ArrayBuffer(0);
  const far = z === 13, parts = f.t.filter(t => far || (t.x === x && t.y === y)), sc = far ? .5 : 1;
  layer('b', ['f', 's'], val => { for (const t of parts) {
    const ox = far ? (t.x & 1) * 2048 : 0, oy = far ? (t.y & 1) * 2048 : 0, b = t.b, q = new Array(8);
    for (let i = 0, cx = 0, cy = 0; i < b.length; i += 6) {
      cx += b[i]; cy += b[i + 1]; const fl = b[i + 2], l = b[i + 3], s = b[i + 4]; if (far && l * s < 1500 && fl < 6) continue; // distant tiles keep the larger buildings only
      const a = b[i + 5] * Math.PI / 60, c = Math.cos(a) * sc / 2, d = Math.sin(a) * sc / 2, X = ox + cx * sc, Y = oy + cy * sc, ux = c * l, uy = d * l, wx = -d * s, wy = c * s;
      q[0] = Math.round(X - ux - wx); q[1] = Math.round(Y - uy - wy); q[2] = Math.round(X + ux - wx); q[3] = Math.round(Y + uy - wy); q[4] = Math.round(X + ux + wx); q[5] = Math.round(Y + uy + wy); q[6] = Math.round(X - ux + wx); q[7] = Math.round(Y - uy + wy);
      if (q[0] === q[6] || q[1] === q[3]) { q[0]++; q[1]++; } // the map drops walls that run exactly along a tile edge
      ring(q, fl, (cx * 7 + cy * 13 & 1023) % 3, val);
    }
    for (const p of t.p) { const P = []; let px = 0, py = 0; for (let i = 1; i < p.length; i += 2) { px += p[i]; py += p[i + 1]; P.push(Math.round(ox + px * sc), Math.round(oy + py * sc)); } const L = P.length; if (P[0] === P[L - 2] && P[1] === P[L - 1]) P.length -= 2; if (P.length > 5) ring(P, p[0], (px * 7 + py * 13 & 1023) % 3, val); }
  } });
  layer('r', ['c', 'n'], val => { for (const t of parts) {
    const ox = far ? (t.x & 1) * 2048 : 0, oy = far ? (t.y & 1) * 2048 : 0;
    for (const r of t.r) { const c = r[0]; if (far && c % 10 > 5) continue; const L = (r.length - 2) / 2; if (L < 2) continue;
      const g = open(2, 3); room(r.length * 5 + 32); let a = open(2, 1); vi(0); vi(val(c)); const name = f.n[r[1]]; if (name) { vi(1); vi(val(name)); } close(a, 1); vi(24); vi(2); a = open(4, 3);
      let X = 0, Y = 0, px = 0, py = 0; for (let i = 0; i < L; i++) { X += r[2 + 2 * i]; Y += r[3 + 2 * i]; const nx = Math.round(ox + X * sc), ny = Math.round(oy + Y * sc); if (i === 0) vi(9); if (i === 1) vi((L - 1) << 3 | 2); zz(nx - px); zz(ny - py); px = nx; py = ny; }
      close(a, 3); close(g, 3); }
  } });
  return B.slice(0, n).buffer;
}
self.onmessage = ({ data: m }) => {
  if (m.file) files.set(m.key, JSON.parse(new TextDecoder().decode(m.file)));
  if (m.drop) files.delete(m.drop);
  if (m.id) { let d; try { d = encode(m.z, m.x, m.y); } catch (e) { self.postMessage({ id: m.id, error: String(e) }); return; } self.postMessage({ id: m.id, data: d }, [d]); }
};
