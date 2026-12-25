/* What stands in the paper town: seven kinds of building, four animals, notebooks, dice. All drawn here, nothing loaded. */
import { Shape } from './shape.js';

export const INK = 0x2b2a33;
const WOOD = 0xb98b5e, LEAF = 0x5d9c6a, LEAF2 = 0x79b57f, STONE = 0xd8d5ca, GLASS = 0x7f8fa3;
const ROOF = [1, 1], ROOF2 = [1, 0.8], WALL = [0.16, 1], SIDE = [0.42, 1];

const tree = (g, x, z, s = 1) => g.box(x, 0, z, 0.05, 0.12 * s, 0.05, WOOD).drum(x, 0.1 * s, z, 0.16 * s, 0.34 * s, 6, LEAF, 0);
const windows = (g, z, y, xs, w = 0.09, h = 0.11) => xs.forEach((x) => g.box(x, y, z, w, h, 0.02, GLASS));

const KINDS = {
  Gray(g, i) {           // cottages and a mill
    g.box(0, 0, 0, 0.62, 0.34, 0.5, WALL).box(0, 0.34, 0, 0.74, 0.3, 0.62, ROOF, { td: 0 });
    g.box(0, 0, 0.255, 0.13, 0.22, 0.02, INK); windows(g, 0.255, 0.12, [-0.2, 0.2]);
    if (i) g.box(0.2, 0.34, -0.08, 0.11, 0.42, 0.11, STONE);
    else for (let k = 0; k < 4; k++) { g.at(0, 0.62, 0.34, 0, 0, k * Math.PI / 2 + 0.4); g.box(0.02, 0.03, 0, 0.09, 0.34, 0.015, ROOF2); g.at(); }
  },
  Teal(g, i) {           // the harbour: a lighthouse and boat sheds
    if (i === 1) {
      g.drum(0, 0, 0, 0.3, 0.08, 8, STONE);
      [0, 1, 2, 3].forEach((k) => g.drum(0, 0.08 + k * 0.2, 0, 0.2 - k * 0.025, 0.2, 8, k % 2 ? [0, 1] : ROOF, 0.175 - k * 0.025));
      g.drum(0, 0.88, 0, 0.17, 0.03, 8, INK).drum(0, 0.91, 0, 0.09, 0.13, 8, 0xffd978).drum(0, 1.04, 0, 0.14, 0.13, 8, ROOF, 0);
      return;
    }
    g.box(-0.08, 0, 0, 0.5, 0.3, 0.56, WALL).box(-0.08, 0.3, 0, 0.62, 0.26, 0.66, ROOF, { tw: 0 });
    g.box(-0.08, 0, 0.285, 0.26, 0.24, 0.02, INK);
    g.box(0.33, 0.03, 0.12, 0.16, 0.08, 0.46, WOOD, { tw: 0.2, td: 0.52 }).box(0.33, 0.1, 0.12, 0.025, 0.55, 0.025, WOOD);
    g.quad([0.345, 0.18, 0.1], [0.345, 0.18, -0.14], [0.345, 0.62, 0.1], [0.345, 0.62, 0.1], [0.6, 1]);
    g.quad([0.345, 0.18, -0.14], [0.345, 0.18, 0.1], [0.345, 0.62, 0.1], [0.345, 0.62, 0.1], [0.6, 1]);
  },
  Coral(g, i) {          // garden houses
    g.box(-0.06, 0, -0.06, 0.5, 0.36, 0.46, WALL).box(-0.06, 0.36, -0.06, 0.62, 0.34, 0.58, ROOF, { tw: 0.12, td: 0.1 });
    g.box(-0.06, 0, 0.175, 0.12, 0.22, 0.02, INK); windows(g, 0.175, 0.13, [-0.22, 0.1]);
    tree(g, 0.33, 0.1, 1.1); if (i) tree(g, 0.3, -0.24, 0.8); if (i > 1) tree(g, -0.38, 0.26, 0.7);
    g.box(-0.24, 0, 0.3, 0.26, 0.06, 0.08, LEAF2);
  },
  Amber(g, i) {          // market stalls
    [[-0.32, 0.24], [0.32, 0.24], [-0.32, -0.24], [0.32, -0.24]].forEach(([x, z]) => g.box(x, 0, z, 0.045, 0.44, 0.045, WOOD));
    for (let k = 0; k < 6; k++) g.box(-0.325 + k * 0.13, 0.44, 0, 0.13, 0.2, 0.66, k % 2 ? [0, 1] : ROOF, { td: 0 });
    g.box(0, 0, 0.12, 0.54, 0.17, 0.2, WOOD);
    [-0.18, 0, 0.18].forEach((x, k) => g.box(x, 0.17, 0.12, 0.12, 0.06, 0.12, [0xe8785a, 0x79b57f, 0xf4c95d][(k + i) % 3]));
    if (i === 1) g.box(0, 0.62, -0.02, 0.12, 0.3, 0.12, SIDE).box(0, 0.92, -0.02, 0.18, 0.16, 0.18, ROOF, { tw: 0, td: 0 });
  },
  Lime(g, i) {           // college, library, museum
    g.box(0, 0, 0.02, 0.78, 0.06, 0.62, STONE).box(0, 0.06, -0.06, 0.62, 0.38, 0.4, WALL);
    [-0.26, -0.09, 0.09, 0.26].forEach((x) => g.box(x, 0.06, 0.2, 0.06, 0.38, 0.06, [0, 1]));
    g.box(0, 0.44, 0.02, 0.74, 0.05, 0.56, [0, 0.95]).box(0, 0.49, 0.02, 0.74, 0.2, 0.56, ROOF, { tw: 0 });
    if (i === 1) g.drum(0, 0.55, -0.02, 0.17, 0.12, 8, SIDE).drum(0, 0.67, -0.02, 0.17, 0.17, 8, ROOF, 0.03);
    if (i === 0) g.box(0, 0.5, -0.08, 0.2, 0.46, 0.2, SIDE).box(0, 0.96, -0.08, 0.26, 0.22, 0.26, ROOF, { tw: 0, td: 0 }).box(0, 0.76, 0.025, 0.1, 0.1, 0.02, INK);
  },
  Violet(g, i) {         // towers on the hill
    const H = i ? 1.15 : 0.85;
    g.box(0, 0, 0, 0.6, 0.12, 0.6, STONE).box(-0.05, 0.12, -0.05, 0.38, H, 0.38, SIDE, { tw: 0.32, td: 0.32 });
    for (let y = 0.24; y < H - 0.05; y += 0.2) windows(g, 0.145 - (y / H) * 0.03, y, [-0.14, 0.04], 0.08, 0.1);
    g.box(-0.05, H + 0.12, -0.05, 0.38, 0.05, 0.38, [0, 1]).box(-0.05, H + 0.17, -0.05, 0.3, 0.42, 0.3, ROOF, { tw: 0, td: 0 });
    g.box(0.2, 0.12, 0.14, 0.24, H * 0.5, 0.24, WALL).box(0.2, 0.12 + H * 0.5, 0.14, 0.28, 0.24, 0.28, ROOF, { tw: 0, td: 0 });
  },
  Station(g) {           // a station hall and its little train
    g.box(0, 0, -0.1, 0.8, 0.08, 0.46, STONE).box(0, 0.08, -0.12, 0.7, 0.2, 0.34, WALL).barrel(0, 0.28, -0.12, 0.8, 0.22, 6, ROOF, [0.16, 1]);
    [-0.2, 0, 0.2].forEach((x) => g.box(x, 0.08, 0.055, 0.1, 0.16, 0.02, INK));
    g.mark(0, 0.012, 0.27, 0.9, 0.03, INK).mark(0, 0.012, 0.39, 0.9, 0.03, INK);
    g.box(-0.12, 0.03, 0.33, 0.4, 0.17, 0.17, ROOF2).box(0.2, 0.03, 0.33, 0.2, 0.25, 0.17, ROOF2).box(-0.22, 0.2, 0.33, 0.06, 0.1, 0.06, INK);
  },
};
/* streets of other boards borrow a look */
const ALIKE = { Brown: 'Gray', 'Light Blue': 'Coral', Railroad: 'Station' };
/* the sign of each district: its building as a silhouette (24 x 24, filled, even-odd). On the road, beside its name, on the cards */
const SIGNS = {
  Gray: 'M10.4 12h3.2l1.8 11H8.6ZM12 9.4 17.6 1.6l2.6 2.6ZM12 9.4l7.8 5.6-2.6 2.6ZM12 9.4 6.4 17.2l-2.6-2.6ZM12 9.4 4.2 3.8l2.6-2.6Z',                       // a mill
  Teal: 'M10.2 9.4h3.6l1.7 13.1h-7ZM9.4 7.2h5.2v1.5H9.4ZM10.4 6.4V3.7L12 1.5l1.6 2.2v2.7ZM8.4 3.4v2.8L1.5 7.8V1.8ZM15.6 3.4v2.8l6.9 1.6V1.8Z',              // a lighthouse
  Coral: 'M12 2.6 22 11.6h-2.8V21.4h-4.7v-6h-5v6H4.8V11.6H2Z',                                                                                       // a house
  Amber: 'M4.2 3.2h15.6L22.4 11H1.6ZM3.4 12.2h2.2v9.6H3.4ZM18.4 12.2h2.2v9.6h-2.2ZM6.6 15.4h10.8v3.4H6.6Z',                                          // a market stall
  Lime: 'M12 1.8 22.4 8v2H1.6V8ZM3.6 11.2h2.8v7.2H3.6ZM10.6 11.2h2.8v7.2h-2.8ZM17.6 11.2h2.8v7.2h-2.8ZM1.9 19.6h20.2v2.4H1.9Z',                        // a hall with columns
  Violet: 'M10 1 14.8 8.6V22.6H5.2V8.6ZM18.6 11l3 4.4v7.2h-5.4v-7.2ZM8.6 11h2.8v3.2H8.6Z',                                                           // a tower
  Station: 'M7.4 2.2h9.2a3 3 0 0 1 3 3v9.6a3 3 0 0 1-3 3H7.4a3 3 0 0 1-3-3V5.2a3 3 0 0 1 3-3ZM7 5.4v5.2h10V5.4ZM7 13.2v2h2.4v-2ZM14.6 13.2v2H17v-2ZM7.6 18.8h2.8l-1.9 3.8H5.6ZM13.6 18.8h2.8l2 3.8h-2.9Z',   // a train
};
export const signOf = (group) => SIGNS[group] || SIGNS[ALIKE[group]] || SIGNS.Coral;
export function building(group, i, price) {
  const g = new Shape();
  (KINDS[group] || KINDS[ALIKE[group]] || KINDS.Coral)(g, i);
  const geo = g.done();
  const s = 1.04 + price / 1100;
  geo.scale(s, s, s);
  return geo;
}

