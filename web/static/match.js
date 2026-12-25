'use strict';
/* A match ("一局") is one whole self-improvement run: several rounds (generations). In every round the players play
   some tables at once, then each rewrites its notebook, the page turns, and the next round starts from scratch.
   This file plays a match round after round on one table, and connects the player (app.js) to the paper town
   (town.js, built from web/play/src/stage.js; the browser does all of it). Without 3D the flat board plays the same. */

const M = { id: null, data: null, gens: [], tables: [], table: 0, round: 0, cache: new Map(), seq: 0, open: 0, turns: 40, drag: null };
const T = { s: null, on: false, broken: false, load: null, key: '', last: null, deal: [], tall: 0, flat: localStorage.getItem('dealtable.flat') === '1', keep: 0 };
const HERE = new URL('.', document.currentScript.src).href;
const RUN_GAME = /^runs\/([^/]+)\/gen_(\d+)\/game_(\d+)\.json$/;
let BUBBLES = localStorage.getItem('dealtable.bubbles') !== '0';      // thoughts and decisions over the animals' heads, or in a card below
let PACE = localStorage.getItem('dealtable.pace') === 'full' ? 'full' : 'best';
const ANIMALS = { en: ['Alpaca', 'Bunny', 'Cat', 'Duck', 'Elephant', 'Fox'], zh: ['羊驼', '兔子', '猫', '鸭子', '大象', '狐狸'] };
const animalOf = (name) => (ANIMALS[LANG] || ANIMALS.en)[tokIdx(name)];
const seatOf = (name) => G.players.indexOf(name);

