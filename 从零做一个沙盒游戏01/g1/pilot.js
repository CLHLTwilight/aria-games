// 自动驾驶：只会按键（G.inp 和鼠标），和人走同一个入口。每个动作是一个生成器，yield 一次 = 一帧，导演脚本里 yield* 就行。
// 反应时间按真人算：看见预兆 0.2 秒以后才动。
import { clamp } from '../terra.js'; import { ITEMS } from './items1.js'; import { TUNE } from './fx1.js';
const T = 16, REACT = .2;
export class Pilot {
  constructor(G) { this.G = G; this.taps = {}; this.log = []; }
  get p() { return this.G.p; }
  key(k, on) { const i = this.G.inp; if (!!i[k] === !!on) return; i[k] = on ? 1 : 0; if (this.G.onkey) this.G.onkey(k, on ? 1 : 0); }
  tap(k, n = 3) { if (k in this.taps) return; this.key(k, 1); this.taps[k] = n; }
  dir(d) { this.key('left', d < 0); this.key('right', d > 0); }
  free() { for (const k in this.G.inp) this.key(k, 0); this.taps = {}; }
  *f() { yield; for (const k in this.taps) { const n = --this.taps[k]; if (n === 0) this.key(k, 0); if (n < 0) delete this.taps[k]; } }
  *wait(s) { const n = Math.round(s * 60); for (let i = 0; i < n; i++) yield* this.f(); }
  *until(fn, max = 20) { let n = 0; while (!fn() && n++ < max * 60) yield* this.f(); return n < max * 60; }
  has(id) { return this.G.bag.has(id); }
  *pick(id) { if (this.G.bag.slot(id) < 0) return false; if (this.p.item !== id) { this.G.select(id); if (this.G.onkey) this.G.onkey('slot' + (this.G.bag.sel + 1), 1); yield* this.f(); yield* this.f(); } return true; }
  // ── 走到某处（像素）；撞墙会跳；walk 慢走；tol 误差
  *walkTo(x, o = {}) { const p = this.p, tol = o.tol ?? 5; let t = 0, last = p.x, stuck = 0; if (o.walk) this.key('walk', 1); while (Math.abs(p.x - x) > tol && t < (o.max || 25) && !p.dead) { t += 1 / 60; const d = Math.sign(x - p.x), brake = (p.vx * p.vx) / 2300 + 1; this.dir(Math.abs(x - p.x) < brake && Math.sign(p.vx) === d ? 0 : d); if (p.hit && p.ground) this.tap('jump', 14); if (o.guard) { const m = this.threat(); if (m) { yield* this.fightMob(m); if (o.walk) this.key('walk', 1); } } stuck = Math.abs(p.x - last) < .2 ? stuck + 1 : 0; last = p.x; if (stuck > 90) { this.tap('jump', 14); stuck = 40; } yield* this.f(); if (o.stop && o.stop()) break; } this.dir(0); this.key('walk', 0); if (!o.run) yield* this.until(() => Math.abs(p.vx) < 12, .4); return Math.abs(p.x - x) <= tol + 8; }
  *face(d) { if (this.p.dir !== d) { this.dir(d); yield* this.f(); yield* this.f(); this.dir(0); yield* this.f(); } }
  *jump(hold = .25) { this.tap('jump', Math.max(2, Math.round(hold * 60))); yield* this.f(); yield* this.until(() => this.p.ground, 2); }
  *roll(d) { this.dir(d); this.tap('roll', 3); yield* this.f(); yield* this.f(); }
  // ── 砍一棵（不给就找最近的）
  *chop(q, o = {}) { const G = this.G, p = this.p; q = q || G.props.filter((t) => t.k === 'tree1' && t.stage === 3 && !t.fall).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; if (!q) return false; const s = p.x < q.x ? -1 : 1; const bad = () => { const m = o.guard && this.threat(150); return m && m.st !== '闲着' ? m : null; }; while (!q.fall && !p.dead) { yield* this.walkTo(q.x + s * 36, { tol: 4, guard: o.guard }); yield* this.face(-s); yield* this.pick('axe'); this.key('attack', 1); yield* this.until(() => q.fall || bad(), 8); this.key('attack', 0); const m = bad(); if (m && !q.fall) yield* this.fightMob(m); } yield* this.until(() => q.gone, 5); yield* this.wait(.35); yield* this.collect(q.x + q.fall * 70, 160); return true; }
  // 把附近掉的东西捡起来
  *collect(x = this.p.x, r = 120, max = 5) { const G = this.G, p = this.p; let t = 0; for (;;) { const L = G.items.filter((i) => Math.abs(i.x - x) < r && Math.abs(i.y - p.y) < 60 && G.bag.room(i.id)); if (!L.length || (t += 1 / 60) > max || p.dead) break; const i = L.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0], d = i.x - p.x; this.dir(Math.abs(d) > 10 ? Math.sign(d) : 0); if (p.hit && p.ground) this.tap('jump', 12); yield* this.f(); } this.dir(0); yield* this.wait(.1); }
  // ── 挖：指定格子，或者「某种矿挖到包里有 n 个」
  *mineTile(x, y) { const G = this.G, p = this.p, X = x * T + 8, Y = y * T + 8; if (Math.hypot(X - p.x, Y - (p.y - 24)) > 56) yield* this.walkTo(X + (p.x < X ? -30 : 30), { tol: 5, max: 4 }); G.cursor(X, Y); this.key('attack', 1); const n0 = this.G.t; yield* this.until(() => !G.solid(x, y) || (G.lastBounce && G.lastBounce > n0 + .7), 6); this.key('attack', 0); G.cursorOff(); yield* this.until(() => !p.atk, 1); return !G.solid(x, y); }
  // 站到离这一格一臂远，朝着它
  *stand(x, y) { const X = x * T + 8, s = this.p.x < X ? 1 : -1; yield* this.walkTo(X - s * 34, { tol: 3, max: 4, walk: Math.abs(X - this.p.x) < 70 ? 1 : 0 }); yield* this.face(s); }
  // 对着一格敲，数着敲了几下；n = 最多几下。返回 { hits, broke }
  *knock(x, y, n = 99) { const G = this.G, p = this.p, X = x * T + 8, Y = y * T + 8; let hits = 0; yield* this.stand(x, y); while (hits < n && G.solid(x, y) && !p.dead) { G.cursor(X, Y); if (Math.abs(X - p.x) > 42) yield* this.stand(x, y); this.tap('attack', 2); yield* this.until(() => p.atk && p.atk.f > TUNE.up, 1); hits++; yield* this.until(() => !p.atk, 1.5); } G.cursorOff(); return { hits, broke: !G.solid(x, y) }; }
  // 木镐敲铁矿：敲三下，每下都弹开；愣一下，换石镐，三下敲碎，捡起来。约 5 秒。不给格子就用下层矿道尽头那块（开局用 OPEN.iron()）
  *tryIron(x = 108, y = 60) { const G = this.G; yield* this.pick('pick_wood'); const a = yield* this.knock(x, y, 3); yield* this.wait(.7); yield* this.pick('pick_stone'); yield* this.wait(.35); const b = yield* this.knock(x, y); yield* this.wait(.5); yield* this.collect(this.p.x + 20, 90, 1.5); return { wood: a, stone: b, iron: G.bag.count('iron') }; }
  // 两块一样的石头：先木镐（六下），再石镐（两下）。only = 'wood' 或 'stone' 只演一段
  *compare(x = 108, y = 60, only = '') { const r = {}; if (only !== 'stone') { yield* this.pick('pick_wood'); r.wood = yield* this.knock(x, y); yield* this.wait(.6); } if (only !== 'wood') { yield* this.pick('pick_stone'); if (!only) yield* this.wait(.3); r.stone = yield* this.knock(x, only ? y : y - 1); yield* this.wait(.6); } return r; }
  best() { return ['pick_stone', 'pick_wood'].find((k) => this.has(k)); }
  *mine(id, n, o = {}) { const G = this.G, p = this.p, ids = { stone: [3, 10, 19], copper: [14], iron: [15] }[id]; yield* this.pick(o.with || this.best()); let guard = 0; while (G.bag.count(id) < n && guard++ < 60 && !p.dead) { const fx = Math.floor(p.x / T), fy = Math.floor((p.y - 1) / T), L = []; for (let y = fy - 3; y <= fy; y++) for (let x = fx - (o.r || 14); x <= fx + (o.r || 14); x++) { if (!ids.includes(G.get(x, y))) continue; const open = !G.solid(x - 1, y) ? -1 : !G.solid(x + 1, y) ? 1 : 0; if (open) L.push([Math.abs(x - fx) * 1.0 + Math.abs(y - fy + 1) * .6, x, y]); } if (!L.length) return false; L.sort((a, b) => a[0] - b[0]); yield* this.mineTile(L[0][1], L[0][2]); if (guard % 3 === 0 || G.bag.count(id) + G.items.length >= n) { yield* this.wait(.45); yield* this.collect(p.x, 110, 2.5); } } yield* this.wait(.3); return G.bag.count(id) >= n; }
  *craft(id) { this.tap('bag'); yield* this.wait(.7); const ok = this.G.craft(id); yield* this.wait(.7); this.tap('bag'); yield* this.wait(.25); return ok; }
  *plant(x) { if (x !== undefined) yield* this.walkTo(x); yield* this.pick('seed'); this.tap('attack'); yield* this.wait(1.1); }
  *drink() { const w = this.p.item; if (!(yield* this.pick('tea'))) return false; this.dir(0); this.tap('attack'); yield* this.until(() => this.p.drinkT > 0 || this.p.hurtT > 0, .4); yield* this.until(() => this.p.drinkT <= 0, 1.2); if (w) yield* this.pick(w); return true; }
  *talk(m = this.G.guide, hold = .5) { const G = this.G; yield* this.walkTo(m.x + (this.p.x < m.x ? -36 : 36), { walk: 1, tol: 5 }); yield* this.wait(.2); this.tap('use'); yield* this.wait(.1); while (G.talk) { const k = G.talk; yield* this.wait(k.line.text[k.i].length / 14 + hold); this.tap('use'); yield* this.wait(.1); } }
  // ── 下矿、出矿
  *drop(row) { this.key('down', 1); yield* this.until(() => this.p.y >= row * T - 2, 4); this.key('down', 0); yield* this.until(() => this.p.ground, 2); yield* this.wait(.12); }
  *enterMine() { yield* this.walkTo(103.6 * T); yield* this.drop(39); } *toShaft() { yield* this.walkTo(72 * T); } *toLake() { yield* this.toShaft(); yield* this.drop(62); }
  *climb(row) { while (this.p.y > row * T + 2 && !this.p.dead) { yield* this.jump(.34); yield* this.wait(.05); } }
  *exitMine() { if (this.p.y > 55 * T) { yield* this.walkTo(72 * T); yield* this.climb(50); } yield* this.walkTo(103.6 * T); yield* this.climb(36); }
  // ── 小怪：看见预兆才躲，躲过才还手
  threat(r = 150) { const p = this.p; return this.G.mobs.filter((m) => m.foe && !m.dying && Math.abs(m.x - p.x) < r && Math.abs(m.y - p.y) < 130 && (m.k !== 'slime' || Math.abs(m.y - p.y) < 60)).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; }
  sword() { return this.has('sword_iron') ? 'sword_iron' : 'sword_wood'; }
  *combo(m, keep = .22) { const p = this.p; let n = 0; while (!m.dying && !m.down && !p.dead && m.st === '破绽' && m.stD - m.stT > keep) { const d = m.x - p.x, reach = m.k === 'boss' ? 73 : 42; if (Math.abs(d) > reach) this.dir(Math.sign(d)); else { if (p.dir !== Math.sign(d) && Math.abs(d) > 4) this.dir(Math.sign(d)); else this.dir(0); if (!('attack' in this.taps) && !(p.atkBuf > 0)) { this.tap('attack', 2); n++; } } yield* this.f(); } this.dir(0); yield* this.f(); yield* this.until(() => !p.atk || p.phase === '收招' && !(p.atkBuf > 0), .8); return n; }
  *fightMob(m, o = {}) {
    const p = this.p, G = this.G; yield* this.pick(o.with || this.sword()); let t = 0; while (!m.dying && !m.gone && !p.dead && (t += 1 / 60) < (o.max || 40)) {
      const d = m.x - p.x, a = Math.abs(d), s = Math.sign(d) || 1;
      if (m.st === '破绽') { if (o.mercy) yield* this.until(() => m.st !== '破绽', 2); else yield* this.combo(m, .12); continue; }
      if (m.k === 'slime') { if (m.st === '攻击') { if (a > 48 && a < 118) { yield* this.roll(s); yield* this.f(); this.dir(0); yield* this.until(() => p.roll <= 0, .5); yield* this.face(Math.sign(m.x + m.vx * .2 - p.x) || 1); yield* this.until(() => m.st !== '攻击' || m.dying, 1); continue; } this.dir(-s); } else if (m.st === '预兆') this.dir(a < 60 ? -s : 0); else this.dir(a > 96 ? s : a < 72 ? -s : 0); }
      else if (m.k === 'moth') { if (m.st === '攻击' && m.stT > .05) { yield* this.roll(s); yield* this.until(() => p.roll <= 0, .5); this.dir(0); yield* this.until(() => m.st === '破绽' || m.dying || m.gone, 1.2); continue; } this.dir(m.st === '闲着' ? s : 0); if (m.st === '看见' && a > 130) this.dir(s); }
      else if (m.k === 'beetle') { if (m.st === '攻击') { if (a < 74 && Math.sign(m.vx) === -s && p.ground) { this.tap('jump', 16); this.dir(s); yield* this.wait(.3); yield* this.until(() => p.ground, 1); this.dir(Math.sign(m.x - p.x)); yield* this.until(() => m.st !== '攻击', 3); continue; } this.dir(0); } else if (o.poke && m.st === '看见' && !this.poked) { this.dir(a > 40 ? s : 0); if (a <= 42) { this.tap('attack'); this.poked = 1; } } else if (m.st === '预兆') this.dir(a < 90 ? -s : 0); else this.dir(a > 120 ? s : 0); }
      yield* this.f();
    } if (this.dbg) console.log('end', t, m.dying, m.gone, p.dead, m.st); this.free(); if (o.collect !== 0 && !p.dead) { yield* this.wait(.7); yield* this.collect(p.x, 130, 3); }
  }
  // ── 首领
  // 乱按：走到跟前，然后只按攻击
  *mash(B, o = {}) { const p = this.p; yield* this.pick(o.with || this.sword()); if (!B.awake) { yield* this.walkTo(B.x - 60, { run: 1 }); yield* this.until(() => B.awake && B.st !== '站起来', 6); } let n = 0; while (!p.dead && !B.down && n < 60 * 90) { const d = B.x - p.x, s = Math.sign(d); if (p.hurtT <= 0 && !p.atk && Math.abs(d) > 58) this.dir(s); else this.dir(p.dir !== s && !p.atk ? s : 0); if (n % 7 === 0) this.tap('attack', 3); n++; yield* this.f(); } this.free(); return B.down ? 'win' : p.dead ? 'lose' : 'time'; }
  // 正常打。mistake: 1 = 半血以后第一次「拍地接树根」没防住，挨一下，退开喝茶
  *fight(B, o = {}) {
    const G = this.G, p = this.p; yield* this.pick(o.with || this.sword()); this.style = 0; this.slip = o.mistake ? 1 : 0; if (!B.awake) { const s = Math.sign(B.x - p.x); yield* this.walkTo(B.x - s * 112, { walk: 1, tol: 6, stop: () => B.awake }); yield* this.until(() => B.awake && B.st !== '站起来', 6); } let g = 0;
    while (!p.dead && !B.down && g++ < 60 * 200) {
      const d = B.x - p.x, a = Math.abs(d), s = Math.sign(d) || 1;
      if (B.st === '预兆' || B.st === '连招' || B.st === '出手') { yield* this.wait(B.st === '连招' ? .03 : B.V.tell.拍地 < .4 ? .1 : REACT); if (B.st === '连招') yield* this.dodgeRoots(B, 1); else if (B.move === '拍地') yield* this.dodgeSlam(B); else if (B.move === '树根') yield* this.dodgeRoots(B); else yield* this.dodgeSeeds(B); continue; }
      if (B.st === '破绽' && p.hp <= 60 && this.has('tea') && B.stD - B.stT > .75) { if (a < 70 && B.move !== '种子') { this.dir(-s); yield* this.wait(.12); this.dir(0); } yield* this.drink(); continue; }
      if (B.st === '破绽') { yield* this.combo(B, .20); this.style++; /* 打完就走，不贪 */ if (!B.down && a < 80) { this.dir(-s); if (this.style % 2) this.tap('roll', 3); yield* this.wait(.28); this.dir(0); } continue; }
      if (p.hp <= 60 && this.has('tea') && B.st === '换阶段' && B.stT < 1.2) { yield* this.drink(); continue; }
      const L = 120, e = a - L; this.key('walk', Math.abs(e) < 26); this.dir(Math.abs(e) < 9 ? 0 : e > 0 ? s : -s); if (Math.abs(e) < 9 && p.dir !== s) this.dir(s); yield* this.f(); this.key('walk', 0);
    }
    this.free(); return B.down ? 'win' : p.dead ? 'lose' : 'time';
  }
  // 拍地：等它的手定住（约七成）再滚，然后跳过贴地的冲击波
  *dodgeSlam(B) { const p = this.p, late = this.style % 2 === 1 && B.ph === 1, u = () => B.stT / B.stD, side = () => Math.sign(B.x - p.x) || 1, L = late ? 92 : 154; while (B.st === '预兆' && u() < (late ? .74 : .97)) { const e = Math.abs(B.x - p.x) - L, s = side(); this.dir(Math.abs(e) < 6 ? 0 : e > 0 ? s : -s); if (!late && B.ph === 2 && Math.abs(e) > 30 && p.roll <= 0 && e < 0) this.tap('roll', 3); yield* this.f(); } if (late) { yield* this.roll(-side()); yield* this.until(() => p.roll <= 0, .5); } const s = side(); this.dir(p.dir !== s ? s : 0); yield* this.f(); this.dir(0); yield* this.waves(.8); }
  *waves(max) { const G = this.G, p = this.p; let t = 0; while ((t += 1 / 60) < max && !p.dead) { const h = G.haz.find((q) => q.k === 'shock' && Math.sign(p.x - q.x) === q.dir); if (h && Math.abs(p.x - h.x) < 48 && p.ground) { const s = Math.sign(this.G.boss.x - p.x); this.tap('jump', 9); this.dir(s === -h.dir && !(this.slip && G.boss.ph === 2) ? s : 0); yield* this.until(() => !p.ground, .4); yield* this.until(() => p.ground || Math.abs(G.boss.x - p.x) < 80, .8); this.dir(0); yield* this.until(() => p.ground, 1); return true; } if (!h && !G.boss.move) return false; if (G.boss.st === '破绽' && !h && t > .2) return false; yield* this.f(); } return false; }
  // 树根：亮在脚下，所以别停。单数次往外带开再冲回来，双数次从它身子底下滚到背后
  *dodgeRoots(B, chain) { const p = this.p, G = this.G, side = () => Math.sign(B.x - p.x) || 1; if (chain && this.slip) { this.slip = 0; this.dir(0); if (!('attack' in this.taps)) this.tap('attack'); yield* this.until(() => p.hurtT > 0 || B.st !== '连招', 1.6); this.dir(-side()); yield* this.wait(.5); this.dir(0); return; } const s = side();
    yield* this.until(() => { this.dir(-s); return !G.haz.some((h) => h.k === 'root' && h.x === null); }, .6); const D0 = Math.abs(B.x - p.x); if (D0 > (B.ph === 2 ? 96 : 126)) yield* this.roll(s); else if (D0 < 84) yield* this.roll(-s); yield* this.until(() => p.roll <= 0, .5); const R = G.haz.filter((h) => h.k === 'root' && !h.dead && h.x !== null); let to = B.x - s * 71; for (const h of R) if (Math.abs(h.x - to) < 32) to = h.x + s * 34; if (Math.abs(B.x - p.x) > 73 || R.some((h) => Math.abs(h.x - p.x) < 32)) yield* this.walkTo(to, { run: 1, max: .9, tol: 6 }); this.dir(side()); yield* this.f(); yield* this.f(); this.dir(0); yield* this.until(() => B.st === '破绽' || B.st === '看着你', 1.2); }
  // 种子：往前跑，身前是空的
  *dodgeSeeds(B) { const p = this.p, s = Math.sign(B.x - p.x) || 1; yield* this.walkTo(B.x - s * 70, { run: 1, max: 1.2, tol: 7 }); if (p.dir !== s) { this.dir(s); yield* this.f(); yield* this.f(); } this.dir(0); yield* this.until(() => B.st === '破绽' || B.st === '看着你', 1.6); }
  *dodge(d = -this.p.dir) { yield* this.roll(d); yield* this.until(() => this.p.roll <= 0, .6); this.dir(0); }
  // 开场精华：打到半血以后的三个漂亮回合，约 11 秒。先 G.bossReady({ ph: 2, plan: ['种子', '拍地', '树根'] })，再 yield* 这个
  *highlight(B = this.G.boss) { const t0 = this.G.t, n0 = B.n; const it = this.fight(B); for (;;) { if (it.next().done) break; if (B.n >= n0 + 3 && B.st === '看着你') break; yield; } this.free(); return this.G.t - t0; }
  // ── 整条流程：砍三棵 → 木镐 → 石头 → 石镐 → 铁 → 铁剑 → 首领
  *run(o = {}) {
    const G = this.G, p = this.p, near = (x) => G.props.filter((t) => t.k === 'tree1' && t.stage === 3 && !t.fall).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]; for (const x of [56, 59.5, 62.5]) yield* this.chop(near(x * T), { guard: 1 }); this.log.push(['砍完', G.t]); yield* this.craft('pick_wood'); this.log.push(['木镐', G.t]); yield* this.walkTo(96 * T, { guard: 1 }); yield* this.enterMine(); yield* this.toShaft(); yield* this.mine('copper', 3); yield* this.mine('stone', 8, { r: 10 }); yield* this.craft('pick_stone'); this.log.push(['石镐', G.t]); yield* this.toLake(); yield* this.walkTo(89 * T, { guard: 1 }); const b = G.mobs.find((m) => m.k === 'beetle'); if (b) yield* this.fightMob(b); yield* this.walkTo(106 * T, { guard: 1 }); yield* this.mine('iron', 6); this.log.push(['铁', G.t]); yield* this.craft('sword_iron'); yield* this.pick('sword_iron'); this.log.push(['铁剑', G.t]); yield* this.exitMine(); if (p.hp < 90) yield* this.drink(); yield* this.walkTo(118 * T, { guard: 1 }); this.log.push(['到空地', G.t]); const r = yield* this.fight(G.boss, { mistake: 1 }); this.log.push([r, G.t]); return r;
  }
}
// 不靠导演也能跑：drive(G, 生成器) 一帧一帧推到底，返回 { v 返回值, n 帧数 }
export function drive(G, gen, o = {}) { let n = 0; const max = (o.max || 400) * 60; for (;;) { const r = gen.next(); if (r.done) return { v: r.value, n }; G.step(1 / 60); o.each && o.each(n); if (++n > max) return { v: '超时', n }; } }
