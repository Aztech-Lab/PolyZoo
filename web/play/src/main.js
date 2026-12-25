/* The director: reads one recorded run and stages it. Everything runs in the visitor's browser. */
import board from './board.json';
import { ask, CANCEL, cancelAll, clock, finishAll, retime, tween, wait } from './clock.js';
import { getLang, raw, setLang, t } from './text.js';
import { calm, PLAYER, World } from './world.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const RUNS = { ds_r3: 'DeepSeek V4.1 Flash', gm_r3: 'Gemma 4 31B' };
const L = 'ABCD';
const S = { run: 'ds_r3', data: null, notes: null, round: 0, ran: 0, mode: 'intro', score: [1500, 1500, 1500, 1500], you: 0, ai: 0, asked: 0, stage: 0, say: null, cardFn: null };
const Q = new URLSearchParams(location.search);
if (RUNS[Q.get('run')]) S.run = Q.get('run');
let world;

/* ------------------------------------------------------------------ words on screen */
const badge = (i) => { const b = el('b', 'who', L[i]); b.style.setProperty('--c', `var(--p${i})`); if (i === 2) b.classList.add('dk'); return b; };
/* text with {a}-style places filled by player badges */
function rich(node, key, vals = {}) {
  node.textContent = '';
  raw(key).split(/(\{\w+\})/).forEach((part) => {
    const m = /^\{(\w+)\}$/.exec(part);
    if (!m) { if (part) node.append(part); return; }
    const v = vals[m[1]]; node.append(v && v.p !== undefined ? badge(v.p) : String(v ?? ''));
  });
  return node;
}
const P = (i) => ({ p: i });
function narrate(key, vals) { S.say = [key, vals]; const n = $('say'); rich(n, key, vals); n.classList.remove('in'); void n.offsetWidth; n.classList.add('in'); }
function stage(k) { S.stage = k; [...$('loop').children].forEach((c, i) => c.classList.toggle('on', i === k)); }
function seats() {
  [...$('seats').children].forEach((b, i) => {
    b.querySelector('.pt').textContent = S.score[i].toLocaleString('en-US');
    b.querySelector('.vr').textContent = t('bookOf', { v: (world?.desk[i].v ?? 0) + 1 });
    b.querySelector('.nm').textContent = t('names')[i];
    b.setAttribute('aria-label', `${L[i]} ${t('names')[i]}, ${S.score[i]} ${t('points')}. ${t('book', { a: L[i] })}`);
  });
}
function setScore(next) {
  const from = S.score.slice(), fresh = next.slice();
  next.forEach((v, i) => { if (v !== from[i]) { const b = $('seats').children[i]; b.classList.remove('up', 'dn'); void b.offsetWidth; b.classList.add(v > from[i] ? 'up' : 'dn'); } });
  S.score = fresh; seats();
}
function track() {
  const box = $('track'); box.textContent = '';
  S.data.gens.forEach((_, g) => { const b = el('button', g < S.round ? 'past' : g === S.round ? 'now' : '', g + 1); b.type = 'button'; b.setAttribute('aria-label', t('round', { n: g + 1, all: S.data.gens.length })); if (g === S.round) b.setAttribute('aria-current', 'step'); b.onclick = () => begin(g); box.append(b); });
  $('round').textContent = t('round', { n: S.round + 1, all: S.data.gens.length });
}
/* short label that floats over a point in the town */
function pin(at, text, cls = '', ms = 1100) {
  const e = el('i', `pin ${cls}`, text); $('pins').append(e);
  const put = () => { const [x, y] = world.project(at()); e.style.translate = `${x}px ${y}px`; }; world.pins.add(put); put(); world.wake();
  const off = () => { world.pins.delete(put); e.remove(); };
  wait(ms).then(off, off);
}
const over = (i) => () => { const p = world.who[i].position; return { x: p.x, y: p.y + 1.6, z: p.z }; };
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const tone = (n) => (n > 0 ? 'good' : n < 0 ? 'bad' : '');