/* ------------------------------------------------------------------ the town: loading, layout */
function townReady() {
  if (T.flat || T.broken) return Promise.resolve(null);
  T.load = T.load || import(`${HERE}town.js`).then((m) => {
    T.s = m.createTown($('#townCanvas'), $('#pins'), $('#bubbles'));
    T.s.world.onHover = (x, y) => townTip(x, y);
    T.s.world.onTap = (x, y) => { const hit = townTip(x, y); if (hit && hit.lot === undefined) openNotes(hit.who ?? hit.book); };
    new ResizeObserver(layoutTown).observe($('#stage'));
    return T.s;
  }).catch((e) => { console.info('3D is not available, using the flat board:', e.message); T.broken = true; return null; });
  return T.load;
}
/* the feed, the roll counter and the deal banner live on the board that is showing */
function placeParts() {
  T.on = !!T.s && !T.flat;
  const table = $('#table');
  table.classList.toggle('town', T.on); table.classList.toggle('match', !!M.id);
  document.body.classList.toggle('town-on', T.on && !table.hidden);
  $('#stage').hidden = !T.on; $('#board').hidden = T.on;
  if (T.on) { $('#tabTalk').append($('#feed')); $('#rollSlot').append($('#rollCount')); $('#stage').append($('#banner')); }
  else { $('#center').append($('#feed'), $('#banner')); $('.center-head').prepend($('#rollCount')); hideCard(); }
  $('#talkTab').hidden = !T.on; $('#tableSel').hidden = $('#pace').hidden = !M.id;
  $('#viewBtn').hidden = T.broken; $('#viewBtn').setAttribute('aria-pressed', String(!T.on)); $('#bubBtn').hidden = !T.on;
  if (!T.on && !$('#tabTalk').hidden) setSideTab('chart');
}
function layoutTown() {
  const el = $('#stage'); if (!T.on || !el.clientWidth) return;
  T.s.resize(el.clientWidth, el.clientHeight, townRoom()); bubbleRoom();
}
function townRoom() {
  const c = $('#stageCard'), b = $('#banner'), head = $('.stage-head').offsetHeight, H = $('#stage').clientHeight, sky = Math.min(head * 0.3, H * 0.1),
    foot = getComputedStyle($('.deck-mid')).position === 'fixed' ? 0 : $('.deck-mid').offsetHeight + 10;     // playing sits at the foot of the board, on a phone in the bar below
  // two animals talking: just enough sky for the bubble of the one who speaks
  if (T.last && T.last.close && BUBBLES) {
    const need = narrow() ? 2 * (T.tall + ($('#stage').clientWidth < 700 ? head : 0) + 78) - H : 2 * (T.tall + 75) - T.last.low - H;
    return { l: 8, r: 8, t: Math.max(sky, Math.min(need, H * (narrow() ? 0.55 : 0.42))), b: 6 + foot };
  }
  const card = Math.max(c.hidden ? 0 : c.offsetHeight, b.hidden ? 0 : b.offsetHeight);
  T.keep = PACE === 'full' || !M.id ? Math.max(T.keep, card) : card;     // step by step a card shows all the time: keep its place free
  return { l: 8, r: 8, t: sky, b: Math.min((T.keep ? T.keep + 14 : 6) + foot, H * 0.5) };
}
const narrow = () => $('#stage').clientWidth < 560 || $('#stage').clientHeight < 600;      // little room: the camera looks at the speaker alone
const makeRoom = () => { if (T.on) T.s.room(townRoom()); };
/* the bubbles keep off the panel with the round and the two groups of controls */
function bubbleRoom() {
  if (!T.on) return;
  const s = $('#stage').getBoundingClientRect();
  T.s.clear([$('.stage-head'), $('.deck-mid'), $('.deck-end')].map((e) => e.getBoundingClientRect()).filter((r) => r.top < s.bottom && r.bottom > s.top).map((r) => ({ x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height })));
}
function townBoard() {
  const key = [G.board.layout, G.players.join(), LANG, M.id].join('|');
  if (T.key !== key) {
    T.key = key;
    T.s.load(G.board, { who: G.players.map(tokIdx), letters: G.players.map(letterOf), books: !!M.id, label: (g) => (LANG === 'zh' && GROUP_ZH[g] ? `${GROUP_ZH[g]}区` : g.toUpperCase()) });
  }
  layoutTown();
}
function syncTown(glide) {
  const st = G.st, owner = {};
  for (const [sq0, n] of Object.entries(st.owner)) owner[sq0] = seatOf(n);
  T.s.speed(G.speed);
  T.s.sync({ pos: G.players.map((n) => st.pl[n].pos), out: G.players.map((n) => st.pl[n].bankrupt), owner }, glide);
  if (glide) return;
  if (st.dice) T.s.dice(st.dice[0], st.dice[1]);
  if (M.id) T.s.books(G.players.map((n) => bookNow(n)));
}
function townTip(x, y) {
  const tip = $('#stageTip'), w = T.s.world, hit = T.on ? w.pick(x, y) : null;
  w.canvas.style.cursor = hit && hit.lot === undefined && M.id ? 'pointer' : 'grab';
  if (!hit) { tip.hidden = true; return null; }
  let at; tip.innerHTML = '';
  if (hit.lot !== undefined) {
    const s = sq(hit.lot), l = w.lots[hit.lot], o = G.st.owner[hit.lot], rent = G.st.rent[hit.lot], g = G.board.groups[s.group];
    at = { x: l.x, y: 1.3, z: l.z };
    tip.append(h('b', null, s.name), h('span', null, `${groupName(s.group)} · $${s.price}`),
      h('span', null, o ? t('ownedBy', { p: o }) : t('unowned')), h('span', null, t('setBonus', { b: Math.round(g.bonus * (G.bonusK ?? 1)) })));
    if (rent) tip.append(h('span', null, t('rentSoFar', { r: rent })));
  } else {
    const i = hit.who ?? hit.book, n = G.players[i], p = hit.who !== undefined ? w.who[i].position : w.deskAt[i];
    at = { x: p.x, y: hit.who !== undefined ? 1.9 : 0.5, z: p.z };
    tip.append(h('b', null, `${n} · ${animalOf(n)}`), h('span', null, `${t('score')} ${scoreOf(n)}`));
    if (M.id) tip.append(h('span', null, bookLabel(n)), h('span', null, t('clickBook')));
  }
  const [px, py] = w.project(at); tip.hidden = false;
  tip.style.translate = `${Math.max(90, Math.min(w.w - 90, px))}px ${Math.max(84, py)}px`;
  return hit;
}

/* ------------------------------------------------------------------ words on the stage */
function stageNote(text, ms = 9999) {
  if (ms / G.speed < 520) return;            // too quick to read
  const n = $('#stageNote'); if (n.textContent === text) return;
  n.textContent = text; n.classList.remove('in'); void n.offsetWidth; n.classList.add('in'); bubbleRoom();
}
function showCard(node, cls = '') {
  const c = $('#stageCard'); c.className = `stage-card ${cls}`; c.replaceChildren(node); c.hidden = false; $('#banner').hidden = true; makeRoom();
}
function hideCard() {
  const c = $('#stageCard'), was = !c.hidden || T.last; c.hidden = true; T.last = null; T.deal = []; if (T.on) { T.s.hush(); T.s.offer([]); } if (was) { makeRoom(); bubbleRoom(); }
}