/* ---- the players: a letter is an animal (Alpaca, Bunny, Cat, Duck, Elephant, Fox) ---- */
const C = [1, 1], CD = [1, 0.78], CL = [0.35, 1], W = [0, 1];
const eyes = (g, y, z, dx) => { g.box(-dx, y, z, 0.045, 0.06, 0.02, INK); g.box(dx, y, z, 0.045, 0.06, 0.02, INK); };
const ANIMALS = [
  (g) => {               // alpaca
    [[-0.11, 0.15], [0.11, 0.15], [-0.11, -0.17], [0.11, -0.17]].forEach(([x, z]) => g.box(x, 0, z, 0.08, 0.18, 0.08, CD));
    g.box(0, 0.16, -0.02, 0.38, 0.3, 0.54, C, { tw: 0.3, td: 0.44 });
    g.box(0, 0.36, 0.17, 0.2, 0.42, 0.19, C, { tw: 0.17, td: 0.16, oz: 0.05 });
    g.box(0, 0.74, 0.26, 0.23, 0.2, 0.26, C, { tw: 0.2 }).box(0, 0.75, 0.41, 0.14, 0.11, 0.08, W);
    g.box(0, 0.93, 0.2, 0.2, 0.08, 0.14, W, { tw: 0.12, td: 0.06 });
    [-0.085, 0.085].forEach((x) => g.box(x, 0.93, 0.15, 0.06, 0.15, 0.05, CD, { tw: 0 }));
    g.box(0, 0.4, -0.29, 0.12, 0.14, 0.09, W); eyes(g, 0.85, 0.385, 0.075);
  },
  (g) => {               // bunny
    [-0.11, 0.11].forEach((x) => g.box(x, 0, 0.1, 0.12, 0.08, 0.26, CD));
    g.box(0, 0.05, -0.02, 0.4, 0.38, 0.38, C, { tw: 0.27, td: 0.27 }).box(0, 0.1, 0.165, 0.2, 0.22, 0.03, W, { oz: -0.045 });
    g.box(0, 0.4, 0.04, 0.33, 0.27, 0.3, C, { tw: 0.27, td: 0.25 }).box(0, 0.43, 0.2, 0.13, 0.09, 0.05, W);
    [-0.08, 0.08].forEach((x) => { g.box(x, 0.66, 0, 0.09, 0.4, 0.06, C, { tw: 0.05, ox: x * 0.5, oz: -0.05 }); g.box(x * 1.02, 0.69, 0.032, 0.045, 0.3, 0.015, W, { tw: 0.02, ox: x * 0.4, oz: -0.035 }); });
    g.drum(0, 0.13, -0.24, 0.085, 0.14, 6, W, 0.05); eyes(g, 0.53, 0.185, 0.09);
  },
  (g) => {               // cat
    [-0.1, 0.1].forEach((x) => g.box(x, 0, 0.12, 0.1, 0.07, 0.16, W));
    g.box(0, 0.03, -0.02, 0.36, 0.38, 0.4, C, { tw: 0.24, td: 0.24, oz: 0.02 });
    g.box(0, 0.38, 0.05, 0.4, 0.28, 0.3, C, { tw: 0.32, td: 0.26 }).box(0, 0.4, 0.2, 0.15, 0.09, 0.05, W);
    [-0.12, 0.12].forEach((x) => g.box(x, 0.65, 0.05, 0.13, 0.16, 0.07, C, { tw: 0, ox: x * 0.25 }));
    [-0.08, 0, 0.08].forEach((x) => g.box(x, 0.655, 0.08, 0.035, 0.012, 0.2, INK));
    g.box(0, 0.08, -0.26, 0.08, 0.1, 0.16, CD).box(0, 0.12, -0.33, 0.08, 0.34, 0.08, CD, { ox: 0.08 }).box(0.08, 0.46, -0.33, 0.08, 0.14, 0.08, W, { ox: -0.04 });
    eyes(g, 0.51, 0.195, 0.1);
  },
  (g) => {               // duck
    [-0.09, 0.09].forEach((x) => g.box(x, 0, 0.05, 0.1, 0.03, 0.17, 0xf28c28).box(x, 0.02, 0, 0.03, 0.1, 0.03, 0xf28c28));
    g.box(0, 0.09, -0.03, 0.26, 0.16, 0.42, C, { tw: 0.42, td: 0.56 }).box(0, 0.25, -0.03, 0.42, 0.13, 0.56, C, { tw: 0.26, td: 0.36 });
    g.box(0, 0.26, -0.3, 0.16, 0.17, 0.1, C, { tw: 0.08, td: 0.03, oz: -0.1 });
    [-0.21, 0.21].forEach((x) => g.box(x, 0.16, -0.04, 0.04, 0.17, 0.34, CD, { td: 0.2, oz: -0.05 }));
    g.box(0, 0.36, 0.13, 0.18, 0.12, 0.18, W).box(0, 0.46, 0.14, 0.29, 0.25, 0.28, C, { tw: 0.22, td: 0.22 });
    g.box(0, 0.5, 0.33, 0.18, 0.055, 0.14, 0xf28c28, { tw: 0.14, td: 0.1 }); eyes(g, 0.6, 0.275, 0.085);
  },
  (g) => {               // elephant
    [[-0.14, 0.13], [0.14, 0.13], [-0.14, -0.17], [0.14, -0.17]].forEach(([x, z]) => g.box(x, 0, z, 0.13, 0.18, 0.13, CD));
    g.box(0, 0.15, -0.04, 0.46, 0.36, 0.52, C, { tw: 0.34, td: 0.4 }).box(0, 0.38, 0.2, 0.34, 0.32, 0.28, C, { tw: 0.26, td: 0.22 });
    [-1, 1].forEach((k) => g.box(k * 0.25, 0.4, 0.14, 0.2, 0.28, 0.05, CL, { tw: 0.24, ox: k * 0.04 }).box(k * 0.09, 0.36, 0.36, 0.035, 0.06, 0.09, W));
    g.box(0, 0.3, 0.38, 0.1, 0.26, 0.1, CD, { tw: 0.13, oz: -0.03 }).box(0, 0.14, 0.4, 0.08, 0.17, 0.08, CD).box(0, 0.12, 0.45, 0.08, 0.07, 0.1, CD);
    eyes(g, 0.56, 0.32, 0.1);
  },
  (g) => {               // fox
    [-0.09, 0.09].forEach((x) => g.box(x, 0, 0.12, 0.09, 0.08, 0.15, INK));
    g.box(0, 0.04, -0.02, 0.34, 0.36, 0.38, C, { tw: 0.2, td: 0.2, oz: 0.03 }).box(0, 0.08, 0.16, 0.16, 0.22, 0.04, W, { oz: -0.04 });
    g.box(0, 0.38, 0.05, 0.38, 0.24, 0.28, C, { tw: 0.26, td: 0.22 }).box(0, 0.4, 0.23, 0.17, 0.1, 0.14, W, { tw: 0.07, td: 0.1 }).box(0, 0.47, 0.3, 0.05, 0.04, 0.03, INK);
    [-0.12, 0.12].forEach((x) => g.box(x, 0.6, 0.03, 0.12, 0.2, 0.06, C, { tw: 0, ox: x * 0.15 }));
    g.box(0.05, 0.05, -0.28, 0.16, 0.2, 0.2, C, { tw: 0.22, td: 0.2, ox: 0.05, oz: -0.05 }).box(0.1, 0.25, -0.33, 0.22, 0.14, 0.2, C, { tw: 0.16, td: 0.14 }).box(0.1, 0.39, -0.33, 0.16, 0.14, 0.14, W, { tw: 0, td: 0 });
    eyes(g, 0.52, 0.18, 0.1);
  },
];
export const animal = (k, rgb) => { const g = new Shape(); ANIMALS[k](g); const geo = g.done(rgb); geo.scale(1.5, 1.5, 1.5); return geo; };

