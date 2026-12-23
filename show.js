/* What the page plays by itself: the drop from space, the streets lighting up, the top five tour, and the clean screen for filming.
   Every move is worked out from the clock on each frame, so a slow device skips frames and never runs long. */
(() => {
'use strict';
const C = window.City, { program, stops, clamp, rgb } = C, RAD = Math.PI / 180, HYD = [78.45, 17.42], HOME = [62, 2, 36]; // HOME: west edge, south edge and width of the finer coast around India
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, glide = t => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;

/* ---------- the Earth ----------
   Uses the same camera as the map (it stands 1.5 screen heights away), so at city scale one can fade into the other unnoticed.
   A view is { lon, lat, z, p, b, cx, cy, W, H, k }: centre, zoom, pitch, bearing, the centre's place on screen, screen size and sharpness. */
const PLACE = `uniform vec4 u_at, u_cam; uniform vec3 u_view; uniform vec2 u_size;
vec4 place(vec2 q, out float up){ float l=q.x-u_at.x, cp=cos(q.y), sp=sin(q.y), cl=cos(l), r=u_at.w, D=u_view.z; vec3 e=vec3(cp*sin(l),u_at.z*sp-u_at.y*cp*cl,u_at.y*sp+u_at.z*cp*cl), v=vec3(e.x*u_cam.y-e.y*u_cam.x,e.x*u_cam.x+e.y*u_cam.y,e.z), P=vec3(v.xy,v.z-1.)*r;
  float d=D+P.y*u_cam.z-P.z*u_cam.w; vec2 s=vec2(P.x,P.y*u_cam.w+P.z*u_cam.z); up=dot(v,vec3(0.,-D*u_cam.z,D*u_cam.w+r))-r; return vec4((2.*u_view.x/u_size.x-1.)*d+2.*D*s.x/u_size.x,(1.-2.*u_view.y/u_size.y)*d+2.*D*s.y/u_size.y,0.,d); }
`;
class Earth {
  constructor(canvas, world, roads, T) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw Error('no 3D'); this.gl = gl; this.c = canvas; this.T = T;
    this.ball = program(gl, 'void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.,0.,1.); }', `uniform vec4 u_at, u_cam; uniform vec3 u_view, u_space, u_ocean, u_earth, u_air; uniform vec2 u_size, u_lod; uniform float u_k, u_glow; uniform sampler2D u_land, u_home; out vec4 o;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec2 f=vec2(gl_FragCoord.x/u_k-u_view.x,u_view.y-u_size.y+gl_FragCoord.y/u_k); float D=u_view.z, r=u_at.w, sp=u_cam.z, cp=u_cam.w; vec3 d=normalize(vec3(f.x,f.y*cp+D*sp,f.y*sp-D*cp)), e0=vec3(0.,-D*sp,D*cp), col; float b=dot(e0+vec3(0.,0.,r),d), q=b*b-D*D-2.*r*e0.z;
        if(q>0.&&b<0.){ vec3 p=e0+d*(-b-sqrt(q)), v=vec3(p.xy,p.z+r)/r, e=vec3(v.x*u_cam.y+v.y*u_cam.x,v.y*u_cam.y-v.x*u_cam.x,v.z); vec2 g=vec2(u_at.x+atan(e.x,u_at.z*e.z-u_at.y*e.y),asin(clamp(u_at.y*e.z+u_at.z*e.y,-1.,1.)))*57.29578;
          float m=textureLod(u_land,vec2(fract(g.x/360.+.5),.5-g.y/180.),u_lod.x).r; vec2 h=vec2((g.x-${HOME[0]}.)/${HOME[2]}.,(${HOME[1] + HOME[2]}.-g.y)/${HOME[2]}.), w=smoothstep(0.,.05,h)*smoothstep(0.,.05,1.-h); m=mix(m,textureLod(u_home,h,u_lod.y).r,w.x*w.y);
          float face=max(0.,-dot(v,d)), shore=smoothstep(.04,.5,m)*(1.-smoothstep(.5,.96,m)); col=mix(u_ocean,u_earth,smoothstep(.3,.7,m))+u_air*shore*.26*u_glow; col=mix(col*mix(1.,.45+.55*face,u_glow),u_air,pow(1.-face,3.)*mix(.35,.62,u_glow)); }
        else { float h=max(0.,(sqrt(max(D*D+2.*r*e0.z+r*r-b*b,0.))-r)/r); col=u_space; vec2 g=floor(f/21.), w=fract(f/21.)-.5; float s=hash(g); if(s>.84){ float t=length(w-(vec2(hash(g+3.1),hash(g+7.7))-.5)*.8)*21.; col+=vec3(.7,.82,.88)*smoothstep(1.1,.2,t)*(s-.84)*5.*u_glow; } col=mix(col,u_air,exp(-h*24.)*mix(.5,.58,u_glow)); }
        o=vec4(col,1.); }`);
    this.dots = program(gl, PLACE + `uniform float u_k, u_least, u_gain; in vec3 a_q; out float v_a; void main(){ float up; vec4 p=place(a_q.xy,up); float km=.5*pow(1.55,a_q.z), wide=2.4*km*u_at.w/6371.*u_view.z/p.w, least=u_least*(.6+.2*a_q.z), s=max(wide,least); v_a=u_gain*(.2+.09*a_q.z)*smoothstep(0.,u_at.w*.05,up); gl_Position=up>0.?p:vec4(2.,2.,2.,1.); gl_PointSize=s*u_k; }`,
      'uniform vec3 u_c; uniform float u_glow; in float v_a; out vec4 o; void main(){ float r=dot(gl_PointCoord-.5,gl_PointCoord-.5)*4.; if(r>1.) discard; float a=v_a*(exp(-r*4.5)*(1.-r)*1.25); vec3 c=mix(u_c,vec3(1.),u_glow*.5*exp(-r*14.)); o=vec4(c*a,a*(1.-u_glow)); }');
    this.ways = program(gl, PLACE + `uniform float u_w[5], u_g[5]; in vec4 a_s; in float a_c; out float v_s, v_w, v_a; void main(){ float up; vec4 a=place(a_s.xy,up), b=place(a_s.zw,up); vec2 h=u_size*.5, A=a.xy/a.w*h, B=b.xy/b.w*h, d=B-A; float L=length(d); vec2 u=L>0.?d/L:vec2(1.,0.); int c=int(a_c); float w=u_w[c], s=float(gl_VertexID&1)*2.-1., e=float(gl_VertexID>>1); v_s=s*(w*.5+.6); v_w=w*.5; v_a=u_g[c]; gl_Position=vec4((mix(A,B,e)+vec2(-u.y,u.x)*v_s)/h,0.,1.); }`,
      'uniform vec3 u_c; uniform float u_glow; in float v_s, v_w, v_a; out vec4 o; void main(){ float a=v_a*clamp(v_w+.6-abs(v_s),0.,1.); o=vec4(u_c*a,a*(1.-u_glow)); }');
    const steps = (d, f) => { let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; f(x, y, i); } };
    const land = (w, h, at) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.beginPath(); for (const r of world.land) { steps(r, (x, y, i) => { const p = at(x / 100, y / 100); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.closePath(); } g.fill('evenodd'); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v); c.width = 0; return t; };
    this.land = land(2048, 1024, (x, y) => [(x + 180) / 360 * 2048, (90 - y) / 180 * 1024]); this.near = land(2048, 2048, (x, y) => [(x - HOME[0]) / HOME[2] * 2048, (HOME[1] + HOME[2] - y) / HOME[2] * 2048]);
    const L = world.lights, v = new Float32Array(L.length + 3); let x = 0, y = 0; for (let i = 0; i < L.length; i += 3) { x += L[i]; y += L[i + 1]; v[i] = x / 100 * RAD; v[i + 1] = y / 100 * RAD; v[i + 2] = L[i + 2]; } v.set([HYD[0] * RAD, HYD[1] * RAD, 8], L.length); this.nd = v.length / 3; this.db = this.buffer(v); this.vd = gl.createVertexArray(); this.vw = gl.createVertexArray(); this.empty = gl.createVertexArray(); this.nw = 0; if (roads) this.roads(roads);
  }
  buffer(v) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); return b; }
  roads(rows) { const v = []; for (const r of rows) { let x = r[2], y = r[3]; for (let i = 4; i < r.length; i += 2) { const X = x + r[i], Y = y + r[i + 1]; v.push(C.lng(x) * RAD, C.lat(y) * RAD, C.lng(X) * RAD, C.lat(Y) * RAD, r[0] % 5); x = X; y = Y; } } this.wb = this.buffer(new Float32Array(v)); this.nw = v.length / 5; }
  size(v) { return 512 * 2 ** v.z / (2 * Math.PI * Math.cos(v.lat * RAD)); } // radius in pixels
  draw(v) {
    const { gl, T, c } = this, r = this.size(v), w = Math.round(v.W * v.k), h = Math.round(v.H * v.k), glow = T.glow; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST);
    const use = q => { gl.useProgram(q.p); const { u } = q; gl.uniform4f(u.u_at, v.lon * RAD, Math.sin(v.lat * RAD), Math.cos(v.lat * RAD), r); gl.uniform4f(u.u_cam, Math.sin(v.b * RAD), Math.cos(v.b * RAD), Math.sin(v.p * RAD), Math.cos(v.p * RAD)); gl.uniform3f(u.u_view, v.cx, v.cy, v.H * 1.5); gl.uniform2f(u.u_size, v.W, v.H); if (u.u_k) gl.uniform1f(u.u_k, v.k); if (u.u_glow) gl.uniform1f(u.u_glow, glow); return u; };
    let u = use(this.ball); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); for (const k of ['space', 'ocean', 'earth', 'air']) gl.uniform3fv(u['u_' + k], rgb(k === 'earth' ? T.earth : T[k])); const px = r * v.k * RAD; gl.uniform2f(u.u_lod, Math.max(0, Math.log2(2048 / 360 / px)), Math.max(0, Math.log2(2048 / HOME[2] / px)));
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.near); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.land); gl.uniform1i(u.u_land, 0); gl.uniform1i(u.u_home, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const town = rgb(T.town), towns = 1 - smooth(8.2, 9.6, v.z);
    if (towns > 0) { u = use(this.dots); gl.bindVertexArray(this.vd); gl.bindBuffer(gl.ARRAY_BUFFER, this.db); const a = this.dots.a('a_q'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0); gl.uniform1f(u.u_least, stops(v.z, 1, 1.5, 3, 2.3, 6, 4)); gl.uniform1f(u.u_gain, stops(v.z, 1, .8, 3, 1.15, 6, 1) * towns * (glow ? 1 : .8)); gl.uniform3fv(u.u_c, town); const last = 1 - smooth(6, 8, v.z); gl.drawArrays(gl.POINTS, 0, last > .5 ? this.nd : this.nd - 1); }
    if (this.nw && v.z > 4.5) { u = use(this.ways); gl.bindVertexArray(this.vw); gl.bindBuffer(gl.ARRAY_BUFFER, this.wb); const s = this.ways.a('a_s'), k = this.ways.a('a_c'), g = stops(v.z, 4.5, .004, 6, .03, 7.2, .12, 8.5, .42, 10, .85) * (glow ? 1 : .8), wide = stops(v.z, 6, 1, 9, 1.3, 11, 2.2); gl.enableVertexAttribArray(s); gl.vertexAttribPointer(s, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(s, 1); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(k, 1);
      gl.uniform3fv(u.u_c, town); gl.uniform1fv(u.u_w, [1.6, 1.5, 1.2, 1, .9].map(q => q * wide)); gl.uniform1fv(u.u_g, [1, 1, .8, .6, .42].map(q => q * g)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nw); }
    gl.bindVertexArray(null);
  }
  where(lon, lat, v) { // a place on screen, or null when it is round the back
    const r = this.size(v), l = (lon - v.lon) * RAD, a = lat * RAD, o = v.lat * RAD, b = v.b * RAD, p = v.p * RAD, D = v.H * 1.5, e = [Math.cos(a) * Math.sin(l), Math.cos(o) * Math.sin(a) - Math.sin(o) * Math.cos(a) * Math.cos(l), Math.sin(o) * Math.sin(a) + Math.cos(o) * Math.cos(a) * Math.cos(l)], x = e[0] * Math.cos(b) - e[1] * Math.sin(b), y = e[0] * Math.sin(b) + e[1] * Math.cos(b), P = [x * r, y * r, (e[2] - 1) * r], d = D + P[1] * Math.sin(p) - P[2] * Math.cos(p);
    return -y * D * Math.sin(p) + e[2] * (D * Math.cos(p) + r) < r ? null : [v.cx + D * P[0] / d, v.cy - D * (P[1] * Math.cos(p) + P[2] * Math.sin(p)) / d];
  }
  free() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

/* ---------- moving the map's camera ---------- */
const X = lng => (lng + 180) / 360, Y = lat => .5 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / (2 * Math.PI), LAT = y => Math.atan(Math.exp((.5 - y) * 2 * Math.PI)) * 2 / RAD - 90;
function path(a, b, size) { // pull out, travel and come in again along the smoothest route (van Wijk and Nuij)
  const R = 1.2, w0 = size / 2 ** a.z, w1 = size / 2 ** b.z, u1 = Math.hypot(b.x - a.x, b.y - a.y) * 512; if (u1 < w0 * .02) return k => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
  const r = (w, s) => { const q = (w1 * w1 - w0 * w0 + s * R ** 4 * u1 * u1) / (2 * w * R * R * u1); return Math.log(Math.sqrt(q * q + 1) - q); }, r0 = r(w0, 1), L = (r(w1, -1) - r0) / R;
  return k => { const s = k * L, t = k >= 1 ? 1 : w0 * (Math.cosh(r0) * Math.tanh(r0 + R * s) - Math.sinh(r0)) / (R * R * u1); return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: a.z + Math.log2(Math.cosh(r0 + R * s) / Math.cosh(r0)) }; };
}

