// 晚安庭院 · 规则（不碰画面）。浏览器里直接用 <script> 载入，node 里 import './game.js' 后用 globalThis.TD。
// 坐标单位是「格」：x 0…9 从左到右，y 0…5 从上到下。屋子在 x<0，影子从 x>9 进来。
(function (root) {
'use strict';
const TUNE = {
  seats: 3,          // 火炉边坐得下几只影子，坐满就输（首领一进屋就把地方全占了）
  // 艾莉娅
  run: 3.3,          // 跑动速度，格/秒
  accel: 16,         // 起跑和停步的快慢，越大越跟手
  pick: .5,          // 捡露水的半径，格
  buffer: .18,       // 提前按键能记住多久，秒
  placeLock: .16,    // 摆下东西后站住多久，秒
  corner: .36,       // 蹭到墙角时，差多少格以内自动帮她滑过去
  // 挥伞
  swingUp: .07,      // 起手，秒
  swingHit: .10,     // 判定，秒
  swingEnd: .16,     // 收招，秒
  swingCd: 1.5,      // 两次挥伞的间隔，秒
  reach: 1.25,       // 伞够得到多远，格
  push: 1,           // 朝右挥，打退几格
  herd: 1,           // 1 = 朝上朝下挥能把影子扇到隔壁一排（赶怪）；0 = 关掉，只会打退，用来做对比
  herdTime: .26,     // 扇到隔壁一排要飞多久，秒
  reachRow: 1.15,    // 朝上朝下挥时，那个方向够得到多远，格
  star: 1.3,         // 小影子被打中后转星多久，秒
  starHurt: 2,       // 转星时受伤的倍数
  stop: .07,         // 打中时画面停顿，秒
  drift: 2,          // 掉进水里被水冲回右岸，每秒几格
  // 露水
  dewLife: 9,        // 掉在地上多久会干，秒
  dewMax: 30,        // 身上最多带多少
  // 影子咬摆件
  biteTell: .7,      // 变琥珀色到咬下去，秒
  biteRest: .7,      // 咬完歇多久，秒
  hopTime: .5,       // 跳的那种跳一次多久，秒
  // 首领
  bossTell: 1.5,     // 举皮箱（琥珀色）多久，秒
  bossTell2: 1.1,    // 半血以后举多久，秒
  bossGap: 6,        // 两次举皮箱之间隔多久，秒
  bossReach: 2.2,    // 砸下去压坏身前几格
  bossStar: 3.2,     // 被打断后转星多久，秒
  bossBack: .3,      // 被打断时退几格
  // 其他
  warn: 2.5,         // 影子出现前，院子右边提前多久亮出是哪一排，秒
  refund: .5,        // 收回摆件退几成
};
// 五种摆件：cost 花几滴露水，hp 能被咬几口
const ITEMS = [null,
  { k: 'lamp',  name: '提灯', cost: 4, hp: 3, every: 1.8, dmg: 1, fly: 6.5 },   // every 几秒打一发，fly 光点每秒飞几格
  { k: 'stove', name: '茶炉', cost: 3, hp: 3, every: 11, first: 4 },            // every 几秒出一滴，first 第一滴要等多久
  { k: 'stone', name: '石墩', cost: 2, hp: 12 },
  { k: 'candle',name: '蜡烛', cost: 4, hp: 99, fuse: .9, dmg: 9, r: 2 },         // fuse 点着后多久炸，r 往左右各炸几格（只炸这一排）
  { k: 'chime', name: '风铃', cost: 3, hp: 3, slow: .55 },                       // slow 整排影子的速度乘多少
];
// 四种影子和首领：hp 要打几下，v 每秒走几格
const FOES = {
  walk: { hp: 7, v: .27 },
  run:  { hp: 5, v: .72 },
  umb:  { hp: 7, v: .25, umb: 1 },
  jump: { hp: 6, v: .38, jump: 1 },
  boss: { hp: 90, v: .10, boss: 1 },
};
// 地面，一格一种。walk 走不走得过去，put 能不能摆东西，light 提灯的光过不过得去，wet 掉进去会被冲回右岸，
// leap 跳的能翻过去，smash 首领砸了变成什么，low 光从头顶飞过、照不到里面（留给下一轮的壕沟，现在没有哪一格用它）
const GROUND = {
  '.': { k: 'lawn',   walk: 1, put: 1, light: 1 },
  '=': { k: 'path',   walk: 1, put: 1, light: 1 },
  ':': { k: 'gravel', walk: 1, put: 0, light: 1 },                            // 碎石小路：走得过去，摆不住东西
  'v': { k: 'bed', walk: 1, put: 0, light: 1 },                               // 菜畦：走得过去，不能往菜上摆东西
  '#': { k: 'hedge',  walk: 0, put: 0, light: 1 },
  'w': { k: 'pond',   walk: 0, put: 0, light: 1, wet: 1 },
  'b': { k: 'bridge', walk: 1, put: 0, light: 1 },                            // 水上的木桥：桥上朝上朝下扇，都会掉进水里
  'W': { k: 'wall',   walk: 0, put: 0, light: 0, leap: 1, smash: 'r' },
  'r': { k: 'rubble', walk: 1, put: 0, light: 1 },
};
// 每一关：map 院子长什么样（五排九列）；items 能用到第几种；unlock 过几秒才给第几种；dew 开局带几滴；sky 每几秒从天上落一滴，skyX 落在哪几列；
// trail 开局地上有一串露水；teach 第一次用到时弹键帽提示哪些；preset 开局已经摆着的 [第几种, 第几列, 第几排]；
// waves：[第几秒, 影子, 几只, 每只隔几秒, 哪几排]。哪几排不写 = 轮着来；写数组 = 按数组轮流；'pair' = 一团影子，挤在相邻的两排
const LEVELS = [
  { name: '前院', map: ['#########', '.........', '=========', '.........', '#########'], items: 2, unlock: { 2: 58 }, dew: 0, sky: 2, skyX: [.8, 6.6], trail: 1, teach: { move: 1, herd: 1, fresh: [1, 2] },
    // 前 60 秒一只一只教，最后一团八只挤在相邻两排：赶成一排，灯就全打得到
    waves: [[6, 'walk', 1, 0, [2]], [20, 'walk', 1, 0, [1]], [34, 'walk', 1, 0, [3]], [48, 'walk', 2, 6, [1, 3]], [61, 'walk', 2, 5, [3, 2]], [71, 'run', 1, 0, [1]], [76, 'walk', 3, 5.5, [3, 1, 2]], [93, 'walk', 8, .75, [1, 2]]] },
  { name: '水池', map: [':::::::::', '...www...', '...bbb...', '...www...', ':::::::::'], items: 4, unlock: { 4: 46 }, dew: 8, sky: 4, skyX: [.6, 7.4], teach: { fresh: [3, 4] },
    waves: [[8, 'walk', 2, 7, [2]], [23, 'walk', 1, 0, [0]], [36, 'walk', 2, 6, [4, 0]], [50, 'umb', 1, 0, [2]], [60, 'walk', 4, 1.5, [2, 0, 1, 4]], [76, 'run', 2, 4, [0, 4]], [88, 'umb', 2, 3, [2, 4]], [100, 'walk', 5, 1.5, [0, 2, 4, 1]], [116, 'run', 3, 3, [4, 2, 0]], [129, 'umb', 3, 1.8, [0, 2, 4]], [141, 'walk', 7, 1.2, [2, 0, 1, 4, 3]]] },
  { name: '后院', map: ['.vv.vvW..', '..v......', 'vv.vv.W..', '....v....', '.vvv.vW..'], items: 5, unlock: { 5: 24 }, dew: 12, sky: 2.6, skyX: [.6, 5.6], teach: { fresh: [5] },
    // 撑伞的走在前面挡光，后面跟一团。首领那一拨：三把伞、七只走的，他压在最后
    waves: [[6, 'walk', 2, 4, [2, 0]], [15, 'walk', 2, 3.5, [4, 1]], [25, 'walk', 3, .7, [3, 4]], [34, 'jump', 2, 3.5, [2, 0]], [43, 'walk', 4, .6, [0, 1]], [52, 'jump', 2, 2.5, [4, 0]], [59, 'walk', 3, 2.5, [2, 3, 1]], [69, 'umb', 2, .5, [3, 4]], [70.6, 'walk', 4, .75, [3, 4]], [77, 'walk', 2, 2, [2, 4]], [81, 'run', 3, .8, [0, 1]], [88, 'jump', 2, 1.5, [0, 4]], [93, 'walk', 3, 2, [1, 3, 0]],
      [99, 'umb', 3, .3, [1, 2, 3]], [101, 'walk', 7, .55, [1, 2, 3]], [105.5, 'boss', 1, 0, [2]], [112, 'walk', 2, 2.5, [0, 4]], [118, 'walk', 4, 2.2, [3, 1, 4, 0]], [127, 'run', 4, .6, [3, 4]], [134, 'umb', 2, .4, [0, 1]], [135.6, 'walk', 5, .75, [0, 1]], [141, 'walk', 2, 2, [3, 1]], [146, 'jump', 2, 1.5, [0, 4]], [151, 'walk', 5, 2, [2, 3, 1]], [160, 'run', 3, .6, [1, 3]], [167, 'umb', 3, .4, [2, 3, 4]], [169, 'walk', 9, .55, [2, 3, 4]]] },
];
// 只用来测规则的五关（没有地形），不进成品。最不一样的是第 2、3、5 关，成品三关就从它们长出来：
// ★ 第 2 关（教赶怪）→ 前院　★ 第 3 关（打伞的、蜡烛）→ 水池　★ 第 5 关（跳的、首领）→ 后院
const rowsMap = (rows) => [0, 1, 2, 3, 4].map((r) => (rows.includes(r) ? '.' : '#').repeat(9)), ALL = [0, 1, 2, 3, 4];
const TESTS = [
  { map: rowsMap([1, 2, 3]), items: 1, dew: 0, sky: 3, trail: 1, teach: { move: 1, swing: 1, fresh: [1] }, waves: [[14, 'walk', 1, 0, [2]], [32, 'walk', 1, 0, [1]], [47, 'walk', 1, 0, [3]], [62, 'walk', 2, 6], [82, 'walk', 3, 6], [104, 'walk', 3, 6]] },
  { map: rowsMap(ALL), items: 3, unlock: { 2: 14, 3: 46 }, dew: 3, sky: 5, preset: [[1, 1, 2], [1, 2, 2]], teach: { herd: 1, fresh: [2, 3] }, waves: [[4, 'walk', 1, 0, [1]], [16, 'walk', 1, 0, [3]], [32, 'walk', 1, 0], [46, 'run', 1, 0], [58, 'walk', 3, 3], [72, 'run', 2, 3], [84, 'walk', 4, .9, 'pair'], [98, 'run', 3, 2], [110, 'walk', 5, 1.6], [120, 'run', 5, .7, 'pair'], [130, 'walk', 8, .6, 'pair'], [139, 'run', 4, .8, 'pair']] },
  { map: rowsMap(ALL), items: 4, unlock: { 4: 34 }, dew: 6, sky: 6, teach: { fresh: [4] }, waves: [[16, 'walk', 1, 0], [28, 'walk', 2, 4], [42, 'umb', 1, 0], [54, 'umb', 1, 0], [64, 'walk', 4, .9, 'pair'], [80, 'umb', 2, 1, 'pair'], [90, 'run', 4, .8, 'pair'], [100, 'walk', 6, .7, 'pair'], [112, 'umb', 4, .8, 'pair'], [122, 'run', 4, .8, 'pair'], [131, 'walk', 6, .7, 'pair'], [138, 'umb', 4, .8, 'pair'], [148, 'run', 3, .9, 'pair']] },
  { map: rowsMap(ALL), items: 5, unlock: { 5: 30 }, dew: 6, sky: 6, teach: { fresh: [5] }, waves: [[16, 'walk', 2, 5], [34, 'jump', 1, 0], [45, 'jump', 1, 0], [56, 'walk', 4, .9, 'pair'], [70, 'jump', 3, .9, 'pair'], [84, 'umb', 3, 1, 'pair'], [96, 'run', 3, 1.8], [108, 'jump', 4, .8, 'pair'], [122, 'walk', 6, .7, 'pair'], [134, 'umb', 4, .8, 'pair'], [146, 'jump', 5, .7, 'pair'], [154, 'run', 6, .6, 'pair']] },
  { map: rowsMap(ALL), items: 5, dew: 7, sky: 6, teach: {}, waves: [[16, 'walk', 2, 5], [30, 'run', 2, 4], [42, 'umb', 2, 1, 'pair'], [58, 'jump', 2, 1, 'pair'], [70, 'walk', 5, .8, 'pair'], [84, 'umb', 3, .9, 'pair'], [96, 'run', 3, 1.8], [106, 'boss', 1, 0, [2]], [118, 'walk', 4, .9, 'pair'], [134, 'run', 3, .9, 'pair'], [148, 'jump', 4, .8, 'pair'], [162, 'umb', 3, .9, 'pair'], [174, 'walk', 6, .7, 'pair']] },
];
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const rng = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

class Game {
  // level：1…3 成品关，11…15 测规则的五关
  constructor(level = 1, seed = 1, opt = {}) {
    const L = opt.L || (level > 10 ? TESTS[level - 11] : LEVELS[level - 1]);
    Object.assign(this, { level, seed, L, r: rng(seed * 7919 + level * 104729), t: 0, over: '', overT: 0, stopT: 0, ev: [], id: 0, dew: L.dew, items: [], foes: [], shots: [], dews: [], squads: [], guests: [], skyT: 2.5, bag: [], mapV: 0 });
    this.wild = opt.wild ?? 1;                                         // 特别关的开关：1 = 第 4–6 关影子会听哨子、挖战壕、丢面粉（规则在 wild.js）；0 = 全是第一版。前三关开不开都一样
    // 同一关连着输，网页那边会传 gift：开局多给几成露水（.5 .75 1）。不传就是 0，成绩、测试都不受影响。开局没有露水的第一关，按地上那串四滴来算
    this.gift = opt.gift || 0; if (this.gift) this.dew = Math.min(TUNE.dewMax, this.dew + Math.ceil((L.dew || 4) * this.gift));
    this.map = L.map.map((s) => [...s]); this.air = L.map.map(() => Array(9).fill(''));   // air 是盖在地面上的一层（下一轮的烟），'' = 没有
    this.rows = [0, 1, 2, 3, 4].filter((r) => this.g(8, r).walk); this.route();
    this.p = { x: 1.5, y: 2.5, vx: 0, vy: 0, dir: 1, face: 0, lock: 0, sw: 0, swT: 0, cd: 0, hit: 0, moved: 0 };
    this.buf = { place: 0, placeT: 0, swing: 0, take: 0 };
    this.used = { swing: 0, herd: 0, place: [0, 0, 0, 0, 0, 0] };
    this.count = { picked: 0, dried: 0, swings: 0, hits: 0, herds: 0, dunks: 0, candleKills: 0, placed: [0, 0, 0, 0, 0, 0], lost: 0, killed: 0, runDist: 0, broke: 0, slams: 0, walls: 0 };
    // 把每一波摊开成一只一只，连同是哪一排，开局就定好。一波 = 一个小队
    this.queue = [];
    for (const w of L.waves) this.wave(...w);
    this.queue.sort((a, b) => a.t - b.t); this.total = this.queue.length; this.endT = this.queue[this.total - 1].t;
    for (const [n, c, r] of L.preset || []) this.items.push(this.make(n, c, r));
    if (L.trail) for (let i = 0; i < 4; i++) this.dews.push({ id: ++this.id, x: 2.4 + i * .85, y: 2.5, z: 0, t: 0, life: 1e9 });
  }
  wave(t, k, n, gap, row, o) {
    const sq = { id: this.squads.length, order: 'go', brain: null }, a = row === 'pair' ? this.rows[0] + (this.r() * (this.rows.length - 1) | 0) : 0, z = this.r() * 2 | 0; this.squads.push(sq);
    for (let i = 0; i < n; i++) this.queue.push({ t: t + i * gap, k, sq, row: row === 'pair' ? a + (i + z) % 2 : row ? row[i % row.length] : this.nextRow(), o });
  }
  make(n, c, r) { const I = ITEMS[n]; return { id: ++this.id, n, k: I.k, c, r, hp: I.hp, max: I.hp, t: 0, cd: n === 2 ? I.first : .35, fl: 0 }; }
  nextRow() { if (!this.bag.length) { this.bag = [...this.rows]; for (let i = this.bag.length - 1; i > 0; i--) { const j = this.r() * (i + 1) | 0; [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } } return this.bag.pop(); }
  emit(k, o = {}) { this.ev.push({ k, ...o }); }

  // ── 地面
  g(c, r) { return GROUND[this.map[clamp(r, 0, 4)][clamp(c, 0, 8)]]; }
  // 中途改一格地面：改完重新算路。摆不住东西的格子，上面的东西就没了
  setGround(c, r, k) { this.map[r][c] = k; this.mapV++; this.route(); if (!GROUND[k].put) { const i = this.at(c, r); if (i) this.breakItem(i, 'ground'); } this.emit('ground', { c, r, to: k }); }
  // 从屋子往外算每一格有多远，影子每次往更近的那格走。way：0 往左，±1 往上往下，2 上下一样近（往中间那排走；已经在中间就看它自己的脾气），3 往右
  route() {
    const ok = (c, r) => r >= 0 && r < 5 && c >= 0 && c <= 9 && (c === 9 ? this.rows.includes(r) : this.g(c, r).walk), D = this.dist = [0, 1, 2, 3, 4].map(() => Array(10).fill(1e9));
    for (let n = 0, go = 1; go && n < 60; n++) { go = 0; for (let r = 0; r < 5; r++) for (let c = 0; c < 10; c++) if (ok(c, r)) { const d = Math.min(c ? D[r][c - 1] : 0, r ? D[r - 1][c] : 1e9, r < 4 ? D[r + 1][c] : 1e9, c < 9 ? D[r][c + 1] : 1e9) + 1; if (d < D[r][c]) { D[r][c] = d; go = 1; } } }
    this.way = D.map((row, r) => row.map((d, c) => { if (!ok(c, r)) return 0; const L = c ? D[r][c - 1] : 0, U = r ? D[r - 1][c] : 1e9, N = r < 4 ? D[r + 1][c] : 1e9; if (L < d) return 0; if (U < d && N < d) return 2; if (U < d) return -1; if (N < d) return 1; return 3; }));
  }
  wayOf(f, c, r = f.row) { const w = this.way[r][clamp(c, 0, 9)]; return w === 2 ? (r < 2 ? 1 : r > 2 ? -1 : f.pref) : w; }
  // 一只影子从 (x, row) 起会走过哪些格：[[列, 排], …]，走到屋子为止。画脚印和机器人估算都用它
  path(f, x = f.x, row = f.row) { const P = []; let c = clamp(Math.floor(x), 0, 9), r = row, leap = f.jump; for (let n = 0; n < 40 && c >= 0; n++) { P.push([c, r]); if (leap && c > 0 && this.g(c - 1, r).leap) { leap = 0; c -= 2; continue; } const w = this.wayOf(f, c, r); if (w === 0) c--; else if (w === 3) c++; else r += w; } return P; }
  // 从第 c 列往右，光最远照到哪
  lightEnd(c, r) { for (let q = c + 1; q < 9; q++) if (!this.g(q, r).light) return q; return 9.6; }
  // 提灯看不看得见它（下一轮的壕沟和烟走这里）
  seen(f) { const c = clamp(Math.floor(f.x), 0, 8); return f.boss || (!this.g(c, f.row).low && !this.air[f.row][c]); }
  solid(x, y) { return x < .15 || x > 8.85 || y < .15 || y > 4.85 || !this.g(Math.floor(x), Math.floor(y)).walk; }
  hits(x, y) { return this.solid(x - .2, y - .14) || this.solid(x + .2, y - .14) || this.solid(x - .2, y + .14) || this.solid(x + .2, y + .14); }

  // ── 摆件和露水
  open(n) { return n >= 1 && n <= this.L.items && this.t >= ((this.L.unlock || {})[n] || 0); }   // 第 n 种现在给不给用
  can(n) { return this.open(n) && this.dew >= ITEMS[n].cost; }
  cell() { return [clamp(Math.floor(this.p.x), 0, 8), clamp(Math.floor(this.p.y), 0, 4)]; }
  at(c, r) { return this.items.find((i) => !i.gone && i.c === c && i.r === r); }
  putOk(c, r, n = 0) { return !!this.g(c, r).put && !this.at(c, r); }   // n 是要摆第几种（战壕里只放得下蜡烛）
  rowOf(f, r) { return f.boss ? Math.abs(f.row - r) <= 1 : f.row === r; }
  drop(x, y, z = 0) { x = clamp(x, .3, 8.7); y = clamp(y, .3, 4.7); if (this.solid(x, y)) return false; this.dews.push({ id: ++this.id, x, y, z, t: 0, life: TUNE.dewLife }); return true; }

  // ── 挥伞够得着谁、会把它送去哪
  // 朝左右时看这一排（身前没有就看身后）；朝上朝下时，这一排和那个方向的隔壁一排都够得着
  target() {
    const p = this.p; let best = null, bd = 9;
    for (const f of this.foes) {
      if (f.air > 0 || f.dead || f.hop > 0 || f.wet) continue;
      const dy = this.midY(f) - p.y, half = this.halfY(f); if (Math.abs(dy) > half && !(p.face && dy * p.face > 0 && Math.abs(dy) < half - .72 + TUNE.reachRow)) continue;
      const dx = f.x - p.x, side = f.boss ? .7 : 0, d = Math.max(0, Math.abs(dx) - side); if (d > TUNE.reach) continue;
      const s = d + (p.face || Math.sign(dx) === p.dir || Math.abs(dx) < .3 ? 0 : 2) - this.lure(f); if (s < bd) { bd = s; best = f; }
    } return best;
  }
  lure(f) { return f.tell > 0 ? .3 : 0; }                                // 差不多远时，先够要紧的那只
  midY(f) { return f.y + .5; }
  halfY(f) { return f.boss ? 1.6 : .72; }
  // 往右推能推到哪：碰到墙就停
  pushTo(f) { let x = Math.min(Math.max(f.x, 9.3), f.x + TUNE.push); for (let c = Math.floor(f.x) + 1; c <= Math.floor(x) && c < 9; c++) if (!this.g(c, f.row).walk && !this.g(c, f.row).wet) return Math.max(f.x, c - .25); return x; }
  bankX(x, r) { for (let c = Math.floor(x); c < 9; c++) if (!this.g(c, r).wet) return c + .35; return 8.9; }
  // 画面用它提前画出影子会落在哪格。ok = 0 是扇不动；wet = 1 是会掉进水里，x 是它爬上岸的地方
  aim() {
    const f = this.target(); if (!f) return null; const h = TUNE.herd ? this.p.face : 0, c = Math.floor(f.x);
    if (f.boss) return { f, ok: f.tell > 0 ? 1 : 0, row: f.row, x: f.x + TUNE.bossBack, dy: 0 };
    if (h) { const row = f.row + h, G = row >= 0 && row < 5 && (c > 8 ? this.rows.includes(row) ? GROUND['.'] : null : this.g(c, row)), ok = G && (G.walk || G.wet) ? 1 : 0, wet = ok && G.wet ? 1 : 0; return { f, ok, wet, row: ok ? row : f.row, x: wet ? this.bankX(f.x, row) : f.x, dy: h }; }
    const x = this.pushTo(f), wet = x < 9 && this.g(Math.floor(x), f.row).wet ? 1 : 0; return { f, ok: 1, wet, row: f.row, x: wet ? this.bankX(x, f.row) : x, dy: 0 };
  }
  // 要提示哪个键：只在第一次用到时给（画面画成键帽，不写字）
  get hint() {
    if (this.over) return ''; const T = this.L.teach || {}, p = this.p;
    if (T.move && p.moved < .8) return 'move';
    if (T.herd && TUNE.herd && this.used.herd < 3 && p.cd <= 0) { const lamp = (r) => this.items.some((i) => i.n === 1 && i.r === r), f = this.foes.find((q) => !(q.hop > 0) && !q.wet && Math.abs(q.x - p.x) < TUNE.reach && Math.abs(q.row + .5 - p.y) < 1.1 && !lamp(q.row)); if (f) for (const d of [1, -1]) if (lamp(f.row + d)) return d > 0 ? 'down' : 'up'; }
    if ((T.swing || T.herd) && this.used.swing < 2 && p.cd <= 0) { const f = this.target(); if (f && f.x < (T.swing ? 7 : 2.6)) return 'swing'; }
    if (!this.putOk(...this.cell()) || this.foes.some((f) => f.boss || (Math.abs(f.x - p.x) < 2 && Math.abs(f.y + .5 - p.y) < 1.2))) return '';     // 有影子在跟前就先别教摆东西
    for (const n of [...(T.fresh || [])].reverse()) if (this.used.place[n] < (n === 1 ? 2 : 1) && this.can(n)) return 'place' + n;
    return '';
  }
  hurt(f, d, src) {
    if (f.dead) return; if (f.star > 0) d *= TUNE.starHurt; f.hp -= d; f.fl = 1; this.emit('hurt', { x: f.x, y: f.y + .5, d, src });
    if (f.hp <= 0) { f.dead = 1; this.count.killed++; this.emit('kill', { x: f.x, y: f.y + .5, boss: f.boss, kind: f.k, src }); if (f.boss) { this.stopT = .25; this.emit('shake', { a: 14 }); } }
  }

  // ── 一步
  step(dt, inp = {}) {
    // 按键先记下来，停顿时也不丢
    const b = this.buf, T = TUNE;
    if (inp.place) { b.place = inp.place; b.placeT = T.buffer; } if (inp.swing) b.swing = T.buffer; if (inp.take) b.take = T.buffer;
    if (this.over) { this.overT += dt; return; }
    if (this.stopT > 0) { this.stopT -= dt; return; }
    this.t += dt; for (const n in this.L.unlock || {}) { const u = this.L.unlock[n]; if (this.t >= u && this.t - dt < u) this.emit('unlock', { n: +n }); }
    this.stepAria(dt, inp); this.stepSpawn(dt); this.stepItems(dt); this.stepShots(dt);
    for (const s of this.squads) if (s.brain) s.brain(this, s, dt);            // 小队指挥：只下口令（s.order），怎么走还是每只影子自己的事
    for (const f of this.foes) f.boss ? this.stepBoss(f, dt) : this.stepFoe(f, dt);
    for (const d of this.dews) { d.t += dt; if (d.z > 0) d.z = Math.max(0, d.z - dt * 3.2); if (d.t > d.life) { d.gone = 1; this.count.dried++; } }
    this.items = this.items.filter((i) => !i.gone); this.foes = this.foes.filter((f) => !f.dead); this.dews = this.dews.filter((d) => !d.gone); this.shots = this.shots.filter((s) => !s.gone);
    b.placeT -= dt; if (b.placeT <= 0) b.place = 0; b.swing -= dt; b.take -= dt;
    if (!this.over && !this.queue.length && !this.foes.length) { this.over = 'win'; this.emit('win'); }
  }
  stepAria(dt, inp) {
    const T = TUNE, p = this.p, b = this.buf; let ix = inp.x || 0, iy = inp.y || 0; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    p.lock = Math.max(0, p.lock - dt); p.cd = Math.max(0, p.cd - dt);
    const slow = p.lock > 0 ? 0 : p.sw ? .35 : 1, k = 1 - Math.exp(-T.accel * dt);
    p.vx += (ix * T.run * slow - p.vx) * k; p.vy += (iy * T.run * slow - p.vy) * k;
    const x0 = p.x, y0 = p.y, dx = p.vx * dt, dy = p.vy * dt;
    if (!this.hits(p.x + dx, p.y)) p.x += dx; else { p.vx = 0; if (!iy) this.slip(p, dx, 0, dt); }
    if (!this.hits(p.x, p.y + dy)) p.y += dy; else { p.vy = 0; if (!ix) this.slip(p, 0, dy, dt); }
    const d = Math.hypot(p.x - x0, p.y - y0); p.moved += d; this.count.runDist += d;
    if (!p.sw) { if (Math.abs(ix) > .3) p.dir = Math.sign(ix); if (Math.abs(iy) > .3 && Math.abs(iy) > Math.abs(ix) * 1.2) p.face = Math.sign(iy); else if (Math.abs(ix) > .3) p.face = 0; }   // face：0 朝左右，-1 朝上，1 朝下
    // 捡露水：走过去就捡到
    for (const w of this.dews) if (!w.gone && w.z < .5 && Math.hypot(w.x - p.x, w.y - p.y) < T.pick && this.dew < T.dewMax) { w.gone = 1; this.dew++; this.count.picked++; this.emit('pick', { x: w.x, y: w.y }); }
    // 挥伞：起手 → 判定 → 收招
    if (p.sw) {
      p.swT += dt;
      if (p.sw === 1 && p.swT >= T.swingUp) { p.sw = 2; p.hit = 0; }
      if (p.sw === 2) { if (!p.hit) this.swingHit(); if (p.swT >= T.swingUp + T.swingHit) p.sw = 3; }
      if (p.sw === 3 && p.swT >= T.swingUp + T.swingHit + T.swingEnd) { p.sw = 0; p.swT = 0; }
    } else if (b.swing > 0) { if (p.cd <= 0) { b.swing = 0; p.sw = 1; p.swT = 0; p.cd = T.swingCd; this.count.swings++; const f = this.target(); if (f && !p.face && Math.abs(f.x - p.x) > .3) p.dir = Math.sign(f.x - p.x); this.emit('swing', { x: p.x, y: p.y, dir: p.dir, face: p.face }); } }
    if (!p.sw && p.lock <= 0) {
      const [c, r] = this.cell(), old = this.at(c, r);
      if (b.place) { const n = b.place; b.place = 0;
        if (this.putOk(c, r, n) && this.can(n)) { const I = ITEMS[n]; this.dew -= I.cost; this.items.push(this.make(n, c, r)); p.lock = T.placeLock; this.used.place[n]++; this.count.placed[n]++; this.emit('place', { x: c + .5, y: r + .5, n }); }
        else this.emit('no', { n }); }
      else if (b.take > 0) { b.take = 0; if (old && old.k !== 'candle') { old.gone = 1; const back = Math.floor(ITEMS[old.n].cost * T.refund); this.dew = Math.min(T.dewMax, this.dew + back); p.lock = T.placeLock; this.emit('take', { x: c + .5, y: r + .5, back }); } }
    }
  }
  // 只按着一个方向却蹭到墙角：往空的那边帮她滑一点
  slip(p, dx, dy, dt) { const s = TUNE.run * dt * .8, e = TUNE.corner; for (const k of [1, -1]) if (dx ? !this.hits(p.x + dx, p.y + k * e) && !this.hits(p.x, p.y + k * s) : !this.hits(p.x + k * e, p.y + dy) && !this.hits(p.x + k * s, p.y)) { if (dx) p.y += k * s; else p.x += k * s; return; } }
  swingHit() {
    const p = this.p, A = this.aim(), T = TUNE; if (!A) return; const f = A.f; p.hit = 1;
    if (!A.ok) { this.emit('clang', { x: f.x - (f.boss ? .6 : 0), y: f.boss ? p.y : f.y + .5 }); this.stopT = .03; return; }   // 首领没举皮箱，或者那边是树篱、墙、院子外面：不动
    this.count.hits++; this.used.swing++; this.stopT = f.boss ? T.stop * 2 : T.stop; f.tell = 0; f.rest = 0; f.turn = null; const y = f.y;
    if (f.boss) this.bossHit(f);
    else { f.star = T.star; this.emit('star', { on: 1, x: f.x }); if (A.dy) { f.hop = T.herdTime; f.hopY = f.y; f.row = A.row; this.count.herds++; this.used.herd++; } else { f.pushT = .16; f.pushV = (this.pushTo(f) - f.x) / .16; f.y = f.row; }
      if (f.umb) { f.umb = 0; this.emit('umbOff', { x: f.x, y: y + .5 }); } this.emit('shake', { a: 4 }); }
    this.emit('hit', { x: f.x - .3, y: f.boss ? p.y : y + .5, dy: A.dy, wet: A.wet || 0, boss: f.boss, kind: f.k });
  }
  bossHit(f) { const T = TUNE; f.star = T.bossStar; this.emit('star', { on: 1, boss: 1, x: f.x }); f.gap = T.bossGap; f.pushT = .25; f.pushV = T.bossBack / .25; this.count.broke++; this.emit('shake', { a: 9 }); }
  stepSpawn(dt) {
    this.skyT -= dt; if (this.skyT <= 0) { this.skyT = this.L.sky * (.8 + .4 * this.r()); const [a, b] = this.L.skyX || [.8, 7.2]; for (let n = 0; n < 12; n++) if (this.drop(a + this.r() * (b - a), .3 + this.r() * 4.4, 2.4)) break; }
    while (this.queue.length && this.queue[0].t <= this.t) { const q = this.queue.shift(); this.foes.push(this.born(q)); this.emit('spawn', { row: q.row, boss: FOES[q.k].boss, kind: q.k }); }
  }
  born(q) { const F = FOES[q.k]; return { id: ++this.id, k: q.k, sq: q.sq, row: q.row, y: q.row, x: q.k === 'boss' ? 10 : 9.4, hp: F.hp, max: F.hp, v: F.v, umb: F.umb || 0, jump: F.jump || 0, boss: F.boss || 0, pref: this.r() < .5 ? -1 : 1, turn: null, wet: 0, tell: 0, rest: 0, star: 0, pushT: 0, pushV: 0, hop: 0, hopY: 0, air: 0, fl: 0, at: this.r() * 9, gap: 4 }; }
  // 快要出现的影子在哪一排
  warns() { return this.queue.filter((q) => q.t - this.t < TUNE.warn).map((q) => ({ row: q.row, k: q.k, u: 1 - (q.t - this.t) / TUNE.warn })); }
  stepItems(dt) {
    for (const i of this.items) { if (i.gone) continue; const I = ITEMS[i.n]; i.t += dt; i.fl = Math.max(0, i.fl - dt * 6);
      if (i.k === 'lamp') { i.cd -= dt; if (i.cd <= 0) { const end = Math.min(9.3, this.lightEnd(i.c, i.r)); if (this.foes.some((f) => this.rowOf(f, i.r) && f.x > i.c + .3 && f.x - (f.boss ? .7 : 0) < end && this.seen(f))) { i.cd = I.every; this.shots.push({ x: i.c + .8, r: i.r, d: I.dmg, end: this.lightEnd(i.c, i.r) }); this.emit('shoot', { x: i.c + .8, y: i.r + .5, id: i.id }); } } }
      if (i.k === 'stove' && !i.pour) { i.cd -= dt; if (i.cd <= 0) { i.cd = I.every; if (!this.drop(i.c + .5 + (this.r() - .5) * .9, i.r + .5 + (this.r() - .5) * .7, .5)) this.drop(i.c + .5, i.r + .7, .5); this.emit('brew', { x: i.c + .5, y: i.r + .5 }); } }
      if (i.k === 'candle' && i.t >= I.fuse) this.burn(i);
    }
  }
  burn(i) { i.gone = 1; const I = ITEMS[i.n]; const x = i.c + .5, y = i.r + .5, [a, b] = this.blast(i.c, i.r); this.emit('boom', { x, y, a, b }); this.emit('shake', { a: 7 }); this.stopT = .05; for (const f of this.foes) { const w = f.boss ? .7 : 0; if (f.x + w >= a && f.x - w <= b && this.rowOf(f, i.r)) { f.umb = 0; this.hurt(f, I.dmg, 'candle'); if (f.dead) this.count.candleKills++; } } }
  // 蜡烛会烧到这一排的哪一段：左右各 r 格，被墙挡住
  blast(c, r) { let a = c + .5 - ITEMS[4].r, b = c + .5 + ITEMS[4].r; for (let q = c - 1; q >= 0; q--) if (!this.g(q, r).light) { a = Math.max(a, q + 1); break; } return [Math.max(0, a), Math.min(b, this.lightEnd(c, r), 9.4)]; }
  stepShots(dt) {
    for (const s of this.shots) { s.x += ITEMS[1].fly * dt; if (s.x > Math.min(9.6, s.end)) { s.gone = 1; if (s.end < 9) this.emit('wallhit', { x: s.end, y: s.r + .5 }); continue; } let hit = null;
      for (const f of this.foes) if (!f.dead && this.rowOf(f, s.r) && this.seen(f)) { const w = f.boss ? .7 : .3; if (s.x >= f.x - w && s.x <= f.x + w + .1 && (!hit || f.x < hit.x)) hit = f; }
      if (hit) { s.gone = 1; if (this.blocks(hit)) this.emit('block', { x: s.x, y: s.r + .5 }); else this.hurt(hit, s.d, 'lamp'); } }
  }
  blocks(f) { return f.umb; }
  slowOf(f) { return this.items.some((i) => i.k === 'chime' && !i.gone && this.rowOf(f, i.r)) ? ITEMS[5].slow : 1; }
  breakItem(i, why) { i.gone = 1; this.count.lost++; this.emit('broken', { x: i.c + .5, y: i.r + .5, why, n: i.n }); }
  sitsFor(f) { return f.boss ? TUNE.seats : 1; }
  // 进了屋：在火炉边坐下，坐满就输
  enter(f) { f.dead = 1; for (let n = this.sitsFor(f); n > 0; n--) this.guests.push(f.k); this.emit('enter', { y: f.y + .5, kind: f.k, n: this.guests.length }); if (this.guests.length >= TUNE.seats) { this.over = 'lose'; this.loser = f; this.emit('lose', { y: f.row + .5 }); } }

  bites(o) { return o.k !== 'candle'; }                                    // 影子会不会停下来咬它
  // ── 单个影子
  // 正在被扇、被推、转星：这一步不能自己动，返回 1
  common(f, dt) {
    f.at += dt; f.fl = Math.max(0, f.fl - dt * 7);
    if (f.hop > 0) { f.hop -= dt; f.y = f.row + (f.hopY - f.row) * clamp(f.hop / TUNE.herdTime); if (f.hop <= 0) { f.y = f.row; this.splash(f); } return 1; }
    if (f.pushT > 0) { f.pushT -= dt; f.x = Math.min(Math.max(f.x, 9.3), f.x + f.pushV * dt); if (!f.boss) this.splash(f); return 1; }
    if (f.star > 0) { f.star -= dt; if (f.star <= 0) this.emit('star', { on: 0, boss: f.boss, x: f.x }); return 1; } return 0;
  }
  // 脚下是水：掉进去，被冲回右岸
  splash(f) { const c = Math.floor(f.x); if (f.wet || c > 8 || !this.g(c, f.row).wet) return; f.wet = 1; f.pushT = 0; f.star = 0; f.land = this.bankX(f.x, f.row); this.count.dunks++; this.emit('splash', { x: f.x, y: f.row + .5 }); }
  stepFoe(f, dt) {
    if (f.dead) return; const T = TUNE;
    if (f.air > 0) { f.air -= dt; f.at += dt; f.x -= f.leap * dt; return; }
    if (f.wet) { f.at += dt; f.fl = Math.max(0, f.fl - dt * 7); f.x += T.drift * dt; if (f.x >= f.land) { f.wet = 0; f.star = T.star; this.emit('ashore', { x: f.x, y: f.row + .5 }); this.emit('star', { on: 1, x: f.x }); } return; }
    if (this.common(f, dt)) return;
    if (f.sq.order === 'stop') { f.tell = 0; return; }                       // 小队口令：停
    const c = clamp(Math.floor(f.x), 0, 9), w = this.wayOf(f, c);
    if (f.turn) { // 正沿着岸或墙，走去隔壁一排
      f.turn.u += f.v * this.slowOf(f) * dt; const u = Math.min(1, f.turn.u); f.y = f.turn.from + (f.turn.to - f.turn.from) * u; if (u >= .5) f.row = f.turn.to; if (u >= 1) { f.turn = null; f.y = f.row; } return;
    }
    const leap = f.jump && c > 0 && this.g(c - 1, f.row).leap, down = !leap && w && w !== 3 && f.x <= c + .5;    // 该拐弯了
    const i = this.items.find((o) => !o.gone && this.bites(o) && (down ? o.c === c && o.r === f.row + w : o.r === f.row && f.x > o.c + .1 && f.x <= o.c + 1.1));
    if (!down && f.jump && (i || (leap && f.x <= c + .3))) { f.jump = 0; f.air = T.hopTime; f.leap = (f.x - ((i ? i.c : c - 1) - .2)) / T.hopTime; this.emit('jump', { x: f.x, y: f.y + .5 }); return; }
    if (i) { // 先变琥珀色，再咬
      if (f.rest > 0) { f.rest -= dt; return; }
      if (f.tell <= 0) { f.tell = T.biteTell; this.emit('tell', { x: f.x, y: f.y + .5, kind: f.k }); } f.tell -= dt;
      if (f.tell <= 0) { f.tell = 0; f.rest = T.biteRest; i.hp--; i.fl = 1; this.emit('bite', { x: i.c + .8, y: i.r + .5 }); if (i.hp <= 0) this.breakItem(i, 'bite'); }
      return;
    }
    f.tell = 0;
    if (down) { f.turn = { from: f.row, to: f.row + w, u: 0 }; return; }
    f.x += (w === 3 && f.x >= c + .5 ? 1 : -1) * f.v * this.slowOf(f) * dt; if (f.x < -.1) this.enter(f);
  }
  tellOf(f) { return f.hp < f.max / 2 ? TUNE.bossTell2 : TUNE.bossTell; }
  bars(f, c, r) { return !this.g(c, r).walk; }
  // ── 首领：直着走，不绕路；墙和摆件都靠砸
  stepBoss(f, dt) {
    if (f.dead) return; const T = TUNE; if (this.common(f, dt)) return;
    if (f.tell > 0) { f.tell -= dt;
      if (f.tell <= 0) { f.tell = 0; f.gap = T.bossGap; this.count.slams++; const a = f.x - .7 - T.bossReach, b = f.x + .7; this.emit('slam', { x: f.x - .7, y: f.row + .5, r: T.bossReach }); this.emit('shake', { a: 12 }); this.stopT = .06;
        for (const i of this.items) if (this.rowOf(f, i.r) && i.c + .5 > a && i.c + .5 < b) this.breakItem(i, 'slam');
        for (let r = f.row - 1; r <= f.row + 1; r++) for (let c = 0; c < 9; c++) if (c + .5 > a && c + .5 < b && this.g(c, r).smash) { this.setGround(c, r, this.g(c, r).smash); this.count.walls++; this.emit('wall', { x: c + .5, y: r + .5 }); } }
      return; }
    f.gap -= dt; if (f.gap <= 0 && f.x < 8.7) { f.tellMax = f.tell = this.tellOf(f); this.emit('bossTell', { half: f.tellMax === T.bossTell2 ? 1 : 0, x: f.x }); return; }
    const hit = (c) => f.x - .7 > c + .1 && f.x - .7 <= c + 1.05;
    if (this.items.some((i) => !i.gone && this.rowOf(f, i.r) && hit(i.c))) return;                                       // 被摆件或墙挡住，等下一次举皮箱
    for (let c = 0; c < 9; c++) if (hit(c)) for (let r = f.row - 1; r <= f.row + 1; r++) if (this.bars(f, c, r)) return;
    f.x -= f.v * this.slowOf(f) * dt; if (f.x - .6 < 0) this.enter(f);
  }
}
root.TD = { Game, TUNE, ITEMS, FOES, GROUND, LEVELS, TESTS, rng, clamp };
})(globalThis);