/* ------------------------------------------------------------------ what an agent thinks, says and decides */
/* a long thought in a bubble: how it starts and where it ends up; the whole text opens with a click */
function gist(text) {
  const n = narrow() ? 85 : 135; if (text.length <= n * 2) return text;
  const a = text.slice(0, n), b = text.slice(-n), i = Math.max(a.lastIndexOf('. '), a.lastIndexOf('? '), a.lastIndexOf('! ')), j = b.search(/[.?!] +\S/);
  return `${i > n * 0.4 ? a.slice(0, i + 1) : a.slice(0, a.lastIndexOf(' '))} … ${j >= 0 && j < n * 0.65 ? b.slice(j + 1).trim() : b.slice(b.indexOf(' ') + 1)}`;
}
function bubbleNode(ev) {
  const msg = sayNode(ev), part = (c) => msg.querySelector(c), box = h('div', 'bub-in'), th = part('.thought'), bs = h('div', 'bs');
  if (th) { const bt = h('div', 'bt'), g = h('div', 'thought gist', gist(ev.thought)); th.classList.add('whole'); bt.append(g, th); box.append(bt); }
  ['.talk', '.action', '.deal'].forEach((c) => { const e = part(c); if (e) bs.append(e); });
  box.append(bs); box.title = t('bubbleMore');
  box.onclick = () => { pause(true); box.classList.toggle('open'); T.tall = box.offsetHeight; makeRoom(); bubbleRoom(); };
  return box;
}
/* what stays of it: only the decision */
function miniNode(ev) {
  const act = sayNode(ev).querySelector('.action'), box = h('div', 'mini-in'); box.append(act.querySelector('.tag'));
  if (ev.decision === 'buy') box.append(propChip(G.st.pl[ev.player].pos));
  else if (ev.deal && (ev.kind === 'SUBMIT_DEAL' || ev.kind === 'FLOAT_IDEA')) box.append(sideNodes(ev.deal.give, ev.deal.give_cash), h('span', 'to', '→'), sideNodes(ev.deal.get, ev.deal.get_cash));
  return box;
}
/* somebody's words, to be read now: over its head, or in the card below */
function showSay(ev, o, real) {
  T.last = { ev, ...o, low: T.s.lower(o.i, o.to) };
  if (!BUBBLES) { showCard(sayNode(ev), $('#thoughts').checked ? '' : 'hide-thoughts'); return; }
  $('#stageCard').hidden = true; $('#banner').hidden = true;
  const a = $('#thoughts').checked ? (ev.thought || '').length : 0, b = (ev.talk || '').length + 40;
  T.tall = T.s.talk(o.i, { node: bubbleNode(ev), mini: o.mini ? miniNode(ev) : null, to: o.to, lead: a && real > 900 ? real * Math.max(0.3, Math.min(0.5, a / (a + b * 2))) : 0 });
  makeRoom(); bubbleRoom(); if (o.close) T.s.headroom(o.i, narrow() ? -1 : o.to);
}
function setBubbles(on) {
  BUBBLES = on; localStorage.setItem('dealtable.bubbles', on ? '1' : '0'); $('#bubBtn').setAttribute('aria-pressed', String(on));
  if (!T.on) return;
  const l = T.last; T.s.noBubs(); if (l) showSay(l.ev, l, 0); renderThinking(); makeRoom();
}

/* ------------------------------------------------------------------ what an event looks like in the town */
const MOOD = { ACCEPT_DEAL: 'yes', BUY: 'yes', REJECT_DEAL: 'no', WALK_AWAY: 'no', IGNORE: 'no' };
function townSay(ev, ms, before) {
  const st = G.st, i = seatOf(ev.player); let to = -1;
  if (ev.decision === 'open') st.pair = ev.kind === 'PASS' ? null : [ev.player, ev.target || null];
  else if (ev.decision !== 'buy') {
    if (ev.target && ev.target !== ev.player) to = seatOf(ev.target);
    else if (st.pair) to = seatOf(st.pair[0] === ev.player ? st.pair[1] : st.pair[0]);
  }
  if (ev.decision === 'open' && ev.target) to = seatOf(ev.target);
  // what is on the table stays lit until it is done or gone: every lot in it, with the one who would get it
  if (ev.deal && (ev.kind === 'SUBMIT_DEAL' || ev.kind === 'FLOAT_IDEA')) T.deal = [...(ev.deal.give || []).map((s) => ({ sq: s, to })), ...(ev.deal.get || []).map((s) => ({ sq: s, to: i }))];
  else if (ev.decision === 'open') T.deal = [];
  const real = ms / G.speed, dull = ev.decision === 'open' && ev.kind === 'PASS', solo = BUBBLES && narrow(), close = real > 900 && (solo || (ev.decision !== 'buy' && ev.kind !== 'PASS'));
  if (BUBBLES && real < 350 && !dull) T.s.talk(i, { mini: miniNode(ev) });      // too quick to read: only the decision
  if (ms < 60) return;
  T.s.say({ i, to, mood: MOOD[ev.kind] || 'talk', close, mark: !BUBBLES, solo, lots: T.deal.map((d) => d.sq) });
  if (real < 350) return;
  T.s.offer(T.deal, Math.min(800, ms * 0.3));
  if (ev.decision === 'open' && ev.kind !== 'PASS') stageNote(t('negOpen', { p: ev.player }));
  showSay(ev, { i, to, close, mini: !dull }, real);
}
function townSets(before, ms) {
  G.players.forEach((n) => completeSets(n).filter((g) => !before[n].includes(g)).forEach((g) => {
    T.s.party(seatOf(n), g);
    stageNote(t('nSet', { p: n, g: groupName(g), b: Math.round(G.board.groups[g].bonus * (G.bonusK ?? 1)) }));
  }));
}
const setsNow = () => Object.fromEntries(G.players.map((n) => [n, completeSets(n)]));

