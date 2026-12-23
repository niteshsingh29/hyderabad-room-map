/* Commute engine, run as a Web Worker.
   Holds the road graph and works out the time from every junction to the office in the morning rush.
   Speeds are estimates: cabs are tuned so a typical 5 to 20 km trip averages about 17 km/h, the
   morning rush-hour figure TomTom published for Hyderabad in 2025. Two-wheelers take about a fifth less. */
'use strict';
const KMH = { // by road class: motorway, trunk, primary, secondary, tertiary, unclassified, residential, lane
  bike: [0, 24.5, 22, 19.8, 18, 16, 14.2, 10],
  cab: [50, 19.6, 17.4, 15.7, 14.4, 12.8, 11, 8],
  walk: [0, 4.8, 4.8, 4.8, 4.8, 4.8, 4.8, 4.8]
};
const MODES = ['bike', 'cab', 'metro', 'walk'], LAT0 = 17.42, MX = 1.1132 * Math.cos(LAT0 * Math.PI / 180), MY = 1.1065; // metres per 1e-5 degree
let N, M, PX, PY, EA, EB, EL, EC, ED, NM, GO, GX, GY, HO, HE, grid, GW, GH, GS, GI;
let stations = [], SX, SY, ride, via, office = null, res = {}, places = [], seg = null;
const metres = (ax, ay, bx, by) => { const dx = (ax - bx) * MX, dy = (ay - by) * MY; return Math.sqrt(dx * dx + dy * dy); };

function build(g) {
  N = g.n; M = g.m; PX = new Int32Array(N); PY = new Int32Array(N);
  for (let i = 0, x = 0, y = 0; i < N; i++) { x += g.xy[2 * i]; y += g.xy[2 * i + 1]; PX[i] = x; PY[i] = y; }
  EA = new Int32Array(M); EB = new Int32Array(M); EL = new Float32Array(M); EC = new Uint8Array(M); ED = new Uint8Array(M); NM = new Uint8Array(M); GO = new Int32Array(M + 1);
  const gx = [], gy = [], deg = new Int32Array(N + 1), e = g.e; let k = 0, m = 0;
  for (let u = 0; u < N; u++) {
    for (let d = e[k++]; d > 0; d--) {
      const v = u + e[k++], len = e[k++], cf = e[k++]; let n = e[k++], x = PX[u], y = PY[u];
      EA[m] = u; EB[m] = v; EL[m] = len; EC[m] = cf & 7; NM[m] = cf >> 3 & 1; ED[m] = cf >> 4; GO[m] = gx.length;
      while (n--) { x += e[k++]; y += e[k++]; gx.push(x); gy.push(y); }
      deg[u]++; if (v !== u) deg[v]++; m++;
    }
  }
  GO[M] = gx.length; GX = Int32Array.from(gx); GY = Int32Array.from(gy);
  HO = new Int32Array(N + 1); for (let i = 0; i < N; i++) HO[i + 1] = HO[i] + deg[i];
  HE = new Int32Array(HO[N]); const at = HO.slice(0, N);
  for (let i = 0; i < M; i++) { HE[at[EA[i]]++] = i; if (EB[i] !== EA[i]) HE[at[EB[i]]++] = i; }
  // junction grid, about 220 m cells, for "nearest road" lookups
  GS = 200; GW = Math.ceil(80000 / GS); GH = Math.ceil(70000 / GS); const c = new Int32Array(GW * GH + 1), cell = i => Math.floor(PY[i] / GS) * GW + Math.floor(PX[i] / GS);
  for (let i = 0; i < N; i++) c[cell(i) + 1]++; for (let i = 0; i < GW * GH; i++) c[i + 1] += c[i];
  grid = c; GI = new Int32Array(N); const a = c.slice(); for (let i = 0; i < N; i++) GI[a[cell(i)]++] = i;
}
function near(x, y, want = 5) { // closest junctions as [node, metres]
  const cx = Math.floor(x / GS), cy = Math.floor(y / GS), out = [];
  for (let r = 0; r < 14; r++) {
    for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) {
      if (r && Math.abs(i - cx) !== r && Math.abs(j - cy) !== r) continue; if (i < 0 || j < 0 || i >= GW || j >= GH) continue;
      for (let k = grid[j * GW + i]; k < grid[j * GW + i + 1]; k++) { const n = GI[k]; out.push([n, metres(PX[n], PY[n], x, y)]); }
    }
    if (out.length && r >= 1) { out.sort((a, b) => a[1] - b[1]); if (out[0][1] < r * GS) break; }
  }
  return out.sort((a, b) => a[1] - b[1]).filter(o => o[1] < out[0][1] + 90).slice(0, want);
}
const SNAP = { bike: 3, cab: 3, walk: 1.05 }; // metres a second between the door and the nearest junction

