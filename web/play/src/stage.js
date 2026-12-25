/* The paper town as the board of the main page (bundled into web/static/town.js).
   web/static/app.js tells it what happened; this file only shows it. Players are numbers 0..n-1, squares 0..39.
   Every effect of an event is started at once and fits the time the player gives it (`ms`), so `settle()` can
   always put the picture into its final state before the next event starts. */
import { cancelAll, clock, ease, finishAll, tween } from './clock.js';
import { signOf } from './town.js';
import { calm, PLAYER, World } from './world.js';

const PLAYER_CSS = PLAYER.map((c) => (typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c));

export function createTown(canvas, pinBox, bubBox) {
  const w = new World(canvas), quiet = (p) => { p.catch(() => {}); };
  const pins = new Set(); let n = 0, out = [], near = false, wide = 1;
  const settle = () => { finishAll(); };
  const over = (i) => Object.assign(() => { const p = w.who[i].position; return { x: p.x, y: p.y + 1.6, z: p.z }; }, { who: i });
  const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0');

  /* a short label that floats over a point of the town for a moment */
  function pin(at, text, cls = '', ms = 900) {
    while (pins.size > 5) pins.values().next().value();
    const e = document.createElement('i'); e.className = `pin ${cls}`; e.textContent = text; pinBox.append(e);
    const put = () => { const [x, y] = w.project(at()), b = bubs.get(at.who); e.style.translate = `${x}px ${b && !b.full ? Math.min(y, b.y - 5) : y}px`; };
    const off = () => { clearTimeout(id); w.pins.delete(put); pins.delete(off); e.remove(); };
    const id = setTimeout(off, Math.max(420, ms / clock.speed)); w.pins.add(put); pins.add(off); put();
  }
  const noPins = () => { [...pins].forEach((off) => off()); };

  /* ---- bubbles: what an animal thinks, says and decides, over its head. One each: `full` while it is being read,
     then `mini`, only the decision. They follow the animals and keep clear of each other. ---- */
  const bubs = new Map(); let keepOut = [], dots = -1;
  const clash = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const within = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  function placeBubs() {
    if (!bubs.size) return;
    const lit = (w.offered || []).map(({ sq }) => { const l = w.lots[sq], [x, y] = w.project({ x: l.x, y: 0.4, z: l.z }), s = w.scale * 0.6; return { x: x - s, y: y - s, w: 2 * s, h: 2 * s }; });
    const taken = [], pair = [...bubs].filter(([, b]) => b.full && b.to >= 0).flatMap(([i, b]) => [i, b.to]);   // while two talk, the others keep quiet
    for (const [i, b] of [...bubs].sort((p, q) => q[1].full - p[1].full)) {
      const m = w.who[i].position, [hx, hy] = w.project({ x: m.x, y: m.y + 1.5, z: m.z }), [, fy] = w.project({ x: m.x, y: 0, z: m.z });
      let x, y = hy - b.h - 7, way = '', show = w.who[i].visible && (b.full || !pair.length || pair.includes(i));
      if (b.full) {
        // over its head, under its feet or beside it: wherever it hides neither animal nor the panels
        const q = b.to >= 0 ? w.who[b.to].position : null, [qx, qy] = q ? w.project({ x: q.x, y: 1.5, z: q.z }) : [hx, 0], qf = q ? w.project({ x: q.x, y: 0, z: q.z })[1] : 0;
        const right = qx >= hx, lean = (back) => { const o = q ? (back ? within(Math.abs(qx - hx) - 34, 26, b.w * 0.25) : b.w * 0.25) : b.w * 0.5; return right ? hx - b.w + o : hx - o; };
        const own = { x: hx - 14, y: hy + 4, w: 28, h: fy - hy }, other = q && { x: qx - 16, y: qy + 4, w: 32, h: qf - qy };
        let best = 1e9;
        for (const [k, px, py] of [['', lean(qy < hy + 40), hy - b.h - 13], ['under', lean(qf > fy - 40), fy + 16], ['beside', right ? hx - 40 - b.w : hx + 40, hy - b.h * 0.6], ['beside', right ? hx + 40 : hx - 40 - b.w, hy - b.h * 0.6]]) {
          const r = { x: within(px, 10, w.w - b.w - 10), y: within(py, 10, w.h - b.h - 8), w: b.w, h: b.h }, wall = keepOut.find((o) => clash(r, o));
          if (wall) { if (!k && wall.x + wall.w + 8 + b.w <= w.w - 10 && hx > wall.x + wall.w + 26) r.x = wall.x + wall.w + 8; else if (wall.y + wall.h + 8 + b.h <= w.h - 8) r.y = wall.y + wall.h + 8; }
          const cost = (clash(r, own) ? 6 : 0) + 0.7 * lit.filter((o) => clash(r, o)).length + (other && clash(r, other) ? 2 : 0) + (keepOut.some((o) => clash(r, o)) ? 4 : 0) + (k === 'beside' ? 1 : k ? 0.6 : 0) + (k !== b.way ? 0.5 : 0);
          if (cost < best) { best = cost; x = r.x; y = r.y; way = k; }
        }
      } else {
        x = within(hx - b.w / 2, 6, w.w - b.w - 6);
        for (const at of [y, y - b.h - 4, fy + 8]) { y = at; if (![...taken, ...keepOut].some((r) => clash({ x, y, w: b.w, h: b.h }, r))) break; y = null; }
        if (y === null || y < 4) { show = false; y = hy; }
      }
      b.x = x; b.y = y; if (show) taken.push({ x, y, w: b.w, h: b.h });
      b.e.style.translate = `${Math.round(x)}px ${Math.round(y)}px`; b.e.style.setProperty('--tail', `${Math.round(within(hx - x, 16, b.w - 16))}px`);
      if (b.way !== way) { b.e.classList.remove('under', 'beside'); if (way) b.e.classList.add(way); b.way = way; }
      if (b.show !== show) { b.e.classList.toggle('gone', !show); b.show = show; }
    }
  }
  w.pins.add(placeBubs);
  const size = (b) => { b.w = b.e.offsetWidth; b.h = b.e.offsetHeight; };
  function drop(i) { const b = bubs.get(i); if (b) { clearTimeout(b.id); b.e.remove(); bubs.delete(i); } if (dots === i) dots = -1; }
  const noBubs = () => { [...bubs.keys()].forEach(drop); };
  function put(i, node, full, more) {
    drop(i); const e = document.createElement('div'); e.className = `bub ${full ? 'full' : 'mini'}`; e.style.setProperty('--who', PLAYER_CSS[w.kind[i]]); e.append(node); bubBox.append(e);
    const b = { e, full, to: -1, way: '', show: true, x: 0, y: 0, ...more }; size(b); bubs.set(i, b); return b;
  }
  /* what was being read shrinks to the decision */
  function hush(except = -1) { for (const [i, b] of [...bubs]) if (b.full && i !== except) { if (b.mini) put(i, b.mini, false); else drop(i); } placeBubs(); }
  const home = () => { if (near) { near = false; w.look(0, 0, 1); } };

  const T = {
    world: w, clock, colors: PLAYER, signOf,
    load(board, opts) { cancelAll(); noPins(); noBubs(); w.clearBits(); w.load(board, opts); n = w.who.length; out = Array(n).fill(false); w.look(0, 0, 1); near = false; },
    speed(s) { clock.speed = s; w.wake(); },
    resize(width, height, room) { wide = Math.min(1.5, Math.max(1.12, 1000 / width)); w.resize(width, height, room); },
    room(r) { w.make(r); },
    settle,

    /* the exact state, at once (jumping) or gliding (playing): nothing can drift away from the record */
    sync(s, glide) {
      if (!glide) { cancelAll(); noPins(); noBubs(); w.clearBits(); w.hidePage(); w.upright(); w.away = {}; quiet(w.dusk(false, 1)); finishAll(); home(); }
      out = s.out;
      for (let i = 0; i < n; i++) {
        if (!glide) { w.who[i].visible = !out[i]; w.pos[i] = s.pos[i]; } else if (w.pos[i] !== s.pos[i] && !out[i]) w.stand(i, s.pos[i]);
      }
      if (!glide) for (let i = 0; i < n; i++) w.stand(i, s.pos[i]);
      for (const sq in w.lots) { const o = s.owner[sq] ?? -1; if ((w.owner[sq] ?? -1) !== o) w.own(+sq, o, !!glide); }
      if (!glide) w.touch();
    },
    /* what is on the page right now, for tests */
    state() { return { pos: [...w.pos], owner: Object.fromEntries(Object.entries(w.owner).filter(([, v]) => v >= 0)), seen: w.who.map((m) => m.visible), books: w.desk.map((d) => d.v), printed: w.printed, offer: w.rings?.visible ? w.rings.count : 0, bubbles: [...bubs].map(([i, b]) => ({ i, full: b.full, x: b.x, y: b.y, w: b.w, h: b.h, way: b.way, show: b.show })) }; },
    books(list) { list.forEach((b, i) => { if (w.desk[i]) w.setBook(i, b.v, b.words); }); w.touch(); },
    dice(a, b) { w.dice.forEach((m) => { m.visible = !!a; }); if (a) { w.roll(a, b, 1); } },

    rise(ms = 900) { w.flat(); quiet(w.fold(true, ms)); },
    deal(hands, ms) {
      const list = []; for (let k = 0; hands.some((h) => h[k] !== undefined); k++) hands.forEach((h, i) => { if (h[k] !== undefined) list.push([h[k], i]); });
      list.forEach(([sq, i], k) => w.own(sq, i, true, k * Math.max(0, ms - 460) / list.length));
    },
    roll({ i, from, to, dice, ms, name, follow }) {
      settle(); hush(); drop(i); bubs.forEach((b, k) => { b.age = (b.age || 0) + 1; if (b.age > 2) drop(k); }); const throwing = dice ? Math.min(560, ms * 0.42) : 0;
      if (w.pos[i] !== from) w.stand(i, from);
      w.dice.forEach((m) => { m.visible = !!dice; });
      if (dice) w.roll(dice[0], dice[1], throwing);
      if (follow) { near = true; const p = w.who[i].position; w.look(p.x * 0.55, p.z * 0.45, wide); } else home();
      quiet(w.walk(i, to, 1, throwing * 0.7, (ms - throwing * 0.7) * 0.82));
      if (name && ms > 500) { const l = w.lots[to]; if (l) setTimeout(() => { if (w.pos[i] === to) pin(() => ({ x: l.x, y: 1.35, z: l.z }), name, 'name', 1300); }, ms * 0.8 / clock.speed); }
    },
    bonus(i, amount) { quiet(w.pay(-1, i, amount)); pin(over(i), signed(amount), 'good'); },
    buy({ i, sq, price, ms }) { settle(); quiet(w.pay(i, -1, Math.min(price, 190), 0, Math.min(520, ms * 0.9))); w.own(sq, i, true, Math.max(0, Math.min(200, ms - 460))); if (ms > 350) pin(over(i), signed(-price), 'bad', ms); },
    pay({ i, to, amount, ms }) { settle(); quiet(w.pay(i, to, amount, 0, Math.min(820, ms * 0.95))); if (ms > 150) pin(over(i), signed(-amount), 'bad', ms); if (to >= 0 && ms > 350) pin(over(to), signed(amount), 'good', ms); },
    trade({ a, b, give, get, giveCash, getCash, da, db, ms }) {
      settle(); w.offer([]); const fly = Math.min(760, ms * 0.6);
      give.forEach((sq, k) => quiet(w.card(k, sq, a, b, fly))); get.forEach((sq, k) => quiet(w.card(k + 3, sq, b, a, fly)));
      if (giveCash) quiet(w.pay(a, b, giveCash, 0, fly)); if (getCash) quiet(w.pay(b, a, getCash, 0, fly));
      give.forEach((sq) => w.own(sq, b, true, fly * 0.8)); get.forEach((sq) => w.own(sq, a, true, fly * 0.8));
      w.nod(a, true); w.nod(b, true);
      pin(over(a), signed(da), da > 0 ? 'good' : 'bad', Math.max(1100, ms * 0.8)); pin(over(b), signed(db), db > 0 ? 'good' : 'bad', Math.max(1100, ms * 0.8));
    },
    party(i, group) { w.party(i, group); },
    ruin(i, ms) { settle(); out[i] = true; const m = w.who[i]; quiet(tween(Math.min(700, ms * 0.6), (t) => { m.scale.setScalar(1 - t * 0.98); if (t >= 1) m.visible = false; }, ease.in)); },
    win(i) { const p = w.who[i].position; w.who[i].visible = true; w.nod(i, true); w.burst({ x: p.x, y: 0.8, z: p.z }, [PLAYER[w.kind[i]], 0xffffff, 0xffd35c, 0xbfe3de].map((c) => w.sun.color.clone().set(c)), 60, 1.3); },

    /* someone speaks: to one player, or to everybody (to < 0). mood: talk | yes | no */
    say({ i, to, mood, close, mark = true, solo = false, lots = [] }) {
      if (close) { near = true; if (solo) { const p = w.who[i].position; w.look(p.x * 0.95, p.z * 0.95, 1.15 * wide); } else if (to >= 0) w.lookAt([i, to], 1.28 * wide, lots); else { const p = w.who[i].position; w.look(p.x * 0.6, p.z * 0.6, 1.2 * wide); } }
      if (to >= 0) { w.face(i, to); w.face(to, i); }
      if (mood !== 'talk') w.nod(i, mood === 'yes');
      if (mark) pin(over(i), mood === 'yes' ? '✓' : mood === 'no' ? '✕' : '…', mood === 'talk' ? '' : mood, 1100);
    },
    home,
    /* the lots of the deal on the table, each with the player who would get it; empty: nothing is on the table */
    offer(list, ms = 700) { w.offer(list, ms); },

    /* the bubble of player i. node: thought (.bt) and words with the decision (.bs), to be read now; mini: what stays
       of it afterwards. The thought comes first, the rest `lead` milliseconds later. Returns the height it needs. */
    talk(i, { node = null, mini = null, to = -1, lead = 0 }) {
      hush(i);
      if (!node) { if (mini) put(i, mini, false); placeBubs(); return 0; }
      const b = put(i, node, true, { mini, to }), all = b.tall = b.h, say = node.querySelector('.bs');
      if (lead > 0 && node.querySelector('.bt') && say) {
        const up = say.offsetHeight + 6; b.e.classList.add('b-think'); size(b);
        b.id = setTimeout(() => { b.e.style.setProperty('--up', `${up}px`); b.e.classList.remove('b-think'); b.e.classList.add('b-said'); size(b); placeBubs(); }, lead);
      }
      placeBubs(); return all;
    },
    /* an agent that is being asked right now (live games): three dots */
    think(i, node) { if (i === dots) return; if (dots >= 0) drop(dots); if (i >= 0 && !bubs.get(i)?.full) { put(i, node, false); dots = i; } placeBubs(); },
    hush, noBubs,
    /* move the picture down until the bubble of player i fits over its head, as far as the one it talks to stays in sight */
    headroom(i, j = -1) {
      const b = bubs.get(i); if (!b || !b.full) return;
      const down = w.ahead(() => {
        const P = (k, y) => { const p = w.who[k].position; return w.project({ x: p.x, y, z: p.z }); }, [hx, hy] = P(i, 1.5), right = j < 0 || P(j, 1.5)[0] >= hx, x = within(hx - b.w * (j < 0 ? 0.5 : right ? 0.75 : 0.25), 10, w.w - b.w - 10);
        const top = Math.max(0, ...keepOut.filter((o) => o.y < w.h / 2 && x < o.x + o.w && o.x < x + b.w).map((o) => o.y + o.h)), floor = Math.min(w.h, ...keepOut.filter((o) => o.y >= w.h / 2).map((o) => o.y)), feet = Math.max(P(i, 0)[1], j < 0 ? 0 : P(j, 0)[1]);
        return Math.min(top + 8 + Math.max(b.tall, b.h) + 14 - hy, floor - 22 - feet);
      });
      if (down > 2) w.lower(down);
    },
    /* how many pixels lower on the screen player i stands than player j, once the camera is there */
    lower(i, j) { if (j < 0) return 0; const y = (k) => { const p = w.who[k].position; return w.project({ x: p.x, y: 0, z: p.z })[1]; }; return (y(i) - y(j)) * w.goal.zoom / w.view.zoom; },
    /* places the bubbles must leave free, and new sizes after a change of what they show */
    clear(rects) { keepOut = rects; bubs.forEach(size); placeBubs(); },

    /* between two rounds: everyone walks to their notebook and rewrites it; then the town folds, the page turns */
    review(next, ms) {
      settle(); noBubs(); quiet(w.dusk(true, Math.min(700, ms * 0.15))); near = true; w.look(0, -1.3, 1.42 * Math.min(wide, 1.2));
      next.forEach((b, i) => { w.who[i].visible = true; w.who[i].scale.setScalar(1); if (!w.desk[i]) return; quiet(w.toDesk(i, Math.min(560, ms * 0.12))); if (b) quiet(w.rewrite(i, b.v, b.words, ms * (0.7 + 0.06 * i))); });
    },
    async turn(ms = 1700) {
      settle(); w.away = {}; w.clearBits(); noPins(); noBubs(); home(); quiet(w.dusk(false, ms * 0.3)); w.pos = w.pos.map(() => 0);
      for (let i = 0; i < n; i++) { w.who[i].visible = true; w.who[i].scale.setScalar(1); }
      for (let i = 0; i < n; i++) { const p = w.spot(i, 0); quiet(w.jump(i, p.x, p.z, p.yaw, ms * 0.34)); }
      await w.fold(false, ms * 0.28); for (const sq in w.lots) w.own(+sq, -1, false);
      await w.turnPage(calm ? 1 : ms * 0.45); w.fold(true, ms * 0.4).catch(() => {});
    },
    pin, over, noPins,
  };
  return T;
}
