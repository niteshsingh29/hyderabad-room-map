/* The 3D city: map style, building tiles, streets coloured by travel time, and the towers and houses that stand for rooms.
   City.create(options) returns the object the page talks to. Positions in the data files are hundred-thousandths of a
   degree from 78 E, 17 N. Heights and widths of towers and houses are in screen pixels, so they stay readable at any zoom. */
(() => {
'use strict';
const lng = x => 78 + x / 1e5, lat = y => 17 + y / 1e5, mx = x => (lng(x) + 180) / 360, my = y => .5 - Math.log(Math.tan(Math.PI / 4 + lat(y) * Math.PI / 360)) / (2 * Math.PI);
const O = [mx(40000), my(42000)], PER_M = 1 / (40075016.7 * Math.cos(17.42 * Math.PI / 180)); // local origin keeps 32-bit floats precise; mercator units in one metre
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => 1 - (1 - t) ** 3;
const TURN = 24 * Math.PI / 180, SUN = [.62, -.38]; // all houses and towers share one rotation; the light comes from the south-west, as it does on the buildings

const THEMES = {
  light: { land: '#f1ede7', park: '#c5dba9', campus: '#e8e1d6', water: '#3d9ea6', river: '#3d9ea6', rail: '#b9afa3', road: '#ffffff', edge: '#d9d1c6', path: '#e3dbcf', b: ['#ffffff', '#f8f4ee', '#efe9e0'], text: '#3c3540', soft: '#6c6470', halo: '#f6f3ee', waterText: '#ffffff', waterHalo: '#23747b', sky: '#bfe0e2', horizon: '#f6efe6', shadow: [.22, .15, .2, .2], ramp: ['#7d0a3f', '#b3135a', '#d9447f', '#ea82aa'], far: '#b5aba0', pick: '#ffb000', pole: '#6c6470', route: '#1d1a22', routeEdge: '#ffffff', light: .32, metroEdge: '#ffffff',
    glow: 0, hot: ['#7d0a3f', '#b3135a', '#d9447f', '#ea82aa'], front: '#ffb000', space: '#dbe9e8', ocean: '#4fa6ad', earth: '#f3eee7', air: '#ffffff', town: '#c2336d' },
  dark: { land: '#0c181d', park: '#12302a', campus: '#10212a', water: '#0b4551', river: '#0b4551', rail: '#2b3f46', road: '#25383f', edge: '#081216', path: '#1b2b31', b: ['#2b4149', '#243840', '#1e3037'], text: '#eaf1f0', soft: '#a9babb', halo: '#0c181d', waterText: '#d5f1f2', waterHalo: '#07333c', sky: '#050c0f', horizon: '#1b343b', shadow: [0, 0, 0, .42], ramp: ['#ffc8dc', '#ff94ba', '#ea5f95', '#a83d6b'], far: '#3f545b', pick: '#ffb000', pole: '#a9babb', route: '#ffffff', routeEdge: '#0c181d', light: .5, metroEdge: '#0c181d',
    glow: 1, hot: ['#ff8fbb', '#ff5a99', '#e8327a', '#93265a'], front: '#ffffff', space: '#020607', ocean: '#06151a', earth: '#122a31', air: '#4fc3cc', town: '#ffc76e' }
};

/* ---------- map style ---------- */
const line = d => { const c = []; for (let i = 0, x = 0, y = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; c.push([lng(x), lat(y)]); } return c; }, ring = d => { const c = line(d); c.push(c[0]); return c; };
const fc = f => ({ type: 'FeatureCollection', features: f }), feat = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
const FONT = ['SemiBold', 'Anek Latin'], BOLD = ['Bold', 'Anek Latin'];
const zoomed = (...s) => ['interpolate', ['exponential', 1.5], ['zoom'], ...s], byClass = (...w) => ['match', ['%', ['get', 'c'], 10], 0, w[0], 1, w[1], 2, w[2], 3, w[3], 4, w[4], 5, w[5], 7, w[6], w[7]];

function layers(T) {
  const L = (id, type, source, paint, more = {}) => ({ id, type, source, paint, ...more }), city = (id, type, sl, paint, more) => L(id, type, 'city', paint, { 'source-layer': sl, ...more }), round = { layout: { 'line-cap': 'round', 'line-join': 'round' } };
  const label = (id, source, filter, size, color, halo, more = {}) => ({ id, type: 'symbol', source, filter, minzoom: more.min || 0, maxzoom: more.max || 24, ...(more.sl ? { 'source-layer': more.sl } : {}), layout: { 'text-field': ['get', 'n'], 'text-font': FONT, 'text-size': size, 'text-max-width': 8, 'text-padding': 6, 'text-pitch-alignment': 'viewport', ...more.layout }, paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.4 } });
  return [
    { id: 'land', type: 'background', paint: { 'background-color': T.land } },
    L('campus', 'fill', 'campus', { 'fill-color': T.campus }), L('park', 'fill', 'green', { 'fill-color': T.park }),
    L('river', 'line', 'rivers', { 'line-color': T.river, 'line-width': zoomed(9, 1, 14, 5, 17, 14) }, round), L('water', 'fill', 'water', { 'fill-color': T.water }),
    L('rail', 'line', 'rail', { 'line-color': T.rail, 'line-width': zoomed(10, .7, 15, 2.2), 'line-dasharray': [4, 2] }, { minzoom: 11 }),
    L('main-edge', 'line', 'roads', { 'line-color': T.edge, 'line-width': zoomed(9, byClass(1.8, 1.4, 1, 0, 0, 0, 0, 0), 13, byClass(6, 5.2, 4.4, 3.6, 2.8, 0, 0, 0)), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.2, 1, 13.7, 0] }, { ...round, maxzoom: 13.7 }),
    L('main-road', 'line', 'roads', { 'line-color': T.road, 'line-width': zoomed(9, byClass(1.2, .9, .6, .4, .2, 0, 0, 0), 13, byClass(4.6, 4, 3.2, 2.4, 1.7, 0, 0, 0)), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.2, 1, 13.7, 0] }, { ...round, maxzoom: 13.7 }),
    city('street-edge', 'line', 'r', { 'line-color': T.edge, 'line-width': zoomed(13, byClass(6, 5.2, 4.4, 3.6, 2.8, 1.4, 0, 0), 16, byClass(17, 15, 13, 11, 9, 6.6, 3.6, 0), 19, byClass(90, 80, 70, 60, 48, 36, 18, 0)) }, { ...round, minzoom: 13, ...(T.glow ? { maxzoom: 13.01 } : {}) }), // at night the outline cannot be told from the ground
    city('street', 'line', 'r', { 'line-color': ['match', ['get', 'c'], 8, T.path, T.road], 'line-width': zoomed(13, byClass(4.6, 4, 3.2, 2.4, 1.7, .8, 0, 0), 16, byClass(15, 13, 11, 9.2, 7.4, 5.2, 2.4, 1), 19, byClass(86, 76, 66, 56, 45, 33, 15, 6)) }, { ...round, minzoom: 13 }),
    L('metro-edge', 'line', 'track', { 'line-color': T.metroEdge, 'line-width': zoomed(9, 2.5, 13, 5, 17, 9) }, round), L('metro', 'line', 'track', { 'line-color': ['get', 'c'], 'line-width': zoomed(9, 1.3, 13, 2.8, 17, 5) }, round),
    L('stop', 'circle', 'stops', { 'circle-color': T.metroEdge, 'circle-stroke-color': ['get', 'c'], 'circle-radius': zoomed(10.5, 1.4, 14, 3.6, 17, 7), 'circle-stroke-width': zoomed(10.5, 1, 14, 2.2, 17, 3.5), 'circle-pitch-alignment': 'map' }, { minzoom: 10.8 }),
    L('office-ring', 'circle', 'office', { 'circle-color': T.pick, 'circle-opacity': .28, 'circle-radius': zoomed(10, 15, 16, 34), 'circle-pitch-alignment': 'map' }), L('office-dot', 'circle', 'office', { 'circle-color': T.pick, 'circle-radius': zoomed(10, 6, 16, 12), 'circle-stroke-color': T.routeEdge, 'circle-stroke-width': 2, 'circle-pitch-alignment': 'map' }),
    city('building', 'fill-extrusion', 'b', { 'fill-extrusion-color': ['match', ['get', 's'], 0, T.b[0], 1, T.b[1], T.b[2]], 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 13.9, ['*', ['get', 'f'], 3.3]], 'fill-extrusion-opacity': 1 }, { minzoom: 13 }),
    label('lake-name', 'water', ['all', ['!=', ['get', 'n'], ''], ['>', ['get', 'a'], 13e5]], 14, T.waterText, T.waterHalo, { min: 10.4 }), label('pond-name', 'water', ['all', ['!=', ['get', 'n'], ''], ['<=', ['get', 'a'], 13e5]], 13, T.waterText, T.waterHalo, { min: 13.3 }),
    label('street-name', 'city', ['all', ['has', 'n'], ['<', ['%', ['get', 'c'], 10], 7]], 13, T.soft, T.halo, { sl: 'r', min: 14.4, layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-pitch-alignment': 'map', 'text-font': ['Medium', 'Anek Latin'] } }),
    label('stop-name', 'stops', ['has', 'n'], 13, T.soft, T.halo, { min: 13, layout: { 'text-offset': [0, 1], 'text-anchor': 'top' } }),
    label('locality', 'names', ['<', ['get', 'r'], 3], 14, T.text, T.halo, { min: 12.9, max: 16 }), label('colony', 'names', ['==', ['get', 'r'], 3], 13, T.soft, T.halo, { min: 14.2, max: 17.5 })
  ];
}
function style(T, d) {
  const g = data => ({ type: 'geojson', data }), poly = rows => g(fc(rows.map(r => feat('Polygon', r.slice(3).map(ring), { n: r[0], k: r[1], a: r[2] })))), of = n => d.metro.lines.find(l => l.n === n)?.c, color = { 1: of('Red Line'), 2: of('Green Line'), 3: of('Blue Line') }, names = []; // track pieces carry the operator's line number
  return { version: 8, sources: {
    water: poly(d.base.water), green: poly(d.base.green), campus: poly(d.base.campus), rivers: g(fc(d.base.rivers.map(r => feat('LineString', line(r[1]))))), rail: g(fc(d.base.rail.map(r => feat('LineString', line(r))))),
    roads: g(fc(d.base.roads.map(r => feat('LineString', line(r.slice(2)), { c: r[0] % 5 })))), track: g(fc(d.metro.track.map(t => feat('LineString', line(t[1]), { c: color[t[0]] })))),
    stops: g(fc(d.metro.lines.flatMap(l => l.s.map(s => { const first = !names.includes(s[0]); names.push(s[0]); return feat('Point', [lng(s[1]), lat(s[2])], first ? { n: s[0] + ' metro', c: l.c } : { c: l.c }); })))),
    office: g(fc([])), names: g(fc([])), city: { type: 'vector', tiles: ['hyd://{z}/{x}/{y}'], minzoom: 13, maxzoom: 14, bounds: [78.15, 17.15, 78.7, 17.65] }
  }, sky: { 'sky-color': T.sky, 'horizon-color': T.horizon, 'sky-horizon-blend': .7, 'atmosphere-blend': 0 }, light: { anchor: 'map', position: [1.4, 215, 42], intensity: T.light, color: '#ffffff' }, layers: layers(T) };
}

