/* The paper world: a pop-up book on a cutting mat. Owns the renderer and everything that moves. */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight,
  InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, OrthographicCamera, PCFShadowMap, Quaternion, RepeatWrapping,
  Scene, SRGBColorSpace, Vector3, WebGLRenderer, DynamicDrawUsage, Euler,
} from 'three';
import { busy, clock, ease, go, step as stepClock, tween } from './clock.js';
import { lin, Shape, tint } from './shape.js';
import { animal, BOOK, bookCover, bookLines, bookPages, building, die, INK, pencil, signOf, trees } from './town.js';

export const PLAYER = [0xe4532f, 0x2b7fd4, 0xf2b01e, 0x8e4ec6, 0x3f9b57, 0xe0689c];
const PLAYER_LIN = PLAYER.map(lin), FREE = lin(0xcfcdc3);
/* One meaning for colour: who. The districts are plain paper and told apart by place and name (their names are colour words,
   so painting them clashed with the players); a district takes a player's colour when that player owns all of it. */
const LAND = '#e6dfcd', STONE = '#f6f3ea';
const W = 19.1, D = 12.7;               // the open book
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const calm = still;

/* ---- the road: 40 stops along a rounded loop ---- */
const ROAD = (() => {
  const A = 7.75, B = 4.75, e = 2 / 2.8, N = 1440;
  const at = (t) => { const c = Math.cos(t), s = Math.sin(t); return [A * Math.sign(c) * Math.abs(c) ** e, B * Math.sign(s) * Math.abs(s) ** e]; };
  const raw = Array.from({ length: N + 1 }, (_, i) => at(Math.PI * 0.75 + (i / N) * Math.PI * 2));
  const len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const stops = [];
  for (let k = 0, i = 0; k < 40; k++) {
    while (len[i] < (k / 40) * len[N]) i++;
    const p = raw[i], q = raw[(i + 1) % N], o = raw[(i - 1 + N) % N], tx = q[0] - o[0], tz = q[1] - o[1], l = Math.hypot(tx, tz);
    let nx = -tz / l, nz = tx / l;
    if (nx * p[0] + nz * p[1] < 0) { nx = -nx; nz = -nz; }       // outward
    stops.push({ x: p[0], z: p[1], yaw: Math.atan2(tx, tz), nx, nz });
  }
  return { raw, stops };
})();
/* buildings stand on the far side of the road, so they never hide the players */
const lotOf = (i) => { const s = ROAD.stops[i], k = s.nz > 0.45 ? -1.12 : 1.08; return { x: s.x + s.nx * k, z: s.z + s.nz * k }; };
const isStation = (name) => name === 'Station' || name === 'Railroad';
/* groups come as lists of squares, or as the server's { members, bonus } */
const lists = (groups) => Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, Array.isArray(g) ? g : g.members]));

