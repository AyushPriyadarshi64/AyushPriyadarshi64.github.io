// ---------- Theme / palette / background effect ----------
const DEFAULT_PALETTE = "plum"; // chosen by owner 2026-12-09
const DAY_EFFECTS = {
  flow: "Flow field", contours: "Topographic", blobs: "Watercolor",
  ripples: "Ripples", symbols: "Logic symbols", dots: "Dot grid",
};
const NIGHT_EFFECTS = {
  tree: "Spanning tree", stars: "Constellations", aurora: "Aurora",
  symbols: "Logic symbols", life: "Game of Life", dots: "Dot grid",
};
// Final choice by owner (2026-12-09): day = topographic contours, night = spanning tree.
const pick = { light: "contours", dark: "tree" };
const effectFor = (theme) => pick[theme === "dark" ? "dark" : "light"];

(function () {
  const root = document.documentElement;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = localStorage.getItem("theme") || (prefersDark ? "dark" : "light");
  root.dataset.palette = DEFAULT_PALETTE;
})();

document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const bg = new Background(document.getElementById("bg"));
  bg.set(effectFor(root.dataset.theme));
  const setTheme = (t) => { root.dataset.theme = t; localStorage.setItem("theme", t); bg.set(effectFor(t)); refresh(); };
  document.getElementById("theme-toggle").addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark"));

  // Phone menu
  const bar = document.querySelector(".topbar"), menuBtn = document.getElementById("menu-toggle");
  const setMenu = (open) => {
    bar.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", open);
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };
  menuBtn.addEventListener("click", () => setMenu(!bar.classList.contains("open")));
  document.querySelectorAll(".topbar nav a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
  addEventListener("click", (e) => { if (!e.target.closest(".topbar")) setMenu(false); });

  // Reveal sections on scroll
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: 0.05 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // Active nav link
  const links = [...document.querySelectorAll(".topbar nav a")];
  const secs = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  addEventListener("scroll", () => {
    let cur = secs[0];
    for (const s of secs) if (s.getBoundingClientRect().top < innerHeight * 0.35) cur = s;
    links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + cur.id));
  }, { passive: true });

  document.getElementById("year").textContent = new Date().getFullYear();

  // Draft-only effect picker
  const dayBox = document.getElementById("fx-day"), nightBox = document.getElementById("fx-night");
  function refresh() {
    if (!dayBox) return;
    dayBox.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.e === pick.light));
    nightBox.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.e === pick.dark));
  }
  const fill = (box, effects, theme) => {
    for (const [key, label] of Object.entries(effects)) {
      const b = document.createElement("button");
      b.dataset.e = key; b.textContent = label;
      b.onclick = () => { pick[theme] = key; localStorage.setItem("fx-" + theme, key); setTheme(theme); };
      box.appendChild(b);
    }
  };
  if (dayBox && nightBox) { fill(dayBox, DAY_EFFECTS, "light"); fill(nightBox, NIGHT_EFFECTS, "dark"); refresh(); }
});