/* ---------- WebGL helpers ---------- */
function program(gl, vs, fs) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u, a: n => gl.getAttribLocation(p, n) }; }
const local = M => { const o = new Float32Array(16); for (let i = 0; i < 16; i++) o[i] = M[i]; for (let r = 0; r < 4; r++) o[12 + r] = M[r] * O[0] + M[4 + r] * O[1] + M[12 + r]; return o; }; // matrix for positions measured from the local origin
const stops = (z, ...s) => { if (z <= s[0]) return s[1]; for (let i = 2; i < s.length; i += 2) if (z < s[i]) { const t = (z - s[i - 2]) / (s[i] - s[i - 2]); return s[i - 1] + (s[i + 1] - s[i - 1]) * t; } return s[s.length - 1]; };

const RAMP = 'uniform vec3 u_ramp[4]; vec3 ramp(float t){ vec3 c=mix(u_ramp[0],u_ramp[1],smoothstep(9.7,10.3,t)); c=mix(c,u_ramp[2],smoothstep(19.7,20.3,t)); return mix(c,u_ramp[3],smoothstep(29.7,30.3,t)); }';

/* Streets coloured by minutes to the office. Pieces come grouped in map cells, main roads first in each.
   wave: minutes lit so far while the light spreads. flow: phase of the pulses that run toward the office, or below 0 for none. */