/* ---------- the director ---------- */
window.Show = app => {
  const { $, h, S } = app, root = document.documentElement, has = c => root.classList.contains(c), set = (c, v) => root.classList.toggle(c, v), STOP = Symbol('stop'); let run = 0, name = '', earth = null, world = null, flowing = false, hidden = 0, full = false;
  const frame = () => new Promise(r => requestAnimationFrame(r)), check = me => { if (me !== run) throw STOP; };
  async function play(ms, me, f) { const t0 = performance.now(); for (;;) { const k = clamp((performance.now() - t0) / ms, 0, 1); f(k); if (k === 1) return; await frame(); check(me); } }
  const cap = (...kids) => { const c = $('cap'), on = kids.length > 0 && !(has('clean') && !S.film.words); set('said', on && !earth); if (!on) { c.classList.remove('on'); return; } c.className = 'on'; c.replaceChildren(...kids); };
  const size = () => { const s = $('stage'); return { W: s.clientWidth, H: s.clientHeight, k: app.ratio() }; }, beside = () => { const { W, H } = size(); return W >= 700 && W >= H * 1.1; }, room = () => { const { W, H } = size(); return beside() ? { top: Math.round(H * .07), bottom: 0, left: Math.round(W * .27), right: 0 } : { top: Math.round(H * .3), bottom: Math.round(H * .08), left: 0, right: 0 }; }; // words sit on the left of a wide screen and in the upper part of a tall one
  const cam = v => { if (flowing) app.flow(performance.now() / 1000 * 1.1 % 1); app.map().jumpTo({ center: [v.x * 360 - 180, LAT(v.y)], zoom: v.z, pitch: v.p, bearing: v.b, padding: v.q }); }, now = () => { const m = app.map(), c = m.getCenter(); return { x: X(c.lng), y: Y(c.lat), z: m.getZoom(), p: m.getPitch(), b: m.getBearing(), q: m.getPadding() }; }, from = o => ({ x: X(o.center[0]), y: Y(o.center[1]), z: o.zoom, p: o.pitch, b: o.bearing, q: o.padding });
  const wide = () => from(beside() ? app.view(app.around(), 12.3, { q: room(), pitch: 58, bearing: -18 }) : app.view(app.around(4.4), 12.5, { q: room(), pitch: 50, bearing: -18 })); // a tall screen goes closer, so the lit streets fill it
  async function fly(me, to, ms, spin = 0, f) { const a = now(), { W, H } = size(), p = path(a, to, Math.max(W, H)), db = wrap(to.b - a.b); await play(ms, me, k => { const e = glide(k), q = {}; for (const s in to.q) q[s] = mix(a.q[s] || 0, to.q[s], e); cam({ ...p(e), p: mix(a.p, to.p, e), b: a.b + db * e + spin * ms / 1000 * k, q }); if (f) f(k); }); }
  async function orbit(me, ms, spin, f) { const a = now(); await play(ms, me, k => { cam({ ...a, b: a.b + spin * ms / 1000 * k }); if (f) f(k); }); }

  /* from the whole Earth down to the office */
  async function drop(me, film) {
    const first = has('intro'), canvas = $('earth'), here = h('div', { class: 'lab office', style: 'z-index:3' }, 'Hyderabad'), ping = h('i', { class: 'ping' }); canvas.hidden = false; canvas.style.opacity = 1; app.wave(0); cap();
    try {
      world ||= await app.json('world.json'); check(me); if (earth) earth.free(); const fresh = canvas.cloneNode(); canvas.replaceWith(fresh); earth = new Earth(fresh, world, app.base(), app.theme()); $('stage').append(ping, here); if (film) cap(h('b', null, 'New job in Hyderabad?')); else cap(h('b', null, 'Hyderabad room map'), h('span', null, 'PGs, hostels and flats near your office'));
      const q = room(), { W, H, k } = size(), D = H * 1.5, R = Math.min(W * .43, H * .34), r = (R * R + R * Math.hypot(R, D)) / D, z0 = Math.log2(r * 2 * Math.PI * Math.cos(20 * RAD) / 512), at = { W, H, k, cx: (W + q.left - q.right) / 2, cy: (H + q.top - q.bottom) / 2 }; let lon = 12, lat = 20, ready = false, failed = false, last = performance.now(); const t0 = last;
      app.ready().then(() => { ready = true; }, () => { failed = true; }); const turn = part => { const t = performance.now(); lon += Math.min(.1, (t - last) / 1000) * part * mix(13, 1.2, smooth(30, 72, lon)); last = t; };
      const mark = v => { const p = v.z < 8 && earth.where(...HYD, v), a = p ? smooth(z0 + .1, z0 + 1.2, v.z) * (1 - smooth(6.4, 7.6, v.z)) : 0; here.style.opacity = ping.style.opacity = a; if (p) ping.style.transform = `translate(${p[0]}px,${p[1]}px)`; if (p) here.style.transform = `translate(${Math.round(p[0] - here.offsetWidth / 2)}px,${Math.round(p[1] - here.offsetHeight - 12)}px)`; };
      while (!ready || performance.now() - t0 < (film ? 1500 : 1000)) { if (failed) throw STOP; turn(1); const v = { ...at, lon, lat, z: z0, p: 0, b: 0 }; earth.draw(v); mark(v); await frame(); check(me); }
      if (!earth.nw) earth.roads(app.base()); app.loose(true); const e = wide(), goal = [e.x * 360 - 180, LAT(e.y)], fade = [Math.max(9.3, e.z - 1.7), Math.max(9.9, e.z - .8)]; let said = false;
      await play(film ? 6600 : 5600, me, k => {
        turn(1 - smooth(0, .3, k)); const g = 1 - (1 - k ** 1.9) ** 2.6, z = mix(z0, e.z, g), f = 2 ** (-1.2 * (z - z0)) * (1 - smooth(.5, .9, k)), v = { ...at, lon: goal[0] + wrap(lon - goal[0]) * f, lat: goal[1] + (lat - goal[1]) * f, z, p: e.p * smooth(8.4, e.z, z), b: e.b + 52 * (1 - smooth(.2, 1, k)) }, a = 1 - smooth(...fade, z);
        if (a > 0) { fresh.style.opacity = a; earth.draw(v); mark(v); } else fresh.hidden = true; if (z > fade[0] - .5) cam({ x: X(v.lon), y: Y(v.lat), z, p: v.p, b: v.b, q }); if (!said && z > 5) { said = true; cap(); }
      });
      app.beacon();
    } finally { here.remove(); ping.remove(); $('earth').hidden = true; if (earth) earth.free(); earth = null; const c = $('earth').cloneNode(); $('earth').replaceWith(c); }
    if (first) set('intro', false);
  }

  /* streets, rooms and towers light up minute by minute */
  async function reach(me, film) {
    if (!app.lit()) { app.wave(0); cap(h('span', null, 'Working out the travel time of every street')); while (!app.lit()) { if (app.dead()) { app.wave(null); cap(); return; } await orbit(me, 400, 3); } }
    const pg = S.kind === 'pg', limit = S.limit, num = h('i', null, '0'), many = h('span', null, ''), a = now(); cap(h('small', null, 'From ' + S.office.n), num, h('span', null, `min ${app.by()}`), many); app.wave(0); let seen = -1;
    const step = m => { app.wave(m); const t = String(Math.floor(m + .001)); if (t !== num.textContent) num.textContent = t; const n = app.within(m); if (n !== seen) { seen = n; many.textContent = pg ? `${n.toLocaleString('en-IN')} PGs and hostels` : `${n} areas`; } };
    await play(film ? 6200 : 4400, me, k => { step(limit * (1 - (1 - k) ** 1.5)); cam({ ...a, b: a.b + 16 * smooth(0, 1.4, k) * 1.4, z: a.z - .12 * smooth(0, 1, k) }); }); step(limit); app.wave(null); flowing = true; await orbit(me, film ? 1500 : 900, 3.4);
  }

  /* the five best areas, counted down */
  async function tour(me, film) {
    const top = app.top(5); if (!top.length) { app.say('Nothing is within reach yet. Try a longer trip.'); return; } flowing = true; app.names(false, !film || S.film.names); if (beside()) app.far(false); app.warm(top.map(t => t.at)); const z = beside() ? 14.65 : 14.05, p = beside() ? 57 : 62;
    if (now().z > 13) await fly(me, wide(), 1500); cap(h('small', null, `${pgWord()} near ${S.office.n}`), h('b', null, `Top ${top.length} areas`)); await orbit(me, 1300, 4); let last = -1;
    for (let i = top.length - 1; i >= 0; i--) { const t = top[i]; let said = false; cap(); await fly(me, { x: X(C.lng(t.at[0])), y: Y(C.lat(t.at[1])), z, p, b: now().b, q: room() }, i === top.length - 1 ? 2200 : 1900, 5, k => { if (k < .3) { if (last >= 0) app.spot(last, 1 - k / .3); } else app.spot(t.i, smooth(.6, 1, k)); if (k > .68 && !said) { said = true; cap(h('em', null, String(i + 1)), h('b', null, t.name), h('ul', null, t.facts.map(f => h('li', null, f)))); } }); last = t.i; await orbit(me, film ? 1700 : 2200, 5); }
    cap(); const back = wide(); await fly(me, { ...back, b: now().b }, 2300, 4, k => app.spot(last, 1 - smooth(0, .4, k))); app.spot(-1, 0);
  }
  const pgWord = () => S.kind === 'pg' ? 'PGs and hostels' : 'Flats';

  function end() { if (!name) return; run++; name = ''; flowing = false; cap(); if (earth) { earth.free(); earth = null; } $('earth').hidden = true; const seen = has('intro') || !app.seen(); for (const c of ['show', 'intro', 'clean', 'reel', 'peek', 'said']) set(c, false); if (full) { full = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } app.spot(-1, 0); app.names(true); if (beside()) app.far(true); app.flow(-1); app.wave(null); app.shape(); app.loose(false); app.home(seen); }
  async function start(what, f, label = 'Stop') {
    if (name) { run++; await frame(); } const me = ++run; name = what; set('show', true); $('stop').textContent = label; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); flowing = false;
    try { await f(me); if (me === run) end(); } catch (e) { if (e !== STOP) console.warn('show', e); if (me === run) end(); }
  }
  const outro = async (me, film) => { const at = location.hostname, own = /\./.test(at) && !/claude|localhost|^[\d.]+$/.test(at); cap(h('b', null, 'Where would you live?'), ...(own ? [h('span', null, at)] : [])); await orbit(me, film ? 25000 : 1400, 2.4); };
  const shows = {
    drop: () => start('drop', async me => { await drop(me); await reach(me); }), wave: () => start('wave', async me => { const w = wide(); if (Math.abs(now().z - w.z) > .05 || now().q.top !== w.q.top) await fly(me, w, 1300); await reach(me); }), tour: () => start('tour', async me => { app.loose(true); await tour(me); }),
    first: () => start('drop', async me => { await drop(me); await reach(me); }, 'Skip'),
    film: () => start('film', async me => {
      const o = S.film; try { if (root.requestFullscreen && !document.fullscreenElement) { await root.requestFullscreen({ navigationUI: 'hide' }); full = true; await new Promise(r => setTimeout(r, 400)); } } catch { /* some frames do not allow it */ } check(me); app.loose(true); set('clean', true); set('reel', o.tall && !app.phone()); app.shape(); if (!o.drop) { cam(wide()); if (o.wave) app.wave(0); }
      for (const n of [3, 2, 1]) { const c = $('cap'); c.replaceChildren(h('i', null, String(n))); c.className = 'on mid'; await play(800, me, () => {}); } $('cap').classList.remove('on'); await play(450, me, () => {}); if (o.drop) await drop(me, true); if (o.wave) await reach(me, true); if (o.tour) await tour(me, true); await outro(me, true);
    }), stop: end, get on() { return name; }
  };

  /* the recording card */
  const d = $('studio'), parts = ['drop', 'wave', 'tour', 'tall', 'words', 'names']; shows.studio = () => { if (name) end(); $('f-tall-wrap').hidden = $('f-keys').hidden = app.phone(); for (const k of parts) $('f-' + k).checked = S.film[k]; long(); d.returnValue = ''; d.showModal(); };
  const long = () => { const n = 3 + ($('f-drop').checked ? 9 : 0) + ($('f-wave').checked ? 8 : 0) + ($('f-tour').checked ? 22 : 0); $('f-time').textContent = `About ${n} seconds after a 3 second countdown.`; }; d.addEventListener('change', long); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && full) { full = false; end(); } }); addEventListener('resize', () => { if (name) app.shape(); });
  d.addEventListener('close', () => { if (d.returnValue !== 'go') return; for (const k of parts) S.film[k] = $('f-' + k).checked; app.keep(); shows.film(); }); d.addEventListener('click', e => { if (e.target === d) d.close(''); });
  $('stop').addEventListener('click', end); const peek = () => { if (!has('clean')) return; set('peek', true); clearTimeout(hidden); hidden = setTimeout(() => set('peek', false), 1700); }; addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) peek(); }); addEventListener('pointerdown', peek);
  return shows;
};
})();
