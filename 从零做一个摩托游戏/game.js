// 暮色公路 · 规则。不碰画面；step(dt, 按键) 固定 1/60 秒，同一种子结果相同。
// 单位：米、秒。z = 沿路往前，x = 离路中线（右为正）。右边的道同向，左边的道来车。
// 用普通脚本写，双击 index.html 就能玩；node 里 import 以后从 globalThis.MOTO 取。
(() => {
'use strict';

const TUNE = {
  // 车
  top: 50,          // 最高速度，米每秒（仪表上是 180）
  accel: 15,        // 起步时的加速度，越接近最高速越小
  coast: 5,         // 松油门时每秒慢多少
  brake: 27,        // 刹车每秒慢多少
  bite: 4,          // 刚捏刹车那一下立刻慢多少，躲人靠它
  minV: 12,         // 刹车最低刹到多少
  steerV: 9.5,      // 打满方向时每秒横移几米
  steerIn: 0.13,    // 压弯要多久：越大越沉，越小越飘
  steerBack: 0.10,  // 回正和反打要多久，比压弯快一点才不迟钝
  curvePush: 0.30,  // 弯道往外甩的力度，对被拉飞的人也一样
  railLoss: 7,      // 蹭护栏减多少速度
  // 路上的车
  comeV: 12,        // 来车的速度。再快，就来不及提前 1 秒看清
  spawn: 270,       // 车在前方多远出现
  scrapeLoss: 9,    // 从侧面蹭到同向车减多少速度
  // 出手（J）
  jUp: 0.09,        // 起手
  jAct: 0.09,       // 判定
  jEnd: 0.20,       // 收招
  jCost: 1.0,       // 每次出手自己慢多少，空挥白慢
  jDmg: 1,          // 平时打中掉几格
  jOpen: 3,         // 转星时打中掉几格
  reachX: 2.3,      // 横向够多远
  reachZ: 2.0,      // 前后够多远
  buffer: 0.16,     // 提前按的键记多久
  // 钩伞（K）
  kUp: 0.10,        // 起手
  kAct: 0.14,       // 判定，这段时间里碰到前面的车就钩上
  kEnd: 0.26,       // 钩空的收招
  kCost: 2.0,       // 钩空自己慢多少
  hookZ: 11,        // 伞抛出去往前够多远
  hookCar: 5,       // 钩普通车再远几米，因为它慢得多
  hookX: 3.0,       // 左右够多宽
  hookGap: 2.2,     // 钩上以后拉到他斜后方几米，正好一条胳膊加一把伞的长度
  hookSide: 2.2,    // 拉到他旁边几米
  towV: 55,         // 被钩住的对手想甩开我，会加速到多快，我跟着他快
  towPull: 5.5,     // 被拖着时多快跟上他走的线，他躲车我也跟着躲开
  towCharge: 0.9,   // 钩对手多久攒满弹射
  carCharge: 0.38,  // 钩普通车多久攒满弹射，机会只有一眨眼
  flingV: 11,       // 松手弹出去，最高速度多加多少
  flingT: 2.4,      // 攒满时弹射持续多久，没攒满按比例少
  towMax: 1.15,     // 钩对手多久他会亮琥珀色回手
  yankMin: 0.22,    // 钩上多久以后才拉得动
  yankV: 16,        // 左右一拉，对手横飞的速度，直路上大约横移 4 米
  yankLoss: 7,      // 被拉的对手慢多少
  pushT: 0.8,       // 被拉飞之后多久内撞车或出路边算我打倒的
  boostV: 12,       // 打倒对手以后，最高速度多加多少
  boostT: 2.6,      // 这段加速多久
  boostEnv: 1.5,    // 甩进车流或路边，加速时间乘多少
  // 我挨打
  hp: 3,            // 能挨几下，挨满就摔
  regen: 8,         // 多久没挨打回一格
  hurtLoss: 11,     // 挨一下慢多少
  hurtPush: 5,      // 挨一下被推开的横向速度
  wobble: 0.35,     // 挨打后方向不听使唤多久
  safe: 1.0,        // 挨打后多久不会再挨
  slide: 1.3,       // 摔车后滑多久
  thrown: 9,        // 人被甩出多远
  runV: 6.5,        // 跑回车边的速度
  mount: 0.45,      // 扶车上车多久
  restart: 16,      // 重新上路时的速度
  tea: 10,          // 壶里一共几分茶，摔一次洒一分，洒光了也能跑完
  // 对手
  foeHitX: 2.35,    // 对手打得到的横向距离
  foeHitZ: 1.75,    // 对手打得到的前后距离，刹出这里就躲过
  foeLock: 0.30,    // 出手前多久不再跟着我调整位置
  openT: 1.25,      // 打空以后转星多久
  openLoss: 6,      // 打空以后他慢多少，正好晃回我身边
  downT: 3.4,       // 对手倒地多久再上路
  foeRegen: 6,      // 对手多久没挨打回满
  body: 1.2,        // 两辆摩托横向最近多近，再近就互相顶开
  apart: 2.4,       // 对手之间横向至少想隔多远，免得挤成一团看不清
  // 身边总有人（名次照样靠本事，只是不让人落单）
  nearBy: 15,       // 多近算身边有人
  lonely: 1,        // 落单多久以后，前面最近的那个等一等
  lonely2: 4.5,     // 前面没人可等的时候，落单多久以后，后面的追上来
  leash: 40,        // 我骑得慢的时候，前面第一个人最多跑出去几米，后面每个人再远 22 米
  stay: 3,          // 碰面以后至少陪我多久
  hurry: 9,         // 从后面追上来的人比我快多少
  mercy: 3.5,       // 我刚爬起来的时候，旁边的人至少多久不动手
  // 手感
  stopJ: 0.05,      // 打中停顿
  stopK: 0.05,      // 钩上和拉飞的停顿
  stopDown: 0.11,   // 打倒停顿
  stopHurt: 0.08,   // 挨打停顿
  ready: 2.4,       // 开场倒数多久
  // 打飞那一下（只管画面走多快，规则里的时间不变）
  snap: 0.07,       // 打倒的瞬间停多久
  slowK: 0.3,       // 接着用几成速度走
  slowT: 0.45,      // 走多久
  slowT2: 0.25,     // 连着打倒，第二个起缩短到多久
  // 镜头。艾莉娅在画面里大小不变：越快镜头越近、视野越宽
  hero: 0.186,      // 近处 1 米占画面高的几成（640×360 里就是 67 像素）
  backSlow: 6.6,    // 慢时镜头在车后几米
  backFast: 5.2,    // 快时镜头在车后几米
  camUp: 2.9,       // 镜头离地几米。高一点，她才不挡前面的路
  upFar: 0.92,      // 第一版的镜头：平时放低到几成
  upNear: 0.81,     // 贴身打的时候再放低到几成
  tall: 364,        // 第一版的画面：平时纵向看得到几格。艾莉娅 120 格高，占三成三
  tallNear: 286,    // 贴身打的时候推近到几格，她占四成二
  horizon: 0.40,    // 地平线在画面从上往下几成
  draw: 270,        // 看得到多远
  seePx: 7,         // 车在 844 宽的手机上至少几像素宽才算看得见
};

// 车。hw / hl = 半宽、半长；top / acc / steer = 换别的车开时和摩托比（摩托都是 1）
const VEH = {
  bike:   { hw: 0.30, hl: 1.0, h: 1.1, top: 1, acc: 1, steer: 1 },
  sedan:  { hw: 0.95, hl: 2.0, h: 1.46, top: .92, acc: .6, steer: .6 },
  van:    { hw: 0.95, hl: 2.1, h: 1.94, top: .85, acc: .5, steer: .5 },
  pickup: { hw: 0.90, hl: 2.1, h: 1.85, top: .85, acc: .5, steer: .55 },
  truck:  { hw: 1.20, hl: 3.6, h: 3.2, top: .7, acc: .35, steer: .4 },
  // 第四条路才有的
  sprinkler: { hw: 1.05, hl: 3.0, h: 2.7, top: .7, acc: .4, steer: .45 },
  trike:     { hw: 0.72, hl: 1.6, h: 2.5, top: .8, acc: .6, steer: .7 },
  bicycle:   { hw: 0.18, hl: 0.8, h: 1.1, top: .74, acc: .9, steer: 1.15 },
};

// 三种对手。pace 平时速度，back 落在后面时的速度，up 抬手多久，cd 两次出手隔多久，hp 几格
const FOE = {
  ice:   { name: '送冰的', pace: 48.0, back: 54.3, up: 0.70, cd: [1.7, 2.9], hp: 3 },  // 横冲：自己贴上来
  paper: { name: '送报的', pace: 47.6, back: 53.3, up: 0.62, cd: [1.1, 1.9], hp: 3 },  // 专等：你从旁边过才出手
  post:  { name: '邮差',   pace: 50.3, back: 52.3, up: 0.64, cd: [2.2, 3.4], hp: 4 },  // 领头：只管往前跑
};

// 路面的几种宽度。half 路面半宽，out 对手被甩过这里就倒，rail 我碰到这里会弹回来，mid 中线在哪，same / opp 同向和对向的车道
const WIDE   = { half: 7.2, out: 8.4, rail: 8.6, mid: 0,     same: [1.8, 5.4], opp: [-1.8, -5.4] };   // 双向四条道，有路肩
const DECK   = { half: 7.2, out: 7.7, rail: 7.9, mid: 0,     same: [1.8, 5.4], opp: [-1.8, -5.4] };   // 双向四条道，两边是栏杆
const SPAN   = { half: 7.2, out: 8.5, rail: 8.7, mid: 0,     same: [1.8, 5.4], opp: [-1.8, -5.4] };   // 大桥：四条道，两边有一条窄窄的人行道
const THREE  = { half: 5.6, out: 6.2, rail: 6.4, mid: -1.85, same: [0, 3.7],   opp: [-3.7] };         // 三条道，没有路肩
const NARROW = { half: 4.2, out: 5.0, rail: 5.1, mid: 0,     same: [2.1],      opp: [-2.1] };         // 一来一去，窄

// 三条路，每条分几段。to 到全程的几成，bend 弯多急，hill 起伏，grade 平均坡度，
// fast 对手整体快多少，gap 同向车隔多远，come 来车隔多远（0 = 没有），pair 两车并排挡路的几率，pack 最多几辆连成一串，run 连着几辆来车走同一条道
const ROADS = [
  // 一、超车和出手：路直、看得远，送冰的一个个贴上来
  { id: 'sea', name: '海边直路', len: 6600, carV: 24, grip: 1, fast: -1.9, gapMax: 95, foes: ['ice', 'paper', 'ice', 'paper', 'ice', 'post'], kinds: ['sedan', 'sedan', 'van', 'pickup', 'truck'],
    zones: [
      { ...WIDE,  name: '崖下', to: .28, bend: .0010, hill: .4, gap: [130, 210], come: 0,          pair: 0,   pack: 1 },
      { ...WIDE,  name: '港口', to: .70, bend: .0013, hill: .5, gap: [120, 190], come: [150, 260], pair: .45, pack: 2 },
      { ...THREE, name: '海堤', to: 1,   bend: .0008, hill: .2, gap: [110, 180], come: [130, 220], pair: 0,   pack: 1 },
    ] },
  // 二、钩住人甩出去：路窄，送报的占着中间，从旁边过就挨打
  { id: 'hill', name: '山路弯道', len: 6500, carV: 25, grip: 1, fast: -1.1, gapMax: 100, block: 1, foes: ['paper', 'paper', 'ice', 'paper', 'paper', 'post'], kinds: ['sedan', 'pickup', 'pickup', 'truck'],
    zones: [
      { ...NARROW, name: '茶田', to: .36, bend: .0062, hill: .3, grade: .045, gap: [230, 360], come: [170, 290], pair: 0, pack: 1 },
      { ...NARROW, name: '隧道', to: .46, bend: .0012, hill: 0,  grade: .01,  gap: [230, 360], come: [200, 320], pair: 0, pack: 1, tunnel: 1 },
      { ...NARROW, name: '下山', to: 1,   bend: .0088, hill: .3, grade: -.05, gap: [230, 360], come: [170, 290], pair: 0, pack: 1 },
    ] },
  // 三、穿车流：同向的车又慢又密，来车一阵一阵，一辆接一辆地钩过去。两边是铁栏杆，甩人只能往车流里甩
  { id: 'city', name: '夜雨高架', len: 7400, carV: 23, grip: .85, fast: -1.6, gapMax: 92, dark: 1, bounce: 1, foes: ['ice', 'paper', 'ice', 'paper', 'post', 'post'], kinds: ['sedan', 'sedan', 'truck', 'van'],
    zones: [
      { ...DECK,  name: '高架', to: .10, bend: .0040, hill: .3, grade: .03, gap: [60, 100], come: 0, pair: 0,   pack: 1 },
      { ...DECK,  name: '高架', to: .52, bend: .0028, hill: .9, gap: [34, 60], come: [85, 140], pair: .12, pack: 1, run: [4, 7] },
      { ...THREE, name: '施工', to: .68, bend: .0014, hill: .3, gap: [40, 70], come: [90, 150], pair: 0,   pack: 1, run: [3, 5] },
      { ...DECK,  name: '跨江', to: 1,   bend: .0020, hill: 1,  gap: [34, 60], come: [70, 120], pair: .12, pack: 1, run: [4, 7] },
    ] },
  // 四、特别关：接舷战。规则在 wild.js。front 对面来的车，zones 里的 kinds 是这一段同向的车
  { id: 'bridge', name: '跨海大桥', len: 7600, carV: 24, grip: 1, fast: -.4, gapMax: 116, wild: 1, foes: ['ice', 'paper', 'post', 'ice', 'paper', 'post'], kinds: ['sedan', 'van', 'pickup', 'truck'], front: ['sedan', 'van', 'pickup', 'truck'],
    zones: [
      { ...SPAN, name: '桥头', to: .30, bend: .0008, hill: .5, gap: [130, 200], come: [170, 280], pair: 0,   pack: 1 },
      { ...SPAN, name: '桥塔', to: .56, bend: .0010, hill: .6, gap: [130, 200], come: [150, 240], pair: 0,   pack: 1 },
      { ...SPAN, name: '车流', to: .84, bend: .0010, hill: .5, gap: [60, 100],  come: [150, 240], pair: .1,  pack: 1, kinds: ['truck', 'sprinkler', 'trike', 'truck', 'sprinkler', 'trike', 'sedan'] },
      { ...SPAN, name: '灯塔', to: 1,   bend: .0006, hill: .3, gap: [90, 150],  come: [130, 220], pair: 0,   pack: 1, kinds: ['truck', 'sprinkler', 'trike', 'sedan'] },
    ] },
];

const SEG = 4, BLEND = 30;   // 路每 4 米一格；宽度变化用 60 米过渡
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (t) => t * t * (3 - 2 * t);
const near = (v, to, d) => v < to ? Math.min(to, v + d) : Math.max(to, v - d);
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mix = (A, B, u) => { const n = Math.max(A.length, B.length), o = []; for (let i = 0; i < n; i++) o.push(lerp(A[Math.min(i, A.length - 1)], B[Math.min(i, B.length - 1)], u)); return o; };

// 路的形状：K 弯（曲率），A 朝向，Y 高度。坡顶缓、坡底急，坡顶后面的来车才看得见
function buildTrack(R, rnd) {
  const n = Math.ceil((R.len + 900) / SEG), K = new Float64Array(n), A = new Float64Array(n), Y = new Float64Array(n), last = R.zones[R.zones.length - 1], zone = (i) => R.zones.find((q) => i * SEG < q.to * R.len) || last;
  let i = 36, s = rnd() < .5 ? -1 : 1, head = 0;
  while (i < n) {
    const L = 26 + rnd() * 34 | 0, k = zone(i + L / 2).bend * (.6 + rnd() * .4) * s;
    for (let j = 0; j < L && i + j < n; j++) { K[i + j] = k * Math.sin(Math.PI * j / L) ** .6; head += K[i + j] * SEG; }
    i += L + (4 + rnd() * 16 | 0); s = Math.abs(head) > .45 ? -Math.sign(head) : rnd() < .8 ? -s : s;   // 总朝向不转太多，远处的海和灯塔才一直看得见
  }
  for (let j = 1; j < n; j++) A[j] = A[j - 1] + K[j - 1] * SEG;
  let y = 0, g = 0, sign = 1; i = 24;
  const go = (len, c) => { for (let m = 0; m < len && i < n; m += SEG, i++) { g += c * SEG; y += g * SEG; Y[i] = y; } };
  while (i < n) {
    const Z = zone(i), to = (Z.grade || clamp(-y / 600, -.03, .03)) + sign * Z.hill * (.04 + rnd() * .045), d = to - g;
    if (Math.abs(d) > 1e-4) { const c = d > 0 ? .0022 : -.0005; go(Math.abs(d / c), c); } g = to; go(12 + rnd() * 70, 0); sign = -sign;
  }
  return { K, A, Y, n };
}
const at = (A, z) => { const f = clamp(z / SEG, 0, A.length - 1.001), i = f | 0; return A[i] + (A[i + 1] - A[i]) * (f - i); };

// 车：谁骑都行。seats[0] 掌把，seats[1] 后座。npc = 路上的普通车，自己往前开
class Veh {
  constructor(id, kind, o) { this.id = id; this.kind = kind; this.K = VEH[kind]; Object.assign(this, { z: 0, x: 0, v: 0, vx: 0, px: 0, s: 0, dir: 1, seats: [null, null], npc: false, lane: 0, off: 0, look: 0, seen: -1, owner: '' }, o); }
}
// 人：自己没有位置，坐在哪辆车上就在哪。摔下来以后 hz / hx 记着人离车多远
class Rider {
  constructor(id, kind, o) { this.id = id; this.k = kind; this.veh = null; this.seat = 0; Object.assign(this, { st: 'ride', stT: 0, hz: 0, hx: 0, fl: 0, calm: 9, side: 1, swing: -9 }, o); }
}
for (const k of ['z', 'x', 'v', 'vx', 'px', 's']) Object.defineProperty(Rider.prototype, k, { get() { return this.veh[k]; }, set(v) { this.veh[k] = v; } });

class Game {
  constructor(o = {}) { this.noHook = !!o.noHook; this.wild = o.wild !== false;                              // wild：特别关的开关，只对第四条路有用。关掉就是第一版的规则
    this.cam = { yaw: 0, back: 1, up: 1, zoom: 1 }; this.load(o.road || 0, o.seed ?? 7); }
  // tea：出发时壶里还有几分茶。摔一次洒一分，三条路接着算
  load(road, seed = 7, tea = TUNE.tea) {
    this.tea0 = this.tea = tea; this.lens = null;
    this.road = road; this.seed = seed; const R = this.R = ROADS[road], r = this.rnd = rng(seed * 7919 + road * 104729 + 13);
    this.track = buildTrack(R, r); this.t = 0; this.time = 0; this.tick = 0; this.phase = 'ready'; this.stop = 0; this.shake = 0; this.over = null; this.overT = 0; this.nid = 0; this.rk0 = 0;
    this.cars = []; this.idle = []; this.fx = []; this.alone = 0; this.pal = null; this.palT = 0; this.pv = 45; this.same = { d: 150, left: 0, lane: 0 }; this.come = { d: 60, left: 0, lane: 0 };   // 路上的普通车、没人骑的车、刚发生的事、下一辆车还有多远
    const L = (i) => this.laneX(0, 1, i % 2);
    this.p = new Rider(-1, 'aria', { hp: TUNE.hp, atk: null, hook: null, fling: 0, boost: 0, buf: null, bufT: 0, safe: 0, wob: 0, yank: 0, spill: 0, last: {}, bit: -9 }); this.board(this.p, new Veh(1, 'bike', { x: L(0), owner: 'aria' }));
    this.foes = R.foes.map((k, i) => { const f = new Rider(i, k, { D: FOE[k], hp: FOE[k].hp, cd: 3 + i * .8 + r(), kicked: 0, lane: r() * 2 | 0, off: 0, lineT: 0, fin: 0, hold: 0 }); this.board(f, new Veh(2 + i, 'bike', { z: 12 + i * 11, x: L(i) + (i % 3 - 1) * .5, owner: k })); return f; });
    this.pal = this.foes[0]; this.foes[0].cd = 4.5;                       // 第一个对手起步慢一点，回头看一眼，几秒内就和我并排
    this.stat = { punch: 0, land: 0, downJ: 0, downEnv: 0, hook: 0, hookCar: 0, miss: 0, fling: 0, flingCar: 0, yank: 0, towT: 0, hurt: 0, dodge: 0, fall: 0, fallHit: 0, fallCar: 0, close: 0, closeHarm: 0, farHarm: 0, comeT: 0, best: 7, topV: 0 }; this.W = R.wild && this.wild && globalThis.MOTO.Wild ? new globalThis.MOTO.Wild(this) : null;
  }
  // 上车、换车：谁都能上谁的车，普通车也行，后座也行
  board(r, v, seat = 0) {
    const old = r.veh; if (old && old.seats[r.seat] === r) old.seats[r.seat] = null; v.seats[seat] = r; r.veh = v; r.seat = seat;
    if (old && old !== v && !old.seats[0]) this.idle.push(old); if (v.npc) { v.npc = false; this.cars = this.cars.filter((c) => c !== v); } this.idle = this.idle.filter((c) => c !== v);
  }
  get eye() { return this.lens || this.p.veh; }                             // 镜头跟着哪辆车。lens = 录像用的固定机位 { z, x, v }
  curve(z) { return at(this.track.K, z); }
  height(z) { return at(this.track.Y, z); }
  heading(z) { return at(this.track.A, z); }
  zoneI(z) { const Z = this.R.zones, u = z / this.R.len; let i = 0; while (i < Z.length - 1 && u >= Z[i].to) i++; return i; }
  zone(z) { return this.R.zones[this.zoneI(z)]; }
  // 这一处路有多宽、车道在哪。两段交界处慢慢变
  geo(z) {
    const Z = this.R.zones, len = this.R.len, i = this.zoneI(z), e = Z[i].to * len, s = i ? Z[i - 1].to * len : -1e9; let a = Z[i], b = a, u = 0;
    if (i < Z.length - 1 && z > e - BLEND) { b = Z[i + 1]; u = (z - e + BLEND) / (2 * BLEND); } else if (z < s + BLEND) { a = Z[i - 1]; u = (z - s + BLEND) / (2 * BLEND); }
    if (a === b || a.half === b.half && a.out === b.out) return a; u = sm(clamp(u, 0, 1));
    return { half: lerp(a.half, b.half, u), out: lerp(a.out, b.out, u), rail: lerp(a.rail, b.rail, u), mid: lerp(a.mid, b.mid, u), same: mix(a.same, b.same, u), opp: mix(a.opp, b.opp, u) };
  }
  laneX(z, dir, i) { const g = this.geo(z), L = dir > 0 ? g.same : g.opp; return L[Math.min(i, L.length - 1)]; }
  get rank() { if (this.over) return this.over.rank; let n = 1; for (const f of this.foes) if (f.fin || !f.seat && f.z > this.p.z) n++; return n; }
  say(k, x, z, o) { this.fx.push({ id: ++this.nid, k, x, z, t: 0, ...o }); }

  // ── 一步 ──
  step(dt, inp = {}) {
    const p = this.p; if (this.phase === 'over') inp = {}; this.t += dt; this.tick++; this.shake = Math.max(0, this.shake - dt * 3.2);
    for (const k of ['j', 'k']) { if (inp[k] && !p.last[k]) { p.buf = k; p.bufT = TUNE.buffer; } p.last[k] = !!inp[k]; }
    if (this.stop > 0) { this.stop -= dt; return; }                        // 命中停顿：按键照样记着
    if (this.fx.length) { for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < .9); }
    if (this.phase === 'ready') { p.bufT = 0; if (this.t >= TUNE.ready) { this.phase = 'race'; this.say('go', p.x, p.z); } else return; }
    this.time += dt; p.bufT = Math.max(0, p.bufT - dt);
    const W = this.W; if (W) W.pre(dt, inp); this.company(dt); this.traffic(dt); this.player(dt, inp); for (const f of this.foes) this.foe(f, dt); this.bodies(); this.crashes(); if (W) W.post(dt, inp);
    for (const f of this.foes) if (!f.fin && !f.seat && f.z >= this.R.len) f.fin = this.time;
    if (this.phase === 'race') {
      const s = this.stat, rk = this.rank; if (this.rk0 && rk < this.rk0) this.say('rank', p.x, p.z); this.rk0 = rk; s.best = Math.min(s.best, rk); s.topV = Math.max(s.topV, p.v); if (this.closeFoe(6, 3.2)) s.close += dt; if (p.x < this.geo(p.z).mid) s.comeT += dt;
      if (p.z >= this.R.len) { this.over = { rank: this.rank, time: this.time, tea: this.tea }; if (W) W.finish(this.over); this.phase = 'over'; this.overT = 0; }
    } else this.overT += dt;
  }
  closeFoe(dz, dx) { const p = this.p; return p.st === 'ride' && this.foes.some((f) => f.st !== 'down' && Math.abs(f.z - p.z) < dz && Math.abs(f.x - p.x) < dx); }

  // 身边总有人：落单一会儿，就挑一个来陪。前面的优先，邮差只管往前跑，不等人
  company(dt) {
    const p = this.p; let near = false; for (const f of this.foes) if (f.st !== 'down' && Math.abs(f.z - p.z) < TUNE.nearBy) near = true; this.alone = near ? 0 : this.alone + dt; this.pv += (p.v - this.pv) * dt / (p.st === 'ride' ? 3 : .8);        // pv = 我最近几秒平均多快
    const q = this.pal; if (q && (q.st === 'down' || q.fin)) this.pal = null; else if (q) { if (this.palT > 0) { if ((this.palT -= dt) <= 0) this.pal = null; } else if (Math.abs(q.z - p.z) < 3) this.palT = TUNE.stay; return; }
    if (this.phase !== 'race' || this.alone < (p.st === 'ride' ? TUNE.lonely : .1)) return;
    let best = 1e9; for (const f of this.foes) { if (f.st === 'down' || f.fin) continue; const d = f.z - p.z; if (d > 0 ? f.k === 'post' : p.st === 'ride' && this.alone < TUNE.lonely2) continue; const c = (d > 0 ? d : 10 - d * (p.st === 'ride' ? 1.3 : .7)) + (f.k === 'post' ? 150 : 0); if (c < best) { best = c; this.pal = f; } } this.palT = 0;
  }

  // ── 路上的车 ── 间隔按「我和它相对走了多远」算
  traffic(dt) {
    const p = this.p, R = this.R, r = this.rnd, far = p.z + TUNE.spawn, Z = this.zone(far), a = this.same, c = this.come;
    const add = (dir, lane, dz = 0) => { const L = dir > 0 ? Z.kinds || R.kinds : R.front || R.kinds, v = new Veh(1000 + ++this.nid, L[r() * L.length | 0], { dir, lane, npc: true, z: far + dz, off: (r() - .5) * .3, v: dir > 0 ? R.carV : -TUNE.comeV, look: r() * 3 | 0 }); v.x = this.laneX(v.z, dir, lane) + v.off; this.cars.push(v); };
    if (far < R.len + 200) {
      a.d -= Math.max(0, p.v - R.carV) * dt;
      if (a.d <= 0) {
        if (a.left > 0) a.left--; else { a.lane = r() * 2 | 0; a.left = r() * Z.pack | 0; if (r() < Z.pair) add(1, 1 - a.lane, r() * 4 - 2); }      // 有时两车并排，只能借对面的道过
        add(1, a.lane); a.d = a.left ? 17 : lerp(...Z.gap, r());
      }
      if (Z.come) { c.d -= (p.v + TUNE.comeV) * dt; if (c.d <= 0) { if (c.left-- <= 0) { c.lane = Z.run ? 1 - c.lane : r() * 2 | 0; c.left = Z.run ? lerp(...Z.run, r()) | 0 : 0; } add(-1, c.lane); c.d = lerp(...Z.come, r()); } }
    }
    for (const q of this.cars) { q.z += q.v * dt; q.x = this.laneX(q.z, q.dir, q.lane) + q.off; }
    if (this.tick % 20 === 0) { this.cars = this.cars.filter((q) => q.z > p.z - 60 && q.z < p.z + 420); this.idle = this.idle.filter((q) => q.z > p.z - 60); }
  }

  // ── 我 ──
  player(dt, inp) {
    const p = this.p, K = p.veh.K, g = this.geo(p.z); p.stT += dt; p.calm += dt; for (const k of ['safe', 'wob', 'fl', 'yank', 'boost', 'fling']) p[k] = Math.max(0, p[k] - dt);
    if (p.hp < TUNE.hp && p.calm > TUNE.regen) { p.hp++; p.calm = 0; }
    if (this.W && this.W.player(dt, inp)) return;
    if (p.st === 'fall') {                                                 // 车往路边滑，人往前飞
      const u = Math.min(1, p.stT / TUNE.slide); p.v = Math.max(0, p.v - 34 * dt); p.z += p.v * dt * .55; p.x = lerp(p.x, (p.x < g.mid ? -1 : 1) * Math.min(g.half + .5, g.rail - .3), 1 - Math.exp(-dt * 3));
      p.hz = lerp(0, TUNE.thrown, 1 - (1 - u) ** 2); p.hx = -Math.sign(p.x) * 1.2 * u; if (p.stT >= TUNE.slide) this.set('run'); return;
    }
    if (p.st === 'run') { p.v = 0; p.hz = Math.max(0, p.hz - TUNE.runV * dt); p.hx *= Math.exp(-dt * 2); if (p.hz <= .6) { this.set('mount'); this.say('mount', p.x, p.z); } return; }
    if (p.st === 'mount') { p.hz = p.hx = 0; if (p.stT >= TUNE.mount) { this.set('ride'); p.v = TUNE.restart; p.hp = TUNE.hp; p.safe = 2; p.s = p.px = p.calm = 0; for (const f of this.foes) f.cd = Math.max(f.cd, TUNE.mercy + f.id * .4); } return; }
    // 油门和刹车
    const fast = p.boost > 0 || p.fling > 0, top = (TUNE.top + (p.boost > 0 ? TUNE.boostV : p.fling > 0 ? TUNE.flingV : 0)) * K.top, h = p.hook;
    if (h && h.r && !inp.down) p.v += clamp(h.v.v + (h.v.z - p.z - TUNE.hookGap) * 2.2 - p.v, -30 * dt, 34 * dt);                  // 被拖着：先拉近，再跟着他的速度
    else if (inp.down) { if (!p.last.down && this.time - p.bit > .5) { p.v -= TUNE.bite; p.bit = this.time; this.say('brake', p.x, p.z); } p.v = Math.max(Math.min(p.v, TUNE.minV), p.v - TUNE.brake * dt); }
    else if (p.v > top) p.v = Math.max(top, p.v - 9 * dt);
    else if (inp.up || fast) p.v = Math.min(top, p.v + Math.max(1.5, TUNE.accel * K.acc * (fast ? 1.8 : 1) * (1 - p.v / (top + 9))) * dt);
    else p.v = Math.max(0, p.v - TUNE.coast * dt);
    p.last.down = !!inp.down; p.last.up = !!inp.up;
    // 方向：先压过去再走，回正更快。被拖着时跟着他走的线
    this.hooking(dt, inp); const t = p.hook && p.hook.r ? p.hook : null, line = t ? t.v.x + t.side * TUNE.hookSide : 0;
    const want = t ? clamp((line - p.x) * .6, -1, 1) : ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * (p.wob > 0 ? .35 : 1), tau = (want === 0 || want * p.s < 0 ? TUNE.steerBack : TUNE.steerIn) / this.R.grip;
    p.s += (want - p.s) * (1 - Math.exp(-dt / tau)); p.px *= Math.exp(-dt * 5);
    p.vx = t ? clamp((line - p.x) * TUNE.towPull, -9, 9) : p.s * TUNE.steerV * K.steer * Math.min(1, p.v / 14) - this.curve(p.z) * p.v * p.v * TUNE.curvePush + p.px;
    if (this.phase === 'over') { p.vx = clamp((g.same[0] - p.x) * 2, -5, 5); p.s = p.vx / 9; }                                       // 冲线以后自己骑稳，慢慢滑行
    p.x += p.vx * dt; p.z += p.v * dt;
    if (Math.abs(p.x) > g.rail) { p.x = Math.sign(p.x) * g.rail; if (p.v > 20 && p.safe <= 0) { p.v -= TUNE.railLoss; p.px = -Math.sign(p.x) * 4; p.safe = .4; this.shake = .4; this.say('scrape', p.x, p.z); } }
    this.attack(dt, inp);
  }
  attack(dt, inp) {
    const p = this.p;
    if (!p.atk && !p.hook && p.bufT > 0 && p.buf && !(p.buf === 'k' && this.noHook)) {
      if (p.buf === 'j') { const n = this.nearest(3.4, 3.4); p.side = n ? Math.sign(n.x - p.x) || 1 : p.s < -.2 ? -1 : p.s > .2 ? 1 : p.side; p.v = Math.max(8, p.v - TUNE.jCost); this.stat.punch++; }
      this.say(p.buf === 'j' ? 'swing' : 'throw', p.x, p.z, { side: p.side }); p.atk = { k: p.buf, t: 0, hit: 0, ph: 0 }; p.bufT = 0;
    }
    const a = p.atk; if (!a) return; const j = a.k === 'j', up = j ? TUNE.jUp : TUNE.kUp, act = up + (j ? TUNE.jAct : TUNE.kAct); a.t += dt; a.ph = a.t < up ? 0 : a.t < act ? 1 : 2;
    if (!j && a.ph === 1) {
      const q = this.hookable(); if (q) {
        let side = Math.abs(p.x - q.v.x) < .35 ? -Math.sign(q.v.x || 1) : Math.sign(p.x - q.v.x); if (Math.abs(q.v.x + side * TUNE.hookSide) > this.geo(p.z).half) side = -side;      // 钩上以后待在他哪一边
        p.atk = null; p.hook = { v: q.v, r: q.r, side, t: 0, c: 0, L: !!inp.left, R: !!inp.right }; q.r ? this.stat.hook++ : this.stat.hookCar++; this.stop = TUNE.stopK; this.shake = Math.max(this.shake, .15); this.say('hook', q.v.x, q.v.z - q.v.K.hl); return;
      }
    }
    if (!j && a.ph === 2 && !a.hit) { a.hit = 1; p.v = Math.max(8, p.v - TUNE.kCost); this.stat.miss++; }
    if (j && a.ph === 1 && !a.hit) { const f = this.foes.filter((q) => q.st !== 'down' && !q.seat && Math.abs(q.z - p.z) < TUNE.reachZ && (q.x - p.x) * p.side > -.2 && Math.abs(q.x - p.x) < TUNE.reachX).sort((q, w) => Math.abs(q.z - p.z) - Math.abs(w.z - p.z))[0]; if (f) { a.hit = 1; this.strike(f); } }
    if (a.t >= act + (j ? TUNE.jEnd : TUNE.kEnd)) p.atk = null;
  }
  nearest(dz, dx) { const p = this.p; return this.foes.filter((f) => f.st !== 'down' && !f.seat && Math.abs(f.z - p.z) < dz && Math.abs(f.x - p.x) < dx).sort((a, b) => Math.hypot(a.z - p.z, a.x - p.x) - Math.hypot(b.z - p.z, b.x - p.x))[0]; }
  // 钩得到哪辆车：先对手的，再同向的普通车，取最近的
  hookable() {
    const p = this.p, ok = (v, z) => v.z - p.z > 1.6 && v.z - p.z < z && Math.abs(v.x - p.x) < TUNE.hookX, by = (a, b) => a.v.z - b.v.z;
    const f = this.foes.filter((q) => q.st !== 'down' && !q.seat && ok(q.veh, TUNE.hookZ)).map((q) => ({ v: q.veh, r: q })).sort(by)[0]; if (f) return f;
    return this.cars.filter((q) => q.dir > 0 && ok(q, TUNE.hookZ + TUNE.hookCar)).map((q) => ({ v: q, r: null })).sort(by)[0] || null;
  }
  // 钩着：按住攒劲，松手弹出去，左右一拉把对手甩出去
  hooking(dt, inp) {
    const p = this.p, h = p.hook; if (!h) return; const v = h.v, r = h.r, dz = v.z - p.z; h.t += dt; const c0 = h.c; h.c = Math.min(1, h.c + dt / (r ? TUNE.towCharge : TUNE.carCharge)); if (h.c >= 1 && c0 < 1) this.say('full', p.x, p.z); if (r) this.stat.towT += dt;
    const L = inp.left && !h.L, R = inp.right && !h.R; h.L = !!inp.left; h.R = !!inp.right;
    if (r && (r.st === 'down' || Math.abs(v.x - p.x) > 5 || dz > TUNE.hookZ + 4 || dz < .5)) { p.hook = null; return; }
    if (r && (L || R) && h.t > TUNE.yankMin && r.st !== 'wind') {
      const s = L ? -1 : 1; v.px = s * TUNE.yankV; v.vx = 0; v.v -= TUNE.yankLoss; r.kicked = TUNE.pushT; r.fl = .12; r.cd = Math.max(r.cd, .8); r.st = 'ride';
      p.hook = null; p.yank = .3; p.side = s; this.stat.yank++; this.stop = TUNE.stopK; this.shake = .35; this.say('yank', v.x, v.z, { side: s }); return;
    }
    if (!inp.k || inp.down || (!r && dz < .3)) { p.hook = null; if (!inp.down && h.c > .3) { p.fling = TUNE.flingT * h.c; p.v += 3 * h.c; this.stat.fling++; if (!r) this.stat.flingCar++; this.say('fling', p.x, p.z, { c: h.c }); } }
  }
  set(st) { this.p.st = st; this.p.stT = 0; }
  strike(f) {
    const p = this.p, open = f.st === 'open'; this.stat.land++; f.fl = .12; f.calm = 0; this.stop = TUNE.stopJ; this.shake = Math.max(this.shake, .25); this.say(f.st === 'wind' ? 'clang' : 'hit', (f.x + p.x) / 2, f.z, { side: p.side });
    if (f.st === 'wind') { f.fl = .05; return; }                           // 琥珀色时他硬扛，打不断
    f.hp -= open ? TUNE.jOpen : TUNE.jDmg; f.px = p.side * 1.5; if (f.hp <= 0) return this.down(f, 'hit'); if (this.W) this.W.struck(f);
    if (!open) f.cd = Math.min(f.cd, .12);                                 // 平时挨了打，马上还手
  }
  // 掉到哪儿：海里、花丛、渔网、茶垄、山坡下、山壁上、隧道墙；撞上车就趴在车顶上
  where(f) { const s = Math.sign(f.x) || 1, id = this.R.id, n = this.zone(f.z).name; return id === 'bridge' ? 'sea' : id === 'sea' ? (s < 0 || n === '海堤' ? 'sea' : n === '港口' ? 'net' : 'bloom') : id === 'hill' ? (n === '隧道' ? 'wall' : s > 0 ? 'slope' : n === '茶田' ? 'tea' : 'rock') : 'rail'; }
  // 打倒：why = hit 打的，env 甩进车流或路边，没写 = 他自己撞的。car = 撞上的那辆
  down(f, why, car, how) {
    const edge = Math.abs(f.x) > this.geo(f.z).out - 3.3 && (f.x - this.p.x) * f.x > 0;                                             // 打他的时候他就在路边，人也会飞出去。只影响他掉在哪儿，不影响规则
    f.how = how || (why === 'env' ? (car ? 'car' : this.where(f)) : why && edge ? this.where(f) : 'road'); f.car = car || null; f.x0 = f.x; f.fallN = (f.fallN || 0) + 1;
    const p = this.p; f.st = 'down'; f.stT = 0; f.kicked = 0; if (p.hook && p.hook.r === f) p.hook = null; this.say('down', f.x, f.z, { who: f.k, why, how: f.how, foe: f }); if (!why) return;
    if (why === 'env') this.stat.downEnv++; else this.stat.downJ++; if (p.st === 'ride') { this.say('boost', p.x, p.z); p.boost = TUNE.boostT * (why === 'env' ? TUNE.boostEnv : 1); p.v = Math.max(p.v, TUNE.top - 2); } this.stop = TUNE.stopDown; this.shake = .8;
  }
  hurt(f) {
    if (this.W && this.W.drive) return; const p = this.p, s = this.stat; p.hp--; p.calm = 0; p.safe = TUNE.safe; p.wob = TUNE.wobble; p.v = Math.max(14, p.v - TUNE.hurtLoss); p.hurtBy = Math.sign(f.x - p.x) || 1; p.px = -p.hurtBy * TUNE.hurtPush; p.fl = .15; p.atk = p.hook = null; p.boost = p.fling = 0;
    s.hurt++; this.harm(); this.stop = TUNE.stopHurt; this.shake = .6; this.say('hurt', (p.x + f.x) / 2, p.z); if (p.hp <= 0) { s.fallHit++; this.fall(); }
  }
  harm() { this.closeFoe(8, 4) ? this.stat.closeHarm++ : this.stat.farHarm++; }
  fall() { const p = this.p; this.stat.fall++; p.spill++; this.tea = Math.max(0, this.tea - 1); p.atk = p.hook = null; p.boost = p.fling = p.hz = p.hx = 0; p.v = Math.min(p.v, 46); this.set('fall'); this.stop = TUNE.stopDown; this.shake = 1; this.say('crash', p.x, p.z); if (this.W) this.W.fell(); }

  free(f) { for (const o of this.foes) if (o !== f && o.st === 'wind') return false; return true; }        // 同一时刻只有一个人抬手
  // ── 对手 ──
  foe(f, dt) {
    const p = this.p, D = f.D, r = this.rnd, g = this.geo(f.z), dz = f.z - p.z, dx = f.x - p.x, ad = Math.abs(dz), here = p.st === 'ride' && this.phase === 'race';
    if (f.seat) return;                                                    // 坐在后座的人不掌把
    if (this.W && this.W.foe(f, dt)) return;
    f.stT += dt; f.cd -= dt * (1 - .5 * clamp((46 - this.pv) / 10, 0, 1)); f.fl = Math.max(0, f.fl - dt); f.kicked = Math.max(0, f.kicked - dt); f.calm += dt; f.lineT -= dt; f.px *= Math.exp(-dt * 4); if (f.calm > TUNE.foeRegen) f.hp = D.hp;
    if (f.st === 'down') { f.v = Math.max(0, f.v - 34 * dt); f.z += f.v * dt * .55; f.x = lerp(f.x, Math.sign(f.x || 1) * (g.half + .4), 1 - Math.exp(-dt * 2)); if (f.stT > TUNE.downT) { f.st = 'ride'; f.stT = 0; f.v = 18; f.hp = D.hp; f.cd = 3; } return; }
    // 想跑多快：落后就追，领先太多就等一等
    const pace = D.pace + this.R.fast; let want = dz < -4 ? D.back + this.R.fast : pace; if (f.k === 'post') { if (dz > this.R.gapMax) want = pace - 3; } else if (dz > 70) want = pace - 3.5; if (f.fin || this.phase === 'over') want = 46;
    const slow1 = clamp((46 - this.pv) / 10, 0, 1); if (slow1 && f.k !== 'post' && this.phase === 'race' && !f.fin) { const far = dz - TUNE.leash - f.id * 22; if (far > 0) want = lerp(want, clamp(p.v - far * .25, 0, want), slow1); }                 // 我慢，前面的人也不跑远
    const pal = this.pal === f && !f.fin && this.phase === 'race'; if (pal) want = dz > 3 ? (here ? Math.max(5, p.v - clamp(dz * .8, 6, 26)) : dz > 10 ? 0 : 8) : dz < -3 ? Math.min(74, p.v + clamp(-dz * .45, TUNE.hurry, 26)) : p.v + clamp(-dz, -2, 2);            // 来陪我的那个
    if (f.lineT <= 0) { f.lane = r() * 2 | 0; f.off = r() - .5; f.lineT = 3 + r() * 4; }
    const tow = p.hook && p.hook.r === f, side = dx >= 0 ? 1 : -1, reach = ad < 1.2 && Math.abs(dx) < 2.1; let tx = g.same[Math.min(f.lane, g.same.length - 1)] + f.off, lat = 7.5;
    if (f.st === 'open') { want = Math.min(p.v, 48) + clamp(-dz, -2, 2) * 1.5; tx = f.x + Math.sin(f.stT * 14) * .5; if (f.stT > TUNE.openT) { f.st = 'ride'; f.stT = 0; f.cd = lerp(...D.cd, r()); } }
    else if (f.st === 'wind') {
      if (f.byTow) { want = tow ? TUNE.towV - 3 : f.hold; tx = f.x; f.hold = f.v; } else if (f.stT < D.up - TUNE.foeLock) { want = p.v + clamp(-dz, -1.5, 1.5) * 2; tx = p.x + f.side * 1.45; f.hold = f.v; } else want = f.hold;   // 最后一小段锁死，刹车或拉开就打空
      if (f.stT >= D.up) { const hit = here && p.safe <= 0 && (f.byTow ? tow : ad < TUNE.foeHitZ && Math.abs(dx) < TUNE.foeHitX); f.stT = 0; f.swing = this.t; f.swingSide = -f.side; if (hit) { f.st = 'ride'; f.cd = lerp(...D.cd, r()); this.hurt(f); } else { f.st = 'open'; if (here) { this.stat.dodge++; this.say('dodge', f.x, f.z, { foe: f }); } f.v -= TUNE.openLoss; } }
    } else if (tow) { want = TUNE.towV; if (p.hook.t > TUNE.towMax && this.free(f)) { f.st = 'wind'; f.stT = 0; this.say('tell', f.x, f.z, { who: f.k, foe: f }); f.side = side; f.hold = f.v; f.byTow = true; }          // 被钩太久：回手，松开就一定躲过
    } else if (here && ad < 26) {
      if (f.k === 'ice' && f.cd < 1) { tx = p.x + side * 1.35; if (dz > -26 && dz < 16) want = clamp(p.v + clamp(-dz, -7, 7) * 1.1, 34, 58); }             // 送冰的：自己贴上来
      else if (f.k === 'paper' && dz > 0 && dz < 18) { if (!pal) want = Math.min(pace, 45, Math.max(12, p.v - 2)); if (this.R.block) { tx = p.x * .55; lat = 4.5; } else tx = f.x; }       // 送报的：放你过来；窄路上还会占住中间
      else if (f.k === 'post' && dz > 0 && dz < 6) want = pace + .4;
      if (f.k !== 'ice' && reach) want = p.v + clamp(-dz, -1.5, 1.5);
      if (f.cd <= 0 && reach && this.free(f) && p.safe <= 0) { f.st = 'wind'; f.stT = 0; this.say('tell', f.x, f.z, { who: f.k, foe: f }); f.side = side; f.hold = f.v; f.byTow = false; }
    }
    if (pal && !here && dz > 6 || pal && dz > 25 && f.v < 24) tx = g.half - .4;                                                                                     // 停在路边等，不挡道
    if (ad < 130) {
      if ((this.tick + f.id) % 3 === 0 || f.path === undefined) { const q = plan(this, f, tx, f.st === 'wind' ? 1 : 1.9, f.st === 'ride' ? { cost: (x) => { let c = 0; for (const o of this.foes) if (o !== f && o.st !== 'down' && Math.abs(o.z - f.z) < 7 && Math.abs(o.x - x) < TUNE.apart) c += (TUNE.apart - Math.abs(o.x - x)) * 1.6; return c; } } : undefined); f.path = q.x; f.jam = q.c > 45 && !(pal && dz < -8) ? q.q : null; }
      tx = f.path; if (f.jam) want = Math.min(want, Math.max(12, f.jam.v));
    } else f.jam = null;
    const slow = f.st === 'open' || f.kicked > 0 ? .25 : 1; f.vx += (clamp((tx - f.x) * 4, -lat, lat) * slow - f.vx) * (1 - Math.exp(-dt / .12)); f.x += (f.vx + f.px - (f.kicked > 0 ? this.curve(f.z) * f.v * f.v * TUNE.curvePush * 1.3 : 0)) * dt; f.s = clamp((f.vx + f.px) / 9, -1.4, 1.4);
    if (f.kicked <= 0) f.x = clamp(f.x, -g.half, g.half);
    f.v = near(f.v, Math.max(0, want), (want > f.v ? (pal ? 22 : 15 * clamp(1.25 - f.v / 62, .35, 1)) : pal ? (here ? 38 : 60) : f.jam ? 30 : 19) * dt); f.z += f.v * dt;
    if (f.kicked > 0 && Math.abs(f.x) > g.out) { if (this.R.bounce) { f.x = Math.sign(f.x) * g.out; f.px *= -.75; f.vx = 0; this.say('scrape', f.x, f.z); } else this.down(f, 'env'); }      // 高架的铁栏杆会把人弹回来，要甩进车流才倒
  }
  // 摩托互相顶开
  bodies() {
    const A = this.foes.filter((f) => f.st !== 'down' && !f.seat && f.st !== 'hop'), p = this.p; if (p.st === 'ride' && !(this.W && this.W.drive)) A.push(p);
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j], dz = b.z - a.z; if (dz < 1.9 && dz > -1.9) { const dx = b.x - a.x; if (Math.abs(dx) < TUNE.body) { const s = dx >= 0 ? 1 : -1, m = (TUNE.body - Math.abs(dx)) / 2; a.x -= s * m; b.x += s * m; } } }
  }
  crashes() {
    const p = this.p, A = p.veh.K;
    for (const c of this.cars) {
      const hx = c.K.hw + A.hw, hz = c.K.hl + A.hl, dx = p.x - c.x, dz = c.z - p.z;
      if (p.st === 'ride') {
        const on = Math.abs(dx) < hx && Math.abs(dz) < hz;
        if (on && p.safe <= 0 && this.phase === 'race') {
          if (this.W && this.W.hit(c)) continue;
          if (c.dir > 0 && c.beside) { const s = Math.sign(dx || 1); p.x = c.x + s * hx; p.px = s * 4; p.v = Math.max(c.v, p.v - TUNE.scrapeLoss); p.safe = .4; this.shake = .5; this.say('scrape', p.x, p.z); }   // 从旁边蹭到同向车：弹开
          else { this.stat.fallCar++; this.harm(); this.lastCrash = c; this.fall(); }
        }
        c.beside = Math.abs(dz) < hz - .6 && !on;
      }
      for (const f of this.foes) if (f.st !== 'down' && !f.seat && f.st !== 'hop' && Math.abs(f.z - c.z) < hz - .3 && Math.abs(f.x - c.x) < hx - .1 && Math.abs(f.z - p.z) < 130 && (f.kicked > 0 || f.v > c.v + 2) && !(this.pal === f && f.z < p.z - 8)) this.down(f, f.kicked > 0 || this.W && this.W.with(f) ? 'env' : undefined, c);
    }
  }
  hash() { const p = this.p; return [p.z, p.x, p.v, ...this.foes.flatMap((f) => [f.z, f.x])].map((v) => v.toFixed(4)).join(','); }
}

