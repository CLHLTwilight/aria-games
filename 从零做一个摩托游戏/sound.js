// 声音。配乐三层跟着局面走：平时一层，和人并排两层，最后一段或者抢第一时三层。音效跟着 G.fx 里发生的事放。
// 播放在 ./sound/ 里。双击打开时读不到，就安静地玩。按 M 静音
// 录像时放好 globalThis.FILM_AUDIO = { Music, Sfx }（用法和 ./sound/ 里的一样，只记账不出声）：每次用到声音的时候才去看有没有它，什么时候放进来都行；
// 有它就算声音已经打开，不等按键，也不看声音设备。SOUND.make() 能再开一份，状态各归各的
(() => {
'use strict';
const { clamp, lerp } = globalThis.MOTO, none = { stop() {}, gain() {}, rate() {} }, all = new Set(), DIR = './sound/audio/';
// 接舷战里的事，用现成的音效拼
const WILD_SND = { duel: [['swing', { v: .8 }]], leap: [['throw', {}], ['fling', { v: .7 }]], aboard: [['hook', {}]], tug: [['clang', { v: .8 }]], steal: [['yank', {}], ['yelp', { wait: .05 }], ['rank_up', { wait: .25 }]], thrown: [['yelp', { rate: 1.25, v: .6 }], ['fling', { v: .5 }]], foehop: [['fling', { v: .6 }]], flew: [['yelp', {}], ['dodge', {}]], onme: [['mount', {}], ['yelp', { rate: 1.2, v: .7 }]], polite: [['rank_up', {}]], climb: [['fling', { v: .8 }]], drive: [['mount', {}]], getoff: [['mount', {}]], flung: [['crash', {}]], slip: [['brake', { v: .7 }]], parcel: [['step_road', {}]], scan: [['count', {}], ['count', { wait: .4 }]], bike: [['go', { v: .7 }]], horn2: [['horn', {}]] };
// 开场的几下
const IN = { pot: ['teapot'], strap: ['full'], pass: ['pass'], hop: ['mount'] };

function make() {
  let film = false, M = null, M2 = null, S = null, Mod = null, tuneFor = 'moto', ok = false, woke = false, mute = false, E = {}, seen = 0, lv = 1, lvT = 0, G0 = null, last = {}, cars = new WeakSet(), horns = new WeakSet(), tells = new Map(), step = 0, streak = 0;
  const play = (n, o) => ok && woke && !mute ? S.play(n, o) || none : none;
  const ready = (async () => {
    if (globalThis.FILM_AUDIO || typeof location === 'undefined' || location.protocol === 'file:') return; try { const X = { ...(await import('./sound/music.js')), ...(await import('./sound/sfx.js')) }, m = new X.Music(DIR), f = new X.Sfx(DIR, () => m.audio()); await Promise.all([f.load('moto'), m.load('moto')]); if (film) return; Mod = X; M = m; S = f; M.vol = .5; S.volume(.85); ok = true; if (woke) begin(); } catch (e) { if (!film) M = S = null; }
  })();
  // 录像用的那份在不在：在就当场换上
  function hook() {
    const X = globalThis.FILM_AUDIO; if (!X || film === X) return; if (ok) { quiet(); M.stop(0); if (M2) M2.stop(0); } film = X; Mod = X; M2 = null; tuneFor = 'moto'; E = {}; tells.clear(); G0 = null; M = new X.Music(DIR); S = new X.Sfx(DIR, () => M.audio && M.audio()); if (S.load) S.load('moto'); if (M.load) M.load('moto'); M.vol = .5; if (S.volume) S.volume(.85); ok = woke = true; begin(); return true;
  }
  function wake() { if (!woke) { woke = true; if (ok) begin(); } else if (ok && M.audio) M.audio(); }
  function begin() { if (M.audio) M.audio(); if (!mute) M.start(1); }
const quiet = () => { for (const k in E) E[k].stop(.1); E = {}; for (const h of tells.values()) h.h.stop(.05); tells.clear(); };
function toggle() { mute = !mute; if (!ok) return; if (mute) { quiet(); M.stop(.2); if (M2) M2.stop(.2); } else { M.start(lv); if (M2) M2.start(1, M.pos); } }
// 第四条路换成水手号子；洒水车自己放一首八音盒小调，和号子同调同速，叠在一起走，离得越近越响
async function tune(G) {
  const want = G.R.id === 'bridge' ? 'moto_shanty' : 'moto'; if (want === tuneFor) return; tuneFor = want; M.stop(.4); if (M2) { M2.stop(.3); M2 = null; }
  try { if (M.load) { const p = M.load(want); if (!film) await p; } if (tuneFor !== want) return; if (woke && !mute) M.start(1); if (want === 'moto_shanty') { const m = new Mod.Music(DIR, M.audio ? M.audio() : null); m.vol = 0; if (m.load) { const p = m.load('moto_sprinkler'); if (!film) await p; } if (tuneFor === want) { M2 = m; if (woke && !mute) m.start(1, M.pos); } } } catch { tuneFor = ''; }
}
const keep = (n, on, fn) => { if (on && !E[n]) E[n] = play(n); if (!on && E[n]) { E[n].stop(.08); delete E[n]; } if (E[n] && fn && E[n].gain) fn(E[n]); };

function update(G, ui) {
  hook();
  if (!ok || !woke || mute || !film && (!M.ctx || M.ctx.state !== 'running')) return; const p = G.p, t = G.t, pan = (x) => clamp((x - p.x) / 6, -1, 1); if (G !== G0 || t < (last.t ?? 0)) { quiet(); seen = 0; streak = 0; G0 = G; last = {}; if (!M.on) M.start(1); lv = 1; } last.t = t;
  tune(G); if (M2 && M2.on) { const W = G.W, d = W && W.drive && W.drive.kind === 'sprinkler' ? 0 : Math.min(99, ...G.cars.filter((c) => c.kind === 'sprinkler').map((c) => Math.hypot(c.z - p.z, c.x - p.x))), k = G.over ? 0 : clamp(1.15 - d / 42, 0, 1); if (Math.abs(k - (last.box ?? -1)) > .04) { last.box = k; M2.volume(k * .85); if (M.duck) M.duck(1 - .55 * k); } }
  const live = ui.intro == null, riding = p.st === 'ride' && live;
  // 引擎：两条循环，22 到 34 米每秒之间换过去；松油门轻一点
  const v = Math.max(p.v, G.phase === 'ready' ? 3 + 5 * Math.max(0, Math.sin(t * 5)) : 0), slow = 1 - .4 * clamp(1 - (ui.rate ?? 1), 0, 1), L = G.lens, far = L ? p.z - L.z : 0, dop = L ? lerp(1.13, .86, clamp(far / 9 + .5, 0, 1)) : 1, by = L ? 1 / (1 + (Math.abs(far) / 11) ** 1.7) : 1, n = (27 + .85 * v) * slow * dop, x = clamp((v - 22) / 12, 0, 1), k = by * (L && p.v > 6 ? 1 : riding ? 1 : 0) * (L || riding ? (p.last.up || p.boost > 0 || p.fling > 0 || p.hook || G.phase === 'ready' ? 1 : .6) : 0);                                                      // 固定机位：声音由远到近，从身边过去的时候音调往下掉
  if (L && (last.far ?? 0) < 0 && far >= 0) play('pass', { v: 1.3, pan: clamp((p.x - L.x) / 3, -1, 1) }); last.far = far;
  keep('engine_lo', live, (h) => { h.rate(n / 36); h.gain(Math.cos(x * Math.PI / 2) * k + .001); }); keep('engine_hi', live, (h) => { h.rate(n / 60); h.gain(Math.sin(x * Math.PI / 2) * k + .001); });
  keep('wind', live, (h) => h.gain(by * clamp((p.v / 60) ** 2, 0, 1.2) * (p.boost > 0 || p.fling > 0 ? 1.4 : 1) + .001)); keep('rain', G.R.id === 'city'); keep('ribbon', !!p.hook, (h) => { h.rate(lerp(.8, 1.5, p.hook.c)); h.gain(lerp(.5, 1, p.hook.c)); }); keep('star', G.foes.some((f) => f.st === 'open' && Math.abs(f.z - p.z) < 18));
  // 发生的事
  for (const f of G.fx) { if (f.id <= seen) continue; seen = f.id; const o = { pan: pan(f.x) };
    if (f.k === 'down') { play('down_' + f.who, o); } else if (f.k === 'yank') { play('yank', { pan: (f.side || 1) * .6 }); play('yelp', { pan: (f.side || 1) * .8, wait: .03 }); } else if (f.k === 'fling') play('fling', { v: .5 + .5 * (f.c || 1) }); else if (f.k === 'boost') play('boost', { wait: .12 }); else if (f.k === 'rank') play('rank_up');
    else if (f.k === 'hit') play('hit', { ...o, n: Math.min(5, streak++) });                        // 没挨打就一级一级往上升，挨打、摔车从头来
    else if (f.k === 'tell') { tells.set(f.foe, { h: play('tell_' + f.who, o), t }); } else if (f.k === 'hurt') { streak = 0; play('hurt', o); play('teapot', { wait: .05, rate: 1 + p.spill * .05 }); } else if (f.k === 'crash') { streak = 0; play('crash', o); } else if (['clang', 'hook', 'scrape', 'swing', 'throw', 'full', 'brake', 'mount', 'dodge', 'go'].includes(f.k)) play(f.k, o);
    else if (f.k === 'crouch') tells.set(f.foe, { h: play('tell_' + f.who, o), t }); else if (WILD_SND[f.k]) for (const [n, q] of WILD_SND[f.k]) play(n, { ...o, ...q }); }
  for (const [f, q] of tells) if (f.st !== 'wind' && f.st !== 'crouch') { if (t - q.t < f.D.up - .08) q.h.stop(.05); tells.delete(f); }
  // 倒数、脚步、茶壶、路过的车
  if (G.phase === 'ready' && live) { const c = Math.floor(t / .8); if (c !== last.c) { last.c = c; play('count'); } } if (p.st === 'run') { step += 1; if (t - (last.s ?? -1) > .16) { last.s = t; play('step_road'); } }
  const lean = Math.abs(p.s) > .92; if (lean && !last.lean && p.v > 25) play('teapot', { v: .7, rate: 1 + p.spill * .06 }); last.lean = lean;
  if (riding && !L) for (const c of G.cars) { const dz = c.z - p.z, cl = p.v - c.v, tt = dz / Math.max(1, cl), dx = Math.abs(c.x - p.x); if (cl > 8 && tt > 0 && tt < .27 && dx < 6 && !cars.has(c)) { cars.add(c); play('pass', { pan: pan(c.x), v: clamp(1.3 - dx / 6, .3, 1), rate: c.kind === 'truck' ? .85 : 1 }); } if (c.dir < 0 && tt > .35 && tt < 1 && dx < 1.9 && !horns.has(c)) { horns.add(c); play('horn', { pan: pan(c.x), rate: c.kind === 'truck' ? .8 : 1 }); } }
  // 配乐开到第几层
  if (G.over && !last.over) { last.over = 1; M.stop(.4); play(G.over.rank === 1 ? 'win' : 'finish', { wait: .15 }); quiet(); }
  if (!G.over && M.on) { const side = p.st === 'ride' && G.foes.some((f) => f.st !== 'down' && Math.abs(f.z - p.z) < 9 && Math.abs(f.x - p.x) < 5), rk = G.rank, want = G.phase === 'race' && (p.z > G.R.len * .84 || rk <= 2 && G.foes.some((f) => Math.abs(f.z - p.z) < 35)) ? 3 : side ? 2 : 1; if (want > lv || t - lvT > 4) { if (want !== lv) { lv = want; M.level(lv); } if (want >= lv) lvT = t; } }
}
function intro(a, b, IT) { hook(); for (const k in IN) if (a < IT[k] && b >= IT[k]) for (const n of IN[k]) play(n); if (b > IT.pass && b < IT.pass + .9 && Math.floor(a / .3) !== Math.floor(b / .3)) play('pass', { pan: b * 10 & 1 ? .6 : -.6 }); }
  // 从头来：循环音停掉，配乐从第一层重新放。同一段放两次，记下来的声音才一样
  function reset() { const fresh = hook(); if (!ok) return; G0 = null; seen = streak = step = 0; last = {}; lv = 1; lvT = 0; cars = new WeakSet(); horns = new WeakSet(); if (fresh) return; quiet(); M.stop(0); if (M2) M2.stop(0); M2 = null; const back = tuneFor !== 'moto'; tuneFor = 'moto'; if (back && !film) { tuneFor = ''; return; } if (back && M.load) M.load('moto'); if (woke) begin(); }
  const me = { update, reset, intro, toggle, wake, ready, get film() { return !!film; }, get on() { hook(); return ok && woke && !mute; }, get M() { return M; }, get M2() { return M2; }, get S() { return S; } }; all.add(me); return me;
}
if (typeof addEventListener === 'function' && typeof document !== 'undefined' && document.addEventListener) {
  for (const e of ['keydown', 'pointerdown', 'touchend']) addEventListener(e, () => { for (const s of all) s.wake(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { for (const s of all) if (!s.film && s.M && s.M.ctx) document.hidden ? s.M.ctx.suspend() : s.M.ctx.resume(); });
}
globalThis.SOUND = make(); globalThis.SOUND.make = make;
})();