/* ------------------------------------------------------------------ the offer card */
const owners = () => world.owner;
const groupOf = (sq) => board.squares[sq].group;
function wouldComplete(who, gets) { return gets.map(groupOf).find((g) => board.groups[g].every((s) => owners()[s] === who || gets.includes(s)) && !board.groups[g].every((s) => owners()[s] === who)); }
function breaksUp(who, gives) { return gives.map(groupOf).find((g) => board.groups[g].every((s) => owners()[s] === who)); }
function goods(props, cash) {
  const f = document.createDocumentFragment();
  props.forEach((sq) => { const q = board.squares[sq], c = el('span', 'lot'); c.dataset.g = q.group; c.append(el('b', '', q.name), el('small', '', t('list', { p: q.price }))); f.append(c); });
  if (cash) f.append(el('span', 'cash', `$${cash}`));
  if (!props.length && !cash) f.append(el('span', 'none', t('nothing')));
  return f;
}
function quote(label, text, cls) { const q = el('blockquote', cls); q.append(el('cite', '', label), el('p', '', text)); q.lastChild.lang = 'en'; return q; }
function offerCard(k, picked, shown) {
  const c = $('card'), b = P(k.to); c.textContent = ''; c.hidden = false; c.style.setProperty('--c', `var(--p${k.from})`);
  c.append(rich(el('h2'), 'offer', { a: P(k.from), b }));
  if (!shown) c.append(quote(t('says'), k.say, 'say'));
  const d = el('div', 'deal'), g1 = el('div'), g2 = el('div');
  g1.append(rich(el('h3'), 'gets', { b }), goods(k.give, k.giveCash)); g2.append(rich(el('h3'), 'gives', { b }), goods(k.get, k.getCash)); d.append(g1, g2); c.append(d);
  const hint = (who, gets) => { const g = wouldComplete(who, gets); if (g) c.append(rich(el('p', 'hint'), 'completes', { p: board.squares[gets.find((s) => groupOf(s) === g)].name, x: P(who), g })); };
  if (!shown) {
    hint(k.to, k.give); hint(k.from, k.get);
    const br = breaksUp(k.to, k.get); if (br) c.append(rich(el('p', 'hint'), 'breaks', { b, g: br }));
  } else {
    const r = el('div', 'result'); const right = (k.d[1] > 0) === k.took;
    r.append(rich(el('strong', k.took ? 'took' : 'left'), k.took ? 'did1' : 'did0', { b }));
    const e = rich(el('span', 'eff'), 'effect', { b }); e.append(' ', el('b', tone(k.d[1]), signed(k.d[1]))); r.append(e); c.append(r);
    const v = picked === undefined ? (right ? 'a1' : k.took ? 'a0' : 'a00') : (picked === (k.d[1] > 0) ? (right ? 'r2' : 'r1') : (right ? 'r3' : 'r4'));
    c.append(el('p', `verdict ${right ? 'good' : 'bad'}`, t(v)));
    c.append(quote(t('thinks'), k.think2, 'think'), quote(t('says'), k.say2, 'say'));
  }
  return c;
}
async function talk(k, pace) {
  $('say').textContent = ''; S.say = null;
  world.lookAt([k.from, k.to], innerWidth < 820 ? 1.35 : 1.45); world.face(k.from, k.to); world.face(k.to, k.from);
  pin(over(k.from), '…', 'talk', 1500); world.nod(k.from, true);
  let picked;
  const c = offerCard(k); S.cardFn = () => {};
  if (k.d[1]) {                                              // the visitor may answer first
    const [answer, done] = ask(); const row = el('div', 'ask');
    row.append(rich(el('p'), 'q', { b: P(k.to) }));
    const y = el('button', 'yes', t('yes')), n = el('button', 'no', t('no')), w = el('button', 'plain'); rich(w, 'watch', { b: P(k.to) });
    [y, n, w].forEach((b) => { b.type = 'button'; }); y.onclick = () => done(true); n.onclick = () => done(false); w.onclick = () => done(undefined);
    const bar = el('i', 'fuse'); row.append(y, n, w, bar); c.append(row);
    const limit = 9000; bar.style.animationDuration = `${limit / clock.speed}ms`;
    picked = await Promise.race([answer, wait(limit)]);
    done();
  } else await wait(4500);
  if (picked !== undefined) { S.asked++; if (picked === (k.d[1] > 0)) S.you++; if (k.took === (k.d[1] > 0)) S.ai++; }
  offerCard(k, picked, true); if (S.asked) c.append(el('p', 'tally', t('tally', { u: S.you, m: S.ai, n: S.asked })));
  world.nod(k.to, k.took); pin(over(k.to), k.took ? '✓' : '✕', k.took ? 'ok' : 'no', 1600);
  return () => wait(Math.min(8000, 2600 + (k.think2.length + k.say2.length) * 10) * Math.max(0.8, pace));
}
function noCard() { $('card').hidden = true; S.cardFn = null; }

