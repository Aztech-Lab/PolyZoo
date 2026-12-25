/* Paper shapes: a tiny builder for flat-shaded, vertex-coloured geometry.
   A colour is a hex number, or [k, shade] = "takes the owner's colour": k is how strongly (0 white .. 1 full). */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three';

const tmp = new Color();
export const lin = (hex) => { tmp.set(hex); return [tmp.r, tmp.g, tmp.b]; };
const PAPER = lin(0xfbfaf4);

export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.own = []; this.m = new Matrix4(); }
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.m.makeRotationY(ry);
    if (rx) this.m.multiply(new Matrix4().makeRotationX(rx));
    if (rz) this.m.multiply(new Matrix4().makeRotationZ(rz));
    if (s !== 1) this.m.scale(new Vector3(s, s, s));
    this.m.setPosition(x, y, z);
    return this;
  }
  tri(a, b, c, col) {
    const v = [a, b, c].map((q) => new Vector3(...q).applyMatrix4(this.m));
    const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
    if (n.lengthSq() < 1e-10) return;
    n.normalize();
    const own = Array.isArray(col), rgb = own ? PAPER : lin(col);
    for (const q of v) {
      this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z);
      this.c.push(...rgb); this.own.push(own ? col[0] : -1, own ? col[1] ?? 1 : 1);
    }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /* a box standing on y; tw/td = size of its top (0 gives a roof or a pyramid) */
  box(x, y, z, w, h, d, col, { tw = w, td = d, top = col, ox = 0, oz = 0 } = {}) {
    const a = w / 2, b = d / 2, e = tw / 2, f = td / 2, t = y + h;
    const B = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]];
    const T = [[x - e + ox, t, z + f + oz], [x + e + ox, t, z + f + oz], [x + e + ox, t, z - f + oz], [x - e + ox, t, z - f + oz]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(B[i], B[j], T[j], T[i], col); }
    this.quad(T[0], T[1], T[2], T[3], top);
    return this;
  }
  /* an upright n-sided drum or cone */
  drum(x, y, z, r, h, n, col, r2 = r, top = col) {
    const at = (rr, yy, i) => { const t = (i / n) * Math.PI * 2 + 0.3; return [x + Math.cos(t) * rr, yy, z - Math.sin(t) * rr]; };
    for (let i = 0; i < n; i++) {
      this.quad(at(r, y, i), at(r, y, i + 1), at(r2, y + h, i + 1), at(r2, y + h, i), col);
      if (r2) this.tri([x, y + h, z], at(r2, y + h, i), at(r2, y + h, i + 1), top);
    }
    return this;
  }
  /* half barrel lying along x */
  barrel(x, y, z, w, r, n, col, end = col) {
    const at = (xx, i) => { const t = (i / n) * Math.PI; return [xx, y + Math.sin(t) * r, z + Math.cos(t) * r]; };
    for (let i = 0; i < n; i++) {
      this.quad(at(x - w / 2, i), at(x + w / 2, i), at(x + w / 2, i + 1), at(x - w / 2, i + 1), col);
      this.tri([x + w / 2, y, z], at(x + w / 2, i + 1), at(x + w / 2, i), end);
      this.tri([x - w / 2, y, z], at(x - w / 2, i), at(x - w / 2, i + 1), end);
    }
    return this;
  }
  /* flat mark on the ground */
  mark(x, y, z, w, d, col) {
    this.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], col);
    return this;
  }
  done(rgb) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    g.own = this.own;
    if (rgb) tint(g, rgb);
    return g;
  }
}
/* paint the owner's colour (linear rgb) onto the parts that take it */
export function tint(g, rgb) {
  const c = g.attributes.color.array, own = g.own;
  for (let i = 0; i < own.length / 2; i++) {
    const k = own[i * 2], s = own[i * 2 + 1];
    if (k < 0) continue;
    for (let j = 0; j < 3; j++) c[i * 3 + j] = (PAPER[j] + (rgb[j] - PAPER[j]) * k) * s;
  }
  g.attributes.color.needsUpdate = true;
}