class Streets {
  constructor() { Object.assign(this, { id: 'commute', type: 'custom', renderingMode: '2d', limit: 30, wave: 99, front: 0, flow: -1, n: 0 }); }
  onAdd(map, gl) {
    this.map = map; this.gl = gl;
    this.s = program(gl, `uniform mat4 u_m; uniform float u_px, u_cap, u_w[8], u_g[8]; in vec4 a_seg; in vec2 a_t; in float a_c; out float v_t; out float v_s; out float v_w; out float v_g;
      void main(){ vec2 d=a_seg.zw-a_seg.xy; float l=length(d); vec2 u=l>0.?d/l:vec2(1.,0.); int c=int(a_c); float w=u_w[c]; float s=float(gl_VertexID&1)*2.-1., e=float(gl_VertexID>>1); vec2 p=mix(a_seg.xy,a_seg.zw,e)+(u*(e*2.-1.)*w*u_cap+vec2(-u.y,u.x)*s*(w*.5+.5))*u_px; v_t=mix(a_t.x,a_t.y,e)/60.; v_s=s*(w*.5+.5); v_w=w*.5; v_g=u_g[c]; gl_Position=u_m*vec4(p,0.,1.); }`,
      RAMP + `uniform float u_max, u_fade, u_front, u_flow; uniform vec3 u_lead; in float v_t; in float v_s; in float v_w; in float v_g; out vec4 o;
      void main(){ vec3 c=ramp(v_t); float a=(1.-smoothstep(u_max-.3,u_max+.3,v_t))*clamp(v_w+.5-abs(v_s),0.,1.)*u_fade*v_g; if(u_front>0.) c=mix(c,u_lead,.9*smoothstep(u_front-2.4,u_front-.2,v_t)); if(u_flow>=0.){ float q=fract(v_t/3.+u_flow); c=mix(c,u_lead,.85*pow(max(0.,1.-q/.38),2.)); } o=vec4(c*a,a); }`);
    this.vao = gl.createVertexArray(); this.b = [0, 1, 2].map(() => gl.createBuffer()); if (this.data) this.streets(this.data); if (this.t) this.times(this.t);
  }
  streets(d) { this.data = d; const gl = this.gl; if (!gl) return; const n = d.cls.length, p = new Float32Array(n * 4); for (let i = 0; i < n * 4; i += 2) { p[i] = mx(d.xy[i]) - O[0]; p[i + 1] = my(d.xy[i + 1]) - O[1]; } this.cells = d.cells.map(c => ({ ...c, q: [[c.x, c.y], [c.x + c.s, c.y], [c.x, c.y + c.s], [c.x + c.s, c.y + c.s]].map(v => [mx(v[0]) - O[0], my(v[1]) - O[1]]) })); gl.bindVertexArray(null); [p, null, d.cls].forEach((a, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, this.b[i]); if (a) gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); }); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.n = n; }
  times(s) { this.t = s; const gl = this.gl; if (!gl) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.b[1]); gl.bufferData(gl.ARRAY_BUFFER, s, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.lit = true; }
  render(gl, args) { this.paint(gl, local(args.defaultProjectionData.mainMatrix)); }
  paint(gl, M, q = 0) { // q: map pixels in one pixel of the small picture that the glow is made from, or 0 for the map itself
    if (!this.n || !this.lit || this.wave <= 0) return; const z = this.map.getZoom(), { p, u, a } = this.s, px = 1 / (512 * 2 ** z), all = q ? z > 12.6 : z > 11.9, minor = stops(z, 11.9, 0, 13, .8, 14, 1.1, 16, 2.2, 18, 5);
    const wide = [0, stops(z, 9, 1.7, 12, 3, 14, 3.6, 16, 5.5, 18, 13), stops(z, 9, 1.4, 12, 2.6, 14, 3.1, 16, 4.8, 18, 12), stops(z, 9, 1.1, 12, 2.1, 14, 2.6, 16, 4.2, 18, 10), stops(z, 9, .8, 12, 1.5, 14, 1.9, 16, 3.2, 18, 8), minor, minor, minor], w = q ? wide.map(v => Math.max(1, v * 1.5 / q)) : wide;
    gl.useProgram(p); gl.bindVertexArray(this.vao); gl.uniformMatrix4fv(u.u_m, false, M); gl.uniform1f(u.u_px, px * (q || 1)); gl.uniform1f(u.u_cap, q ? 0 : .42); gl.uniform1fv(u.u_w, w); gl.uniform1fv(u.u_g, q ? wide.map((v, i) => Math.min(1, v * 1.5 / q) * (i > 4 ? .55 : 1)) : wide.map(() => 1));
    gl.uniform3fv(u.u_ramp, q ? this.hot : this.ramp); gl.uniform3fv(u.u_lead, this.lead); gl.uniform1f(u.u_front, this.front); gl.uniform1f(u.u_flow, this.flow); gl.uniform1f(u.u_max, Math.min(this.limit, this.wave)); gl.uniform1f(u.u_fade, stops(z, 15, 1, 17, .75)); gl.disable(gl.CULL_FACE);
    const at = [['a_seg', 0, 4, gl.FLOAT, 16], ['a_t', 1, 2, gl.UNSIGNED_SHORT, 4], ['a_c', 2, 1, gl.UNSIGNED_BYTE, 1]].map(r => { const i = a(r[0]); gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); return [i, ...r.slice(1)]; });
    const draw = (from, to) => { if (to <= from) return; for (const [i, b, k, t, st] of at) { gl.bindBuffer(gl.ARRAY_BUFFER, this.b[b]); gl.vertexAttribPointer(i, k, t, false, st, from * st); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from); }; let f = -1, t = -1;
    for (const c of this.cells) { let l = 0, r = 0, b = 0, tp = 0, w0 = 0; for (const q of c.q) { const X = M[0] * q[0] + M[4] * q[1] + M[12], Y = M[1] * q[0] + M[5] * q[1] + M[13], w = M[3] * q[0] + M[7] * q[1] + M[15]; if (X < -w) l++; if (X > w) r++; if (Y < -w) b++; if (Y > w) tp++; if (w <= 0) w0++; } if (l === 4 || r === 4 || b === 4 || tp === 4 || w0 === 4) continue; const to = all ? c.to : c.major; if (c.from === t) t = to; else { draw(f, t); f = c.from; t = to; } } draw(f, t);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
}