/* ------------------------------------------------------------------ one round */
function reset(g) {
  world.clearBits(); world.hidePage(); world.upright(); world.away = {};
  Object.keys(world.lots).forEach((sq) => world.own(+sq, -1, false));
  for (let i = 0; i < 4; i++) { world.who[i].visible = true; world.pos[i] = 0; }
  for (let i = 0; i < 4; i++) { world.stand(i, 0); const b = S.data.books[i][g]; world.setBook(i, g, b.w); }
  $('pins').textContent = ''; world.pins.clear(); noCard(); $('end').hidden = true;
  S.round = g; S.score = [1500, 1500, 1500, 1500]; seats(); track();
}
async function deal() {
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) { world.own(S.data.hands[i][k], i); await wait(110); }
}
const full = (g) => { const o = owners(); return board.groups[g].every((s) => o[s] === o[board.groups[g][0]] && o[s] >= 0); };
const bonus = (g) => Math.round(board.groups[g].reduce((a, s) => a + board.squares[s].price, 0) * 0.6);
async function maybeSet(sqs) {
  for (const g of new Set(sqs.map(groupOf))) if (full(g)) {
    const who = owners()[board.groups[g][0]];
    world.party(who, g); narrate('set', { a: P(who), g, b: bonus(g) }); await wait(1300);
  }
}
async function playRound(g, { talks = 9, pace = 1, first = false } = {}) {
  const G = S.data.gens[g], last = g === S.data.gens.length - 1; stage(0); S.mode = 'play';
  world.look(0, 0, 1);
  if (g === 0) { narrate('n0'); } else narrate(last ? 'nl' : 'n1', { n: g + 1, k: g });
  await wait(first ? 1500 : 700); await deal(); await wait(first ? 1500 : 900);
  if (first) { narrate('goal'); await wait(4200); narrate('going'); }
  let left = talks; const phone = innerWidth < 820;
  for (const e of G.ev) {
    const [k, a, b] = e;
    if (k === 'r') {
      if (phone) { const p = world.who[a].position; world.look(p.x * 0.55, p.z * 0.45, 1.5); }
      world.roll(a >= 0 ? e[2] : 0, e[3], 330 * pace); await wait(170 * pace); await world.walk(a, e[5], pace);
    } else if (k === 'b') {
      world.pay(a, -1, 90).catch(() => {}); world.own(b, a); if (pace > 0.5) narrate('buys', { a: P(a), p: board.squares[b].name, c: board.squares[b].price });
      await wait(420 * pace); await maybeSet([b]);
    } else if (k === 'y') {
      const to = e[3]; world.pay(a, to, b).catch(() => {}); pin(over(a), `−$${b}`, 'bad', 800); await wait((b > 40 ? 380 : 120) * pace);
    } else if (k === 'o') { world.own(a, b); }
    else if (k === 'x') { narrate('broke', { a: P(a) }); const m = world.who[a]; await tween(500, (u) => { m.scale.setScalar(1 - u * 0.98); }); m.visible = false; await wait(700); }
    else if (k === 'n') {
      if (e[3] >= 0 && left > 0) { left--; const read = await talk(G.talk[e[3]], pace); await read(); noCard(); world.look(0, 0, 1); await wait(250); }
      else { pin(over(a), '…', 'talk', 500); pin(over(b), '✕', 'no', 700); await wait(260 * pace); }
    } else if (k === 't') {
      const [, i, j, gp, gc, tp, tc, di, dj, n] = e; let read;
      const show = n >= 0 && left > 0;
      if (show) { left--; read = await talk(G.talk[n], pace); } else { if (phone) world.lookAt([i, j], 1.5); narrate('trade', { a: P(i), b: P(j) }); await wait(260 * pace); }
      const fly = [];
      gp.forEach((s, q) => fly.push(world.card(q, s, i, j))); tp.forEach((s, q) => fly.push(world.card(q + 3, s, j, i)));
      if (gc) fly.push(world.pay(i, j, gc)); if (tc) fly.push(world.pay(j, i, tc));
      await Promise.all(fly);
      gp.forEach((s) => world.own(s, j)); tp.forEach((s) => world.own(s, i));
      pin(over(i), signed(di), tone(di), 1500); pin(over(j), signed(dj), tone(dj), 1500);
      await wait(520 * pace); await maybeSet([...gp, ...tp]);
      if (read) { await read(); noCard(); }
      world.look(0, 0, 1);
    } else if (k === 's') setScore(e[1]);
  }
  setScore(G.score); world.look(0, 0, 1);
  if (G.win >= 0) { narrate('win', { a: P(G.win), s: G.score[G.win].toLocaleString('en-US') }); const m = world.who[G.win]; m.visible = true; world.burst({ x: m.position.x, y: 0.8, z: m.position.z }, confetti(G.win), 60, 1.3); world.nod(G.win, true); } else narrate('tie');
  await wait(2400);
}
const confetti = (i) => [PLAYER[i], 0xffffff, 0xffd35c, 0xbfe3de].map((h) => world.sun.color.clone().set(h));