function search(mode, src) { // time (s), distance (m) and next road from every junction to the office
  const T = new Float32Array(N).fill(Infinity), D = new Float32Array(N), P = new Int32Array(N).fill(-1), sp = KMH[mode].map(k => k / 3.6), walk = mode === 'walk', bike = mode === 'bike';
  let K = new Float32Array(1 << 19), V = new Int32Array(1 << 19), n = 0;
  const push = (k, v) => { if (n === K.length) { const k2 = new Float32Array(n * 2), v2 = new Int32Array(n * 2); k2.set(K); v2.set(V); K = k2; V = v2; } let i = n++; while (i) { const p = i - 1 >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; };
  for (const [v, d] of src) { const t = d * 1.2 / SNAP[mode]; if (t < T[v]) { T[v] = t; D[v] = d * 1.2; push(t, v); } }
  while (n) {
    const k = K[0], u = V[0]; n--;
    if (n) { const lk = K[n], lv = V[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= lk) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = lk; V[i] = lv; }
    if (k > T[u]) continue;
    for (let j = HO[u]; j < HO[u + 1]; j++) {
      const e = HE[j], toU = EB[e] === u, v = toU ? EA[e] : EB[e]; if (v === u) continue;
      if (!walk && !(ED[e] & (toU ? 1 : 2))) continue; const s = sp[EC[e]]; if (!s || (bike && NM[e])) continue;
      const t = k + EL[e] / s; if (t < T[v]) { T[v] = t; D[v] = D[u] + EL[e]; P[v] = e; push(t, v); }
    }
  }
  return { T, D, P };
}
function door(mode, x, y) { // best way from a door to the road network
  const r = res[mode]; let b = null;
  for (const [n, d] of near(x, y)) { const t = r.T[n] + d * 1.2 / SNAP[mode]; if (!b || t < b.t) b = { t, m: r.D[n] + d * 1.2, n }; }
  return b || { t: Infinity, m: Infinity, n: -1 };
}
/* Metro: 50 s stop-and-start plus cruising per hop, 4 min to change lines, 3 min to board.
   Up to 1.3 km to a station is walked; further is an auto with a 4 min wait. Autos cost money, so their minutes
   count double when stations are chosen, and a trip that is mostly auto is not offered as a metro trip. */
const legTime = m => m <= 1300 ? m * 1.3 / 1.33 : m <= 7000 ? 240 + m * 1.35 / 4.7 : Infinity, legBy = m => m <= 1300 ? 'walk' : 'auto', legCost = m => m <= 1300 ? legTime(m) : 2 * legTime(m), legAuto = m => m <= 1300 ? 0 : m;
function buildMetro(lines) {
  stations = []; lines.forEach((l, li) => l.s.forEach((s, i) => stations.push({ li, line: l.n, i, n: s[0], x: s[1], y: s[2] })));
  const S = stations.length; SX = Float64Array.from(stations, s => s.x); SY = Float64Array.from(stations, s => s.y); ride = Array.from({ length: S }, (_, i) => new Float32Array(S).fill(Infinity)); via = Array.from({ length: S }, () => new Int16Array(S).fill(-1));
  const join = (a, b, t) => { ride[a][b] = ride[b][a] = t; via[a][b] = b; via[b][a] = a; };
  for (let a = 0; a < S; a++) { ride[a][a] = 0; for (let b = a + 1; b < S; b++) { const p = stations[a], q = stations[b]; if (p.li === q.li) { if (q.i === p.i + 1) join(a, b, 50 + metres(p.x, p.y, q.x, q.y) * 1.07 / 15.3); } else if (p.n === q.n) join(a, b, 240); else if (/Parade Ground/.test(p.n) && /Parade Ground/.test(q.n)) join(a, b, 360); } }
  for (let k = 0; k < S; k++) for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const t = ride[i][k] + ride[k][j]; if (t < ride[i][j]) { ride[i][j] = t; via[i][j] = via[i][k]; } }
}
function metroFrom() { // from boarding at each station to the office door: seconds, cost, metres by auto, and where to get off
  const S = stations.length, far = stations.map(q => metres(q.x, q.y, office.x, office.y)), R = res.metro = { t: new Float32Array(S).fill(Infinity), c: new Float32Array(S).fill(Infinity), a: new Float32Array(S), exit: new Int16Array(S).fill(-1) };
  for (let s = 0; s < S; s++) for (let e = 0; e < S; e++) { if (e === s) continue; const c = 180 + ride[s][e] + legCost(far[e]); if (c < R.c[s]) { R.c[s] = c; R.t[s] = 180 + ride[s][e] + legTime(far[e]); R.a[s] = legAuto(far[e]); R.exit[s] = e; } }
}
let metroAt = -1; // station to board at for the last metro() answer, -1 when walking all the way is quicker
function metro(x, y, foot) { // seconds, or Infinity where the metro is no real help; foot is the time to walk all the way
  const d = metres(x, y, office.x, office.y), R = res.metro; let c = d < 2500 ? foot : Infinity, t = c; metroAt = -1;
  for (let s = 0; s < SX.length; s++) { const m = metres(x, y, SX[s], SY[s]); if (m > 7000 || R.c[s] >= c || legAuto(m) + R.a[s] > .6 * d) continue; const k = legCost(m) + R.c[s]; if (k < c) { c = k; t = legTime(m) + R.t[s]; metroAt = s; } }
  return t;
}
function metroPlan(x, y) {
  const t = metro(x, y, door('walk', x, y).t), s = metroAt, O = [office.x, office.y]; if (!isFinite(t)) return null; if (s < 0) return { legs: [{ by: 'walk', min: t / 60, to: 'office' }], pts: route('walk', x, y).pts, min: t / 60 };
  const end = res.metro.exit[s], path = [s]; while (path[path.length - 1] !== end) path.push(via[path[path.length - 1]][end]);
  const a = metres(x, y, stations[s].x, stations[s].y), b = metres(stations[end].x, stations[end].y, ...O), legs = [{ by: legBy(a), min: legTime(a) / 60, to: stations[s].n }]; let from = s;
  path.forEach((p, i) => { const nx = path[i + 1]; if (nx === undefined || stations[nx].li !== stations[p].li) { if (p !== from) legs.push({ by: stations[p].line, min: ride[from][p] / 60, to: stations[p].n, stops: Math.abs(stations[p].i - stations[from].i) }); if (nx !== undefined) legs.push({ by: 'change', min: ride[p][nx] / 60, at: stations[p].n, to: stations[nx].line }); from = nx; } });
  legs.push({ by: legBy(b), min: legTime(b) / 60, to: 'office' });
  return { legs, min: t / 60, pts: [[x, y], ...path.map(p => [stations[p].x, stations[p].y]), O], path: path.map(p => [stations[p].li, stations[p].i]) };
}
function setOffice(o) {
  office = o; const src = near(o.x, o.y); for (const m of ['bike', 'cab', 'walk']) res[m] = search(m, src); metroFrom();
  const out = {}; for (const m of MODES) { const min = new Float32Array(places.length), km = new Float32Array(places.length); places.forEach((p, i) => { if (m === 'metro') { min[i] = metro(p[0], p[1], door('walk', p[0], p[1]).t) / 60; km[i] = metroAt < 0 ? 0 : 1; return; } // for the metro, km only says whether a train is taken
    const r = door(m, p[0], p[1]); min[i] = r.t / 60; km[i] = r.m / 1000; }); out[m] = { min, km }; }
  return out;
}
/* Streets as line pieces for drawing, grouped into map cells with main roads first in each cell. */
function pieces() {
  const C = 3000, cw = Math.ceil(80000 / C), rows = []; // cell of about 3.2 km
  for (let e = 0; e < M; e++) { const a = EA[e], b = EB[e], n = GO[e + 1] - GO[e]; let x = PX[a], y = PY[a], L = 0; const xs = [x], ys = [y], cum = [0]; for (let j = 0; j <= n; j++) { const nx = j < n ? GX[GO[e] + j] : PX[b], ny = j < n ? GY[GO[e] + j] : PY[b]; L += metres(x, y, nx, ny); xs.push(nx); ys.push(ny); cum.push(L); x = nx; y = ny; } L = L || 1; const minor = EC[e] > 4 ? 1 : 0; for (let j = 1; j < xs.length; j++) rows.push([Math.floor(ys[j] / C) * cw + Math.floor(xs[j] / C), minor, e, xs[j - 1], ys[j - 1], xs[j], ys[j], cum[j - 1] / L, cum[j] / L]); }
  rows.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const n = rows.length, xy = new Int32Array(n * 4), cls = new Uint8Array(n), cells = []; seg = { e: new Int32Array(n), f: new Float32Array(n * 2) }; let cur = null;
  rows.forEach((r, i) => { if (!cur || cur.c !== r[0]) cells.push(cur = { c: r[0], from: i, major: i, to: i, x: r[0] % cw * C, y: Math.floor(r[0] / cw) * C, s: C }); if (!r[1]) cur.major = i + 1; cur.to = i + 1; xy.set([r[3], r[4], r[5], r[6]], i * 4); cls[i] = EC[r[2]]; seg.e[i] = r[2]; seg.f[2 * i] = r[7]; seg.f[2 * i + 1] = r[8]; });
  return { xy, cls, cells };
}
function light(mode) { // seconds at both ends of every piece
  const n = seg.e.length, t = new Uint16Array(n * 2); let T, sp;
  if (mode === 'metro') { T = new Float32Array(N); for (let i = 0; i < N; i++) T[i] = metro(PX[i], PY[i], res.walk.T[i]); sp = KMH.walk.map(() => 1.33); } else { T = res[mode].T; sp = KMH[mode].map(k => k / 3.6 || 1.3); }
  for (let i = 0; i < n; i++) { const e = seg.e[i], a = T[EA[e]], b = T[EB[e]], w = EL[e] / sp[EC[e]]; for (let k = 0; k < 2; k++) { const f = seg.f[2 * i + k]; t[2 * i + k] = Math.min(65535, a + f * w, b + (1 - f) * w); } }
  return t;
}
function route(mode, x, y) {
  if (mode === 'metro') return metroPlan(x, y); const r = res[mode], s = door(mode, x, y); if (s.n < 0 || !isFinite(s.t)) return null; const pts = [[x, y], [PX[s.n], PY[s.n]]];
  for (let u = s.n, g = 0; r.P[u] >= 0 && g < 9000; g++) { const e = r.P[u], fwd = EA[e] === u, v = fwd ? EB[e] : EA[e]; if (fwd) for (let j = GO[e]; j < GO[e + 1]; j++) pts.push([GX[j], GY[j]]); else for (let j = GO[e + 1] - 1; j >= GO[e]; j--) pts.push([GX[j], GY[j]]); pts.push([PX[v], PY[v]]); u = v; }
  pts.push([office.x, office.y]); return { pts, min: s.t / 60, km: s.m / 1000 };
}
self.onmessage = ({ data: m }) => {
  if (m.t === 'init') { build(JSON.parse(new TextDecoder().decode(m.graph))); buildMetro(m.metro); places = m.places; const p = pieces(); self.postMessage({ t: 'ready', ...p }, [p.xy.buffer, p.cls.buffer]); }
  if (m.t === 'office') { const times = setOffice(m.office); self.postMessage({ t: 'times', id: m.id, times }); }
  if (m.t === 'light') { const s = light(m.mode); self.postMessage({ t: 'light', id: m.id, mode: m.mode, s }, [s.buffer]); }
  if (m.t === 'route') self.postMessage({ t: 'route', id: m.id, mode: m.mode, route: route(m.mode, m.x, m.y) });
};