/* ------------------------------------------------------------------ highlights: what is worth a close look */
/* Played in full, one round takes about a quarter of an hour. In the highlights the dice run fast, small talk is
   skipped (it stays in the Talk tab), and the round's one to three most telling negotiations are shown in full:
   those that complete a set, or where one side gains or loses most. */
function planRound(events, round, rounds) {
  const plan = {}, owner = {}, talks = []; let cur = null;
  const has = (n, g) => G.board.groups[g].members.every((m) => owner[m] === n);
  const sets = () => G.players.reduce((a, n) => a + Object.keys(G.board.groups).filter((g) => has(n, g)).length, 0);
  events.forEach((ev, i) => {
    if (ev.type === 'deal') { Object.entries(ev.hands || {}).forEach(([n, p]) => p.forEach((s) => { owner[s] = n; })); plan[i] = 1900; }
    else if (ev.type === 'roll') plan[i] = 460;
    else if (ev.type === 'buy') { owner[ev.square] = ev.player; plan[i] = 280; }
    else if (ev.type === 'pay') plan[i] = ev.amount >= 60 ? 420 : 200;
    else if (ev.type === 'pass_buy' || ev.type === 'trade_refused') plan[i] = 0;
    else if (ev.type === 'cant_afford') plan[i] = 120;
    else if (ev.type === 'negotiation') cur = { says: [], score: 0, trades: [], ends: -1 };
    else if (ev.type === 'say') {
      plan[i] = 0;
      if (cur && ev.kind !== 'PASS') { cur.says.push(i); cur.score += 6; plan[i] = cur.says.length === 1 ? 170 : 0; }
    } else if (ev.type === 'trade') {
      const n0 = sets(); ev.give_props.forEach((s) => { owner[s] = ev.target; }); ev.get_props.forEach((s) => { owner[s] = ev.initiator; });
      plan[i] = 980;
      if (cur) { cur.trades.push(i); cur.score += Math.abs(ev.initiator_delta) + Math.abs(ev.target_delta) + (sets() > n0 ? 400 : 0) + (Math.min(ev.initiator_delta, ev.target_delta) < 0 ? 120 : 0); }
    } else if (ev.type === 'negotiation_end') {
      plan[i] = ev.outcome === 'deal' || ev.outcome === 'declined' ? 0 : 110;
      if (cur) { cur.ends = i; if (cur.says.length) talks.push(cur); cur = null; }
    } else if (ev.type === 'bankrupt') (ev.properties || []).forEach((s) => { owner[s] = ev.to; });
  });
  const keep = round === 0 ? 3 : round === rounds - 1 ? 2 : 1;
  talks.sort((a, b) => b.score - a.score).slice(0, keep).forEach((k) => {
    const show = k.says.length > 3 ? [k.says[0], ...k.says.slice(-2)] : k.says;
    show.forEach((i) => { plan[i] = Math.min(5600, 1500 + ((events[i].talk || '').length + (events[i].thought || '').length * 0.7) * 17); });
    k.trades.forEach((i) => { plan[i] = 2800; }); if (k.ends >= 0 && !k.trades.length) plan[k.ends] = 700;
  });
  return plan;
}

/* ------------------------------------------------------------------ a match */
const gameOf = (round, table = M.table) => M.data.games.find((g) => g.gen === M.gens[round] && g.game === M.tables[table]);
const versionAt = (name, round) => { const g = gameOf(Math.min(round, M.gens.length - 1)); return g && g.versions ? g.versions[name] ?? 0 : 0; };
const bookOf = (name, v) => (M.data.lineages[name] || []).find((x) => x.v === v) || { v, words: 0, notes: '', change: '', changed: 0 };
/* the notebook in hand now: after the rewrite it is already the next round's */
const bookNow = (name) => bookOf(name, versionAt(name, M.round + (G.st && G.st.wrote ? 1 : 0)));
const bookShort = (name) => t('bookIs', { v: vlabel(bookNow(name).v) });
const bookLabel = (name) => { const b = bookNow(name); return t(b.words ? 'bookV' : 'bookEmpty', { v: vlabel(b.v), n: b.words }); };
const lastRound = () => M.round >= M.gens.length - 1;