// 找一个不撞车的横向位置：先估开到那辆车旁边时自己在哪，再看会不会挨上。对手和机器人共用。c 很大 = 躲不开，q 是挡路的车
const NEAR = [];
function plan(G, me, want, T = 1.9, o = {}) {
  const cur = me.x, z = me.z, v = me.v, sp = 6.5, g = G.geo(z + 20), lim = g.out - .5, n = Math.ceil(2 * lim / .85), W = clamp(want, -g.half + .4, g.half - .4), hw = me.veh.K.hw + .5 + (o.pad || 0); let m = 0, best = W, bc = 1e9, bq = null;
  for (const q of G.cars) { const d = q.z - z, cl = v - q.v; if (cl > 0 && d < cl * T + 8 && d > -(q.K.hl + 1.6)) { const e = NEAR[m] || (NEAR[m] = {}), L = q.K.hl + 1.6; e.q = q; e.x = q.x; e.w = q.K.hw + hw; e.a = sp * Math.max(0, (d - L) / cl); e.b = sp * Math.max(0, d / cl); e.c = sp * (d + L) / cl; e.k = 30 + 60 * (1 - Math.max(0, d) / (cl * T + L)); m++; } }
  for (let i = -1; i <= n; i++) {
    const x = i < 0 ? W : -lim + i * 2 * lim / n, dx = x - cur; let c = Math.abs(x - W) + Math.abs(dx) * .15 + (o.keep && x < g.mid ? o.keep : 0) + (Math.abs(x) > g.half ? 5 : 0), bad = null, most = 0;
    for (let j = 0; j < m; j++) { const e = NEAR[j]; let k = 0; for (let t = 0; t < 3; t++) { const r = t === 0 ? e.a : t === 1 ? e.b : e.c, d = Math.abs(cur + (dx > r ? r : dx < -r ? -r : dx) - e.x); if (d < e.w) { const s = e.k * (1.2 - d / e.w); c += s; if (s > k) k = s; } } if (k > most) { most = k; bad = e.q; } }
    if (o.cost) c += o.cost(x); if (c < bc) { bc = c; best = x; bq = bad; }
  }
  return { x: best, c: bq ? bc : 0, q: bq };
}

