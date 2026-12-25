/* Time for the whole game: tweens (need frames) and waits (need none).
   The render loop runs only while a tween is alive, so a scene that stands still costs nothing. */
export const CANCEL = Symbol('cancel');
export const clock = { speed: 1, paused: false, wake: () => {} };
const tweens = new Set();
const waits = new Set();

export const ease = {
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t,
  back: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
  lin: (t) => t,
};

export function tween(ms, fn, e = ease.io) {
  return new Promise((res, rej) => { tweens.add({ ms: Math.max(1, ms), t: 0, fn, e, res, rej }); clock.wake(); });
}
/* fire and forget */
export const go = (ms, fn, e) => { tween(ms, fn, e).catch(() => {}); };

function arm(w) {
  if (clock.paused || w.left === Infinity) return;
  w.from = performance.now(); w.rate = clock.speed;
  w.id = setTimeout(() => { waits.delete(w); w.res(); }, w.left / w.rate);
}
function disarm(w) {
  if (!w.id) return;
  clearTimeout(w.id); w.id = 0;
  w.left = Math.max(0, w.left - (performance.now() - w.from) * w.rate);
}
export function wait(ms) {
  return new Promise((res, rej) => { const w = { left: ms, res, rej, id: 0 }; waits.add(w); arm(w); });
}
/* wait for the visitor; `done(value)` ends it */
export function ask() {
  let done;
  const p = new Promise((res, rej) => {
    const w = { left: Infinity, res, rej, id: 0 };
    waits.add(w);
    done = (v) => { waits.delete(w); res(v); };
  });
  return [p, done];
}
export function retime(change) { waits.forEach(disarm); change(); waits.forEach(arm); clock.wake(); }
export function cancelAll() {
  const all = [...tweens, ...waits]; waits.forEach(disarm); tweens.clear(); waits.clear();
  all.forEach((x) => x.rej(CANCEL));
}
/* jump to the end of whatever is going on */
export function finishAll() {
  const tw = [...tweens], wt = [...waits]; waits.forEach(disarm); tweens.clear(); waits.clear();
  tw.forEach((x) => { x.fn(1); x.res(); });
  wt.forEach((x) => x.res());
  clock.wake();
}
export const busy = () => tweens.size > 0 && !clock.paused;
export function step(dt) {
  if (clock.paused) return;
  for (const x of [...tweens]) {
    if (!tweens.has(x)) continue;
    x.t = Math.min(1, x.t + (dt * clock.speed) / x.ms);
    x.fn(x.e(x.t));
    if (x.t >= 1) { tweens.delete(x); x.res(); }
  }
}