/* ------------------------------------------------------------------ between rounds */
const worst = (g) => { const s = S.data.gens[g].score; return s.indexOf(Math.min(...s)); };
function changeCard(i, v, lastOne) {
  const c = $('card'); c.textContent = ''; c.hidden = false; c.style.setProperty('--c', `var(--p${i})`);
  c.append(rich(el('h2'), lastOne ? 'wrote' : 'wrote2', { a: P(i) }), quote('', S.data.books[i][v].c, 'note'));
}
async function rewriteScene(g, slow) {                      // g: the round just played
  noCard(); stage(1); narrate('rew'); world.dusk(true).catch(() => {});
  world.look(0, -1.3, innerWidth < 820 ? 1.5 : 1.55);
  for (let i = 0; i < 4; i++) { world.who[i].visible = true; world.toDesk(i).catch(() => {}); await wait(120); }
  await wait(slow ? 1300 : 700);
  stage(2); const w = worst(g); changeCard(w, g + 1, true);
  const ms = slow ? 6500 : 3200;
  await Promise.all([0, 1, 2, 3].map((i) => world.rewrite(i, g + 1, S.data.books[i][g + 1].w, ms + i * 260)));
  seats(); await wait(slow ? 4200 : 2200);
  noCard(); world.dusk(false).catch(() => {}); world.look(0, 0, 1); world.away = {};
}
async function newPage(g, quick) {                          // fold the town, turn the page, stand it up again
  const f = quick ? 0.5 : 1;
  await world.fold(false, 520 * f); await world.turnPage(calm ? 1 : 950 * f);
  const before = S.score;
  S.round = g; track();
  Object.keys(world.lots).forEach((sq) => world.own(+sq, quick ? S.end[g][sq] ?? -1 : -1, false));
  if (quick) setScore(S.data.gens[g].score); else { S.score = [1500, 1500, 1500, 1500]; seats(); void before; }
}
async function montage(from, to) {
  stage(0); narrate('fast'); world.look(0, 0, 1);
  for (let i = 0; i < 4; i++) world.toDesk(i, 420).catch(() => {});
  await wait(500);
  for (let g = from; g < to; g++) {
    await newPage(g, true); stage(0); await world.fold(true, 420);
    const w = S.data.gens[g].win; if (w >= 0) world.nod(w, true);
    await wait(260); stage(2);
    await Promise.all([0, 1, 2, 3].map((i) => world.rewrite(i, g + 1, S.data.books[i][g + 1].w, 620))); seats();
  }
  world.away = {};
}
async function home() { for (let i = 0; i < 4; i++) { world.who[i].visible = true; world.pos[i] = 0; } await Promise.all([0, 1, 2, 3].map((i) => { const p = world.spot(i, 0); return world.jump(i, p.x, p.z, p.yaw, 520); })); }