/* One light on the ground for every PG, in the colour of its travel time. Seen from far out they show where the rooms are. */
class Lamps {
  constructor() { Object.assign(this, { id: 'lamps', type: 'custom', renderingMode: '2d', limit: 30, wave: 99, n: 0, show: 1 }); }
  onAdd(map, gl) {
    this.map = map; this.gl = gl;
    this.s = program(gl, `uniform mat4 u_m; uniform float u_size, u_wave, u_limit, u_dist, u_beyond; in vec3 a_q; out float v_t; out float v_a;
      void main(){ float m=a_q.z, on=smoothstep(m-.2,m+.8,u_wave); v_t=m; v_a=m>u_limit?u_beyond*step(90.,u_wave):on; gl_Position=u_m*vec4(a_q.xy,0.,1.); gl_PointSize=u_size*(1.+2.4*on*exp(-max(u_wave-m,0.)*.9))*clamp(sqrt(u_dist/gl_Position.w),.55,1.5); }`,
      RAMP + `uniform vec3 u_far; uniform float u_limit, u_soft; in float v_t; in float v_a; out vec4 o;
      void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.||v_a<=0.) discard; vec3 c=v_t<0.||v_t>u_limit?u_far:ramp(v_t); float core=1.-smoothstep(.34,.46,r), halo=u_soft*exp(-r*r*4.5)*(1.-r); o=vec4(mix(c,vec3(1.),core*u_soft*.55)*(core+halo),core)*v_a; }`);
    this.vao = gl.createVertexArray(); this.b = gl.createBuffer(); if (this.data) this.set(this.data);
  }
  set(places) { this.data = places; const gl = this.gl; if (!gl) return; const v = new Float32Array(places.length * 3); places.forEach((p, i) => v.set([p.mx, p.my, isFinite(p.min) ? p.min : p.min === p.min ? 999 : -1], i * 3)); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.n = places.length; }
  render(gl, args) { this.paint(gl, local(args.defaultProjectionData.mainMatrix)); }
  paint(gl, M, q = 0) {
    const z = this.map.getZoom(), fade = this.show * (1 - clamp((z - 13.1) / .9, 0, 1)); if (!this.n || !this.ramp || fade <= 0) return; const { p, u, a } = this.s, l = a('a_q'), k = q ? 1 / q : gl.drawingBufferHeight / this.map.transform.height;
    gl.useProgram(p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); gl.uniformMatrix4fv(u.u_m, false, M);
    gl.uniform1f(u.u_size, stops(z, 9, 4.6, 11, 7, 12.5, 11, 14, 17) * (q ? 1.9 : this.glow ? 1.5 : 1) * k * (.4 + .6 * fade)); gl.uniform1f(u.u_dist, this.map.transform.height * 1.5); gl.uniform1f(u.u_wave, this.wave); gl.uniform1f(u.u_limit, this.limit); gl.uniform1f(u.u_beyond, q ? 0 : .5); gl.uniform1f(u.u_soft, this.glow && !q ? 1 : 0); gl.uniform3fv(u.u_far, this.far); gl.uniform3fv(u.u_ramp, q ? this.hot : this.ramp);
    gl.drawArrays(gl.POINTS, 0, this.n); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
}

/* Light that spreads at night. Streets, lamps, houses and the office are drawn into a small picture, which is blurred at two sizes and added
   to the map: once under the buildings, and once more weakly over everything as haze. */
class Glow {
  constructor(parts) { Object.assign(this, { id: 'glow', type: 'custom', renderingMode: '2d', parts, on: false, power: 1 }); this.haze = { id: 'haze', type: 'custom', renderingMode: '2d', render: gl => this.lay(gl, .15, .3) }; }
  onAdd(map, gl) {
    const all = 'out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1); gl_Position=vec4(v*2.-1.,0.,1.); }'; this.map = map; this.vao = gl.createVertexArray(); this.t = null;
    this.blur = program(gl, all, 'uniform sampler2D u_t; uniform vec2 u_d; in vec2 v; out vec4 o; void main(){ vec3 c=texture(u_t,v).rgb*.227027; c+=(texture(u_t,v+u_d*1.384615).rgb+texture(u_t,v-u_d*1.384615).rgb)*.316216; c+=(texture(u_t,v+u_d*3.230769).rgb+texture(u_t,v-u_d*3.230769).rgb)*.07027; o=vec4(c,1.); }');
    this.add = program(gl, all, 'uniform sampler2D u_a, u_b; uniform vec2 u_k; in vec2 v; out vec4 o; void main(){ vec3 c=texture(u_a,v).rgb*u_k.x+texture(u_b,v).rgb*u_k.y; o=vec4(c/(1.+.42*max(c.r,max(c.g,c.b))),0.); }');
  }
  sheets(gl, w, h) {
    if (this.t && this.t[0].w === w && this.t[0].h === h) return; if (this.t) for (const s of this.t) { gl.deleteTexture(s.t); gl.deleteFramebuffer(s.f); }
    this.t = [1, 1, 3, 3].map(k => { const s = { w: k === 1 ? w : Math.ceil(w / k), h: k === 1 ? h : Math.ceil(h / k), t: gl.createTexture(), f: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, s.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, s.w, s.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v); gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.t, 0); return s; });
  }
  prerender(gl, args) {
    if (!this.on) return; const { width: W, height: Ht } = this.map.transform, q = Math.max(1.5, Ht / 330), w = Math.ceil(W / q), h = Math.ceil(Ht / q), M = local(args.defaultProjectionData.mainMatrix); gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.sheets(gl, w, h);
    const [A, B, C, D] = this.t, into = s => { gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.viewport(0, 0, s.w, s.h); }; gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); into(A); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const p of this.parts) p.paint(gl, M, q); gl.disable(gl.BLEND); gl.useProgram(this.blur.p); gl.bindVertexArray(this.vao); gl.uniform1i(this.blur.u.u_t, 0);
    const pass = (from, to, x, y) => { into(to); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(this.blur.u.u_d, x / from.w, y / from.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }; pass(A, B, 1, 0); pass(B, A, 0, 1); pass(A, C, 1.6, 0); pass(C, D, 0, 1); pass(D, C, 1.8, 0); pass(C, D, 0, 1.8); pass(D, C, 1, 0); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  render(gl) { this.lay(gl, .85, .95); }
  lay(gl, a, b) { if (!this.on || !this.t) return; const { p, u } = this.add; gl.useProgram(p); gl.bindVertexArray(this.vao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.t[2].t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.t[0].t); gl.uniform1i(u.u_a, 0); gl.uniform1i(u.u_b, 1); const s = this.power * stops(this.map.getZoom(), 12.4, 1, 13.6, .74, 15, .5, 17, .34); gl.uniform2f(u.u_k, a * s, b * s); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); }
}