// ---------- Background effects ----------
class Background {
  constructor(cv) {
    this.cv = cv; this.ctx = cv.getContext("2d"); this.mode = "none";
    this.mouse = { x: -1e4, y: -1e4 };
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    addEventListener("resize", () => this.set(this.mode));
    addEventListener("mousemove", (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    addEventListener("mouseleave", () => { this.mouse.x = this.mouse.y = -1e4; });
    addEventListener("click", (e) => { if (!e.target.closest("a,button,.entry,.picker")) this.onClick?.(e); });
    this.loop = this.loop.bind(this); this.last = 0;
    requestAnimationFrame(this.loop);
  }
  rgb() { return getComputedStyle(document.documentElement).getPropertyValue("--cell").trim(); }
  size() {
    const d = devicePixelRatio || 1;
    this.w = innerWidth; this.h = innerHeight;
    this.cv.width = this.w * d; this.cv.height = this.h * d;
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  set(mode) {
    this.mode = mode; this.size(); this.onClick = null;
    const hint = document.getElementById("fx-hint");
    if (hint) hint.textContent = "";
    this.ctx.clearRect(0, 0, this.w, this.h);
    if (mode === "life") this.initLife(hint);
    if (mode === "tree") this.initTree(hint);
    if (mode === "dots") this.initDots();
    if (mode === "flow") this.initFlow(hint);
    if (["stars", "aurora", "symbols", "blobs", "contours", "ripples"].includes(mode)) this["init" + mode[0].toUpperCase() + mode.slice(1)](hint);
  }
  loop(t) {
    requestAnimationFrame(this.loop);
    if (document.hidden || this.mode === "none") return;
    if (this.reduced && this.drawnOnce) return;
    const every = { life: 450, contours: 70 }[this.mode] || 0;
    if (t - this.last < every) return;
    this.last = t; this.drawnOnce = true;
    this[this.mode + "Frame"]?.();
  }

  // Conway's Game of Life
  initLife(hint) {
    const S = 14; this.S = S;
    this.W = Math.ceil(this.w / S); this.H = Math.ceil(this.h / S);
    this.grid = new Uint8Array(this.W * this.H); this.next = new Uint8Array(this.W * this.H);
    for (let i = 0; i < this.grid.length; i++) this.grid[i] = Math.random() < 0.16 ? 1 : 0;
    if (hint) hint.textContent = "Click the background to drop a glider.";
    this.onClick = (e) => {
      const x = Math.floor(e.clientX / S), y = Math.floor(e.clientY / S);
      [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]].forEach(([dx, dy]) => this.grid[((y + dy) % this.H) * this.W + ((x + dx) % this.W)] = 1);
    };
  }
  lifeFrame() {
    const { W, H, S } = this; let g = this.grid, n2 = this.next, alive = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        if (dx || dy) n += g[((y + dy + H) % H) * W + ((x + dx + W) % W)];
      const c = g[y * W + x], v = (c && (n === 2 || n === 3)) || (!c && n === 3) ? 1 : 0;
      n2[y * W + x] = v; alive += v;
    }
    this.grid = n2; this.next = g;
    if (alive < W * H * 0.02) for (let i = 0; i < this.grid.length; i++) if (Math.random() < 0.05) this.grid[i] = 1;
    const ctx = this.ctx; ctx.clearRect(0, 0, this.w, this.h);
    ctx.fillStyle = `rgba(${this.rgb()},0.10)`;
    for (let i = 0; i < this.grid.length; i++)
      if (this.grid[i]) ctx.fillRect((i % W) * S + 2, Math.floor(i / W) * S + 2, S - 4, S - 4);
  }

  // Drifting points joined by their Euclidean minimum spanning tree (Prim, O(n^2))
  initTree(hint) {
    const n = Math.round(Math.min(90, (this.w * this.h) / 16000));
    this.pts = Array.from({ length: n }, () => ({
      x: Math.random() * this.w, y: Math.random() * this.h,
      vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
    }));
    if (hint) hint.textContent = "Background: a live minimum spanning tree. Click to add a vertex.";
    this.onClick = (e) => this.pts.push({ x: e.clientX, y: e.clientY, vx: 0, vy: 0 });
  }
  treeFrame() {
    const P = this.pts, n = P.length, { w, h, mouse } = this;
    // the cursor is a vertex too
    for (const p of P) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
    }
    const V = mouse.x > -1e3 ? [...P, { x: mouse.x, y: mouse.y, cursor: true }] : P;
    const m = V.length, inT = new Uint8Array(m), d = new Float64Array(m).fill(Infinity), par = new Int32Array(m).fill(-1);
    d[0] = 0;
    const edges = [];
    for (let k = 0; k < m; k++) {
      let u = -1;
      for (let i = 0; i < m; i++) if (!inT[i] && (u < 0 || d[i] < d[u])) u = i;
      inT[u] = 1; if (par[u] >= 0) edges.push([par[u], u]);
      for (let v = 0; v < m; v++) if (!inT[v]) {
        const dd = (V[u].x - V[v].x) ** 2 + (V[u].y - V[v].y) ** 2;
        if (dd < d[v]) { d[v] = dd; par[v] = u; }
      }
    }
    const ctx = this.ctx, rgb = this.rgb();
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (const [a, b] of edges) {
      const near = V[a].cursor || V[b].cursor;
      ctx.strokeStyle = `rgba(${rgb},${near ? 0.35 : 0.16})`;
      ctx.beginPath(); ctx.moveTo(V[a].x, V[a].y); ctx.lineTo(V[b].x, V[b].y); ctx.stroke();
    }
    ctx.fillStyle = `rgba(${rgb},0.28)`;
    for (const p of P) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, 7); ctx.fill(); }
  }

  // Dot grid that swells and brightens near the cursor
  initDots() { this.gap = 26; }
  dotsFrame() {
    const { w, h, gap, mouse } = this, ctx = this.ctx, rgb = this.rgb();
    ctx.clearRect(0, 0, w, h);
    for (let y = gap / 2; y < h; y += gap) for (let x = gap / 2; x < w; x += gap) {
      const dist = Math.hypot(x - mouse.x, y - mouse.y), k = Math.max(0, 1 - dist / 160);
      ctx.fillStyle = `rgba(${rgb},${0.12 + 0.45 * k})`;
      ctx.beginPath(); ctx.arc(x, y, 1.1 + 2.2 * k, 0, 7); ctx.fill();
    }
  }

  // Flow field: fine ink trails drifting along smooth currents (day mode)
  initFlow(hint) {
    const n = Math.round(Math.min(700, (this.w * this.h) / 2200));
    this.t0 = Math.random() * 1000;
    const spawn = () => ({ x: Math.random() * this.w, y: Math.random() * this.h, age: Math.random() * 300, life: 200 + Math.random() * 300 });
    this.spawn = spawn;
    this.parts = Array.from({ length: n }, spawn);
    this.ctx.clearRect(0, 0, this.w, this.h);
    if (hint) hint.textContent = "Background: a flow field. Move the cursor to stir it.";
  }
  angle(x, y, t) {
    // smooth pseudo-noise from layered sines
    const s = 0.0022;
    return (Math.sin(x * s + t * 0.15) + Math.sin(y * s * 1.3 - t * 0.1) + Math.sin((x + y) * s * 0.7 + t * 0.07)) * 1.1;
  }
  flowFrame() {
    const ctx = this.ctx, { w, h, mouse } = this, rgb = this.rgb();
    this.t0 += 0.016;
    // fade old strokes toward transparent so trails dissolve like ink
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.035)";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = `rgba(${rgb},0.22)`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (const p of this.parts) {
      let a = this.angle(p.x, p.y, this.t0);
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < 140 * 140) a += Math.atan2(dy, dx) + Math.PI / 2 * (1 - Math.sqrt(d2) / 140); // swirl around cursor
      const nx = p.x + Math.cos(a) * 1.1, ny = p.y + Math.sin(a) * 1.1;
      ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny);
      p.x = nx; p.y = ny; p.age++;
      if (p.age > p.life || p.x < -5 || p.x > w + 5 || p.y < -5 || p.y > h + 5) Object.assign(p, this.spawn(), { age: 0 });
    }
    ctx.stroke();
  }

  // Twinkling stars; nearby stars (and the cursor) are joined into constellations
  initStars(hint) {
    const n = Math.round(Math.min(160, (this.w * this.h) / 7000));
    this.stars = Array.from({ length: n }, () => ({
      x: Math.random() * this.w, y: Math.random() * this.h, r: 0.6 + Math.random() * 1.4,
      ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 1.5, vx: (Math.random() - 0.5) * 0.06, vy: (Math.random() - 0.5) * 0.06,
    }));
    if (hint) hint.textContent = "Background: constellations. Move the cursor to connect stars.";
  }
  starsFrame() {
    const ctx = this.ctx, { w, h, mouse } = this, rgb = this.rgb(), t = performance.now() / 1000, S = this.stars;
    ctx.clearRect(0, 0, w, h);
    for (const s of S) { s.x = (s.x + s.vx + w) % w; s.y = (s.y + s.vy + h) % h; }
    ctx.lineWidth = 0.8;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const d = Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y);
      if (d < 95) { ctx.strokeStyle = `rgba(${rgb},${0.14 * (1 - d / 95)})`; ctx.beginPath(); ctx.moveTo(S[i].x, S[i].y); ctx.lineTo(S[j].x, S[j].y); ctx.stroke(); }
    }
    for (const s of S) {
      const dm = Math.hypot(s.x - mouse.x, s.y - mouse.y);
      if (dm < 170) { ctx.strokeStyle = `rgba(${rgb},${0.35 * (1 - dm / 170)})`; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
      ctx.fillStyle = `rgba(${rgb},${0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph))})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    }
  }

  // Slow aurora curtains
  initAurora(hint) { if (hint) hint.textContent = "Background: aurora."; }
  auroraFrame() {
    const ctx = this.ctx, { w, h, mouse } = this, rgb = this.rgb(), t = performance.now() / 1000;
    ctx.clearRect(0, 0, w, h);
    const lift = mouse.y > -1e3 ? (mouse.y / h - 0.5) * 40 : 0;
    for (let b = 0; b < 4; b++) {
      const base = h * (0.18 + 0.2 * b) + lift;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 12) {
        const y = base + Math.sin(x * 0.0035 + t * (0.25 + b * 0.07) + b) * 55 + Math.sin(x * 0.0011 - t * 0.18 + b * 2) * 45;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h); ctx.closePath();
      const g = ctx.createLinearGradient(0, base - 100, 0, base + 220);
      g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.35, `rgba(${rgb},${0.07 - b * 0.012})`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.fill();
    }
  }

  // Logic symbols drifting slowly (up by day, down by night); they shy away from the cursor
  initSymbols(hint) {
    const G = "∀∃¬∧∨→↔⊢⊨⊤⊥λ≡∈⊆□◇".split("");
    const n = Math.round(Math.min(70, (this.w * this.h) / 18000));
    const dir = document.documentElement.dataset.theme === "dark" ? 1 : -1;
    this.syms = Array.from({ length: n }, () => ({
      x: Math.random() * this.w, y: Math.random() * this.h, ch: G[(Math.random() * G.length) | 0],
      s: 13 + Math.random() * 16, v: (0.12 + Math.random() * 0.25) * dir, rot: (Math.random() - 0.5) * 0.6, a: 0.07 + Math.random() * 0.12,
    }));
    if (hint) hint.textContent = "Background: drifting logic symbols.";
  }
  symbolsFrame() {
    const ctx = this.ctx, { w, h, mouse } = this, rgb = this.rgb();
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const p of this.syms) {
      p.y += p.v;
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
      if (d < 110) { p.x += (dx / d) * 1.2; p.y += (dy / d) * 1.2; }
      if (p.y > h + 30) p.y = -30; if (p.y < -30) p.y = h + 30;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = `rgba(${rgb},${p.a})`; ctx.font = `${p.s}px "Source Serif 4", Georgia, serif`;
      ctx.fillText(p.ch, 0, 0); ctx.restore();
    }
  }

  // Soft watercolor blobs on Lissajous paths
  initBlobs(hint) {
    this.blobs = Array.from({ length: 6 }, (_, i) => ({ fx: 0.05 + Math.random() * 0.08, fy: 0.04 + Math.random() * 0.08, ph: i * 1.7, r: 0.22 + Math.random() * 0.18 }));
    if (hint) hint.textContent = "Background: watercolor.";
  }
  blobsFrame() {
    const ctx = this.ctx, { w, h, mouse } = this, rgb = this.rgb(), t = performance.now() / 1000;
    ctx.clearRect(0, 0, w, h);
    const m = Math.max(w, h);
    for (const b of this.blobs) {
      let x = w * (0.5 + 0.45 * Math.sin(t * b.fx + b.ph)), y = h * (0.5 + 0.45 * Math.cos(t * b.fy + b.ph * 1.3));
      if (mouse.x > -1e3) { x += (mouse.x - x) * 0.04; y += (mouse.y - y) * 0.04; }
      const g = ctx.createRadialGradient(x, y, 0, x, y, b.r * m);
      g.addColorStop(0, `rgba(${rgb},0.09)`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }

  // Topographic contour lines of a slowly shifting landscape (marching squares); the cursor is a hill
  initContours(hint) { this.cs = 16; if (hint) hint.textContent = "Background: a topographic map. The cursor raises a hill."; }
  height(x, y, t) {
    const { mouse } = this;
    let v = Math.sin(x * 0.004 + t * 0.12) + Math.cos(y * 0.005 - t * 0.09) + 0.8 * Math.sin((x - y) * 0.003 + t * 0.07) + 0.6 * Math.cos((x + y) * 0.006 - t * 0.05);
    if (mouse.x > -1e3) v += 1.6 * Math.exp(-((x - mouse.x) ** 2 + (y - mouse.y) ** 2) / (2 * 90 * 90));
    return v;
  }
  contoursFrame() {
    const ctx = this.ctx, { w, h, cs } = this, rgb = this.rgb(), t = performance.now() / 1000;
    const nx = Math.ceil(w / cs) + 1, ny = Math.ceil(h / cs) + 1, H = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = this.height(i * cs, j * cs, t);
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (let L = -2.4; L <= 3.2; L += 0.4) {
      ctx.strokeStyle = `rgba(${rgb},${Math.abs(L % 1.2) < 0.01 ? 0.2 : 0.11})`;
      ctx.beginPath();
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = H[j * nx + i], b = H[j * nx + i + 1], c = H[(j + 1) * nx + i + 1], d = H[(j + 1) * nx + i];
        const x = i * cs, y = j * cs, pts = [];
        const e = (p, q, x1, y1, x2, y2) => { if ((p < L) !== (q < L)) { const k = (L - p) / (q - p); pts.push([x1 + (x2 - x1) * k, y1 + (y2 - y1) * k]); } };
        e(a, b, x, y, x + cs, y); e(b, c, x + cs, y, x + cs, y + cs); e(d, c, x, y + cs, x + cs, y + cs); e(a, d, x, y, x, y + cs);
        if (pts.length >= 2) { ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); }
        if (pts.length === 4) { ctx.moveTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[3][0], pts[3][1]); }
      }
      ctx.stroke();
    }
  }

  // Ripples: gentle rain, plus rings that follow the cursor and clicks
  initRipples(hint) {
    this.rings = []; this.lastDrop = 0; this.lastM = { x: -1e4, y: -1e4 };
    if (hint) hint.textContent = "Background: ripples. Move or click to disturb the water.";
    this.onClick = (e) => { for (let k = 0; k < 3; k++) this.rings.push({ x: e.clientX, y: e.clientY, r: k * 14, a: 0.35 }); };
  }
  ripplesFrame() {
    const ctx = this.ctx, { w, h, mouse } = this, rgb = this.rgb(), now = performance.now();
    if (now - this.lastDrop > 650) { this.lastDrop = now; this.rings.push({ x: Math.random() * w, y: Math.random() * h, r: 0, a: 0.22 }); }
    if (mouse.x > -1e3 && Math.hypot(mouse.x - this.lastM.x, mouse.y - this.lastM.y) > 60) {
      this.lastM = { ...mouse }; this.rings.push({ x: mouse.x, y: mouse.y, r: 0, a: 0.2 });
    }
    ctx.clearRect(0, 0, w, h); ctx.lineWidth = 1;
    for (const r of this.rings) {
      r.r += 0.7; r.a *= 0.985;
      ctx.strokeStyle = `rgba(${rgb},${r.a})`;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke();
      if (r.r > 18) { ctx.strokeStyle = `rgba(${rgb},${r.a * 0.5})`; ctx.beginPath(); ctx.arc(r.x, r.y, r.r - 14, 0, 7); ctx.stroke(); }
    }
    this.rings = this.rings.filter((r) => r.a > 0.01);
  }
}
