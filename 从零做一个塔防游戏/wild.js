// 晚安庭院 · 第二夜的规则。影子们开过会了：排队听哨子、挖战壕、丢面粉；首领的大衣里其实是三只叠着。
// 接在 game.js 后面载入，把 TD.Game 换成会这些的版本。第 1–3 关全走原来的路，数字一个不变。
// 关掉：new TD.Game(5, 种子, { wild: 0 })，同一关、同样多的影子，只是谁也不听哨子、不挖沟、不丢面粉。
(function (root) {
'use strict';
const TD = root.TD, { TUNE, ITEMS, FOES, GROUND, LEVELS, clamp } = TD, Base = TD.Game, { floor, round, abs, min, max, hypot } = Math;
const W = {
  // 排队，听哨子：一声全队走，两声全队趴下
  go: 1.3,          // 走多久，秒
  down: 3.7,        // 趴多久，秒（连同听见哨子的那一下，六秒一轮）
  hear: .32,        // 哨子响了以后多久全队才动，秒
  crawl: .75,       // 趴着往前爬，速度乘多少
  col: .66,         // 队伍里前后两只隔几格
  tail: 1.15,       // 指挥官离队尾几格
  post: 9.02,       // 他只走到院门口，站在暗处指挥：提灯照不到，得艾莉娅自己跑过去
  panic: 5,         // 指挥官倒了，队伍乱跑几秒
  panicV: .85,      // 乱跑时每秒几格
  bump: 1.1,        // 乱跑时两只撞在一起，坐在地上转星多久，秒
  // 艾莉娅捡到哨子，吹一次：全体后退
  halt: .9,         // 先愣住几秒
  back: 5,          // 往回走几秒
  backV: 1.9,       // 往回走的速度乘多少
  look: 1,          // 停下来觉得不对劲，几秒
  // 战壕
  dig: 4,           // 挖好一条沟要几秒
  cells: 3,         // 一条沟竖着穿过几排
  gang: 4,          // 沟里攒够几只就一起冲
  wait: 7,          // 等不齐，最久等几秒也冲
  sneak: 3.4,       // 冲之前在沟里上下挪，找灯最少的那一排；挪动的速度乘多少
  rush: 1.8,        // 冲出来时速度乘多少
  rushT: 2.6,       // 冲多久，秒
  // 热茶灌进沟里
  pour: .45,        // 灌满一格要几秒
  cool: 4,          // 茶炉没了以后，茶几秒凉掉
  climb: 1.5,       // 不情愿地爬出来要几秒
  // 面粉
  arm: 1.1,         // 抬手（琥珀色）几秒
  from: 8.2,        // 走到第几列才丢
  far: 3,           // 往前丢几格
  fly: .65,         // 飞几秒
  reload: 12,       // 隔多久才丢下一包，秒
  smoke: 9,         // 烟留多久，秒
  fan: .9,          // 被扇走要几秒
  fanX: 3.4,        // 朝右扇，烟往右飞几格
  lost: 2.8,        // 被自己的面粉糊了眼，乱走几秒
  // 大衣
  coat: 2.4,        // 大衣掀开，全场愣几秒
  hp1: 30,          // 三只叠着，每只多少血（加起来和原来的首领一样）
  fall: 2.2,        // 掉了一只以后转星多久，秒
  v2: .15, v1: .2,  // 剩两只、剩一只时每秒几格（人少了，走得急）
  tryT: 1.7,        // 剩一只时使劲举箱子举多久，秒
  sit: 3,           // 举不动，坐在地上喘多久，秒
};
Object.assign(FOES, {
  march:  { hp: 7, v: .27 },                                     // 扛扫帚正步走的
  chief:  { hp: 16, v: .3 },                                     // 指挥官：先扇晕再点一根蜡烛，正好一次收掉
  digger: { hp: 7, v: .3 },                                      // 工兵
  smoker: { hp: 7, v: .27 },                                     // 丢面粉的
});
GROUND.t = { k: 'trench', walk: 1, put: 0, light: 1, low: 1 };   // 战壕：走得过去；光从头顶过去；只放得下蜡烛

// 第二夜的三关。dawn = 第几秒天亮：天一亮，还在场上的影子就下班回家，算赢。
// 来怪多一种写法 [第几秒, 'squad', 几列, 前后隔几格, 哪几排]：一次来一个方阵，指挥官在队尾正中
const NIGHT2 = [
  { name: '哨声', night2: 1, yard: 1, map: ['#########', '.........', '=========', '.........', '#########'], items: 5, dew: 14, sky: 3.2, skyX: [.8, 6.6], dawn: 142, teach: { chief: 1, blow: 1 },
    waves: [[5, 'walk', 2, 3, [2, 1]], [14, 'squad', 2, W.col, [1, 2, 3]], [40, 'squad', 4, W.col, [1, 2, 3]], [58, 'walk', 2, 2, [3, 1]], [72, 'squad', 5, W.col, [1, 2, 3]], [92, 'run', 3, 1.2, [1, 3, 2]], [102, 'squad', 5, W.col, [1, 2, 3]], [128, 'squad', 6, W.col, [1, 2, 3]]] },
  { name: '战壕', night2: 1, yard: 3, map: ['.vv.vv...', '..v......', 'vv.vv....', '....v....', '.vvv.v...'], items: 5, dew: 16, sky: 2.1, skyX: [.6, 5.6], dawn: 158, teach: { trench: 1 },
    // 沟一条比一条近：第 6 列、第 4 列、第 3 列。后面的工兵有撑伞的走在前面护着
    start: [['digger', 6.5, 2, { col: 6 }]],                                                        // 一开场，工兵已经蹲在那里挖了
    waves: [[5, 'walk', 4, 1.1, [2, 1, 3, 2]], [20, 'walk', 4, 1.2, [1, 3, 2, 0]], [31, 'umb', 1, 0, [3]], [33, 'digger', 1, 0, [3], { col: 6 }], [35, 'walk', 5, 1, [3, 4, 1, 0, 2]], [50, 'run', 3, .9, [4, 0, 2]], [58, 'umb', 2, .4, [1, 3]], [60.5, 'digger', 2, .4, [1, 3], { col: 4 }], [63, 'walk', 7, .9, [1, 3, 2, 1, 3, 2, 0]], [82, 'run', 4, .7, [0, 2, 4, 1]],
      [90, 'umb', 2, .4, [2, 1]], [92.5, 'digger', 1, 0, [2], { col: 3 }], [95, 'walk', 8, .8, [2, 1, 3, 2, 0, 4]], [112, 'umb', 2, .8, [1, 3]], [116, 'walk', 8, .7, [2, 1, 3, 0, 4, 2]], [132, 'run', 6, .6, [3, 1, 4, 2, 0]], [146, 'walk', 10, .45, [0, 1, 2, 3, 4]]] },
  { name: '大雾', night2: 1, yard: 2, map: [':::::::::', '...www...', '...bbb...', '...www...', ':::::::::'], items: 5, dew: 14, sky: 2.8, skyX: [.6, 7.4], dawn: 178, teach: { smoke: 1 },
    waves: [[5, 'walk', 2, 3, [2]], [16, 'smoker', 1, 0, [2]], [18, 'walk', 4, 1.3, [2]], [36, 'walk', 2, 1, [0, 4]], [44, 'smoker', 1, 0, [0]], [46, 'walk', 4, 1.2, [0]], [60, 'run', 2, 1.4, [4, 2]], [68, 'smoker', 1, 0, [4]], [70, 'umb', 1, 0, [4]], [71, 'walk', 3, 1.2, [4]], [84, 'smoker', 1, 0, [2]], [86, 'walk', 5, 1, [2]], [100, 'boss', 1, 0, [1]], [104, 'walk', 4, 1.2, [0, 4]], [120, 'smoker', 1, 0, [2]], [122, 'run', 4, .8, [2]], [136, 'walk', 3, 1.6, [4, 0]], [150, 'smoker', 2, .5, [0, 4]], [152, 'walk', 5, 1, [0, 4]], [168, 'walk', 8, .5, [2, 0, 4]]] },
];
LEVELS.push(...NIGHT2);
const PLAIN = { march: 'walk', chief: 'walk', digger: 'walk', smoker: 'walk' };

class Game extends Base {
  constructor(level = 1, seed = 1, opt = {}) {
    super(level, seed, opt); const L = this.L; this.n2 = this.wild && L.night2 ? 1 : 0;
    // things 地上的哨子　whistle 手上有几个　back 全体后退走到第几秒　digs 正在挖的格子　tea 每格茶有多满　bags 飞着的面粉包　smokes 烟　outs 从大衣里掉出来的　show 全场停下来看的那一刻
    Object.assign(this, { things: [], whistle: 0, back: null, digs: {}, tea: {}, plans: {}, bags: [], smokes: [], outs: [], show: null, off: 0, combV: -1, combs: [], fogT: 0 }); this.knows = opt.knows || {}; this.buf.blow = 0; this.p.blow = 0; Object.assign(this.used, { blow: 0, chief: 0, tea: 0, fire: 0, fan: 0 });
    if (this.n2) for (const [k, x, row, o] of L.start || []) { const f = this.born({ k, sq: { id: 99, order: 'go', brain: null }, row, o }); f.x = x; this.foes.push(f); }
    Object.assign(this.count, { chiefs: 0, bumps: 0, blown: 0, dug: 0, fires: 0, burned: 0, soaked: 0, smokes: 0, fanned: 0, astray: 0, layers: 0 }); if (this.n2) this.endT = L.dawn;
  }

  // ── 来怪
  wave(t, k, n, gap, row, o) {
    const on = this.wild && this.L.night2; if (k !== 'squad') return super.wave(t, on ? k : PLAIN[k] || k, n, gap, row, o);
    const sq = { id: this.squads.length, order: on ? 'stop' : 'go', brain: on ? (G, s, dt) => G.drill(s, dt) : null, t: 0, next: null, walk: 0, chief: null }; this.squads.push(sq);
    if (!on) { for (let i = 0; i < n * row.length + 1; i++) this.queue.push({ t: t + i * 1.1 + this.r() * .8, k: 'walk', sq, row: row[this.r() * row.length | 0] }); return; }     // 没开过会：三三两两地来
    for (let i = 0; i < n; i++) for (const r of row) this.queue.push({ t, k: 'march', sq, row: r, x: 9.5 + i * gap }); this.queue.push({ t, k: 'chief', sq, row: row[row.length >> 1], x: 9.5 + (n - 1) * gap + W.tail });
  }
  born(q) {
    const f = super.born(q); if (!this.n2) return f; if (q.x || q.o?.x) f.x = q.x || q.o.x; Object.assign(f, { hid: 0, hidT: 0, past: 0, rush: 0, soak: null, climb: 0, lost: 0, ld: 0, bk: 0, blow: 0, arm: 0, cool: 0 });
    if (f.k === 'chief') { f.sq.chief = f; f.pref = 1; } if (f.k === 'digger') { f.col = q.o ? q.o.col : 6; f.dug = 0; f.dg = 0; } if (f.boss) { f.coat = 3; f.max = f.hp = W.hp1 * 3; f.gap = 9; } return f;
  }

  // ── 一步
  step(dt, inp = {}) {
    if (inp.blow) this.buf.blow = TUNE.buffer; if (!this.n2 || this.over || this.stopT > 0) return super.step(dt, inp);
    if (this.show) { // 全场停下来看。按的键照样记着
      const b = this.buf; if (inp.place) { b.place = inp.place; b.placeT = TUNE.buffer; } if (inp.swing) b.swing = TUNE.buffer; const s = this.show, p = this.p; s.t += dt; if (s.t < .7 && p.x > s.f.x - 2.75 && !this.hits(p.x - 3 * dt, p.y)) { p.x -= 3 * dt; p.dir = 1; p.face = 0; p.sw = 0; } p.vx = p.vy = 0; if (s.t >= s.d) { this.show = null; if (s.then) s.then(); } return; }
    this.night(dt); super.step(dt, inp); this.buf.blow -= dt; if (!this.over && this.t >= this.L.dawn) { this.over = 'win'; this.off = this.foes.length; this.emit('win'); if (this.off) this.emit('off', { n: this.off }); }
  }
  night(dt) {
    this.digs = {}; this.p.blow = max(0, this.p.blow - dt); if (this.back) { this.back.t += dt; const B = this.back, a = W.halt, b = a + W.back; if (B.t >= a && !B.went) { B.went = 1; this.emit('march', { back: 1 }); } if (B.t >= b && !B.huh) { B.huh = 1; this.emit('huh'); } if (B.t >= b + W.look) { this.back = null; for (const f of this.foes) f.bk = 0; } }
    this.trenches(dt); this.flour(dt); for (const o of this.outs) { o.t += dt; const c = floor(o.x); if (o.t > .25 && c < 9 && this.g(c, o.y).wet) { if (!o.wet) { o.wet = 1; this.emit('splash', { x: o.x, y: o.y + .5 }); } o.x += TUNE.drift * dt; } else if (o.wet) { o.wet = 0; o.t = 1.2; } else if (o.t > 2.4) o.x += 1.15 * dt; } this.outs = this.outs.filter((o) => o.x < 10.6);
  }
  stepAria(dt, inp) {
    super.stepAria(dt, inp); if (!this.n2) return; const p = this.p;
    for (const w of this.things) if (hypot(w.x - p.x, w.y - p.y) < .62) { w.gone = 1; this.whistle++; this.gotT = this.t; this.emit('gotWhistle', { x: w.x, y: w.y }); } this.things = this.things.filter((w) => !w.gone);
    // 吹哨子：他们只认哨声，不认人
    if (this.buf.blow > 0 && this.whistle > 0 && !p.sw && !this.back) { this.buf.blow = 0; this.whistle--; this.used.blow++; this.count.blown++; this.back = { t: 0 }; p.blow = 1; p.lock = .6; p.vx = p.vy = 0; this.emit('blow', { x: p.x, y: p.y }); for (const f of this.foes) if (!f.boss && !f.soak) { f.bk = 1; f.arm = 0; f.hid = 0; f.rush = 0; } }
  }

  // ── 小队：指挥官吹一声全队走，吹两声全队趴下。他倒了，队伍就乱跑一阵
  drill(s, dt) {
    const C = s.chief, M = this.foes.filter((f) => f.sq === s && f.k === 'march' && !f.dead); if (!C) return;
    if (s.order === 'panic') { s.t += dt; if (s.t > W.panic) s.order = 'free'; return; } if (s.order === 'free') return;
    if (C.dead) { if (M.length) { s.order = 'panic'; s.t = 0; for (const f of M) f.pn = null; this.emit('panic', { x: C.x, y: C.row + .5, n: M.length }); } else s.order = 'free'; return; }
    if (!M.length) { s.order = 'free'; return; }                                                                                  // 没兵了，他自己走
    if (this.back) { s.t = 0; s.next = null; s.order = 'go'; return; }
    if (C.star > 0 || C.hop > 0 || C.wet || C.pushT > 0) { s.t = 0; s.next = null; s.order = 'stop'; return; }                       // 他晕着：没人下令，全队站着等
    s.t += dt; if (s.order === 'go') s.walk += FOES.march.v * dt; else if (s.order === 'down') s.walk += FOES.march.v * W.crawl * dt;
    if (s.next) { s.next.t -= dt; if (s.next.t <= 0) { s.order = s.next.o; s.next = null; s.t = 0; } return; }
    const want = s.order === 'stop' ? (s.t > .35 ? 'go' : 0) : s.order === 'go' ? (s.t > W.go ? 'down' : 0) : s.t > W.down ? 'go' : 0;
    if (want) { const n = want === 'down' ? 2 : 1; s.next = { o: want, t: W.hear + (n - 1) * .2 }; C.blow = .4 + n * .2; C.blasts = n; this.emit('whistle', { x: C.x, y: C.row + .5, n }); }
  }
  busy(f) { return f.star > 0 || f.hop > 0 || f.pushT > 0 || f.air > 0 || !!f.wet; }
  // 趴着：灯光和蜡烛的火都从头顶过去。被扇晕的、正在啃东西的不算
  prone(f) { return f.k === 'march' && f.sq.order === 'down' && !this.busy(f) && !(f.tell > 0) && !(f.rest > 0) && !f.bk && !(f.lost > 0); }
  // 再过 a 秒，它是不是正趴着（节拍固定，听得出来；机器人和画面都问它）
  ducks(f, a) { const s = f.sq; if (!this.n2 || f.k !== 'march' || !['go', 'down'].includes(s.order) || f.star > a || this.back) return false; let o = s.order, left = s.next ? s.next.t : o === 'go' ? W.go - s.t + W.hear + .2 : W.down - s.t + W.hear; while (a > left) { a -= left; o = o === 'go' ? 'down' : 'go'; left = o === 'go' ? W.go + W.hear + .2 : W.down + W.hear; } return o === 'down'; }
  stepChief(f, dt) {
    f.blow = max(0, f.blow - dt); f.at += dt; f.fl = max(0, f.fl - dt * 7); let tail = -9; for (const o of this.foes) if (o.sq === f.sq && o.k === 'march' && !o.dead && !o.wet) tail = max(tail, o.x); const goal = max(W.post, tail + W.tail), d = f.x - goal; f.still = d < .02 ? 1 : 0; if (d > 0) f.x -= min(d, f.v * 1.3 * this.slowOf(f) * dt);
  }
  stepPanic(f, dt) {
    f.at += dt; f.fl = max(0, f.fl - dt * 7); f.tell = 0; const q = f.pn ||= { t: 0, vx: 0 }; q.t -= dt;
    if (f.turn) { f.turn.u += W.panicV * dt; const u = min(1, f.turn.u); f.y = f.turn.from + (f.turn.to - f.turn.from) * u; if (u >= .5) f.row = f.turn.to; if (u >= 1) { f.turn = null; f.y = f.row; } return; }
    if (q.t <= 0) { q.t = .45 + this.r() * .55; const a = this.r(), c = floor(f.x), to = f.row + (a < .22 ? 1 : -1); if (a < .44 && c < 9 && to >= 0 && to < 5 && this.g(c, to).walk) { f.turn = { from: f.row, to, u: 0 }; return; } q.vx = this.r() < .56 ? 1 : -1; }
    const x = f.x + q.vx * W.panicV * dt, c = floor(x); if (x < 1.4 || x > 9.2 || (c < 9 && !this.g(c, f.row).walk)) q.vx *= -1; else f.x = x;
    if ((f.sore = (f.sore || 0) - dt) <= 0) for (const o of this.foes) if (o !== f && o.sq === f.sq && o.k === 'march' && !o.dead && !(o.sore > 0) && !this.busy(o) && !o.bk && o.row === f.row && !o.turn && abs(o.x - f.x) < .3) { f.star = o.star = W.bump; f.sore = o.sore = W.bump + 1.2; this.count.bumps++; this.emit('bump', { x: (f.x + o.x) / 2, y: f.row + .5 }); this.emit('star', { on: 1, x: f.x }); break; }   // 撞上了：都坐在地上转星
  }
  stepBack(f, dt) {
    const B = this.back; f.at += dt; f.fl = max(0, f.fl - dt * 7); f.tell = 0; f.blow = max(0, f.blow - dt); if (!B) { f.bk = 0; return; } if (f.k === 'chief') return;                                        // 真的指挥官还在：他急得直挥旗，没人理他
    if (f.turn) { const u = f.turn.u >= .5 ? 1 : 0; f.row = u ? f.turn.to : f.turn.from; f.turn = null; } f.y += (f.row - f.y) * min(1, dt * 8);
    if (B.t < W.halt || B.t > W.halt + W.back) return; const x = f.x + f.v * W.backV * dt, c = floor(x + .3); if (x < 11 && (c > 8 || this.g(c, f.row).walk)) f.x = x;
  }

  // ── 战壕。连着的几格算一条
  comb(c, r) { if (this.combV !== this.mapV) { this.combV = this.mapV; const old = this.combs; this.combs = []; for (let k = 0; k < 9; k++) for (let a = 0; a < 5; a++) if (this.map[a][k] === 't') { let b = a; while (b < 4 && this.map[b + 1][k] === 't') b++; this.combs.push({ id: k + 1, c: k, a, b, src: old.find((K) => K.c === k && K.a <= b && K.b >= a)?.src || null }); a = b; } } return this.combs.find((K) => K.c === c && r >= K.a && r <= K.b); }
  wet(c, r) { return this.tea[c + ',' + r] || 0; }                                                                                // 这一格的茶有多满
  low(f) { const c = floor(f.x); return c >= 0 && c < 9 && !!this.g(c, f.row).low; }
  canDig(c, r) { return r >= 0 && r < 5 && ['lawn', 'path', 'gravel', 'bed'].includes(this.g(c, r).k) && !this.at(c, r); }
  // 工兵：走到地方蹲下，先挖自己脚下这一格，再往上、往下
  stepDigger(f, dt) {
    const c = f.col; f.digging = 0; if (f.dug >= W.cells || f.x > c + .56) return 0; if (f.x < c || (this.map[f.row][c] !== 't' && !this.canDig(c, f.row))) { if (f.x < c) f.dug = W.cells; return 0; }
    const K = this.comb(c, f.row), next = !K ? f.row : [K.a - 1, K.b + 1].filter((r) => this.canDig(c, r)).sort((a, b) => abs(a - f.row) - abs(b - f.row) || a - b)[0]; if (next === undefined) { f.dug = W.cells; return 0; }
    f.at += dt; f.fl = max(0, f.fl - dt * 7); f.digging = 1; if (!f.dg) this.emit('dig', { x: c + .5, y: next + .5 }); f.dg += dt; this.digs[c + ',' + next] = min(1, f.dg / (W.dig / W.cells));
    if (f.dg >= W.dig / W.cells) { f.dg = 0; f.dug++; delete this.digs[c + ',' + next]; this.setGround(c, next, 't'); this.count.dug++; this.emit('dug', { x: c + .5, y: next + .5, done: f.dug >= W.cells ? 1 : 0 }); } return 1;
  }
  trenches(dt) {
    this.comb(0, 0); for (const i of this.items) if (i.k === 'stove') i.pour = 0; if (!this.combs.length) return;
    for (const K of this.combs) {
      // 茶炉挨着沟：热茶灌进去，这段时间它不出露水
      const S = this.items.find((i) => i.k === 'stove' && !i.gone && abs(i.c - K.c) === 1 && i.r >= K.a && i.r <= K.b && this.g(K.c, i.r).low); if (S) { S.pour = K.id; if (K.src !== S) { K.src = S; this.used.tea++; this.emit('pour', { x: K.c + .5, y: S.r + .5, id: S.id }); } } else if (K.src) { K.src = null; this.emit('cold', { x: K.c + .5, y: K.a + .5 }); }
      for (let r = K.a; r <= K.b; r++) { const k = K.c + ',' + r, v = this.tea[k] || 0; if (S) { const from = r === S.r ? 1 : this.wet(K.c, r + Math.sign(S.r - r)); if (from > .7) this.tea[k] = min(1, v + dt / W.pour); } else if (v) this.tea[k] = max(0, v - dt / W.cool); }
      // 躲在沟里的：人齐了，或者等久了，一起冲
      const M = this.foes.filter((f) => f.hid === K.id && f.row >= K.a && f.row <= K.b && !f.dead), p = this.plans[K.id]; if (!M.length) { if (p) delete this.plans[K.id]; continue; }
      if (!p) { if (M.length >= W.gang || M.some((f) => f.hidT > W.wait)) { const lamps = (r) => this.items.filter((i) => i.k === 'lamp' && i.r === r && i.c < K.c && this.lightEnd(i.c, r) > K.c).length + (this.items.some((i) => i.r === r && i.c === K.c - 1) ? 1 : 0); let best = K.a, bs = 1e9; for (let r = K.a; r <= K.b; r++) { const v = lamps(r) + M.reduce((a, f) => a + abs(f.row - r), 0) / M.length * .2; if (v < bs) { bs = v; best = r; } } this.plans[K.id] = { row: best, t: 0 }; this.emit('plan', { x: K.c + .5, y: best + .5, n: M.length }); } continue; }
      p.t += dt; if (M.every((f) => f.row === p.row && !f.turn) || p.t > 4) { for (const f of M) { f.hid = 0; f.past = K.id; f.rush = W.rushT; } delete this.plans[K.id]; this.emit('rush', { x: K.c + .5, y: p.row + .5, n: M.length }); }
    }
  }
  // 走进沟里：有热茶就泡下去，没有就躲起来等人；人齐了，一起往灯最少的那一排挪。返回 1 = 这一步不用往前走
  cover(f, dt) {
    const c = floor(f.x); if (!this.low(f)) return 0; const K = this.comb(c, f.row); if (!K) return 0;
    if (this.wet(c, f.row) > .75) {
      const free = (r) => r >= K.a && r <= K.b && this.wet(c, r) > .75 && !this.foes.some((o) => o.soak && o.soak.r === r && o.soak.c === c); if (f.x > c + .8) return 0;
      if (free(f.row)) { f.soak = { c, r: f.row, t: 0 }; f.hid = 0; f.rush = 0; f.tell = 0; f.past = K.id; this.count.soaked++; this.emit('soak', { x: c + .5, y: f.row + .5, n: this.foes.filter((o) => o.soak).length }); return 1; }
      if (f.shift !== K.id) for (let d = 1; d < 5; d++) for (const s of [f.pref, -f.pref]) if (free(f.row + s * d)) { f.shift = K.id; f.turn = { from: f.row, to: f.row + s, u: 0, q: 3 }; if (d > 1) f.shift = 0; return 1; }        // 这一格有人了，往旁边挪一挪
      f.past = K.id; f.hid = 0; return 0;                                                                                         // 满座，只好路过
    }
    if (f.past === K.id || f.x > c + .56) return 0; if (f.hid !== K.id) { f.hid = K.id; f.hidT = 0; this.emit('hide', { x: c + .5, y: f.row + .5 }); } const go = this.plans[K.id]; if (go && go.row !== f.row) f.turn = { from: f.row, to: f.row + Math.sign(go.row - f.row), u: 0, q: W.sneak }; f.hidT += dt; f.at += dt; f.fl = max(0, f.fl - dt * 7); f.tell = 0; return 1;
  }
  stepSoak(f, dt) {
    const s = f.soak; s.t += dt; f.at += dt; f.fl = max(0, f.fl - dt * 7); f.x += (s.c + .5 - f.x) * min(1, dt * 7); f.y = f.row = s.r;
    if (f.climb > 0) { f.climb -= dt; if (f.climb <= 0) { f.climb = 0; f.soak = null; f.x = s.c + .3; f.past = this.comb(s.c, s.r)?.id || 0; } } else if (this.wet(s.c, s.r) < .2) { f.climb = W.climb; this.emit('climb', { x: f.x, y: f.y + .5 }); }
  }

  // ── 面粉
  stepSmoker(f, dt) {
    f.cool = max(0, f.cool - dt); f.threw = max(0, (f.threw || 0) - dt); if (f.arm > 0) { f.at += dt; f.fl = max(0, f.fl - dt * 7); f.arm -= dt; if (f.arm <= 0) { f.arm = 0; f.cool = W.reload; f.threw = .3; this.bags.push({ x0: f.x - .55, x1: max(1.6, f.x - W.far), r: f.row, t: 0 }); this.emit('throw', { x: f.x, y: f.row + .5 }); } return 1; }
    if (f.cool <= 0 && f.x < W.from && f.x > 4 && !(f.tell > 0) && !(f.rest > 0) && !f.turn) { f.arm = W.arm; this.emit('arm', { x: f.x, y: f.row + .5 }); return 1; } return f.threw > 0 ? 1 : 0;
  }
  flour(dt) {
    for (const b of this.bags) { b.t += dt; if (b.t >= W.fly) { b.gone = 1; const c = clamp(round(b.x1 - 1.5), 0, 6), r = max(0, b.r - 1); this.smokes.push({ id: ++this.id, c, r, t: 0, out: null }); this.fogT ||= this.t; this.count.smokes++; this.emit('puff', { x: b.x1, y: b.r + .5 }); } } this.bags = this.bags.filter((b) => !b.gone);
    for (const a of this.air) a.fill(''); for (const s of this.smokes) { s.t += dt; if (s.out) { s.out.t += dt; const x = s.out.dir ? s.c + W.fanX * min(1, s.out.t / W.fan) : -99; if (s.out.dir) for (const f of this.foes) if (!f.boss && !f.soak && !(f.lost > 0) && !this.busy(f) && f.row >= s.r && f.row < s.r + 2 && f.x > x && f.x < x + 3.2) this.stray(f); if (s.out.t > W.fan) s.gone = 1; } else { if (s.t > W.smoke) s.gone = 1; for (let i = 0; i < 6; i++) this.air[s.r + (i / 3 | 0)][s.c + i % 3] = 's'; } } this.smokes = this.smokes.filter((s) => !s.gone);
  }
  // 面粉糊了眼：揉揉眼睛，往旁边那一排走；旁边要是水，就自己走进水里
  stray(f, n = 1) { const c = floor(f.x), ok = [1, -1].filter((d) => { const r = f.row + d; return r >= 0 && r < 5 && (c > 8 ? this.rows.includes(r) : this.g(c, r).walk || this.g(c, r).wet); }), wet = ok.filter((d) => c < 9 && this.g(c, f.row + d).wet), L = wet.length ? wet : ok; f.lost = W.lost; f.turn = null; f.y = f.row; f.from = f.row; f.ld = n && L.length ? L[this.r() * L.length | 0] : 0; f.tell = 0; f.arm = 0; f.hid = 0; f.rush = 0; if (n) this.count.astray++; this.emit('lost', { x: f.x, y: f.row + .5 }); }
  stepLost(f, dt) {
    f.lost -= dt; f.at += dt; f.fl = max(0, f.fl - dt * 7); if (f.ld && f.lost < W.lost - .55) { f.y += f.ld * 1.05 * dt; f.row = clamp(round(f.y), 0, 4); if (abs(f.y - f.from) >= (floor(f.x) < 9 && this.g(floor(f.x), f.from + f.ld).wet ? .62 : 1)) { f.row = f.from + f.ld; f.y = f.row; f.ld = 0; const c = floor(f.x); if (c < 9 && this.g(c, f.row).wet) { f.lost = 0; this.splash(f); } } } if (f.lost <= 0) { f.lost = 0; f.row = clamp(round(f.y), 0, 4); f.y = f.row; }
  }
  // 站在烟边上挥伞：朝右扇，烟扑回他们脸上；朝别处扇，烟散掉
  cloud() { const p = this.p; let best = null, bd = 1.05; for (const s of this.smokes) if (!s.out && s.t > .15) { const d = hypot(max(0, s.c - p.x, p.x - s.c - 3), max(0, s.r - p.y, p.y - s.r - 2)); if (d < bd) { bd = d; best = s; } } return best && { s: best, dir: !p.face && p.dir > 0 ? 1 : 0 }; }
  swingHit() {
    const f = this.n2 ? this.target() : null, arm = f && f.arm > 0, B = f && f.boss ? f : null; super.swingHit(); if (!this.n2) return; const p = this.p;
    if (p.hit && f && !B) { f.hid = 0; f.rush = 0; f.dg = 0; f.lost = 0; if (f.k === 'chief') this.used.chief++; if (arm) { f.arm = 0; f.cool = W.reload; f.star = 0; f.white = 1; this.stray(f, 0); this.emit('puff', { x: f.x, y: f.row + .5, own: 1 }); } }   // 举着面粉包被扇中：包在自己头上炸开
    if (p.fanT !== this.count.swings) { const C = this.cloud(); if (C) { p.fanT = this.count.swings; C.s.out = { t: 0, dir: C.dir }; this.used.fan++; if (C.dir) this.knows.fan = 1; this.count.fanned++; this.emit('fan', { x: C.s.c + 1.5, y: C.s.r + 1, dir: C.dir }); } }
  }

  bites(o) { return super.bites(o) && !o.pour; }                                                                                  // 正在烧洗澡水的茶炉不咬，那是大家的
  // ── 单个影子：先看有没有第二夜的事，没有就照第一版走
  stepFoe(f, dt) {
    if (!this.n2 || f.dead) return super.stepFoe(f, dt); if (f.rush > 0) f.rush -= dt; if (f.soak) return this.stepSoak(f, dt); if (this.busy(f)) { f.dg = 0; f.digging = 0; return super.stepFoe(f, dt); }
    if (f.bk) return this.stepBack(f, dt); if (f.lost > 0) return this.stepLost(f, dt); const o = f.sq.order; if (f.k === 'march' && o === 'panic') return this.stepPanic(f, dt); if (f.k === 'chief' && o !== 'free') return this.stepChief(f, dt);
    if (f.turn && f.turn.q) { f.turn.u += f.v * f.turn.q * dt; f.at += dt; const u = min(1, f.turn.u); f.y = f.turn.from + (f.turn.to - f.turn.from) * u; if (u >= .5) f.row = f.turn.to; if (u >= 1) { f.turn = null; f.y = f.row; } return; }
    if (f.k === 'digger' && this.stepDigger(f, dt)) return; if (f.k === 'smoker' && this.stepSmoker(f, dt)) return; if (!f.turn && this.cover(f, dt)) return; super.stepFoe(f, dt);
  }
  slowOf(f) { const k = super.slowOf(f); return this.n2 ? k * (f.rush > 0 ? W.rush : 1) * (this.prone(f) ? W.crawl : 1) : k; }
  seen(f) { if (!this.n2 || f.boss) return super.seen(f); if (f.k === 'chief' && f.sq.order !== 'free' && f.x > 8.7) return false; if (f.soak) return f.climb > 0 && f.climb < W.climb * .4; return !this.prone(f) && super.seen(f); }
  blocks(f) { return f.umb && !f.bk; }                                                                                             // 往回走时伞朝着外面，后背是空的
  target() { if (!this.n2) return super.target(); const F = this.foes; this.foes = F.filter((f) => !f.soak); const f = super.target(); this.foes = F; return f; }     // 泡着澡的不打，不礼貌
  aim() { const A = super.aim(); if (A && A.f.coat === 1) A.ok = 1; return A; }

  // ── 摆东西：战壕里只放得下蜡烛，灌了茶就放不了
  putOk(c, r, n = 0) { if (this.g(c, r).low) return n === 4 && !this.at(c, r) && !(this.wet(c, r) > 0); return super.putOk(c, r, n); }
  // 蜡烛丢进沟里：火顺着整条沟烧。平地上的蜡烛烧不到沟里的，也烧不到趴着的
  burn(i) {
    if (!this.n2) return super.burn(i); const K = this.g(i.c, i.r).low && this.comb(i.c, i.r), F = this.foes;
    if (!K) { const n = F.filter((f) => !f.boss && this.prone(f)).length; this.foes = F.filter((f) => f.boss || (!this.low(f) && !this.prone(f))); super.burn(i); this.foes = F; if (n) this.emit('ducked', { x: i.c + .5, y: i.r + .5 }); return; }
    i.gone = 1; if (this.wet(i.c, i.r) > .3) { this.emit('fizz', { x: i.c + .5, y: i.r + .5 }); return; } this.used.fire++; this.count.fires++; this.emit('fire', { x: i.c + .5, y: i.r + .5, a: K.a, b: K.b }); this.emit('shake', { a: 7 }); this.stopT = .07;
    for (const f of F) if (!f.boss && floor(f.x) === K.c && f.row >= K.a && f.row <= K.b) { f.umb = 0; this.hurt(f, ITEMS[4].dmg, 'candle'); if (f.dead) { this.count.candleKills++; this.count.burned++; } }
  }

  // ── 首领的大衣：里面三只叠着。第一次打断，大衣掀开；以后打断一次掉一只
  rowOf(f, r) { return f.boss && f.coat < 3 ? (f.coat === 2 ? r === f.row || r === f.row + 1 : r === f.row + 1) : super.rowOf(f, r); }
  lure(f) { return super.lure(f) + (f.k === 'chief' && f.sq.order !== 'free' || f.digging || f.arm > 0 ? .7 : 0); }
  midY(f) { return f.boss && f.coat < 3 ? f.y + (f.coat === 2 ? 1 : 1.5) : super.midY(f); }
  halfY(f) { return f.boss && f.coat < 3 ? (f.coat === 2 ? 1.1 : .75) : super.halfY(f); }
  sitsFor(f) { return f.coat || super.sitsFor(f); }
  tellOf(f) { return f.coat ? (f.coat === 3 ? TUNE.bossTell : TUNE.bossTell2) : super.tellOf(f); }
  bars(f, c, r) { return this.L.night2 ? !this.g(c, r).walk && !this.g(c, r).wet : super.bars(f, c, r); }                          // 他走桥，两边的水不拦他
  bossHit(f) { super.bossHit(f); if (!f.coat) return; f.gap = f.coat > 1 ? TUNE.bossGap : 4; if (!f.opened) this.unwrap(f); else this.dropOne(f); }
  unwrap(f, then) { f.opened = 1; f.tell = 0; this.show = { k: 'coat', t: 0, d: W.coat, f, then }; this.emit('coat', { x: f.x, y: f.row + .5 }); }
  dropOne(f) {
    f.coat--; this.count.layers++; f.tell = f.tryT = f.sit = 0; this.outs.push({ id: ++this.id, x: clamp(f.x - .15, .6, 8.7), y: min(4, f.row + 2), t: 0 }); this.emit('fall', { x: f.x, y: f.row + 1.5, n: f.coat });
    if (f.coat <= 0) { f.dead = 1; this.count.killed++; this.emit('kill', { x: f.x, y: f.row + .5, boss: 1, kind: 'boss', coat: 1 }); this.stopT = .2; return; } f.hp = min(f.hp, f.coat * W.hp1); f.v = f.coat === 2 ? W.v2 : W.v1; f.star = W.fall; f.gap = f.coat === 2 ? 4.5 : 3;
  }
  hurt(f, d, src) { if (!f.coat || f.dead) return super.hurt(f, d, src); const lo = (f.coat - 1) * W.hp1, k = f.star > 0 ? TUNE.starHurt : 1; if (f.hp - d * k > lo) return super.hurt(f, d, src); f.fl = 1; f.hp = lo; this.emit('hurt', { x: f.x, y: f.y + .5, d, src }); if (this.show) return; if (!f.opened) this.unwrap(f, () => this.dropOne(f)); else this.dropOne(f); }
  stepBoss(f, dt) {
    if (f.coat !== 1) return super.stepBoss(f, dt); if (f.dead || this.common(f, dt)) return;                                       // 只剩一只：拖着箱子走，使劲举，举不动，一屁股坐下
    if (f.sit > 0) { f.sit -= dt; return; } if (f.tryT > 0) { f.tryT -= dt; if (f.tryT <= 0) { f.tryT = 0; f.sit = W.sit; this.emit('sit', { x: f.x, y: f.row + 1.5 }); } return; }
    f.gap -= dt; if (f.gap <= 0 && f.x < 8.9) { f.gap = 5; f.tryT = W.tryT; this.emit('try', { x: f.x, y: f.row + 1.5 }); return; } if (this.items.some((i) => !i.gone && i.r === f.row + 1 && f.x - .5 > i.c + .1 && f.x - .5 <= i.c + 1.05)) return; f.x -= f.v * this.slowOf(f) * dt; if (f.x < 0) this.enter(f);
  }

  // 指挥官倒下，哨子掉在地上
  emit(k, o = {}) { super.emit(k, o); if (k === 'kill' && o.kind === 'chief' && this.n2) { this.count.chiefs++; let x = clamp(o.x, .5, 8.5), y = clamp(o.y, .5, 4.5); if (!this.g(floor(x), floor(y)).walk) for (let q = floor(x); q < 9; q++) if (this.g(q, floor(y)).walk) { x = q + .5; break; } this.things.push({ id: ++this.id, k: 'whistle', x, y, t: this.t }); this.emit('drop', { x, y }); } }

  // ── 要提示哪个键（只在第一次用得上时）
  get hint() {
    if (!this.n2 || this.over) return super.hint; const p = this.p, [c, r] = this.cell(); if (this.whistle > 0 && !this.used.blow && !this.back && this.foes.length > 2 && (this.t - this.gotT < 5 || this.foes.some((f) => f.x < 3.4))) return 'blow';
    if (this.fanLesson) return 'right';
    const C = this.L.teach.smoke && this.used.fan < 2 && p.cd <= 0 && this.cloud(); if (C && this.foes.some((f) => !f.boss && f.x > C.s.c && f.x < C.s.c + 6 && f.row >= C.s.r && f.row < C.s.r + 2)) return 'right';
    if (this.L.teach.trench) { const T = this.tips(); if (T.some((t) => t.c === c && t.r === r)) return 'place' + T[0].n; } return super.hint;
  }
  // 第一包面粉炸开了，她还没朝右扇过烟（knows 由网页记着，重来一局也算数）
  get fanLesson() { return !!(this.n2 && this.L.teach.smoke && this.fogT && !this.knows.fan); }
  // 地上值得标出来的格子。烟：站到它左边去扇。沟：里面有两只以上就教丢蜡烛，不然教在沟边摆茶炉。各教一次
  tips() {
    if (this.fanLesson) { const s = this.smokes.find((q) => !q.out); if (!s) return []; const c = max(0, s.c - 1), r = [s.r + 1, s.r].find((q) => this.g(c, q).walk); return r === undefined ? [] : [{ c, r, n: 'swing' }]; }
    if (!this.n2 || !this.combs.length || !this.L.teach.trench) return []; const out = []; for (const K of this.combs) { const n = this.foes.filter((f) => f.hid === K.id).length; if (!this.used.fire && n >= 2 && this.can(4) && !this.wet(K.c, K.a)) for (let r = K.a; r <= K.b; r++) if (this.putOk(K.c, r, 4)) return [{ c: K.c, r, n: 4 }]; if (!this.used.tea && this.can(2)) for (let r = K.a; r <= K.b; r++) if (this.putOk(K.c - 1, r, 2)) out.push({ c: K.c - 1, r, n: 2 }); } return out.slice(0, 1);
  }
}
TD.WILD = W; TD.NIGHT2 = NIGHT2; TD.Game = Game;
})(globalThis);