export class World {
  constructor(canvas, board, opts) {
    this.canvas = canvas;
    const r = this.r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.shadowMap.autoUpdate = false;
    this.maxDpr = Math.min(devicePixelRatio || 1, 2); this.dpr = this.maxDpr; this.minDpr = Math.max(0.9, this.maxDpr * 0.6);
    this.scene = new Scene();
    this.cam = new OrthographicCamera(-1, 1, 1, -1, 1, 120);
    this.sky = new HemisphereLight(0xffffff, 0xd9d2c0, 1.75);
    this.sun = new DirectionalLight(0xfff4e2, 2.15);
    this.sun.position.set(-9, 17, 9); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -13; sc.right = 13; sc.top = 10.5; sc.bottom = -10.5; sc.near = 4; sc.far = 40;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.radius = 2; this.sun.shadow.normalBias = 0.03; this.sun.shadow.intensity = 0.55;
    this.scene.add(this.sky, this.sun, this.sun.target);

    this.paper = new MeshLambertMaterial({ vertexColors: true });
    this.paper2 = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    this.view = { x: 0, z: 0, zoom: 1, az: 0.42 }; this.goal = { ...this.view };
    this.user = { az: 0, zoom: 1 };
    this.inset = { t: 0, r: 0, b: 0, l: 0 };
    this.pins = new Set();                // html labels that follow a point
    this.room = { t: 0, r: 0, b: 0, l: 0 };  // where the insets are heading
    this.scale = 40; this.who = []; this.desk = []; this.dice = []; this.lots = {}; this.pos = []; this.owner = {}; this.deskAt = [];
    this.frames = 0; this.slow = 0; this.last = 0; this.running = false; this.dirty = true;

    this.buildMat(); this.buildBook(); this.buildBits();
    if (board) this.load(board, opts);
    clock.wake = () => this.wake();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.touch(); });
    canvas.addEventListener('webglcontextrestored', () => this.touch());
    this.controls();
  }

  /* put a board, its players and their notebooks on the page. who: each player's animal and colour, 0..5 */
  load(board, { who = [0, 1, 2, 3], letters = null, books = true, label = (g) => g.toUpperCase() } = {}) {
    this.board = board; this.groups = lists(board.groups); this.label = label;
    this.kind = who; this.letters = letters || who.map((k) => 'ABCDEF'[k]); this.rgb = who.map((k) => PLAYER_LIN[k]);
    this.owner = {}; this.pos = who.map(() => 0); this.away = {};
    const n = who.length, gap = n > 4 ? 12.4 / n : 3.1;
    this.deskAt = books ? who.map((_, i) => ({ x: (i - (n - 1) / 2) * gap, z: -1.0, s: n > 4 ? 0.8 : 1 })) : [];
    if (!this.pageMat.map) { const t = new CanvasTexture(this.page = document.createElement('canvas')); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; this.pageMat.map = t; this.pageMat.needsUpdate = true; }
    this.printed = ''; this.reprint();
    const drop = (o) => { o.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); o.removeFromParent(); };
    if (this.town) { drop(this.town); drop(this.tags); this.tags.material.map.dispose(); this.tags.material.dispose(); this.who.forEach(drop); this.desk.forEach((d) => { drop(d.g); drop(d.pen); }); this.dice.forEach(drop); }
    this.buildTown(); this.buildPlayers(); this.buildDesk(); this.touch();
  }
  /* who owns a whole district, -1 if nobody does */
  holder(name) { const m = this.groups[name], o = this.owner[m[0]] ?? -1; return o >= 0 && m.every((sq) => this.owner[sq] === o) ? o : -1; }
  ink(name, plain = LAND) { const o = this.holder(name); return o < 0 ? plain : `#${new Color(plain).lerp(new Color(PLAYER[this.kind[o]]), 0.42).getHexString()}`; }
  /* the page is printed again when a district changes hands as a whole */
  reprint() {
    const now = Object.keys(this.groups).map((g) => this.holder(g)).join() + (this.side ? 's' : ''); if (now === this.printed) return;
    this.drawPage(); this.pageMat.map.needsUpdate = true;
  }

  mesh(geo, mat = this.paper, { cast = true, receive = true, parent = this.scene } = {}) {
    const m = new Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
  }

  /* ---- static scenery ---- */
  buildMat() {   // under the warm light this fill comes out as #b7dad0, the --mat of the pages
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#afd5d2'; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(255,255,255,.15)'; x.lineWidth = 1;
    for (let i = 1; i < 5; i++) { const p = i * 51.2; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, 256); x.moveTo(0, p); x.lineTo(256, p); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(30, 30); t.anisotropy = 4;
    this.scene.add(this.sheet([[-60, -60, 60, 60]], -0.42, new MeshLambertMaterial({ map: t })));
  }
  /* flat textured rectangles [x0, z0, x1, z1] at one height; uv spans the whole book page for the page texture */
  sheet(rects, y, mat, uv = (x, z) => [(x + 60) / 120, (z + 60) / 120]) {
    const p = [], n = [], u = [];
    for (const [a, b, c, d] of rects) for (const [x, z] of [[a, d], [c, d], [c, b], [a, d], [c, b], [a, b]]) { p.push(x, y, z); n.push(0, 1, 0); u.push(...uv(x, z)); }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2));
    const m = new Mesh(g, mat); m.receiveShadow = true; return m;
  }
  drawPage() {
    this.printed = Object.keys(this.groups).map((g) => this.holder(g)).join() + (this.side ? 's' : '');
    const c = this.page, k = this.printK = this.printK || (this.r.capabilities.maxTextureSize >= 4096 && innerWidth > 700 ? 112 : 80), up = this.side ? -Math.PI / 2 : 0;
    if (c.width !== Math.round(W * k)) { c.width = Math.round(W * k); c.height = Math.round(D * k); }
    const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
    x.fillStyle = '#f3f1e8'; x.fillRect(-W / 2, -D / 2, W, D);
    const { stops, raw } = ROAD, sq = this.board.squares;
    x.lineCap = x.lineJoin = 'round';
    // districts: one patch under each street group
    for (const name in this.groups) {
      const lots = this.groups[name].map(lotOf);
      x.strokeStyle = x.fillStyle = this.ink(name);
      if (isStation(name)) { lots.forEach((p) => { x.beginPath(); x.roundRect(p.x - 0.62, p.z - 0.58, 1.24, 1.16, 0.2); x.fill(); }); continue; }
      x.lineWidth = 1.5; x.beginPath(); lots.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z))); x.lineTo(lots[0].x, lots[0].z); x.stroke();
    }
    // a pond and contour lines in the middle, for the eye to rest on
    x.strokeStyle = 'rgba(43,42,51,.07)'; x.lineWidth = 0.03;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.roundRect(-6.4 + i * 0.22, -3.0 + i * 0.22, 12.8 - i * 0.44, 4.2 - i * 0.44, 1.2); x.stroke(); }
    // road
    const path = () => { x.beginPath(); raw.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
    x.strokeStyle = '#ffffff'; x.lineWidth = 1.06; path(); x.stroke();
    x.strokeStyle = '#c9c5b8'; x.lineWidth = 0.92; path(); x.stroke();
    x.setLineDash([0.16, 0.2]); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 0.05; path(); x.stroke(); x.setLineDash([]);
    const stamp = (name, px, pz, size, ink) => { x.save(); x.translate(px, pz); x.rotate(up); x.scale(size / 24, size / 24); x.translate(-12, -12); x.fillStyle = ink; x.fill(new Path2D(signOf(name)), 'evenodd'); x.restore(); };
    const sign = (ch, s) => { x.save(); x.translate(s.x, s.z); x.rotate(up); x.fillText(ch, 0, 0.02); x.restore(); };
    stops.forEach((s, i) => {
      const q = sq[i], own = q.kind === 'property';
      x.fillStyle = own ? this.ink(q.group, STONE) : q.kind === 'empty' ? 'rgba(255,255,255,.55)' : '#ffffff';
      x.beginPath(); x.arc(s.x, s.z, own || q.kind !== 'empty' ? 0.37 : 0.16, 0, 7); x.fill();
      if (own) { x.strokeStyle = '#fff'; x.lineWidth = 0.05; x.stroke(); stamp(q.group, s.x, s.z, 0.46, 'rgba(43,42,51,.78)'); }
      if (q.kind === 'tax') { x.fillStyle = '#2b2a33'; x.font = '700 .42px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; sign('$', s); }
      if (q.kind === 'card') { x.fillStyle = '#2b2a33'; x.font = '700 .42px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; sign('?', s); }
      if (q.kind === 'start') { x.save(); x.translate(s.x, s.z); x.rotate(-s.yaw); x.fillStyle = '#2b2a33'; x.beginPath(); x.moveTo(0, 0.25); x.lineTo(0.2, -0.02); x.lineTo(0.075, -0.02); x.lineTo(0.075, -0.22); x.lineTo(-0.075, -0.22); x.lineTo(-0.075, -0.02); x.lineTo(-0.2, -0.02); x.fill(); x.restore(); }
      if (q.kind === 'corner') { x.fillStyle = '#2b2a33'; x.beginPath(); for (let j = 0; j < 10; j++) { const a = j * Math.PI / 5 - Math.PI / 2, r = j % 2 ? 0.1 : 0.23; x.lineTo(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r); } x.fill(); }
    });
    // district names on the free side of the road
    x.fillStyle = 'rgba(43,42,51,.66)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 .36px ui-rounded,"SF Pro Rounded","PingFang SC",system-ui,sans-serif';
    if ('letterSpacing' in x) x.letterSpacing = '0.06px';
    for (const name in this.groups) {
      if (isStation(name)) continue;
      const m = this.groups[name], s = stops[m[m.length >> 1]], side = Math.abs(s.nx) > 0.8, back = (s.nz > 0.45 ? 1 : -1) * (up && !side ? 1.3 : 0.98);
      x.save(); x.translate(s.x + s.nx * back, s.z + s.nz * back); if (up) x.rotate(up); else if (side) x.rotate(s.nx < 0 ? -Math.PI / 2 : Math.PI / 2);
      x.fillText(this.label(name), 0, 0); x.restore();
    }
    const g = x.createLinearGradient(-0.9, 0, 0.9, 0);   // the fold
    g.addColorStop(0, 'rgba(43,42,51,0)'); g.addColorStop(0.49, 'rgba(43,42,51,.13)'); g.addColorStop(0.5, 'rgba(43,42,51,.24)'); g.addColorStop(0.51, 'rgba(43,42,51,.1)'); g.addColorStop(1, 'rgba(43,42,51,0)');
    x.fillStyle = g; x.fillRect(-0.9, -D / 2, 1.8, D);
  }
  buildBook() {
    const uv = (x, z) => [(x + W / 2) / W, 1 - (z + D / 2) / D];
    this.pageMat = new MeshLambertMaterial({ color: 0xffffff });
    this.scene.add(this.sheet([[-W / 2, -D / 2, W / 2, D / 2]], 0, this.pageMat, uv));
    // the block of pages and the cover
    const g = new Shape();
    g.box(0, -0.42, 0, W + 0.5, 0.09, D + 0.5, 0x2b2a33);
    for (let i = 0; i < 6; i++) g.box(0, -0.33 + i * 0.054, 0, W - (i % 2) * 0.07, 0.05, D - (i % 2) * 0.07, i % 2 ? 0xe2dfd2 : 0xf7f5ec);
    this.mesh(g.done());
    // the leaf that turns: front carries the right half of the print, back the left half
    const N = this.leafN = 18, mk = (back) => {
      const u = [], idx = [];
      for (let i = 0; i <= N; i++) for (const j of [0, 1]) { const s = i / N / 2; u.push(back ? 0.5 - s : 0.5 + s, 1 - j); }
      for (let i = 0; i < N; i++) { const a = i * 2, b = a + 1, d = a + 2, e = a + 3; idx.push(...(back ? [a, d, b, d, e, b] : [a, b, d, b, e, d])); }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(DynamicDrawUsage));
      geo.setAttribute('normal', new BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(DynamicDrawUsage));
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2)); geo.setIndex(idx);
      const m = new Mesh(geo, this.pageMat); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.visible = false; this.scene.add(m); return m;
    };
    this.leaf = [mk(false), mk(true)];
  }
  bendLeaf(t) {
    const N = this.leafN, L = W / 2, phi = Math.PI * t, curl = Math.sin(phi) * 1.15;
    let x = 0, y = 0.03;
    this.leaf.forEach((m, back) => {
      const p = m.geometry.attributes.position.array, n = m.geometry.attributes.normal.array; x = 0; y = 0.03;
      for (let i = 0; i <= N; i++) {
        const a = Math.min(Math.PI, Math.max(0, phi + curl * (0.55 - i / N))), sgn = back ? -1 : 1;
        if (i) { x += Math.cos(a) * L / N; y += Math.sin(a) * L / N; }
        for (const j of [0, 1]) {
          const o = (i * 2 + j) * 3;
          p[o] = x; p[o + 1] = Math.max(0.03, y) + (back ? 0.004 : 0); p[o + 2] = j ? D / 2 : -D / 2;
          n[o] = -Math.sin(a) * sgn; n[o + 1] = Math.cos(a) * sgn; n[o + 2] = 0;
        }
      }
      m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true;
    });
  }
  buildTown() {
    this.lots = {}; this.town = new Group(); this.scene.add(this.town);
    for (const name in this.groups) this.groups[name].forEach((sq, i) => {
      const m = this.mesh(building(name, i, this.board.squares[sq].price), this.paper, { parent: this.town });
      const p = lotOf(sq); m.position.set(p.x, 0.005, p.z); tint(m.geometry, FREE);
      this.lots[sq] = { m, x: p.x, z: p.z, group: name, up: 1 };
    });
    // trees along the edge, away from lots
    const spots = []; let r = 7;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const lots = Object.values(this.lots);
    const signs = Object.entries(this.groups).filter(([n]) => !isStation(n)).map(([, m]) => { const s = ROAD.stops[m[m.length >> 1]], k = s.nz > 0.45 ? 0.98 : -0.98; return [s.x + s.nx * k, s.z + s.nz * k]; });
    for (let i = 0; i < 400 && spots.length < 34; i++) {
      const x = (rnd() - 0.5) * (W - 0.9), z = (rnd() - 0.5) * (D - 0.9), s = 0.7 + rnd() * 0.6;
      if (Math.abs(x) < 6.6 && z > -3.2 && z < 2.7) continue;
      if (signs.some((q) => Math.abs(q[0] - x) < 1.1 && Math.abs(q[1] - z) < 0.75)) continue;
      if (lots.some((l) => Math.hypot(l.x - x, l.z - z) < 0.95) || spots.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.55)) continue;
      if (ROAD.stops.some((q) => Math.hypot(q.x - x, q.z - z) < 0.85 || (q.nz > 0.45 && Math.abs(q.x - x) < 0.6 && z > q.z && z < q.z + 1.3))) continue;
      spots.push([x, z, s]);
    }
    this.trees = this.mesh(trees(spots), this.paper, { parent: this.town });
    // owner tags: a coloured letter in front of every building (one mesh, one small atlas)
    const c = document.createElement('canvas'), n = this.kind.length; c.width = 64 * n; c.height = 64; const x = c.getContext('2d');
    this.kind.forEach((k, i) => {
      const h = PLAYER[k];
      x.fillStyle = `#${h.toString(16).padStart(6, '0')}`; x.fillRect(i * 64, 0, 64, 64);
      x.fillStyle = k === 2 ? '#2b2a33' : '#fff'; x.font = '800 48px ui-rounded,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(this.letters[i], i * 64 + 32, 35);
    });
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
    this.tagSlots = Object.keys(this.lots).map(Number);
    const all = [...this.tagSlots.map((s) => [this.lots[s].x - 0.34, this.lots[s].z + 0.5, 0.34]), ...this.deskAt.map((d) => [d.x - (BOOK.w / 2 - 0.22) * d.s, d.z + (BOOK.d / 2) * d.s + 0.29, 0.42])];
    this.tagAt = all;
    this.tags = this.sheet(all.map(() => [0, 0, 0, 0]), 0.022, new MeshLambertMaterial({ map: t }));
    this.tags.frustumCulled = false; this.tags.renderOrder = 1; this.scene.add(this.tags);
    this.deskAt.forEach((_, i) => this.setTag(this.tagSlots.length + i, i));
  }
  setTag(k, who) {
    const [x, z, s] = this.tagAt[k], h = who < 0 ? 0 : s / 2, p = this.tags.geometry.attributes.position, u = this.tags.geometry.attributes.uv;
    [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, b], i) => {
      p.setXYZ(k * 6 + i, x + a * h, 0.022, z + b * h);
      const [c, d] = this.side ? [-b, a] : [a, b];        // the letter upright for whoever looks
      u.setXY(k * 6 + i, (Math.max(0, who) + (c + 1) / 2) / this.kind.length, (1 - d) / 2);
    });
    p.needsUpdate = u.needsUpdate = true;
  }
  buildPlayers() {
    this.who = [];
    this.who = this.kind.map((k, i) => this.mesh(animal(k, this.rgb[i])));
    this.who.forEach((_, i) => this.stand(i, 0));
  }
  buildDesk() {
    this.desk = this.deskAt.map((d, i) => {
      const g = new Group(); g.position.set(d.x, 0.01, d.z); g.scale.set(d.s, 1, d.s); this.scene.add(g);
      this.mesh(bookCover(this.rgb[i]), this.paper, { parent: g });
      const pages = this.mesh(bookPages(), this.paper, { parent: g }); pages.position.y = 0.05;
      const lines = this.mesh(bookLines(i + 1), this.paper, { parent: g, cast: false });
      const pen = this.mesh(pencil(this.rgb[i]), this.paper); pen.visible = false;
      return { g, pages, lines, pen, v: 0, n: 0 };
    });
    this.desk.forEach((_, i) => this.setBook(i, 0, 0));
    const one = die();
    this.dice = [0, 1].map((i) => { const m = this.mesh(one); m.position.set(-0.45 + i * 0.95, 0.26, 1.55); return m; });
  }
  setBook(i, version, words) {
    const d = this.desk[i], h = 0.03 + version * 0.014;
    d.v = version; d.pages.scale.y = h; d.lines.position.y = 0.05 + h + 0.006;
    d.n = Math.min(BOOK.rows * 2, Math.round((words / 290) * BOOK.rows * 2));
    d.lines.geometry.setDrawRange(0, d.n * 6);
  }
  /* coins, confetti and flying deed cards */
  buildBits() {
    const coin = new Shape(); coin.drum(0, -0.03, 0, 0.17, 0.06, 10, 0xffffff);
    this.coins = new InstancedMesh(coin.done(), new MeshLambertMaterial({ color: 0xffc93c }), 48);
    const flake = new Shape(); flake.mark(0, 0, 0, 0.17, 0.11, 0xffffff);
    this.flakes = new InstancedMesh(flake.done(), new MeshLambertMaterial({ side: DoubleSide }), 140);
    [this.coins, this.flakes].forEach((m) => { m.frustumCulled = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(DynamicDrawUsage); this.scene.add(m); });
    this.coins.castShadow = true;
    this.coinList = []; this.flakeList = [];
    this.cards = Array.from({ length: 6 }, () => {
      const g = new Shape(); g.box(0, 0, 0, 0.52, 0.03, 0.72, 0xffffff).box(0, 0.03, -0.24, 0.44, 0.012, 0.16, [1, 1]);
      [0, 0.12, 0.24].forEach((z, i) => g.mark(-0.04 * i, 0.034, z, 0.36 - i * 0.08, 0.035, 0xb7b5ad));
      const m = this.mesh(g.done(), this.paper); m.visible = false; return m;
    });
    this.m4 = new Matrix4(); this.q = new Quaternion(); this.v3 = new Vector3(); this.s3 = new Vector3(1, 1, 1); this.e3 = new Euler();
  }

  /* ---- players ---- */
  spot(i, sq) {                           // where player i stands on a stop: shared stops fan out
    const s = ROAD.stops[sq], here = this.who.map((_, k) => k).filter((k) => k === i || (this.pos[k] === sq && !this.away[k] && this.who[k].visible)), n = here.length, k = here.indexOf(i);
    // next to each other as the viewer sees them, never one behind the other; a step away from the house
    const az = this.home ?? 0.36, l = this.lots[sq], away = l ? -0.17 : 0, across = n < 2 ? 0 : (n < 3 ? k - 0.5 : (k % 2) - 0.5) * (n < 3 ? 0.98 : 0.86), deep = n < 3 ? 0 : ((k >> 1) - ((n - 1) >> 1) / 2) * 0.86;
    const ox = l ? (l.x - s.x) * away : 0, oz = l ? (l.z - s.z) * away : 0;
    return { x: s.x + ox + Math.cos(az) * across + Math.sin(az) * deep, z: s.z + oz - Math.sin(az) * across + Math.cos(az) * deep, yaw: s.yaw };
  }
  stand(i, sq) { this.pos[i] = sq; const p = this.spot(i, sq), m = this.who[i]; m.position.set(p.x, 0.01, p.z); m.rotation.set(0, p.yaw, 0); m.scale.setScalar(1); }
  regroup(except = -1) {
    this.who.forEach((_, i) => {
      if (i === except || !this.who[i].visible) return;
      const p = this.spot(i, this.pos[i]), m = this.who[i], x0 = m.position.x, z0 = m.position.z;
      if (Math.hypot(p.x - x0, p.z - z0) > 0.02) go(180, (t) => { m.position.x = x0 + (p.x - x0) * t; m.position.z = z0 + (p.z - z0) * t; });
    });
  }
  async walk(i, to, pace = 1, lead = 0, ms = 0) {   // lead: stand still first (the dice are rolling)
    const from = this.pos[i], n = (to - from + 40) % 40 || 40, m = this.who[i];
    this.pos[i] = -1; this.regroup(i); this.pos[i] = to;
    const end = this.spot(i, to), P = [{ x: m.position.x, z: m.position.z, yaw: m.rotation.y }];
    for (let k = 1; k < n; k++) P.push(ROAD.stops[(from + k) % 40]);
    P.push(end); this.regroup(i);
    let yaw = m.rotation.y; const go1 = ms || (130 + n * 58) * pace, skip = lead / (lead + go1);
    await tween(lead + go1, (t0) => {
      if (t0 <= skip) return;
      const t = (t0 - skip) / (1 - skip);
      const f = Math.min(n - 1e-6, t * n), k = Math.floor(f), u = f - k, a = P[k], b = P[k + 1], hop = Math.sin(u * Math.PI);
      m.position.set(a.x + (b.x - a.x) * u, 0.01 + hop * 0.32, a.z + (b.z - a.z) * u);
      let d = b.yaw - yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; yaw += d * 0.3; m.rotation.y = yaw;
      m.scale.set(1 - hop * 0.05, 0.93 + hop * 0.13, 1 - hop * 0.05);
    }, ease.lin);
    m.position.set(end.x, 0.01, end.z); m.rotation.set(0, end.yaw, 0);
    go(200, (t) => { const s = Math.sin(t * Math.PI) * 0.14; m.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6); });
  }
  jump(i, x, z, yaw, ms = 520, h = 1.7) {
    const m = this.who[i], a = m.position.clone(), y0 = m.rotation.y; let d = yaw - y0; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    return tween(ms, (t) => { m.position.set(a.x + (x - a.x) * t, 0.01 + Math.sin(t * Math.PI) * h, a.z + (z - a.z) * t); m.rotation.y = y0 + d * t; const s = Math.sin(t * Math.PI) * 0.1; m.scale.set(1 - s, 1 + s, 1 - s); });
  }
  nod(i, yes) { const m = this.who[i], r = m.rotation.y; go(420, (t) => { if (yes) m.position.y = 0.01 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.22; else m.rotation.y = r + Math.sin(t * Math.PI * 4) * 0.45 * (1 - t); }, ease.lin); }
  face(i, j) {
    const a = this.who[i], b = this.who[j], y0 = a.rotation.y, dx = b.position.x - a.position.x, dz = b.position.z - a.position.z, far = Math.hypot(dx, dz), turn = (v) => v - Math.round(v / (2 * Math.PI)) * 2 * Math.PI;
    if (far < 0.1) return; const az = this.home ?? 0.36; let to = Math.atan2(dx, dz); if (far < 1.3) to = az + turn(to - az) * 0.5;   // so close that they would run into each other: half towards the viewer
    const d = turn(to - y0); go(220, (t) => { a.rotation.y = y0 + d * t; });
  }

  /* ---- dice ---- */
  roll(a, b, ms = 420) {
    const UP = { 1: [0, 0], 6: [Math.PI, 0], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2] };
    [a, b].forEach((v, i) => {
      if (!v) return;
      const m = this.dice[i], x1 = -0.45 + i * 0.95, yaw = (v * 37 + i * 50 + a * 11) % 90 / 57.3 - 0.8;
      const end = new Quaternion().setFromEuler(new Euler(0, yaw, 0)).multiply(new Quaternion().setFromEuler(new Euler(UP[v][0], 0, UP[v][1])));
      const ax = new Vector3(1, 0.3 - i, 0.6).normalize(), spin = new Quaternion();
      go(ms, (t) => {
        const k = 1 - t; m.position.set(x1 - k * 1.3, 0.26 + Math.abs(Math.sin(t * Math.PI * 1.5)) * k * 2.2 + Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.7 * k, 1.55 + k * 0.9);
        m.quaternion.copy(spin.setFromAxisAngle(ax, k * 9)).multiply(end);
      }, ease.out);
    });
  }

  /* ---- buildings ---- */
  own(sq, who, animate = true, lead = 0) {
    if ((this.owner[sq] ?? -1) === who) return;
    this.owner[sq] = who; const l = this.lots[sq], k = this.tagSlots.indexOf(sq);
    const paint = () => { tint(l.m.geometry, who < 0 ? FREE : this.rgb[who]); this.setTag(k, who); this.stale = true; this.touch(); };
    if (!animate) return paint();
    let done = false; const skip = lead / (lead + 460);
    go(lead + 460, (t0) => { if (t0 < skip) return; const t = (t0 - skip) / (1 - skip); if (t > 0.4 && !done) { done = true; paint(); } const s = Math.sin(t * Math.PI); l.m.scale.set(1 - s * 0.16, 1 + s * 0.45, 1 - s * 0.16); if (t >= 1) { if (!done) paint(); l.m.scale.setScalar(1); } });
  }
  showTags(on) { this.tagSlots.forEach((sq, k) => this.setTag(k, on ? this.owner[sq] ?? -1 : -1)); }
  async fold(up, ms = 520) {              // the pop-up town lies down or stands up, in a wave across the page
    this.town.visible = true; if (up) this.showTags(true); else this.showTags(false);
    const all = [...Object.values(this.lots).map((l) => [l.m, (l.x + W / 2) / W]), [this.trees, 0.5]];
    await tween(ms, (t) => all.forEach(([m, d]) => {
      const u = Math.min(1, Math.max(0, t * 1.7 - d * 0.7)), k = up ? ease.back(u) : 1 - ease.in(u);
      m.scale.y = Math.max(0.004, k); m.rotation.x = up ? (1 - Math.min(1, u)) * -0.9 : u * -0.9;
      if (up && u >= 1) { m.scale.y = 1; m.rotation.x = 0; }
    }), ease.lin);
    this.town.visible = up; this.touch();
  }
  async turnPage(ms = 900) {
    this.leaf.forEach((m) => { m.visible = true; });
    await tween(ms, (t) => this.bendLeaf(t), ease.io);
    this.leaf.forEach((m) => { m.visible = false; });
    this.touch();
  }
  hidePage() { this.leaf.forEach((m) => { m.visible = false; }); }
  flat() { this.town.visible = false; [...Object.values(this.lots).map((l) => l.m), this.trees].forEach((m) => { m.scale.y = 0.004; }); this.touch(); }
  upright() { this.town.visible = true; [...Object.values(this.lots).map((l) => l.m), this.trees].forEach((m) => { m.scale.setScalar(1); m.rotation.x = 0; }); this.touch(); }

  /* ---- a deal on the table: a ring round every lot in it and a dotted way to the animal that would get it, in its colour ---- */
  buildOffer() {
    const ring = new Shape(), N = 28; for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, b = (i + 1) / N * 2 * Math.PI, p = (r, t) => [Math.cos(t) * r, 0, -Math.sin(t) * r]; ring.quad(p(0.74, a), p(0.92, a), p(0.92, b), p(0.74, b), 0xffffff); }
    const dot = new Shape(); dot.drum(0, -0.5, 0, 0.5, 0.5, 8, 0xffffff, 0.36).drum(0, 0, 0, 0.5, 0.5, 8, 0xffffff, 0.2);
    this.rings = new InstancedMesh(ring.done(), new MeshLambertMaterial({ side: DoubleSide, emissive: 0x222222 }), 10); this.dots = new InstancedMesh(dot.done(), new MeshLambertMaterial({ emissive: 0x222222 }), 160);
    [this.rings, this.dots].forEach((m) => { m.frustumCulled = false; m.visible = false; m.count = 0; m.instanceMatrix.setUsage(DynamicDrawUsage); this.scene.add(m); });
  }
  offer(list, ms = 700) {                 // list: [{ sq, to }]; empty: put it away
    const id = this.offerId = (this.offerId || 0) + 1; this.offered = list = list.filter((o) => this.lots[o.sq]).slice(0, 8);
    if (!list.length) { if (this.rings && this.rings.visible) { this.rings.visible = this.dots.visible = false; this.touch(); } return; }
    if (!this.rings) this.buildOffer();
    const c = new Color(), ways = list.map(({ sq, to }) => { const l = this.lots[sq], p = to >= 0 ? this.who[to].position : null, a = { x: l.x, y: 1.25, z: l.z }, b = p && { x: p.x, y: 1.75, z: p.z }, far = p ? Math.hypot(b.x - a.x, b.z - a.z) : 0; return { l, to, a, b, n: p ? Math.max(3, Math.min(20, Math.round(far * 2.4))) : 0, h: 0.5 + far * 0.14 }; });
    this.rings.visible = this.dots.visible = true;
    go(ms, (t) => {
      if (id !== this.offerId) return; let n = 0; const s = t < 1 ? 1 + Math.sin(t * Math.PI * 2) * 0.16 * (1 - t) : 1, m = new Matrix4(), q = new Quaternion();
      ways.forEach((w, k) => {
        c.set(w.to >= 0 ? PLAYER[this.kind[w.to]] : 0xffffff);
        this.rings.setMatrixAt(k, m.compose(this.v3.set(w.l.x, 0.03, w.l.z), q, this.s3.setScalar(s * Math.min(1, t * 4)))); this.rings.setColorAt(k, c);
        for (let i = 1; i < w.n && n < 160; i++) { const u = i / w.n; if (u > t * 1.15) break; this.arc(w.a, w.b, u, w.h); this.dots.setMatrixAt(n, m.compose(this.v3, q, this.s3.setScalar(0.09 + 0.1 * u))); this.dots.setColorAt(n++, c); }
      });
      this.s3.setScalar(1); this.rings.count = ways.length; this.dots.count = n; [this.rings, this.dots].forEach((x) => { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; });
    }, ease.lin);
  }

  /* ---- things that fly ---- */
  arc(from, to, u, h) { this.v3.set(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u + Math.sin(u * Math.PI) * h, from.z + (to.z - from.z) * u); return this.v3; }
  headOf(i) { const p = this.who[i].position; return new Vector3(p.x, 1, p.z); }
  bankAt(p) { return new Vector3(p.x + 0.4, -0.2, p.z + 0.3); }
  pay(from, to, amount, lead = 0, ms = 0) { // coins from one player to another (below 0: the ground, that is the bank)
    const n = Math.max(1, Math.min(14, Math.round(amount / 38))), a = from < 0 ? this.bankAt(this.headOf(to)) : this.headOf(from), b = to < 0 ? this.bankAt(a) : this.headOf(to);
    const T1 = 0.5 + n * 0.05, k = ms ? T1 * 950 / ms : 1, wait = lead / 1000 * k, T = wait + T1;
    const list = Array.from({ length: n }, (_, i) => ({ a, b, d: wait + i * 0.05, h: 1.3 + (i % 3) * 0.25, on: true }));
    this.coinList.push(...list);
    return tween(T * 1000 * 0.95 / k, (t) => { list.forEach((c) => { c.u = (t * T - c.d) / 0.5; if (t >= 1) c.on = false; }); this.coinsMoved = true; }, ease.lin);
  }
  async card(k, sq, from, to, ms = 720) {
    const m = this.cards[k % 6], a = this.headOf(from), b = this.headOf(to);
    tint(m.geometry, this.rgb[from]); m.visible = true;
    await tween(ms, (t) => { m.position.copy(this.arc(a, b, t, 2)); m.rotation.set(0.5, t * Math.PI * 2, 0.2); m.scale.setScalar(0.5 + Math.sin(t * Math.PI) * 0.9); if (t >= 1) m.visible = false; });
  }
  burst(at, colors, n = 34, power = 1) {
    if (still) return;
    for (let i = 0; i < n && this.flakeList.length < 140; i++) {
      const a = Math.random() * 6.3, v = (0.6 + Math.random() * 1.6) * power;
      this.flakeList.push({ x: at.x, y: at.y ?? 0.6, z: at.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (3 + Math.random() * 2.6) * Math.sqrt(power), r: Math.random() * 6, w: 4 + Math.random() * 9, life: 1.5 + Math.random() * 0.5, c: colors[i % colors.length] });
    }
    go(2000, () => {}, ease.lin);          // keeps frames coming while the paper falls
  }
  moveBits(dt) {
    if (this.coinsMoved || this.coinList.length) {
      let n = 0;
      for (const c of this.coinList) if (c.on && c.u > 0 && c.u < 1 && n < 48) { this.m4.makeRotationX(c.u * 9); this.m4.setPosition(this.arc(c.a, c.b, c.u, c.h)); this.coins.setMatrixAt(n++, this.m4); }
      this.coinList = this.coinList.filter((c) => c.on); this.coins.count = n; this.coins.visible = n > 0; this.coins.instanceMatrix.needsUpdate = true; this.coinsMoved = false;
    }
    if (this.flakeList.length || this.flakes.visible) {
      const s = dt / 1000; let n = 0;
      for (const f of this.flakeList) {
        f.life -= s; f.vy -= 7.5 * s; if (f.vy < -1.3) f.vy = -1.3; f.x += f.vx * s; f.z += f.vz * s; f.y += f.vy * s; if (f.y < 0.02) { f.y = 0.02; f.vx = f.vz = 0; f.w = 0; } f.r += f.w * s;
        this.q.setFromEuler(this.e3.set(f.w ? f.r : 0, f.r * 0.7, 0)); this.s3.setScalar(Math.min(1, f.life * 3));
        this.m4.compose(this.v3.set(f.x, f.y, f.z), this.q, this.s3); this.flakes.setMatrixAt(n, this.m4); this.flakes.setColorAt(n, f.c); n++;
      }
      this.flakeList = this.flakeList.filter((f) => f.life > 0.02); this.flakes.count = n; this.flakes.visible = n > 0; this.flakes.instanceMatrix.needsUpdate = true;
      if (this.flakes.instanceColor) this.flakes.instanceColor.needsUpdate = true;
    }
  }
  clearBits() { this.offer([]); this.coinList = []; this.flakeList = []; this.coins.count = this.flakes.count = 0; this.coins.visible = this.flakes.visible = false; this.cards.forEach((c) => { c.visible = false; }); this.desk.forEach((d) => { d.pen.visible = false; }); }
  party(who, group) { const c = [new Color(PLAYER[this.kind[who]]), new Color(0xffffff), new Color(0xffd35c)]; this.groups[group].forEach((sq) => this.burst(this.lots[sq], c, 30)); }

  /* ---- notebooks ---- */
  toDesk(i, ms = 560) { const d = this.deskAt[i]; this.away[i] = 1; return this.jump(i, d.x, d.z - 0.6 - 0.75 * d.s, 0, ms); }
  async rewrite(i, version, words, ms) {
    const d = this.desk[i], old = d.n, g = d.lines.geometry, pen = d.pen, base = this.deskAt[i];
    const h0 = d.pages.scale.y; let n = 0, h1 = h0, turned = false; const p = g.attributes.position.array;
    await tween(ms, (t0) => {                // first the old lines go, then the pen writes the new ones
      if (t0 < 0.22) { g.setDrawRange(0, Math.round(old * (1 - t0 / 0.22)) * 6); return; }
      if (!turned) {
        turned = true; if (old && t0 < 1) this.burst({ x: base.x, y: 0.2, z: base.z }, [new Color(0xffffff), new Color(0xd9d7cc)], 9, 0.55);
        this.setBook(i, version, words); n = d.n; h1 = d.pages.scale.y; pen.visible = n > 0;
      }
      if (!n) return;
      const t = (t0 - 0.22) / 0.78, f = t * n, k = Math.min(n - 1, Math.floor(f)), u = f - k, o = k * 18;
      d.pages.scale.y = h0 + (h1 - h0) * t;
      g.setDrawRange(0, Math.floor(f) * 6);
      pen.position.set(base.x + (p[o] + (p[o + 3] - p[o]) * Math.min(1, u)) * base.s, 0.07 + h1, base.z + ((p[o + 2] + p[o + 8]) / 2) * base.s + Math.sin(f * 14) * 0.03);
      if (t >= 1) pen.visible = false;
    }, ease.lin);
    g.setDrawRange(0, n * 6); pen.visible = false; this.touch();
  }

  /* ---- light and camera ---- */
  dusk(on, ms = 700) {
    const a = this.lamp || 0, b = on ? 1 : 0; this.lamp = b;
    const day = [new Color(0xfff4e2), new Color(0xffd9a3)], sky = [new Color(0xffffff), new Color(0x9fb2ea)];
    return tween(ms, (t) => { const k = a + (b - a) * t; this.sun.color.copy(day[0]).lerp(day[1], k); this.sun.intensity = 2.15 - k * 0.3; this.sky.color.copy(sky[0]).lerp(sky[1], k); this.sky.intensity = 1.75 - k * 0.6; });
  }
  look(x = 0, z = 0, zoom = 1, az = null) { this.goal.x = x; this.goal.z = z; this.goal.zoom = zoom; if (az !== null) this.goal.az = az; this.wake(); }
  /* the players in the list and the lots they talk about, as close as they all fit */
  lookAt(list, zoom, lots = []) {
    const c = [...list.map((i) => this.who[i].position), ...lots.map((sq) => this.lots[sq]).filter(Boolean)], mid = (k) => (Math.min(...c.map((p) => p[k])) + Math.max(...c.map((p) => p[k]))) / 2, x = mid('x'), z = mid('z'), far = Math.max(...c.map((p) => Math.hypot(p.x - x, p.z - z)));
    this.look(x * 0.8, z * 0.8, Math.min(zoom, Math.max(1, 9.5 / (far + 1.6))));
  }
  /* run f with the camera where it is heading to */
  ahead(f) { const a = { ...this.view }, b = { ...this.inset }; Object.assign(this.view, this.goal); Object.assign(this.inset, this.room); this.frame(); const r = f(); Object.assign(this.view, a); Object.assign(this.inset, b); this.frame(); return r; }
  /* the picture moves down by that many pixels */
  lower(px) { const az = this.goal.az + this.user.az, u = px / (this.ahead(() => this.scale) * Math.sin(this.tilt || 0.76)); this.goal.x -= Math.sin(az) * u; this.goal.z -= Math.cos(az) * u; this.wake(); }
  resize(w, h, inset) {
    this.w = w; this.h = h; Object.assign(this.room, inset); Object.assign(this.inset, this.room);
    // upright screens: from the short side, so that the long side of the board runs up the screen
    const side = w / h < 0.95; this.home = side ? 1.38 : 0.36; this.tilt = side ? 0.92 : 0.76; if (!this.sized) { this.sized = true; this.view.az = this.home; }
    if (side !== !!this.side) { this.side = side; if (this.groups) { this.reprint(); this.tagSlots.forEach((sq, i) => this.setTag(i, this.owner[sq] ?? -1)); this.deskAt.forEach((_, i) => this.setTag(this.tagSlots.length + i, i)); } }
    this.goal.az = this.home;
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.touch();
  }
  make(room) { Object.assign(this.room, room); this.moved(); }   // glide to other margins (a panel opened)
  frame() {                               // put the book into the free part of the screen
    const v = this.view, az = v.az + this.user.az, el = this.tilt || 0.76, dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = Math.cos(az) * Math.cos(el);
    const { t, r, b, l } = this.inset, sw = Math.max(80, this.w - l - r), sh = Math.max(80, this.h - t - b);
    const ew = Math.abs(Math.cos(az)) * W + Math.abs(Math.sin(az)) * D, eh = (Math.abs(Math.sin(az)) * W + Math.abs(Math.cos(az)) * D) * dy + 1.5 * Math.cos(el);
    const s = Math.min(sw / ew, sh / eh) * 0.98 * v.zoom * this.user.zoom, ox = (l - r) / 2, oy = (t - b) / 2;
    const c = this.cam; this.scale = s;
    c.left = (-this.w / 2 - ox) / s; c.right = (this.w / 2 - ox) / s; c.top = (this.h / 2 + oy) / s; c.bottom = (-this.h / 2 + oy) / s;
    c.position.set(v.x + dx * 50, 0.4 + dy * 50, v.z + dz * 50); c.lookAt(v.x, 0.4, v.z); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  project(p) { const v = this.v3.set(p.x, p.y, p.z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  controls() {
    const c = this.canvas, pts = new Map(); let moved = 0, pinch = 0;
    c.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, e); moved = 0; try { c.setPointerCapture(e.pointerId); } catch (_) { /* gone */ } });
    c.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) { this.onHover?.(e.offsetX, e.offsetY); return; }
      const dx = e.clientX - p.clientX, dy = e.clientY - p.clientY; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, e);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) this.zoomBy(d / pinch); pinch = d; } else if (moved > 6) { this.user.az = Math.max(-0.9, Math.min(0.9, this.user.az - dx * 0.005)); this.moved(); }
    });
    const up = (e) => { const tap = pts.has(e.pointerId) && moved < 7 && e.type === 'pointerup'; pts.delete(e.pointerId); pinch = 0; if (tap) this.onTap?.(e.offsetX, e.offsetY); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => this.onHover?.(-99, -99));
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
    c.addEventListener('dblclick', () => { this.user.az = 0; this.user.zoom = 1; this.moved(); });
  }
  zoomBy(k) { this.user.zoom = Math.max(0.6, Math.min(3, this.user.zoom * k)); this.moved(); }
  moved() { this.camOnly = true; this.wake(); }
  touch() { this.dirty = true; this.wake(); }

  /* ---- the loop: runs only while something changes ---- */
  wake() { if (!this.running && !document.hidden && this.w) { this.running = true; this.last = 0; requestAnimationFrame((t) => this.tick(t)); } }
  tick(now) {
    if (document.hidden) { this.running = false; return; }
    const again = () => requestAnimationFrame((t) => this.tick(t));
    const raw = this.last ? now - this.last : 16;
    if (this.last && raw < 10.5) return again();        // at most ~60 frames a second on fast screens
    this.last = now; const dt = Math.min(raw, 50);
    const moving = busy(); stepClock(dt); this.moveBits(clock.paused ? 0 : dt * clock.speed);
    let cam = 0; const k = still ? 1 : 1 - Math.exp(-dt / 190);
    for (const a in this.view) { const d = this.goal[a] - this.view[a]; if (Math.abs(d) > 0.0015) { this.view[a] += d * k; cam++; } else this.view[a] = this.goal[a]; }
    for (const a in this.room) { const d = this.room[a] - this.inset[a]; if (Math.abs(d) > 0.5) { this.inset[a] += d * k; cam++; } else this.inset[a] = this.room[a]; }
    if (moving || this.dirty) this.r.shadowMap.needsUpdate = true;
    this.dirty = false; this.camOnly = false;
    if (this.stale) { this.stale = false; this.reprint(); }
    this.frame(); this.r.render(this.scene, this.cam); this.frames++;
    this.pins.forEach((p) => p());
    // weaker device: fewer pixels rather than fewer frames
    if (raw > 26 && raw < 200) this.slow += 1; else if (this.slow > 0) this.slow -= 0.5;
    if (this.slow > 24 && this.dpr > this.minDpr) { this.slow = 0; this.dpr = Math.max(this.minDpr, this.dpr * 0.8); this.r.setPixelRatio(this.dpr); this.r.setSize(this.w, this.h, false); if (this.dpr < 1.3 && this.sun.shadow.mapSize.x > 1024) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.dirty = true; }
    if (busy() || cam || this.dirty || this.camOnly || this.flakeList.length) again(); else this.running = false;
  }
  /* nearest thing under the pointer */
  pick(px, py) {
    let best = null, bd = 34 * Math.max(1, this.scale / 60);
    this.who.forEach((m, i) => { const [x, y] = this.project({ x: m.position.x, y: 0.5, z: m.position.z }), d = Math.hypot(x - px, y - py) * 0.8; if (m.visible && d < bd) { bd = d; best = { who: i }; } });
    this.deskAt.forEach((p, i) => { const [x, y] = this.project({ x: p.x, y: 0.1, z: p.z }), d = Math.hypot(x - px, y - py) * 0.55; if (d < bd) { bd = d; best = { book: i }; } });
    for (const sq in this.lots) { const l = this.lots[sq], [x, y] = this.project({ x: l.x, y: 0.4, z: l.z }), d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = { lot: +sq }; } }
    return best;
  }
}
export { ROAD, lotOf, W, D };