// ── 镜头。画面和「看不看得见来车」的检查用同一套算法 ──
// G.cam.yaw：0 = 正后方，90 度 = 转到右侧往左看（特别关要用）。back / up / zoom 是倍数，dx 镜头横挪几米，dy 画面上下挪几格
function camera(G, W, H, o) {
  const C = o ? { ...G.cam, ...o } : G.cam, e = G.eye, k = clamp((e.v - 20) / 42, 0, 1), back = lerp(TUNE.backSlow, TUNE.backFast, k) * C.back, f = H * TUNE.hero * C.zoom * back, sn = Math.sin(C.yaw), cs = Math.cos(C.yaw), X0 = W / 2, Y0 = H * TUNE.horizon + (C.dy || 0);
  const cz = e.z - cs * back, cx = e.x * lerp(.86, 1, Math.abs(sn)) + sn * back + (C.dx || 0), y0 = Math.max(G.height(cz), G.height(e.z) - .3) + TUNE.camUp * C.up, pitch = (G.height(e.z + 40) - G.height(e.z)) / 40 * .55 * cs;
  const proj = (x, h, z) => { const rx = x - cx, rz = z - cz, d = rz * cs - rx * sn, s = f / Math.max(d, .35); return { x: X0 + (rx * cs + rz * sn) * s, y: Y0 - (h - y0 - pitch * d) * s, s, d }; };
  // 沿路每 4 米取一点：off = 路中线因为弯道横移多少，h = 高度，a = 这里的路相对我脚下转了多少
  const pts = [], z0 = sn ? e.z - 90 : cz + .9, z1 = e.z + TUNE.draw, put = (z, off, a) => { const h = G.height(z), c = proj(off, h, z); pts.push({ z, off, a, h, x: c.x, y: c.y, s: c.s, d: c.d }); };
  { const B = []; let z = e.z, off = 0, a = 0; while (z > z0) { const nz = Math.max(z0, Math.ceil(z / SEG - 1) * SEG), d = z - nz; a -= G.curve(nz) * d; off -= a * d; z = nz; B.push([z, off, a]); } for (let i = B.length - 1; i >= 0; i--) put(...B[i]); }
  { let z = e.z, off = 0, a = 0; while (z < z1) { const nz = Math.floor(z / SEG + 1) * SEG, d = nz - z; off += a * d; a += G.curve(z) * d; z = nz; put(z, off, a); } }
  const find = (z) => { let lo = 0, hi = pts.length - 1; if (z <= pts[0].z || z >= pts[hi].z) return -1; while (hi - lo > 1) { const m = lo + hi >> 1; if (pts[m].z <= z) lo = m; else hi = m; } return hi; };
  return {
    W, H, f, cz, cx, yaw: C.yaw, back, pts, X0, Y0, find, hy: Y0 + pitch * f, y0,               // hy = 无穷远处的地平线
    pt: (i, x, y = 0) => { const q = pts[i]; return proj(q.off + x, q.h + y, q.z); },                         // 第 i 个路点，横向 x、离地 y → 画面
    at: (z, x = 0, y = 0) => { const i = find(z); if (i < 0) return null; const a = pts[i - 1], b = pts[i], u = (z - a.z) / (b.z - a.z), q = proj(lerp(a.off, b.off, u) + x, lerp(a.h, b.h, u) + y, z); if (q.d < .5) return null; q.i = i; return q; },
    // 一个物体自己的坐标：lx 右、ly 上、lz 前。turn = 车头比路偏多少，lean = 压弯
    frame: (z, x, turn = 0, lean = 0) => {
      const i = find(z); if (i < 0) return null; const a = pts[i - 1], b = pts[i], u = (z - a.z) / (b.z - a.z), ox = lerp(a.off, b.off, u) + x, oh = lerp(a.h, b.h, u), th = lerp(a.a, b.a, u) + turn, c = Math.cos(th), n = Math.sin(th), lc = Math.cos(lean), ln = Math.sin(lean), slope = (b.h - a.h) / (b.z - a.z);
      const P = (lx, ly, lz = 0) => { const x1 = lx * lc + ly * ln, y1 = ly * lc - lx * ln; return proj(ox + x1 * c + lz * n, oh + y1 + lz * slope, z + lz * c - x1 * n); }; P.o = P(0, 0, 0); P.i = i; P.s = P.o.s; P.d = P.o.d; P.th = th - C.yaw; return P;
    },
  };
}
// 画面走多快：真实过了 real 秒，规则该走几秒。打倒人的瞬间停一下，接着慢慢走一小段，再恢复。C 由网页或录像存着
function pace(C, G, real) {
  C.now = (C.now || 0) + real; if (C.G !== G || G.t < (C.t || 0)) { C.G = G; C.seen = G.nid; C.slow = 0; C.last = -9; } C.t = G.t;
  for (const f of G.fx) if (f.id > C.seen) { C.seen = f.id; if (f.k === 'down' && f.why) { C.slow = C.len = C.now - C.last < 2.4 ? TUNE.slowT2 : TUNE.slowT; C.last = C.now; } }
  if (!(C.slow > 0)) return real; if (G.stop > 0) return Math.min(real * TUNE.stopDown / TUNE.snap, G.stop + 1e-3);
  C.slow -= real; return real * lerp(TUNE.slowK, 1, 1 - clamp(C.slow / .1, 0, 1));
}
// 镜头怎么跟：平时离她有点远，有人贴到旁边或者钩着的时候整个推近，打完拉回来；弹射和加速的一瞬猛地拉开视野；过弯时画面跟着斜。V 由画面存着，每帧叫一次；验收也用它
function follow(V, G) {
  const p = G.p, h = p.hook, hot = p.boost > 0 || p.fling > 0, dt = clamp(G.t - (V.t0 ?? G.t), 0, .1), to = (k, v, r) => { V[k] += (v - V[k]) * (1 - Math.exp(-dt * r)); }; if (V.back === undefined || G.t < V.t0) { V.back = V.up = 1; V.dx = V.tilt = V.near = V.hold = V.aim = 0; V.far = 1; V.seen = 0; V.fly = null; } V.t0 = G.t;
  for (const f of G.fx) if (f.id > V.seen) { V.seen = f.id; if (f.k === 'fling') V.back = Math.min(V.back, .76); if (f.k === 'boost') V.back = Math.min(V.back, .82); if (f.k === 'down' && f.why) V.fly = { side: Math.sign(f.x - p.x) || 1, t: G.t }; if (V.on) V.on(f); }
  const by = (z, x) => G.foes.some((f) => f.st !== 'down' && !f.fin && Math.abs(f.z - p.z) < z && Math.abs(f.x - p.x) < x), ride = p.st === 'ride' && G.phase === 'race'; if (ride && (by(4, 4.2) || V.hold > 0 && by(7, 5.4))) V.hold = .5; else V.hold = Math.max(0, V.hold - dt); if (V.fly && G.t - V.fly.t > .5) V.fly = null;
  const n = G.lens ? .8 : !ride || G.W && G.W.drive ? 0 : h ? (h.r ? 1 : .6) : V.hold > 0 || V.fly ? 1 : 0; to('near', n, n > V.near ? 3.4 : 1.7); V.up = lerp(TUNE.upFar, TUNE.upNear, V.near); const D = G.W && G.W.drive, c = D ? { truck: [43, 1.72], sprinkler: [46, 1.6], trike: [52, 1.5], van: [50, 1.35], pickup: [51, 1.25], sedan: [53, 1.15] }[D.kind] : null; to('far', c ? c[0] * 8 / (67 * (D.v.K.hl + 8)) : 1, 4); V.lift = V.lift === undefined ? TUNE.upFar : V.lift + ((c ? c[1] : TUNE.upFar) - V.lift) * (1 - Math.exp(-dt * 4)); if (V.lift > TUNE.upFar + .01) V.up = Math.max(V.up, V.lift);      // 开着借来的车：拉远、抬高，看得过车顶
 
  to('back', c ? (D.v.K.hl + 8) / lerp(TUNE.backSlow, TUNE.backFast, clamp((p.v - 20) / 42, 0, 1)) : (h ? 1.02 : hot ? .92 : p.last.down ? 1.05 : 1) * lerp(1, .9, V.near), c ? 4 : h ? 6 : 3.2); to('dx', h && h.r ? -h.side * .4 : 0, 5); to('tilt', G.lens ? 0 : clamp(p.s * .03 + G.curve(p.z) * 1.6 + (h && h.r ? -h.side * .012 : 0), -.042, .042), 5); to('aim', V.fly ? V.fly.side : h && h.r ? -h.side * .5 : 0, V.fly ? 9 : 4);
  if (G.lens) { V.near = .8; V.back = .92; V.far = 1; V.dx = V.tilt = V.aim = 0; V.up = (G.lens.high || TUNE.camUp * lerp(TUNE.upFar, TUNE.upNear, .8)) / TUNE.camUp; } return V;                                    // 固定机位：她加速、挨打，镜头都不动。high = 离地几米
}
// 路边那些不影响规则的：黄鸭子坐在哪，三只猫的桌子摆在哪。画面和录像的机位都来这里问
const DUCK = { sea: [.78, (g) => -g.out - .35, .94], hill: [.74, (g) => g.half + .5, 0], city: [.8, (g) => g.out + .2, 1.12] };
function spots(G) { const R = G.R, D = DUCK[R.id], z = D ? D[0] * R.len : 0, cats = []; if (R.wild) for (let q = 330; q < R.len - 200; q += 560) cats.push(q); return { duck: D ? { z, x: D[1](G.geo(z)), y: D[2] } : null, cats, catX: G.geo(G.eye.z).half + .97 }; }
// 第一版从画好的画面里取哪一块放大到整屏：z 放大几倍，左上角在哪。x、y = 她的轮子着地的那一点
function frameBox(V, W, H, x, y) {
  const a = Math.max(1, H / TUNE.tall), b = Math.max(a, H / TUNE.tallNear), z = lerp(a, b, sm(clamp(V.near, 0, 1))), w = W / z, h = H / z; return { z, w, h, x: clamp(lerp(W / 2, x, .35 * V.near) + V.aim * W * .055 - w / 2, 0, W - w), y: clamp(y + .05 * h - h, 0, H - h) };
}
// 这辆车现在看得见吗：在画面里、够大、没被坡顶挡住一半以上。被对手或大车挡住不算，因为画面会把来车的灯补画在最上面
function visible(G, c, W = 844, H = 390, cam = camera(G, W, H), px = TUNE.seePx, B = null) {
  const q = cam.at(c.z, c.x); if (!q || q.s * 1.9 * (B ? B.z : 1) < px || q.x < (B ? B.x : 0) + 6 || q.x > (B ? B.x + B.w : W) - 6) return false;
  let top = H; for (let i = 0; i < q.i; i++) if (cam.pts[i].y < top) top = cam.pts[i].y; return q.y - q.s * .75 < top;
}

globalThis.MOTO = { spots, TUNE, VEH, FOE, ROADS, SEG, Game, Veh, Rider, plan, camera, follow, frameBox, pace, visible, clamp, lerp, sm, rng };
})();