/* ------------------------------------------------------------------ the whole story */
async function run(fn) {
  cancelAll(); const id = ++S.ran;
  try { await fn(); } catch (e) { if (e !== CANCEL) throw e; if (id === S.ran) S.mode = 'idle'; }
}
function begin(from = 0) {
  document.body.dataset.view = 'play'; layout(); setPaused(false);
  if (from === 0) { S.you = S.ai = S.asked = 0; }
  world.dusk(false, 1).catch(() => {});
  run(async () => {
    const n = S.data.gens.length, end = n - 1; reset(from);
    await playRound(from, { first: from === 0, talks: 3, pace: from === 0 ? 0.62 : 0.7 });
    if (from < end) {
      await rewriteScene(from, true); await home(); await newPage(from + 1); await world.fold(true, 700);
      let g = from + 1;
      if (g < end) {
        await playRound(g, { talks: 1, pace: 0.34 }); await rewriteScene(g, false); g++;
        if (g < end) await montage(g, end);
        await home(); await newPage(end); await world.fold(true, 700);
        await playRound(end, { talks: 2, pace: 0.42 });
      } else await playRound(end, { talks: 3, pace: 0.62 });
    }
    finale();
  });
}
function finale() {
  noCard(); S.mode = 'end'; S.say = null; $('say').textContent = ''; stage(-1);
  const d = S.data, n = d.gens.length - 1, x = (v) => v.toFixed(2), e = $('end'); e.textContent = ''; e.hidden = false;
  e.append(el('h2', '', t('endH', { k: n })), chart(d));
  const ul = el('ul');
  ul.append(el('li', '', t('endBid', { a: x(d.bid[0]), b: x(d.bid[n]) })), el('li', '', t('endAsk', { a: x(d.ask[0]), b: x(d.ask[n]) })),
    el('li', '', t(d.avg[n] <= d.avg[0] * 1.03 ? 'endAvg0' : 'endAvg1', { a: d.avg[0], b: d.avg[n] })));
  e.append(ul);
  if (S.asked) e.append(el('p', 'tally', t('tally', { u: S.you, m: S.ai, n: S.asked })));
  const row = el('div', 'acts'), again = el('button', 'go', t('again')); again.type = 'button'; again.onclick = () => begin(0);
  const o = Object.keys(RUNS).find((r) => r !== S.run), other = el('button', 'ghost', t('other', { m: RUNS[o] })); other.type = 'button'; other.onclick = () => change(o);
  const all = el('a', 'ghost', t('full')); all.href = `../#run=${encodeURIComponent(d.run)}`;
  row.append(again, other, all); e.append(row, el('p', 'fine', t('endNote', { n: d.games, m: RUNS[S.run] })));
  world.look(0, 0, 1);
}
function chart(d) {
  const w = 320, h = 132, l = 6, r = 74, n = d.bid.length, top = Math.max(...d.ask, ...d.bid) * 1.05, X = (i) => l + (i / (n - 1)) * (w - l - r), Y = (v) => 10 + (1 - (v - 0.9) / (top - 0.9)) * (h - 30);
  const line = (a, c) => `<polyline class="${c}" points="${a.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/><circle class="${c}" cx="${X(n - 1)}" cy="${Y(a[n - 1])}" r="3.5"/><circle class="${c}" cx="${X(0)}" cy="${Y(a[0])}" r="3.5"/>`;
  const f = el('figure'); f.innerHTML = `<figcaption>${t('chart')}</figcaption><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${t('chart')}"><line class="ref" x1="${l}" x2="${w - r}" y1="${Y(1)}" y2="${Y(1)}"/>${line(d.ask, 'ask')}${line(d.bid, 'bid')}
<text x="${w - r + 9}" y="${Y(d.ask[n - 1]) + 4}">${t('sellers')}</text><text x="${w - r + 9}" y="${Y(d.bid[n - 1]) + 4}">${t('buyers')}</text><text class="mut" x="${w - r + 9}" y="${Y(1) + 4}">${t('listp')}</text>
<text class="mut" x="${l}" y="${h - 3}">1</text><text class="mut" x="${X(n - 1)}" y="${h - 3}" text-anchor="middle">${n}</text></svg>`;
  return f;
}