/* Towers for areas, small houses for PGs, and the office beacon. */
const quad = (a, b, c, d, n) => [a, b, c, a, c, d].flatMap(p => [...p, ...n]), tri = (a, b, c, n) => [a, b, c].flatMap(p => [...p, ...n]), H = .5;
const box = (h = 1) => [...quad([-H, -H, h], [H, -H, h], [H, H, h], [-H, H, h], [0, 0, 1]), ...quad([-H, -H, 0], [H, -H, 0], [H, -H, h], [-H, -H, h], [0, -1, 0]), ...quad([H, -H, 0], [H, H, 0], [H, H, h], [H, -H, h], [1, 0, 0]), ...quad([H, H, 0], [-H, H, 0], [-H, H, h], [H, H, h], [0, 1, 0]), ...quad([-H, H, 0], [-H, -H, 0], [-H, -H, h], [-H, H, h], [-1, 0, 0])];
const house = () => { const e = .62, w = .55, k = .52, s = .74; return [...box(w).slice(36), ...tri([-H, -H, w], [H, -H, w], [0, -H, 1], [0, -1, 0]), ...tri([-H, H, w], [H, H, w], [0, H, 1], [0, 1, 0]), ...quad([-e, -e, k - .06], [-e, e, k - .06], [0, e, 1.04], [0, -e, 1.04], [-s, 0, s]), ...quad([e, -e, k - .06], [e, e, k - .06], [0, e, 1.04], [0, -e, 1.04], [s, 0, s])].map((v, i, a) => i % 3 === 0 ? a[i + 1] : i % 3 === 1 ? a[i - 1] : v); }; // x and y swapped, so a roof slope faces the light and the viewer
const gem = () => { const o = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = a + Math.PI / 2, p = [Math.cos(a) * H, Math.sin(a) * H, H], q = [Math.cos(b) * H, Math.sin(b) * H, H], n = [Math.cos(a + Math.PI / 4), Math.sin(a + Math.PI / 4)]; o.push(...tri(p, q, [0, 0, 1], [n[0] * .7, n[1] * .7, .7]), ...tri(p, q, [0, 0, 0], [n[0] * .7, n[1] * .7, -.7])); } return o; };
const shade = () => { // outline of a square swept along the shadow direction; z says which end
  const c = Math.cos(TURN), s = Math.sin(TURN), d = [SUN[0] * c + SUN[1] * s, -SUN[0] * s + SUN[1] * c], sx = Math.sign(d[0]), sy = Math.sign(d[1]), P = [[-sx * H, -sy * H, 0], [sx * H, -sy * H, 0], [sx * H, -sy * H, 1], [sx * H, sy * H, 1], [-sx * H, sy * H, 1], [-sx * H, sy * H, 0]]; return [1, 2, 3, 4].flatMap(i => tri(P[0], P[i], P[i + 1], [0, 0, 1])); };
