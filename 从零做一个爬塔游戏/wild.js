// 一层一层 · 特别关的规则：他手里也是一副牌。接在 game.js 后面载入，把 Tower.Game 换成会这些的版本。
// 默认开。关掉：new Tower.Game({ seed, wild: false })，就和没有这一关一样。
//   牌堆　因为他出招也要抽牌，所以被偷走一张，这一场就真少一张；牌少了，剩下的就来得勤；因为被偷怕了，所以越攥越紧，后面的越难偷。
//   新牌　因为口袋里还揣着一包没拆的，所以半血（或者牌被偷光）时当场拆；拆牌腾不出手，所以是破绽。
//   猜拳　因为一张牌都没了，所以他翻遍口袋，只好坐下来猜拳定输赢。他的脸是钟，想出什么写在两根针上；输过你一回合，就知道拉下帽子挡脸。
//   电梯　因为她会修钟，不会修电梯，所以到顶刹不住，一头撞在大钟上；他是被震醒的，所以还穿着拖鞋，牌只拿了一半；另一半落在楼下，偷光了他就坐你刚修好的电梯下去拿。
(function (root) {
'use strict';
const T = root.Tower, Base = T.Game, { FLOORS, CARDS, TUNE } = T, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const W = {
  elite: ['三连', '三连', '三连', '三连', '摆锤', '摆锤'],  // 长臂的一副牌
  boss: ['横扫', '横扫', '横扫', '横扫', '横扫', '落钟', '落钟', '落钟'], // 报时先生开场的一副牌
  pack: ['穿堂', '穿堂', '穿堂', '穿堂', '报时', '报时', '报时', '报时', '横扫'], // 新牌从这几张里抽三张；抽到横扫，手里又还有横扫，就是重复的
  half: ['横扫', '横扫', '横扫', '落钟'],                   // 坐电梯来得太早，他只拿了一半
  rest: ['横扫', '横扫', '横扫', '落钟', '落钟', '穿堂', '穿堂', '穿堂', '报时', '报时'], // 另一半落在楼下；既然下去了，就把柜子里的全抱上来
  fetch: 1, back: 1,                                        // 他会不会下楼拿另一半；挨他一下，他拿不拿得回一张
  twice: 0, sleepy: 0, stay: 0,                             // 重演早先几次用：新牌自己和自己重复也算；坐电梯来得早，脸上看不出要出什么；手里只剩够远处的招也不往后退
  stairs: 3.2, lift: 96,                                    // 他坐电梯下楼拿牌要多久；电梯门在塔顶的什么地方
  wary: 3,                                                  // 下楼回来有了防备，一开始就攥得像已经少了这么多张
  startle: .8,                                              // 牌被偷走以后愣多久
  grip: [9, 8, 8, 7, 6, 6, 5],                              // 被偷怕了，越攥越紧：少了 0、1、2……张时，闪避开始后几帧内碰上才偷得到（第一版一直是 9）
  rush: .5,                                                 // 只剩一张牌时，两招之间的间隔缩到几成
  shuffle: .16,                                             // 他也要洗牌，每张几秒
  tear: .5, flip: .4, daze: 1.1,                            // 拆包、翻一张、翻到重复的愣多久，秒
  search: 2.3,                                              // 翻口袋多久
  sit: 1, beat: .5, show: .9,                               // 坐下来；喊一声的间隔；亮出手以后停多久
  shoes: 1.7,                                               // 换掉拖鞋要多久
  fix: 2.1, ride: 3.6, crash: 1.1,                          // 修电梯、坐电梯、撞上大钟以后各多久
  bump: .5,                                                 // 她会修钟，不会修电梯：到顶刹不住，撞一下，血剩几成
};
const HANDS = ['石头', '剪刀', '布'], LEAK = [[360, 0], [326, 34], [270, 90]]; // 他想出什么，脸上两根针就摆成什么：并成一根是拳头，张开是剪刀，摊平是布
const beats = (a, b) => (b - a + 3) % 3 === 1; // a 赢 b：石头赢剪刀，剪刀赢布，布赢石头

class Game extends Base {
  constructor(o = {}) { super({ wild: true, ...o }); }
  get wild() { return this.o.wild; }
  get W() { return this.w_ ||= this.o.tune ? { ...W, ...this.o.tune } : W; } // 这一局用的数字；tune 可以换掉其中几个（重演早先几次测试用）

  // ───────── 他的牌 ─────────
  spawn(o) {
    super.spawn(o); const f = this.foes[this.foes.length - 1]; if (!this.wild || !f.big) return;
    f.hand = 1; f.deck = [...(f.d.boss ? this.early ? this.W.half : this.W.boss : this.W.elite)]; f.full = f.deck.length; f.lost = []; f.robbed = new Set(); f.pack = f.d.boss && !this.early ? 1 : 0; f.fetch = f.d.boss && this.early ? this.W.fetch : 0; f.sub = null; f.subT = 0; f.sat = 0; if (this.early) f.shoes = 1;
  }
  grip(f) { return this.W.grip[Math.min(this.W.grip.length - 1, f.lost.length + (f.wary || 0))]; }
  // 闪得准，偷走的是他手里真的那一张：正在打的这招断掉，这一场不会再有
  take(a) {
    super.take(a); const f = a.f; if (!this.wild || !this.o.steal || !f || !f.hand) return; const no = String(a.no).split('.')[0], i = f.deck.indexOf(a.id); if (f.robbed.has(no) || i < 0) return;
    f.robbed.add(no); f.deck.splice(i, 1); f.lost.push(a.id); if (String(f.no) === no) f.i = 99; this.stat.robbed = (this.stat.robbed || 0) + 1; this.fxs('rob', f.x, f.y - f.h - 24, f.dir, 0, { life: .5, n: f.deck.length });
  }
  // 挨他一下，手一松，他就拿回一张。撑着伞不会掉
  strike(a, b) {
    const f = a.f, w = TUNE.stealWin; if (this.wild && f && f.hand) TUNE.stealWin = this.grip(f); const r = super.strike(a, b); TUNE.stealWin = w; if (r !== 1 || !this.wild || a.paid || !f || !f.hand || f.hp <= 0) return r; a.paid = 1; if (!this.W.back || !f.lost.length || this.mode !== '打') return r;
    const id = f.lost.pop(); f.deck.push(id); f.pile.push(id); if (this.steal && this.steal.id === id) this.steal = null; if (f.sub === '翻') { f.sub = null; f.t = .3; } this.stat.back = (this.stat.back || 0) + 1; this.fxs('back', this.p.x, this.p.y - 50, f.dir, 0, { life: .45, card: id, f }); return r;
  }
  walkFoe(f, dt, dx, ad) { // 手里只剩够远处的招，就往后退几步
    if (!this.wild || !f.hand || this.W.stay || !f.deck.length || f.tie > 0) return super.walkFoe(f, dt, dx, ad); const L = f.pile.length ? f.pile : f.deck; if (!L.every((id) => (CARDS[id].foe.near || 0) > ad)) return super.walkFoe(f, dt, dx, ad); const v = -Math.sign(dx || 1) * f.d.v * 1.2, x = clamp(f.x + v * dt, this.L + f.w / 2, this.Rr - f.w / 2); if (x === f.x) return super.walkFoe(f, dt, dx, ad); f.x = x; f.mvg = v;
  }
  acting(f, m, dt) { // 打完一招：牌越少，下一招来得越快；一副打完要洗牌
    super.acting(f, m, dt); if (!this.wild || !f.hand || f.st === '打' || f.st === '亮') return; const n = f.deck.length; f.cd *= T_(this.W.rush, n, f.full); if (f.robbed.has(String(f.no))) f.t = Math.min(f.t, this.W.startle); if (n && !f.pile.length) { f.cd += this.W.shuffle * n; f.shufT = f.shuf0 = this.W.shuffle * n + .2; }
  }
  hurtFoe(f, d, o) { // 半血：第一版是发火换一副牌；这里牌还是那副，当场拆一包新的加进去
    const ph = f.ph, deck = f.deck, pile = f.pile; super.hurtFoe(f, d, o); if (!this.wild || !f.hand || f.ph === ph) return; f.deck = deck; f.pile = pile; if (f.sub === '拆') while (f.got_ < 3) f.deck.push(f.news[f.got_++]); f.sub = null; if (f.pack) this.unpack(f); else if (f.fetch) this.goDown(f);
  }
  // 另一半牌落在楼下了。说声稍等，坐你刚修好的电梯下去拿，回来鞋也换好了
  goDown(f) { f.fetch = 0; f.mv = null; f.sub = '下楼'; f.subT = 0; f.from = 'lift'; f.x0 = f.x; f.walkT = Math.abs(f.x - this.W.lift) / 190; f.st = '来'; f.t = f.t0 = f.walkT + this.W.stairs + .7; f.burn = 0; f.tie = 0; this.marks = []; this.stat.fetch = (this.stat.fetch || 0) + 1; this.snd('hands_down', f.x); }
  unpack(f) {
    f.pack = 0; f.news = this.pickN(this.W.pack, 3); f.dup = f.news.findIndex((id, i) => f.deck.includes(id) || this.W.twice && f.news.slice(0, i).includes(id)); f.mv = null; f.st = '破绽'; f.sub = '拆'; f.subT = 0; f.got_ = 0; f.t = this.W.tear + this.W.flip * 3 + (f.dup >= 0 ? this.W.daze : 0); this.stat.pack = (this.stat.pack || 0) + 1; if (f.dup >= 0) this.stat.dup = (this.stat.dup || 0) + 1; this.snd('riffle', f.x);
  }
  handStep(dt) {
    for (const f of this.foes) {
      if (!f.hand || f.hp <= 0) continue; if (f.shufT > 0) f.shufT -= dt; f.subT += dt;
      if (f.sub === '拆') { // 一张一张翻；翻到重复的，愣一下
        const at = (i) => this.W.tear + this.W.flip * i + (f.dup >= 0 && i > f.dup ? this.W.daze : 0); while (f.got_ < 3 && f.subT >= at(f.got_)) { const id = f.news[f.got_]; f.deck.push(id); f.pile.push(id); this.snd(f.got_ === f.dup ? 'deck_ready' : 'card_ready', f.x); f.got_++; } if (f.st !== '破绽') { while (f.got_ < 3) f.deck.push(f.news[f.got_++]); f.sub = null; f.full = Math.max(f.full, f.deck.length); f.cd = .3; f.pile = [...f.news.filter((id) => f.deck.includes(id)), ...f.pile.filter((id) => !f.news.includes(id))]; } continue;
      }
      if (f.sub === '下楼') { const a = f.walkT, b = a + this.W.stairs, t = f.subT, was = t - dt; if (f.st !== '来') { f.sub = null; f.deck = [...this.W.rest]; f.pile = this.pickN(f.deck, f.deck.length); f.full = f.deck.length; f.lost = []; f.wary = this.W.wary; f.cd = .3; continue; } if (t < a) { f.x = f.x0 + (this.W.lift - f.x0) * t / a; f.dir = this.W.lift < f.x0 ? -1 : 1; } else if (t > b) { f.x = this.W.lift + (t - b) * 60; f.dir = 1; } if (was < a && t >= a) this.snd('door', f.x); if (was < b && t >= b) this.snd('card_ready', f.x); continue; }
      if (f.sub === '拖鞋') { if (f.st !== '破绽') { f.sub = null; f.cd = .2; } continue; }
      if (f.sub === '翻') { if (f.subT >= this.W.search) { f.sub = null; this.sitDown(f); return; } f.t = Math.max(f.t, .1); f.st = '破绽'; continue; }
      if (f.shoes && f.st !== '来') { f.shoes = 0; f.st = '破绽'; f.sub = '拖鞋'; f.subT = 0; f.t = this.W.shoes; continue; } // 低头一看，还穿着拖鞋
      if (!f.deck.length && (f.st === '走' || f.st === '破绽' || f.st === '歇')) { f.mv = null; if (f.pack) { this.unpack(f); continue; } if (f.fetch) { this.goDown(f); continue; } f.st = '破绽'; f.sub = '翻'; f.subT = 0; f.t = this.W.search + 1; this.stat.empty = (this.stat.empty || 0) + 1; this.snd('riffle', f.x); }
    }
  }

  // ───────── 猜拳 ─────────
  sitDown(f) { this.mode = '猜拳'; this.shots = this.shots.filter((s) => s.mine); this.marks = []; for (const q of this.foes) if (q !== f && q.hp > 0) { q.hp = 0; this.fxs('dead', q.x, q.y, 1, q.w, { who: q.k, h: q.h, life: .5 }); } this.foes = [f]; this.queue = []; const p = this.p; Object.assign(p, { act: null, dodge: 0, hurt: 0, vx: 0, guard: p.guard }); this.round(f, 1); }
  round(f, first) { f.st = '坐'; this.rps = { f, t: first ? -this.W.sit : 0, n: 3, me: -1, he: f.d.boss ? Math.floor(this.r() * 3) : 1, hide: f.d.boss && (f.sat > 0 || this.W.sleepy && this.early) ? 1 : 0, done: 0 }; if (first) f.sat++; } // 长臂的手就是两根针，只会出剪刀
  rpsStep(dt, inp) {
    const q = this.rps, f = q.f, p = this.p, s0 = p.x < f.x ? -1 : 1, near = f.x + s0 * 86, x = near < this.L + 24 || near > this.Rr - 24 ? f.x - s0 * 86 : near, t0 = q.t; q.t += dt; p.dir = p.x < f.x ? 1 : -1; f.dir = -p.dir; if (q.t < 0) { p.x += (x - p.x) * Math.min(1, dt * 7); p.y += (p.gy - p.y) * Math.min(1, dt * 10); p.air = 0; p.vy = 0; }
    const end = q.n * this.W.beat; if (!q.done) { for (const [k, v] of [['left', 0], ['up', 1], ['right', 2]]) if (k === 'up' ? inp.up : k === 'left' ? inp.x < 0 : inp.x > 0) q.me = v; for (let i = 0; i < q.n; i++) if (t0 < i * this.W.beat && q.t >= i * this.W.beat) this.snd(i % 2 ? 'tock' : 'tick'); }
    const c = f.face || (f.face = { h: 282, m: 78, vh: 0, vm: 0 }); if (f.d.boss) { const set = q.t > this.W.beat * (q.n - 2); if (set) [c.h, c.m] = LEAK[q.he]; else if (q.t > 0) { c.h = (c.h + dt * 900) % 360; c.m = (c.m + 3600 - dt * 1300) % 360; } else { c.h = 282; c.m = 78; } c.look = set ? '想好了' : '在想'; } // 先乱转着想，想好了啪地定住
    if (!q.done && q.t >= end) { q.done = q.t; if (q.me < 0) q.me = 0; q.win = beats(q.me, q.he) ? 1 : beats(q.he, q.me) ? -1 : 0; const s = this.stat.rps = this.stat.rps || [0, 0, 0]; s[q.win === 1 ? 0 : q.win ? 1 : 2]++; this.snd(q.win === 1 ? 'relic' : q.win ? 'hands_down' : 'tock', f.x); } // 没出手就是拳头
    if (!q.done || q.t < q.done + this.W.show) return; if (!q.win) return this.round(f, 0); this.mode = '打'; this.rps = null;
    if (q.win === 1) { this.how = this.stat.how = '猜拳'; f.st = '走'; this.kill(f); return; }
    const id = f.lost.splice(Math.floor(this.r() * f.lost.length), 1)[0]; f.deck = [id]; f.pile = [id]; if (this.steal && this.steal.id === id) this.steal = null; f.st = '歇'; f.got = 1; f.t = 1; f.cd = .3; p.inv = 1; this.fxs('back', p.x, p.y - 60, f.dir, 0, { life: .5, card: id, x1: f.x, y1: f.y - f.h - 20 }); // 你输了，他拿回一张
  }

  // ───────── 电梯 ─────────
  choose(i) {
    const s = this.spots[i]; if (this.wild && s && s.k === '梯') { this.mode = '修电梯'; this.sceneT = 0; this.spots = []; this.p.x = s.x - 26; this.p.dir = 1; this.p.act = null; this.stat.lift = this.floor; return; }
    super.choose(i); if (this.wild && s && s.d && s.d.rest) this.spots.push({ k: '梯', x: 300 });
  }
  liftStep(dt) {
    const p = this.p, t0 = this.sceneT; this.sceneT += dt; p.vx = 0; const at = (t) => t0 < t && this.sceneT >= t;
    if (this.mode === '修电梯') { for (const t of [.45, .95]) if (at(t)) { this.snd('block', p.x); this.shake = 3; } if (at(1.5)) { this.snd('hit_big', p.x); this.shake = 6; } if (at(1.75)) this.snd('card_ready', p.x); if (this.sceneT >= this.W.fix) { this.mode = '电梯'; this.sceneT = 0; this.from = this.floor; this.snd('door', p.x); } return; }
    for (let k = 1; k < 5; k++) if (at(k * this.W.ride / 5)) this.snd('tick'); const crash = this.W.bump < 1; if (crash && at(this.W.ride)) { this.snd('keeper_strike', 320); this.snd('hurt', p.x); this.shake = 16; const n = p.hp - Math.ceil(p.hp * this.W.bump); p.hp -= n; this.stat.hurt += n; this.stat.from.撞大钟 = n; this.nums.push({ x: p.x, y: p.y - 74, n, t: 0, c: '伤', b: 1 }); } if (this.sceneT < this.W.ride + (crash ? this.W.crash : 0)) return; this.early = 1; this.floor = T.TUNE.floors; this.mid = null; this.fight(FLOORS[8].doors[0]); this.p.x = this.W.lift + 10; this.snd('card_ready');
  }

  step(dt, inp = {}) {
    if (!this.wild) return super.step(dt, inp); const m = this.mode;
    if (m === '猜拳' || m === '修电梯' || m === '电梯') { this.ev = []; this.frame++; for (const k of ['atk', 'dodge', 'card', 'up']) this.prev[k] = !!inp[k]; for (const k in this.p.buf) this.p.buf[k] = 0; this.t += dt; this.age(dt); if (m === '猜拳') { this.sceneT += dt; this.rpsStep(dt, inp); } else this.liftStep(dt); return; }
    const froze = this.stop > 0; super.step(dt, inp); if (!froze && this.mode === '打') this.handStep(dt);
  }
}
const T_ = (r, n, full) => r + (1 - r) * clamp((n - 1) / Math.max(1, full - 1), 0, 1);
// 早先几次测试用的数字。重演：new Tower.Game({ seed, tune: Tower.WILD_OLD.第一次 })。60 局的结果写在后面
const six = ['穿堂', '穿堂', '报时', '报时', '横扫', '落钟'], one = { elite: ['三连', '三连', '三连', '摆锤', '摆锤'], boss: ['横扫', '横扫', '横扫', '落钟', '落钟'], half: ['横扫', '横扫', '落钟'], pack: six, twice: 1, fetch: 0, back: 0, grip: [9], startle: 9, bump: 1, stay: 1 };
const eight = ['横扫', '横扫', '落钟', '落钟', '穿堂', '穿堂', '报时', '报时'], two = { pack: six, twice: 1, fetch: 0, grip: [9], startle: 9, bump: 1, sleepy: 1 }, three = { pack: six, twice: 1, rest: eight, wary: 0, grip: [9], bump: 1 };
const OLD = {
  第一次: one,                                              // 22:59　坐电梯 100%，正常打 93%
  第二次: two,                                              // 23:00　脸上看不出来，猜拳全靠蒙：坐电梯还是 100%
  第三次: three,                                            // 23:02　另一半牌在楼下，他下去拿：坐电梯还是 100%
  第四次: { pack: six, twice: 1, rest: eight, wary: 0, bump: 1 },   // 23:03　越攥越紧：正常打 83%，坐电梯还是 100%
  第五次: { pack: six, twice: 1, rest: eight, bump: 1 },            // 23:04　下楼回来有了防备：坐电梯 93%；这才查到到塔顶血是 99 对 67
  第七次: { pack: six, twice: 1 },                                  // 23:06　撞钟掉一半血：坐电梯 73%；新牌 185 包里 139 包重复
};
Object.assign(T, { Game, BaseGame: Base, WILD: W, WILD_OLD: OLD, HANDS });
})(globalThis);