/* ------------------------------------------------------------------ notebooks */
async function openBook(i, v = world.desk[i].v) {
  const box = $('book'); S.bookAt = [i, v]; setPaused(true, true);
  if (!S.notes) { try { S.notes = await (await fetch(`${S.run}.notes.json`)).json(); } catch (_) { S.notes = null; } }
  const n = S.data.gens.length - 1; v = Math.min(v, n);
  box.style.setProperty('--c', `var(--p${i})`);
  rich($('bookT'), 'book', { a: P(i) });
  const pick = $('bookV'); pick.max = n; pick.value = v; pick.oninput = () => openBook(i, +pick.value);
  $('bookK').textContent = v ? t('ver', { k: v }) : t('ver0');
  const body = $('bookB'); body.textContent = ''; body.scrollTop = 0;
  if (!v) body.append(el('p', 'none', t('empty')));
  else if (!S.notes) body.append(el('p', 'none', t('fail')));
  else {
    const cut = (s) => s.match(/[^\n.;]+(?:\.(?=\d)[^\n.;]+)*[.;]?|\n/g) || [], key = (s) => s.toLowerCase().replace(/[^a-z0-9$%]+/g, ' ').trim();
    const old = new Set(cut(S.notes[i][v - 1]).map(key)), p = el('p', 'text'); p.lang = 'en';
    cut(S.notes[i][v]).forEach((s) => { if (s === '\n' || !key(s) || old.has(key(s)) || v === 1) p.append(s); else p.append(el('mark', '', s)); });
    body.append(p); $('bookN').hidden = v === 1;
  }
  if (!v) $('bookN').hidden = true;
  $('bookN').textContent = t('isNew'); $('bookX').setAttribute('aria-label', t('close'));
  if (!box.open) box.showModal();
}

/* ------------------------------------------------------------------ controls */
function setPaused(p, byBook) {
  if (p === clock.paused) return; S.byBook = !!byBook && p;
  retime(() => { clock.paused = p; }); document.body.classList.toggle('paused', p); label();
}
function setSpeed(s) { retime(() => { clock.speed = s; }); $('speed').textContent = `${s}×`; }
function label() { const p = clock.paused; $('pp').setAttribute('aria-label', t(p ? 'play' : 'pause')); $('pp').title = t(p ? 'play' : 'pause'); }
function layout() {
  const w = innerWidth, h = innerHeight, wide = w >= 820, intro = document.body.dataset.view === 'intro';
  const box = (id) => $(id).getBoundingClientRect();
  world.resize(w, h, wide ? { l: intro ? Math.min(w * 0.4, 500) : 372, r: 14, t: 62, b: intro ? 20 : 66 } : { l: 6, r: 6, t: intro ? 52 : box('seats').bottom + 6, b: intro ? box('intro').height * 0.96 : Math.min(h * 0.42, 330) });
}
function words() {
  document.documentElement.lang = getLang() === 'zh' ? 'zh' : 'en';
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  $('skip').setAttribute('aria-label', t('skip')); $('skip').title = t('skip'); $('speed').title = t('speed'); label(); seats();
  if (S.data) track(); if (S.say) rich($('say'), ...S.say); if (S.mode === 'end') finale();
}
async function load(name) {
  S.run = name; S.notes = null; S.data = await (S.first && name === S.first[0] ? S.first[1] : fetch(`${name}.json`).then((r) => { if (!r.ok) throw r; return r.json(); }));
  S.end = S.data.gens.map((G) => {                          // who owns what when each round ends
    const o = {}; S.data.hands.forEach((h, i) => h.forEach((s) => { o[s] = i; }));
    G.ev.forEach((e) => { if (e[0] === 'b') o[e[2]] = e[1]; else if (e[0] === 'o') o[e[1]] = e[2]; else if (e[0] === 't') { e[3].forEach((s) => { o[s] = e[2]; }); e[5].forEach((s) => { o[s] = e[1]; }); } });
    return o;
  });
}
async function change(name) { try { await load(name); } catch (_) { narrate('fail'); return; } begin(0); }