async function openMatch(id, o = {}) {
  stopLivePolling(); const hash = location.hash, op = ++M.open; let data;
  try { [data] = await Promise.all([getRun(id), townReady()]); } catch (e) { toast(t('error', { msg: e.message })); showLobby(); return; }
  if (location.hash !== hash || op !== M.open) return;
  takeRun(id, data);
  if (!M.gens.length) { toast(t('noGames')); leaveMatch(); showLobby(); return; }
  M.table = Math.max(0, M.tables.indexOf(o.t ? +o.t - 1 : M.tables[0]));
  M.round = Math.max(0, Math.min(M.gens.length - 1, (+o.r || 1) - 1)); M.cache.clear();
  let game; try { game = await roundGame(M.round); } catch (e) { toast(t('error', { msg: e.message })); leaveMatch(); showLobby(); return; }
  if (location.hash !== hash || op !== M.open) return;
  G.live = null; $('#liveDot').hidden = true; $('#stopLive').hidden = true; G.meta = { kind: 'match', ...game.meta, settings: game.settings };
  const at = o.at !== undefined ? Math.max(0, +o.at || 0) : null;
  setupTable(game.meta.board, game.meta.players); tableOptions();
  enterRound(game);
  // a link to the end of a round stays there
  if (at) { seekRoll(Math.min(at, G.rollIdx.length)); if (G.idx < G.events.length) play(); } else { afterApply(true); await openTown(++M.seq); }
}
function takeRun(id, data) {
  M.id = id; M.data = data; M.turns = data.summary.turns || 40;
  M.gens = [...new Set(data.games.map((g) => g.gen))].sort((a, b) => a - b);
  M.tables = [...new Set(data.games.map((g) => g.game))].sort((a, b) => a - b);
}
/* the pop-up town stands up, then the play starts */
async function openTown(seq) {
  if (T.on) { G.playing = true; updatePlayBtn(); await T.s.rise(850); if (seq !== M.seq || !G.playing || $('#table').hidden) return; }
  play();
}
function leaveMatch() { if (!M.id) return; M.seq++; M.id = null; M.data = null; M.cache.clear(); }
function roundGame(k) {
  const g = gameOf(k); if (!g) return Promise.reject(new Error(t('noGamesGen')));
  if (!M.cache.has(g.id)) M.cache.set(g.id, api(`/api/game?id=${encodeURIComponent(g.id)}`).catch((e) => { M.cache.delete(g.id); throw e; }));
  return M.cache.get(g.id);
}
function enterRound(game) {
  const n = M.gens.length;
  G.meta = { kind: 'match', ...game.meta, settings: game.settings };
  takeTimeline(game, [lastRound() ? { type: 'match_over', turn: M.turns } : { type: 'rewrite', turn: M.turns }]);
  G.plan = PACE === 'best' ? planRound(G.events, M.round, n) : null;
  $('#tableSel').value = String(M.table);
  history.replaceState(null, '', `#match=${encodeURIComponent(M.id)}&r=${M.round + 1}&t=${M.tables[M.table] + 1}`);
  if (!lastRound()) setTimeout(() => { if (M.id && !lastRound()) roundGame(M.round + 1).catch(() => {}); }, 1500);
}
/* go to a round: at a dice roll, or (turn) by folding the town and turning the page */
async function loadRound(k, { at = null, turn = false } = {}) {
  if (!M.id) return;
  const seq = ++M.seq; k = Math.max(0, Math.min(M.gens.length - 1, k)); clearTimeout(G.timer);
  let game, got = false;
  const slow = setTimeout(() => { if (seq === M.seq && !got) stageNote(t('loadingRound')); }, turn ? 2600 : 500);
  try {
    const jobs = [roundGame(k).then((x) => { got = true; return x; })];
    if (turn && T.on) { hideCard(); stageNote(t('turning')); T.s.speed(G.speed); jobs.push(T.s.turn(2000).catch(() => {})); }
    [game] = await Promise.all(jobs);
  } catch (e) { if (seq === M.seq) { pause(true); toast(t('error', { msg: e.message })); } return; } finally { clearTimeout(slow); }
  if (seq !== M.seq || !M.id) return;
  M.round = k; enterRound(game);
  if (turn && T.on) T.s.books(G.players.map((n) => bookNow(n)));      // playing on, the notebooks are right already; starting over, they are not
  if (at) seekRoll(Math.min(at, G.rollIdx.length)); else afterApply(!turn);
  if (G.playing) tick();
}
function setTable(k) { const at = rollsDone(); M.table = k; loadRound(M.round, { at }); }
function setPace(p) {
  PACE = p; localStorage.setItem('dealtable.pace', p); T.keep = 0;
  if (M.id && G.events.length) G.plan = p === 'best' ? planRound(G.events, M.round, M.gens.length) : null;
}