const MESH = { box: box(), house: house(), gem: gem(), shade: shade() }, F = 14;

class Rooms {
  constructor() { Object.assign(this, { id: 'rooms', type: 'custom', renderingMode: '3d', areas: [], places: [], anim: 1, wave: null, spot: -1, spotK: 0 }); } // spot: the area whose rooms stand out, spotK: how much
  onAdd(map, gl) {
    this.map = map; this.gl = gl;
    this.s = program(gl, `uniform mat4 u_m; uniform vec4 u_shadow; uniform vec2 u_sun; uniform float u_flat, u_lit, u_wall, u_calm; in vec3 a_p, a_n, i_o, i_s; in vec2 i_r; in vec4 i_c; in float i_f, i_g; out vec4 v_c; out float v_f; out float v_top;
      void main(){ vec3 p=a_p*i_s; p.xy=vec2(p.x*i_r.x-p.y*i_r.y,p.x*i_r.y+p.y*i_r.x); vec3 w; if(u_flat>.5){ w=vec3(i_o.xy+p.xy+u_sun*(i_o.z+p.z),0.); v_c=vec4(u_shadow.rgb*u_shadow.a,u_shadow.a)*i_c.a; v_f=0.; v_top=1.; } else { w=i_o+p; vec3 n=normalize(vec3(a_n.x*i_r.x-a_n.y*i_r.y,a_n.x*i_r.y+a_n.y*i_r.x,a_n.z)); float l=(.66+.34*n.z+.3*dot(n.xy,normalize(vec2(-.75,.55))))*(i_f<0.?u_calm:1.); vec3 k=i_f<0.&&a_n.z<.1?mix(i_c.rgb,vec3(1.),u_wall):i_c.rgb; v_c=vec4(min(k*l+max(l-1.,0.)*.35,1.)*i_c.a,i_c.a); v_f=a_p.z*i_f; v_top=step(.5,a_n.z); if(u_lit>.5){ v_c=vec4(i_c.rgb*i_g,i_g); v_f=0.; } } gl_Position=u_m*vec4(w,1.); }`,
      `uniform float u_ghost, u_dark; in vec4 v_c; in float v_f; in float v_top; out vec4 o;
      void main(){ vec4 c=v_c; if(v_top<.5&&v_f>0.){ float w=fwidth(v_f), f=fract(v_f), e=min(f,1.-f); c.rgb*=1.-u_dark*(1.-smoothstep(.06,.06+w*1.2,e))*clamp(1.6-w*4.,0.,1.); } o=c*u_ghost; }`);
    this.r = program(gl, `uniform mat4 u_m; in vec3 a_q; out float v_d; void main(){ v_d=a_q.z; gl_Position=u_m*vec4(a_q.xy,0.,1.); }`, `uniform vec3 u_c; uniform float u_dash; in float v_d; out vec4 o; void main(){ if(u_dash>0.&&fract(v_d/13.)>.55) discard; o=vec4(u_c,1.); }`); this.rb = gl.createBuffer(); this.rv = gl.createVertexArray();
    this.mesh = {}; for (const k in MESH) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(MESH[k]), gl.STATIC_DRAW); this.mesh[k] = { b, n: MESH[k].length / 6, i: gl.createBuffer(), vao: gl.createVertexArray() }; } gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  scene(z) { // everything to draw at this zoom, in mercator units measured from the local origin
    const T = this.T, px = 1 / (512 * 2 ** z), I = { box: [], house: [], gem: [], shade: [] }, near = this.solo ? 1 : clamp((z - 12.5) / .8, 0, 1), lift = Math.max(this.solo ? .8 : 0, clamp((z - 13.6) / .9, 0, 1)), flat = this.kind === 'flat', c = Math.cos(TURN), s = Math.sin(TURN), hits = this.hits = [], fk = this.spot < 0 ? 0 : this.spotK, back = (col, i) => fk && i !== this.spot ? mixc(col, this.far, .62 * fk) : col;
    const put = (m, x, y, z0, w, h, col, a = 1, f = 0, sh = 1, g = 1) => { const v = [x, y, z0, w, w, h, c, s, col[0], col[1], col[2], a, f, g]; I[m].push(v); if (sh && m !== 'gem') I.shade.push(v); };
    const tone = m => m > this.limit || !isFinite(m) ? this.far : this.rampc[m <= 10 ? 0 : m <= 20 ? 1 : m <= 30 ? 2 : 3], grow = this.anim < 1 ? ease(this.anim) : 1, risen = m => { if (this.wave === null) return 1; if (!(m <= this.limit)) return 0; const t = clamp((this.wave - m) / 3, 0, 1) - 1; return t <= -1 ? 0 : 1 + 2.7 * t ** 3 + 1.7 * t ** 2; }, dim = m => m > this.limit || !isFinite(m) ? 0 : 1, base = stops(z, 9.5, 13, 11.5, 17, 13, 24, 16, 30);
    for (const a of this.areas) {
      const k = flat ? 1 : 1 - near, on = this.on === 'a' + a.i, sel = this.sel === 'a' + a.i; const fl = (a.from + (a.floors - a.from) * grow) * risen(a.min); a.now = fl; if (k <= 0 || (fl <= .02 && !sel)) continue; const w = base * (on ? 1.18 : 1) * (flat ? 1 : .4 + .6 * k), h = Math.max(fl, .4) * stops(z, 9.5, 3.2, 11.5, 5, 13.5, 8) * k, X = a.mx, Y = a.my, col = sel ? this.pickc : back(tone(a.min), a.i);
      put('box', X, Y, 0, w * px, h * px, col, 1, Math.max(1, Math.round(a.floors)), 1, sel ? .7 : dim(a.min) * .34); hits.push({ id: 'a' + a.i, x: X, y: Y, z: h * px, w: w * .62 });
    }
    const L = this.L, seen = p => { const w = L[3] * p.mx + L[7] * p.my + L[15], x = L[0] * p.mx + L[4] * p.my + L[12], y = L[1] * p.mx + L[5] * p.my + L[13]; return w > 0 && Math.abs(x) < w * 1.2 && y < w * 1.1 && y > -w * 1.6; }; // skip houses that are out of view
    const chosen = this.sel && this.sel[0] === 'p' ? +this.sel.slice(1) : -1; // the chosen house is drawn at every zoom
    for (const p of this.places) {
      const sel = p.i === chosen; if (!sel && (near <= 0 || flat || !seen(p))) continue;
      const up1 = risen(p.min); if (up1 <= 0 && !sel) continue; const on = this.on === 'p' + p.i, mine = p.a === this.spot, size = (up1 || 1) * (fk ? 1 + (mine ? .45 : -.4) * fk : 1) * (Math.max(this.solo || sel ? 16 : 0, stops(z, 12.5, 5, 13.3, 10, 14.5, 17, 16, 24, 18, 34)) * (sel ? 1.45 : on ? 1.25 : 1)) * (.3 + .7 * (sel ? 1 : near)), up = Math.max(lift, sel ? .8 : 0) * stops(z, 13.6, 14, 15, 24, 16.5, 44, 18.5, 95) * (sel ? 1.25 : 1);
      if (up > 2) put('box', p.mx, p.my, 0, stops(z, 14, 1.3, 17, 2.6) * px, up * px, this.polec, 1, 0, 0, 0); put('house', p.mx, p.my, up * px, size * px, size * .95 * px, sel ? this.pickc : back(tone(p.min), p.a), 1, -1, 1, (sel ? 1 : dim(p.min) * .5 * (fk ? 1 + (mine ? .7 : -.85) * fk : 1)) * stops(z, 13.4, 1, 14.6, .45, 16, .3)); hits.push({ id: 'p' + p.i, x: p.mx, y: p.my, z: (up + size * .45) * px, top: (up + size) * px, w: Math.max(11, size * .75), dot: true });
    }
    if (this.office) { const { mx: X, my: Y } = this.office, h = stops(z, 9.5, 74, 12, 92, 15, 104, 18, 170) * (this.tall || 1), w = stops(z, 9.5, 17, 14, 24, 18, 36), up = (1 - ease(this.drop ?? 1)) * 90; put('box', X, Y, up * px, 3 * px, h * px, this.pickc, 1, 0, 0, .8); put('gem', X, Y, (h - 2 + up) * px, w * px, w * 1.35 * px, this.pickc); this.top = (h + w * 1.35 + up) * px; hits.push({ id: 'office', x: X, y: Y, z: this.top * .9, w: 20, dot: true }); }
    return I;
  }
  render(gl, args) {
    this.M = args.defaultProjectionData.mainMatrix; const m = this.map.transform; this.size = [m.width, m.height]; if (!this.T) return; const M = this.L = local(this.M), I = this.scene(this.map.getZoom()), { p, u, a } = this.s; gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); this.trip(gl, M); gl.useProgram(p); gl.uniformMatrix4fv(u.u_m, false, M); gl.uniform4fv(u.u_shadow, this.T.shadow); gl.uniform2fv(u.u_sun, SUN.map(v => v * .55)); gl.uniform1f(u.u_dark, this.T.dark ? .45 : .3); gl.uniform1f(u.u_lit, 0); gl.uniform1f(u.u_wall, this.T.glow ? .2 : .86); gl.uniform1f(u.u_calm, this.T.glow ? .84 : 1); this.load(gl, I, a);
    const draw = k => { const q = this.mesh[k]; if (q.c) { gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, q.c); } }, solid = ['box', 'house', 'gem'];
    gl.uniform1f(u.u_flat, 1); gl.uniform1f(u.u_ghost, 1); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); draw('shade'); gl.uniform1f(u.u_flat, 0);
    if (this.map.getZoom() > 13.6) { gl.depthFunc(gl.GREATER); gl.uniform1f(u.u_ghost, .3); solid.forEach(draw); } // show through buildings in front
    gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.uniform1f(u.u_ghost, 1); solid.forEach(draw); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  load(gl, I, a) { for (const k in I) { const q = this.mesh[k], d = I[k]; q.c = d.length; if (!q.c) continue; const f = new Float32Array(q.c * F); d.forEach((v, i) => f.set(v, i * F)); gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.i); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STREAM_DRAW); [['i_o', 3, 0], ['i_s', 3, 3], ['i_r', 2, 6], ['i_c', 4, 8], ['i_f', 1, 12], ['i_g', 1, 13]].forEach(([n, c, o]) => { const l = a(n); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, F * 4, o * 4); gl.vertexAttribDivisor(l, 1); }); if (!q.ok) { gl.bindBuffer(gl.ARRAY_BUFFER, q.b); [['a_p', 0], ['a_n', 12]].forEach(([n, o]) => { const l = a(n); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, o); }); q.ok = true; } } }
  paint(gl, M) { // for the glow: flat colours, each piece at its own strength
    if (!this.T) return; const { p, u, a } = this.s; this.L = M; gl.useProgram(p); gl.uniformMatrix4fv(u.u_m, false, M); gl.uniform1f(u.u_flat, 0); gl.uniform1f(u.u_ghost, 1); gl.uniform1f(u.u_dark, 0); gl.uniform1f(u.u_lit, 1); this.load(gl, this.scene(this.map.getZoom()), a); for (const k of ['box', 'house', 'gem']) { const q = this.mesh[k]; if (q.c) { gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, q.c); } } gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  ribbon(w, px) { // the route as flat quads, w pixels wide, with the distance along it for dashes
    const v = [], R = this.path, e = w * px / 2; let d = 0; for (let i = 1; i < R.length; i++) { const [x, y] = R[i - 1], [X, Y] = R[i], l = Math.hypot(X - x, Y - y); if (!l) continue; const ux = (X - x) / l * e, uy = (Y - y) / l * e, a = d / px, b = (d + l) / px, p = [x - ux * .6, y - uy * .6], q = [X + ux * .6, Y + uy * .6]; v.push(p[0] - uy, p[1] + ux, a, q[0] - uy, q[1] + ux, b, q[0] + uy, q[1] - ux, b, p[0] - uy, p[1] + ux, a, q[0] + uy, q[1] - ux, b, p[0] + uy, p[1] - ux, a); d += l; } return new Float32Array(v);
  }
  trip(gl, M) {
    if (!this.path || this.path.length < 2) return; const z = this.map.getZoom(), px = 1 / (512 * 2 ** z), w = stops(z, 10, 3.4, 14, 5, 17, 9), { p, u, a } = this.r, l = a('a_q'); gl.useProgram(p); gl.uniformMatrix4fv(u.u_m, false, M); gl.bindVertexArray(this.rv); gl.bindBuffer(gl.ARRAY_BUFFER, this.rb); gl.enableVertexAttribArray(l); gl.depthMask(false);
    const pass = (f, c, wide, dash) => { const v = this.ribbon(wide, px); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); gl.depthFunc(f); gl.uniform3fv(u.u_c, rgb(c)); gl.uniform1f(u.u_dash, dash); gl.drawArrays(gl.TRIANGLES, 0, v.length / 3); };
    pass(gl.LEQUAL, this.T.routeEdge, w + 4, 0); pass(gl.LEQUAL, this.T.route, w, 0); pass(gl.GREATER, this.T.route, w * .8, 1); gl.depthFunc(gl.LEQUAL);
  }
  screen(x, y, z) { const M = this.M; if (!M) return null; x += O[0]; y += O[1]; const w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w <= 0) return null; return [(((M[0] * x + M[4] * y + M[8] * z + M[12]) / w) * .5 + .5) * this.size[0], (.5 - ((M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * .5) * this.size[1]]; }
  pick(px, py, slack) { let best = null, bd = 1e9; for (const h of this.hits || []) { const t = this.screen(h.x, h.y, h.z); if (!t) continue; let d; if (h.dot) d = Math.hypot(px - t[0], py - t[1]); else { const b = this.screen(h.x, h.y, 0), vx = t[0] - b[0], vy = t[1] - b[1], k = clamp(((px - b[0]) * vx + (py - b[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1); d = Math.hypot(px - b[0] - vx * k, py - b[1] - vy * k); } if (d < h.w + slack && d < bd) { bd = d; best = h.id; } } return best; }
}
const back = c => { const x = c[0] + O[0], y = c[1] + O[1]; return [x * 360 - 180, Math.atan(Math.exp((.5 - y) * 2 * Math.PI)) * 360 / Math.PI - 90]; }; // local mercator to longitude and latitude
window.City = { THEMES, Streets, Lamps, Glow, Rooms, program, stops, ease, style, layers, back, lng, lat, mx: x => mx(x) - O[0], my: y => my(y) - O[1], rgb, line, fc, feat, clamp };
})();