async function main() {
  S.first = [S.run, window.__story]; words();
  try { world = new World($('c'), board); } catch (_) {
    document.body.dataset.view = 'intro'; const p = $('real'); p.textContent = `${t('nogl')} `; const a = el('a', '', t('noglLink')); a.href = '../'; p.append(a); $('start').hidden = true; $('mins').hidden = true; return;
  }
  const go = $('start');
  layout(); world.flat(); addEventListener('resize', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe($('seats'));
  if (innerWidth < 820) { world.goal.zoom = world.view.zoom = 1.2; }
  world.fold(true, 1100).catch(() => {});
  $('lang').onclick = () => { setLang(getLang() === 'zh' ? 'en' : 'zh'); words(); layout(); };
  $('pp').onclick = () => setPaused(!clock.paused); $('skip').onclick = () => { setPaused(false); finishAll(); };
  $('speed').onclick = () => setSpeed({ 1: 2, 2: 4, 4: 1 }[clock.speed]);
  [...$('seats').children].forEach((b, i) => { b.onclick = () => S.data && openBook(i); });
  $('bookX').onclick = () => $('book').close(); $('book').addEventListener('close', () => { if (S.byBook) setPaused(false); });
  $('book').addEventListener('click', (e) => { if (e.target === $('book')) $('book').close(); });
  addEventListener('keydown', (e) => {
    if ($('book').open || e.metaKey || e.ctrlKey || e.altKey || document.body.dataset.view === 'intro') return;
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPaused(!clock.paused); } else if (e.key === 'ArrowRight') { setPaused(false); finishAll(); }
  });
  const tip = $('tip');
  const showTip = (x, y) => {
    const hit = S.data && document.body.dataset.view !== 'intro' ? world.pick(x, y) : null; world.canvas.style.cursor = hit && hit.lot === undefined ? 'pointer' : 'grab';
    if (!hit || hit.lot === undefined) { tip.hidden = true; return hit; }
    const q = board.squares[hit.lot], o = owners()[hit.lot] ?? -1, l = world.lots[hit.lot], [px, py] = world.project({ x: l.x, y: 1.3, z: l.z });
    tip.textContent = ''; tip.append(el('b', '', q.name), el('span', '', `${q.group} · $${q.price}`)); const w = el('span'); if (o < 0) w.textContent = t('free'); else rich(w, 'owned', { a: P(o) }); tip.append(w);
    tip.hidden = false; tip.style.translate = `${Math.max(80, Math.min(innerWidth - 80, px))}px ${Math.max(70, py)}px`; return hit;
  };
  world.onHover = (x, y) => showTip(x, y);
  world.onTap = (x, y) => { const hit = showTip(x, y); if (hit && (hit.who ?? hit.book) !== undefined) openBook(hit.who ?? hit.book); };
  try { await load(S.run); } catch (_) { $('real').textContent = t('fail'); go.hidden = true; return; }
  seats(); track(); go.disabled = false; go.onclick = () => begin(0); words();
  document.querySelector('#start [data-t]').textContent = t('start');
  if (Q.has('round')) begin(Math.max(0, Math.min(S.data.gens.length - 1, +Q.get('round') - 1 || 0)));
}
window.__play = { S, clock, begin, setSpeed, finishAll, openBook, finale, get world() { return world; } };
main();