/* ------------------------------------------------------------------ between two rounds */
function rewriteNode() {
  const box = h('div', 'rewrite');
  G.players.forEach((n) => {
    const v0 = versionAt(n, M.round), v1 = versionAt(n, M.round + 1), b = bookOf(n, v1), c = h('button', 'rw'); c.type = 'button';
    const head = h('div', 'rw-head'); head.append(avatar(n), h('b', null, `${vlabel(v0)} → ${vlabel(v1)}`));
    const p = h('p', null, v1 === v0 ? t('keptNotes') : b.change || t('wordsN', { n: b.words })); if (v1 !== v0) p.lang = 'en';
    c.append(head, p, h('small', null, v1 === v0 ? '' : t('changedN', { n: b.changed || b.words })));
    c.onclick = () => openNotes(seatOf(n), v1); box.append(c);
  });
  return box;
}
function applyRewrite(anim, feed, ms) {
  G.st.wrote = true; G.st.current = null;
  if (feed) {
    feedAdd(h('div', 'divider', t('rewriteHead')));
    G.players.forEach((n) => { const b = bookNow(n), line = noteLine([who(n), ` → ${vlabel(b.v)}: `]); const x = h('span', null, b.change || t('keptNotes')); x.lang = 'en'; line.append(x); feedAdd(line); });
  }
  if (!anim) return;
  stageNote(t('nRewrite', { n: M.tables.length }));
  if (!T.on) return;
  T.last = null; T.s.review(G.players.map((n) => { const v0 = versionAt(n, M.round), b = bookNow(n); return b.v === v0 ? null : b; }), ms);
  showCard(rewriteNode(), 'wide');
}
function roundIntro() {
  if (!M.id) return t('nGame', { n: G.players.length });
  if (M.round) return t('nRound', { n: M.round + 1 });
  const w = bookNow(G.players[0]).words;
  return t(w ? 'nFirstRule' : 'nFirst', { n: G.players.length });
}

/* ------------------------------------------------------------------ the bar of rounds */
function tableOptions() {
  const s = $('#tableSel'); s.innerHTML = '';
  if (M.id) M.tables.forEach((g, i) => { const o = h('option', null, t('tableN', { n: g + 1 })); o.value = String(i); s.append(o); });
  if (M.id) s.value = String(M.table);
}
function renderRounds() {
  const box = $('#rounds'); box.hidden = !M.id; if (!M.id) return;
  const n = M.gens.length, frac = G.rollIdx.length ? rollsDone() / G.rollIdx.length : 0;
  if (box.children.length !== n) { box.innerHTML = ''; for (let i = 0; i < n; i++) { const c = h('span', 'rnd'); c.append(h('i'), h('b', null, String(i + 1))); box.append(c); } }
  [...box.children].forEach((c, i) => {
    c.classList.toggle('now', i === M.round); c.classList.toggle('past', i < M.round);
    c.firstChild.style.width = i < M.round ? '100%' : i === M.round ? `${frac * 100}%` : '0';
  });
}
function updateMatchScrub() {
  const s = $('#scrub'), n = M.gens.length, R0 = M.turns, done = rollsDone();
  const inRound = Math.round((done / Math.max(1, G.rollIdx.length)) * R0);
  s.max = String(n * R0); if (!M.drag) s.value = String(M.round * R0 + (lastRound() ? inRound : Math.min(R0 - 1, inRound)));
  $('#scrubLabel').textContent = `${done} / ${G.rollIdx.length}`;
  s.setAttribute('aria-valuetext', `${t('roundOf', { n: M.round + 1, all: n })}, ${done} / ${G.rollIdx.length}`);
  renderRounds();
}
function scrubMatch() {
  const v = +$('#scrub').value, R0 = M.turns, k = Math.min(M.gens.length - 1, Math.floor(v / R0)); let roll = Math.round(v - k * R0);
  const click = M.drag && !M.drag.moved;
  if (click && k !== M.round) roll = 0;                // a click on another round starts it from the beginning
  if (!click) pause(true);
  clearTimeout(scrubMatch.timer);
  if (k === M.round) { seekRoll(Math.min(roll, G.rollIdx.length)); return; }
  $('#stageRound').textContent = t('roundOf', { n: k + 1, all: M.gens.length });
  scrubMatch.timer = setTimeout(() => loadRound(k, { at: roll || null }), click ? 0 : 140);
}

