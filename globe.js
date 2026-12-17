/* A globe drawn on canvas. Between 350 and 0 million years ago it moves the continents with real plate
   rotations (Merdith et al. 2021, via GPlates); for recorded history it uses today's coastlines. */
(function () {
  "use strict";
  const RAD = Math.PI / 180, IBERIA = 304, HOME = [-4.2, 40.1];

  const pairs = flat => { const r = []; for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]); r.push(r[0]); return r; };
  // d3 treats the larger side of a wrongly wound ring as its inside, so turn those round.
  const wind = ring => d3.geoArea({type: "Polygon", coordinates: [ring]}) > 2 * Math.PI ? ring.slice().reverse() : ring;
  const multi = list => ({type: "MultiPolygon", coordinates: list.map(p => [wind(pairs(p))])});

  const base = {land: multi(BASEMAP.land), pt: multi(BASEMAP.pt), es: multi(BASEMAP.es),
    rivers: {type: "MultiLineString", coordinates: BASEMAP.rivers.map(f => { const r = pairs(f); r.pop(); return r; })}};

  const vec = ([x, y]) => [Math.cos(y * RAD) * Math.cos(x * RAD), Math.cos(y * RAD) * Math.sin(x * RAD), Math.sin(y * RAD)];
  const plates = PLATES.polys.map(([pid, flat]) => ({pid, v: wind(pairs(flat)).map(vec)}));

  // Keep neighbouring quaternions in the same hemisphere so blending takes the short way round.
  for (const k in PLATES.rot) { const a = PLATES.rot[k]; for (let i = 1; i < a.length; i++) {
    if (a[i].reduce((s, c, j) => s + c * a[i - 1][j], 0) < 0) a[i] = a[i].map(c => -c); } }

  function matrix(pid, ma) {
    const a = PLATES.rot[pid], t = Math.max(0, Math.min(ma / PLATES.step, a.length - 1.001)), i = Math.floor(t), f = t - i;
    let q = a[i].map((c, j) => c * (1 - f) + a[i + 1][j] * f);
    const n = Math.hypot(...q); q = q.map(c => c / n);
    const [w, x, y, z] = q;
    return [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), 2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), 2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)];
  }
  const turn = (m, v) => {
    const x = m[0]*v[0]+m[1]*v[1]+m[2]*v[2], y = m[3]*v[0]+m[4]*v[1]+m[5]*v[2], z = m[6]*v[0]+m[7]*v[1]+m[8]*v[2];
    return [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];
  };
  const past = (pt, ma) => ma > 0 ? turn(matrix(IBERIA, ma), vec(pt)) : pt;

  const lerp = (a, b, t) => a + (b - a) * t;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  class Globe {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext("2d");
      this.s = {ma: 0, lng: HOME[0], lat: HOME[1], zoom: 1, dim: 0};
      this.view = {};
      this.proj = d3.geoOrthographic().precision(0.6);
      this.path = d3.geoPath(this.proj, this.g);
      new ResizeObserver(() => this.size()).observe(canvas);
      this.size(); this.drag();
    }
    size() {
      const r = this.c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
      if (!r.width) return;
      this.w = r.width; this.h = r.height; this.c.width = r.width * k; this.c.height = r.height * k;
      this.g.setTransform(k, 0, 0, k, 0, 0); this.draw();
    }
    drag() {
      let p = null;
      this.c.addEventListener("pointerdown", e => { p = [e.clientX, e.clientY]; this.c.setPointerCapture(e.pointerId); cancelAnimationFrame(this.raf); });
      this.c.addEventListener("pointermove", e => {
        if (!p) return;
        const k = 75 / (Math.min(this.w, this.h) / 2 * this.s.zoom);
        this.s.lng -= (e.clientX - p[0]) * k; this.s.lat = Math.max(-85, Math.min(85, this.s.lat + (e.clientY - p[1]) * k));
        p = [e.clientX, e.clientY]; this.free = true; this.draw();
      });
      const up = () => { p = null; };
      this.c.addEventListener("pointerup", up); this.c.addEventListener("pointercancel", up);
    }
    /* Where the camera should sit to show an event. */
    static frame(ev) {
      if (ev.ma) { const p = past(HOME, ev.ma); return {ma: ev.ma, lng: p[0], lat: p[1], zoom: ev.ma < 10 ? 2.4 : 1}; }
      if (ev.line) return {ma: 0, lng: -32, lat: 10, zoom: 1};
      if (ev.route) {
        const c = d3.geoCentroid({type: "MultiPoint", coordinates: ev.route});
        const far = Math.max(...ev.route.map(p => d3.geoDistance(c, p)));
        return {ma: 0, lng: c[0], lat: c[1], zoom: far > 1.2 ? 1 : Math.min(3.2, 0.82 / Math.sin(far))};
      }
      return {ma: 0, lng: HOME[0] + 0.4, lat: HOME[1] - 0.1, zoom: 7.2};
    }
    show(ev, instant) {
      this.view = {ev}; this.free = false;
      const to = Globe.frame(ev), from = {...this.s};
      to.lng = from.lng + ((to.lng - from.lng + 540) % 360 + 360) % 360 - 180;
      cancelAnimationFrame(this.raf);
      if (instant || calm.matches) { Object.assign(this.s, to); this.reach = 1; this.draw(); return; }
      const t0 = performance.now(), ms = 1100;
      const step = now => {
        const u = Math.min(1, (now - t0) / ms), e = u < .5 ? 4*u*u*u : 1 - Math.pow(-2*u + 2, 3) / 2;
        this.s.ma = lerp(from.ma, to.ma, e); this.s.lng = lerp(from.lng, to.lng, e); this.s.lat = lerp(from.lat, to.lat, e);
        this.s.zoom = Math.exp(lerp(Math.log(from.zoom), Math.log(to.zoom), e));
        this.reach = ev.route ? Math.max(0, Math.min(1, (now - t0 - ms * .7) / 1600)) : 1;
        this.draw();
        if (now - t0 < ms + (ev.route ? 1300 : 0)) this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    }
    /* Follow Iberia at a given age; used by the opening globe. */
    at(ma) {
      this.s.ma = ma;
      if (!this.free) { const p = past(HOME, ma); this.s.lng = p[0]; this.s.lat = p[1] * .8; }
      this.draw();
    }
    draw() {
      const {g, w, h, s, path, proj} = this; if (!w) return;
      const R = Math.min(w, h) / 2 - 3;
      proj.translate([w / 2, h / 2]).scale(R * s.zoom).rotate([-s.lng, -s.lat]).clipAngle(90).clipExtent([[-4, -4], [w + 4, h + 4]]);
      g.clearRect(0, 0, w, h);
      g.save(); g.beginPath(); g.arc(w / 2, h / 2, R, 0, 7); g.clip();
      g.fillStyle = "#1f3f9a"; g.fillRect(0, 0, w, h);
      g.beginPath(); path(d3.geoGraticule().step(s.zoom > 4 ? [5, 5] : [20, 20])()); g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1; g.stroke();
      g.lineJoin = "round";
      if (s.ma > 0.4) {
        const m = {}, shapes = {rest: [], home: []};
        for (const p of plates) {
          const k = m[p.pid] || (m[p.pid] = matrix(p.pid, s.ma));
          (p.pid === IBERIA ? shapes.home : shapes.rest).push([p.v.map(v => turn(k, v))]);
        }
        this.fill({type: "MultiPolygon", coordinates: shapes.rest}, "#e9eff7", "#e9eff7", .8);
        this.fill({type: "MultiPolygon", coordinates: shapes.home}, "#f4c430", "#0d1a42", 1);
      } else {
        this.fill(base.land, "#e9eff7", "#e9eff7", .5);
        this.fill(base.es, "#f4c430", null); this.fill(base.pt, "#f4c430", null);
        if (s.zoom > 3) {
          g.beginPath(); path(base.rivers); g.strokeStyle = "rgba(31,63,154,.55)"; g.lineWidth = 1.1; g.stroke();
          g.beginPath(); path(base.pt); g.setLineDash([4, 3]); g.strokeStyle = "#0d1a42"; g.lineWidth = 1.1; g.stroke(); g.setLineDash([]);
          this.word("PORTUGAL", [-7.95, 39.75], -Math.PI / 2); this.word("SPAIN", [-2.6, 39.5]);
        }
      }
      this.marks(); g.restore();
    }
    fill(geo, color, line, width) {
      const g = this.g; g.beginPath(); this.path(geo); g.fillStyle = color; g.fill();
      if (line) { g.strokeStyle = line; g.lineWidth = width; g.stroke(); }
    }
    word(t, at, turn = 0) { const p = this.proj(at), g = this.g; if (!p) return; g.font = "600 10px 'Instrument Sans',sans-serif"; g.textAlign = "center"; g.fillStyle = "rgba(13,26,66,.62)"; g.save(); g.translate(p[0], p[1]); g.rotate(turn); g.fillText(t, 0, 3); g.restore(); }
    marks() {
      const ev = this.view.ev, {g, s, proj, path} = this; if (!ev) return;
      if (ev.line) {
        const l = {type: "LineString", coordinates: d3.range(-88, 89, 4).map(y => [ev.line, y])};
        g.beginPath(); path(l); g.strokeStyle = "#ff6b4a"; g.lineWidth = 2.5; g.stroke();
      }
      if (ev.route) {
        const r = ev.route, seg = r.slice(1).map((p, i) => d3.geoDistance(r[i], p)), want = d3.sum(seg) * (this.reach ?? 1);
        let run = 0; const pts = [r[0]];
        for (let i = 0; i < seg.length; i++) {
          if (run + seg[i] <= want + 1e-9) { pts.push(r[i + 1]); run += seg[i]; }
          else { pts.push(d3.geoInterpolate(r[i], r[i + 1])((want - run) / seg[i])); break; }
        }
        const line = {type: "LineString", coordinates: pts};
        g.beginPath(); path(line); g.strokeStyle = "#0d1a42"; g.lineWidth = 5; g.lineCap = "round"; g.stroke();
        g.beginPath(); path(line); g.strokeStyle = "#ff8a5c"; g.lineWidth = 2.5; g.stroke();
        this.dot(r[0], 3.5); this.dot(pts[pts.length - 1], 5); return;
      }
      this.dot(s.ma > 0.4 ? past([ev.lng, ev.lat], s.ma) : [ev.lng, ev.lat], 5.5);
    }
    dot(at, r) {
      const g = this.g, p = this.proj(at);
      if (!p || d3.geoDistance(at, [this.s.lng, this.s.lat]) > 1.57) return;
      g.beginPath(); g.arc(p[0], p[1], r + 2.5, 0, 7); g.fillStyle = "#0d1a42"; g.fill();
      g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fillStyle = "#ff8a5c"; g.fill();
    }
  }
  Globe.past = past;
  window.Globe = Globe;
})();