/* ---- the things on the inner table ---- */
export const BOOK = { w: 2.3, d: 1.5, rows: 9 };
export function bookCover(rgb) {
  const g = new Shape();
  g.box(0, 0, 0, BOOK.w + 0.12, 0.05, BOOK.d + 0.12, [1, 1]).box(0, 0.05, 0, 0.05, 0.05, BOOK.d, INK);
  return g.done(rgb);
}
export function bookPages() {     // unit height; scaled as the notebook gets thicker
  const g = new Shape(), w = BOOK.w / 2 - 0.05;
  [-1, 1].forEach((s) => g.box(s * (w / 2 + 0.03), 0, 0, w, 1, BOOK.d, 0xfdfcf7));
  return g.done();
}
export function bookLines(seed) { // the writing: shown line by line with drawRange (6 vertices each)
  const g = new Shape(), w = BOOK.w / 2 - 0.05;
  let r = seed * 7919 + 13;
  for (const s of [-1, 1]) for (let i = 0; i < BOOK.rows; i++) {
    r = (r * 16807) % 2147483647;
    const len = (w - 0.26) * (0.6 + 0.4 * (r / 2147483647));
    const x0 = s < 0 ? -w - 0.03 + 0.14 : 0.03 + 0.12;
    g.mark(x0 + len / 2, 0, -BOOK.d / 2 + 0.17 + i * 0.145, len, 0.045, i || s > 0 ? 0x8b8a94 : INK);
  }
  return g.done();
}
export function pencil(rgb) {
  const g = new Shape();
  g.at(0, 0, 0, 0, 0.5, -0.45);
  g.box(0, 0, 0, 0.02, 0.1, 0.02, INK, { tw: 0.08, td: 0.08 }).box(0, 0.1, 0, 0.08, 0.6, 0.08, [1, 1]).box(0, 0.7, 0, 0.085, 0.09, 0.085, 0xf2a7a0);
  return g.done(rgb);
}
export function die() {
  const g = new Shape(), s = 0.5, q = 0.13, o = s / 2 + 0.004;
  g.box(0, -s / 2, 0, s, s, s, 0xffffff);
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]],
    5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
  const R = { 1: [0, 0], 6: [Math.PI, 0], 2: [Math.PI / 2, 0], 5: [-Math.PI / 2, 0], 3: [0, -Math.PI / 2], 4: [0, Math.PI / 2] };
  for (const v in P) { g.at(0, 0, 0, 0, R[v][0], R[v][1]); P[v].forEach(([x, z]) => g.mark(x * q, o, z * q, 0.09, 0.09, v === '1' ? 0xe4532f : INK)); }
  return g.done();
}
export function trees(spots) {
  const g = new Shape();
  spots.forEach(([x, z, s], i) => g.box(x, 0, z, 0.06, 0.14 * s, 0.06, WOOD).drum(x, 0.1 * s, z, 0.2 * s, 0.5 * s, 6, i % 3 ? LEAF : LEAF2, 0));
  return g.done();
}