/* ------------------------------------------------------------------ what the players learn: the price they offer */
/* In self-play the scores say little about progress: everybody improves at once, and one's gain is often another's loss. What
   changes is how much they offer for somebody else's land, as a multiple of its list price (median of the round, all tables). */
const allDecisions = (k) => (M.data.decisions || []).find((r) => r.lineage === 'all' && r.generation === M.gens[k]) || {};
const bidsByRound = () => M.gens.map((_, k) => allDecisions(k).bid_x ?? null);
function renderGauge() {
  const box = $('#gauge'), key = M.id ? [M.id, M.round, M.gens.length, LANG].join('|') : ''; if (box.dataset.key === key) return;
  const was = box.dataset.key || ''; box.dataset.key = key;
  const v = M.id ? bidsByRound() : [], now = v[M.round], seen = v.filter((x) => x !== null); box.hidden = now === undefined || now === null;
  if (box.hidden) { box.innerHTML = ''; bubbleRoom(); return; }
  const lo = Math.min(0.9, ...seen.map((x) => x - 0.1)), hi = Math.max(1.5, ...seen) + 0.1, at = (x) => `${((x - lo) / (hi - lo)) * 100}%`;
  if (was.split('|')[0] !== M.id || was.split('|')[3] !== LANG || !box.firstChild) {
    box.innerHTML = ''; box.title = t('ind_bid_x_d');
    const bar = h('div', 'g-bar'), mark = (cls, x, text) => { const e = h('i', cls); e.style.left = at(x); if (text) e.append(h('small', null, text)); bar.append(e); return e; };
    mark('g-list', 1, t('gList')); v.forEach((x, k) => { if (x !== null) mark('g-dot', x).dataset.k = k; }); mark('g-now', now);
    box.append(h('p', 'g-text'), bar);
  }
  box.querySelector('.g-text').innerHTML = ''; const [a, b] = t('gText', { x: '|' }).split('|'); box.querySelector('.g-text').append(a, h('b', null, now.toFixed(2)), b);
  box.querySelectorAll('.g-dot').forEach((e) => { const k = +e.dataset.k; e.classList.toggle('on', k < M.round); e.innerHTML = ''; if (!k && M.round && Math.abs(v[0] - 1) * 100 / (hi - lo) > 24) e.append(h('small', null, t('roundN', { n: 1 }))); });
  box.querySelector('.g-now').style.left = at(now); bubbleRoom();
}
/* the same over the whole match, for the last card */
function learnNode() {
  const v = bidsByRound(), a = v[0], b = v[v.length - 1]; if (a == null || b == null) return null;
  const box = document.createDocumentFragment(), words = h('div'), W = 230, H = 84, seen = v.filter((x) => x !== null), hi = Math.max(1.5, ...seen) + 0.08, lo = Math.min(0.95, ...seen) - 0.05;
  const x = (k) => 8 + (k / Math.max(1, v.length - 1)) * (W - 52), y = (n) => H - 8 - ((n - lo) / (hi - lo)) * (H - 20), svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'learn-line', 'aria-hidden': 'true' });
  svgEl('line', { x1: 0, x2: W - 40, y1: y(1), y2: y(1), class: 'l-list' }, svg); svgText(svg, W - 36, y(1) + 4, t('gList'), 'l-text');
  svgEl('path', { d: v.map((n, k) => (n === null ? '' : `${k && v[k - 1] !== null ? 'L' : 'M'}${x(k).toFixed(1)} ${y(n).toFixed(1)}`)).join(''), class: 'l-path' }, svg);
  [0, v.length - 1].forEach((k) => svgEl('circle', { cx: x(k), cy: y(v[k]), r: 3.5, class: 'l-dot' }, svg));
  words.append(h('b', null, `${a.toFixed(2)}× → ${b.toFixed(2)}×`), h('p', null, t(Math.abs(b - a) < 0.05 ? 'finSame' : b < a ? 'finLess' : 'finMore', { a: a.toFixed(2), b: b.toFixed(2) })));
  box.append(words, svg); return box;
}

/* ------------------------------------------------------------------ side panel: rounds as candles */
function matchCandles(name, upTo) {
  const s = (M.data.summary.per_lineage[name] || []).filter((x) => M.gens.indexOf(x.gen) >= 0 && M.gens.indexOf(x.gen) < upTo);
  return lineageCandles(s, tableMeans(M.data.summary), changedMap(M.data, name));
}
/* both charts, one under the other, in the height the panel has */
function chartRow() {
  const n = G.players.length, H = $('#tabChart').clientHeight; if (innerWidth <= 1000 || !H) return 32;
  return Math.max(17, Math.min(40, Math.floor((H - 24 - 54 - 64 - 20 * (n - 1)) / (2 * n))));
}
const roundsDone = () => M.round + (G.st.over ? 1 : 0);
function renderMatchChart() {
  const box = $('#matchChart'); box.hidden = $('#capMatch').hidden = !M.id; if (!M.id) return;
  const rows = G.players.map((n) => ({ name: n, short: letterOf(n), tok: tokIdx(n), color: 'var(--ink)', items: matchCandles(n, roundsDone()) }));
  $('#capMatch').textContent = t('capMatch', { n: M.tables.length });
  multiCandles(box, { rows, slots: Math.max(M.gens.length, 8), start: 1500, rowH: chartRow(), current: M.round, tipTitle: (k) => t('roundOf', { n: k + 1, all: M.gens.length }),
    onPick: (k) => { if (k < M.gens.length) loadRound(k); } });
}

/* ------------------------------------------------------------------ the notebook */
function openNotes(i, v) {
  if (!M.id) return; const name = G.players[i], d = $('#notesDlg'), all = M.data.lineages[name] || []; if (!all.length) return;
  if (v === undefined) v = bookNow(name).v;
  const at = Math.max(0, all.findIndex((x) => x.v === v)), b = all[at], prev = all[at - 1];
  if (!d.open) { d.dataset.resume = G.playing ? '1' : ''; pause(); }
  const title = $('#notesT'); title.innerHTML = ''; title.append(avatar(name), document.createTextNode(` ${t('notesOf', { p: name })}`));
  const r = $('#notesR'); r.max = String(all.length - 1); r.value = String(at); r.oninput = () => openNotes(i, all[+r.value].v);
  $('#notesV').textContent = `${vlabel(b.v)} · ${t('wordsN', { n: b.words })}`;
  $('#notesC').textContent = b.v === 0 ? (b.words ? t('seedNote') : t('rootNote')) : b.change || ''; $('#notesC').lang = b.v === 0 ? LANG : 'en';
  const body = $('#notesB'); body.innerHTML = ''; body.lang = 'en'; body.scrollTop = 0;
  if (!b.notes) body.append(h('span', 'muted', t('emptyNotes')));
  else if (prev && prev.notes) wordDiff(prev.notes, b.notes).forEach((p) => body.append(p.op === 'eq' ? document.createTextNode(p.text) : h(p.op === 'add' ? 'ins' : 'del', null, p.text)));
  else body.textContent = b.notes;
  if (!d.open) d.showModal();
}

/* ------------------------------------------------------------------ the end of a match */
function matchSummary(table) {
  const s = M.data.summary, n = M.gens.length, first = M.gens[0], last = M.gens[n - 1], mean = (p, g) => ((s.per_lineage[p] || []).find((x) => x.gen === g) || {}).mean;
  $('#overTitle').textContent = t('matchDone', { n });
  const head = h('tr'); ['', t('colPlayer'), t('roundN', { n: 1 }), t('roundN', { n }), t('oChg'), t('colWords')].forEach((x) => head.append(h('th', null, x))); table.append(head);
  const rows = G.players.map((p) => ({ p, a: mean(p, first), b: mean(p, last) })).sort((x, y) => y.b - x.b);
  rows.forEach((r, i) => {
    const tr = h('tr', i ? '' : 'win'), pc = h('td'), d = Math.round(r.b - r.a); pc.append(avatarInline(r.p), document.createTextNode(` ${r.p} · ${animalOf(r.p)}`));
    tr.append(h('td', null, String(i + 1)), pc, h('td', null, String(Math.round(r.a))), h('td', null, String(Math.round(r.b))), h('td', `chg ${d >= 0 ? 'up' : 'down'}`, `${d >= 0 ? '+' : '−'}${Math.abs(d)}`), h('td', null, String(bookOf(r.p, versionAt(r.p, n - 1)).words)));
    table.append(tr);
  });
  const learn = learnNode(); $('#overLearn').hidden = !learn; if (learn) $('#overLearn').replaceChildren(learn);
  const a = allDecisions(0), b = allDecisions(n - 1), box = $('#overFacts');
  if (a.lineage && b.lineage) {
    [['finAsk', 'ask_x'], ['finLost', 'lost_score']].forEach(([k, f]) => {
      const show = (v) => (f === 'lost_score' ? String(Math.round(v)) : (+v).toFixed(2));
      if (a[f] != null && b[f] != null) box.append(h('li', null, t(k, { a: show(a[f]), b: show(b[f]) })));
    });
  }
  box.append(h('li', 'muted', t('finNote', { n: M.tables.length })));
}
