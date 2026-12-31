// 一层一层 · 逻辑。不碰 DOM。G.step(1/60, input) 固定一步；同一种子、同样输入，结果相同。
// input：{ x: -1/0/1, up 跳, down 从台子上下来, atk 打, dodge 闪, card 出招（按住为真）, pick: 直接选第几个（机器人和点按用） }
// 画面 640×360，地面 y = 276，y 往下变大；人和怪的 (x, y) 都是脚底。
(function (root) {
'use strict';
const { CARDS, RELICS, SETS, POOL, START, GY, FOES, ROOMS, PACE, FLOORS, ELITE, REST, stepFace } = root.Tower;

// ───────── 所有数字都在这里 ─────────
const TUNE = {
  hp: 100,                     // 艾莉娅的血
  speed: 168,                  // 跑多快，像素每秒
  accel: 20, accelAir: 9,      // 起步和刹停多快；在空中慢一些
  jump: 424, gravity: 1150,    // 起跳速度；重力。两个合起来大约跳 78 高
  glide: 62,                   // 空中按住跳，撑着伞往下飘的速度
  jumpCut: 0.45,               // 早点松开跳键，上升速度剩下几成
  coyote: 5,                   // 走出台子边以后，这么多帧内还能起跳
  lip: 14,                     // 掉下去还不到这么深，够到板子边就算站住
  buffer: 9,                   // 输入缓冲：提前这么多帧按也算
  jUp: [4, 4, 6],              // 普攻三下各自的起手帧
  jEnd: [16, 16, 25],          // 普攻三下各自的总帧数
  jCan: [10, 10, 17],          // 从这一帧起可以接下一个动作
  jDmg: [2, 2, 4],             // 普攻三下的伤害
  jReach: [58, 56, 66],        // 普攻三下够得着多远
  jStep: 70,                   // 普攻往前送的速度
  dodgeF: 19,                  // 闪避总帧数
  dodgeInv: 16,                // 闪避里前这么多帧打不到
  dodgeV: 390,                 // 闪避速度
  dodgeCd: 13,                 // 闪避完隔这么多帧才能再闪
  stealWin: 9,                 // 闪避开始后这么多帧内碰上攻击，算闪得准，能偷招
  stealStop: 10,               // 偷到时画面停几帧
  stealSlow: 26,               // 偷到以后敌人慢多少帧，看清偷到了什么
  draw: 0.6,                   // 打出一张后，下一张隔多久才能打
  shuffle: 0.2,                // 一副打完要洗牌，每张 0.2 秒：五张正好停一秒，牌越多停得越久
  hurtF: 17,                   // 挨打后僵多少帧
  hurtInv: 0.75,               // 挨打后多久不会再挨打
  comboT: 0.8,                 // 隔这么久没打中，连击数清零
  star: 1.5,                   // 敌人破绽时受伤的倍数
  heavy: 30, heavyT: 0.5,      // 一下打掉这么多，小怪正要出的招就被打断；晕多久
  shield: 0.2,                 // 打在盾正面只剩几成伤害
  tieFar: 0.35,                // 缠住的敌人扑、撞只剩几成远
  tieSlow: 0.5,                // 缠住的敌人出手只剩几成快
  burnT: 0.5,                 // 燃烧隔多久跳一次，每跳伤害等于层数，然后少一层
  burnMax: 36,                 // 燃烧最多几层
  guardCut: 0.4,               // 伞影撑着的时候，挨打只剩几成疼
  skipHeal: 10,                // 不拿牌，歇口气回多少血
  restHeal: 0.4,               // 喝茶回多少血（占满血的比例）
  winHeal: 22,                 // 打赢一层回多少血
  stopHit: 3, stopBig: 6,      // 命中停顿帧数：轻、重
  lampHero: 4, lampFoe: 14,    // 吊灯打到她、打到敌人的伤害
  boardHold: 0.95,             // 齿轮台上站多久开始松
  boardCrack: 0.5,             // 松多久翻下去
  boardBack: 3.2,              // 翻下去多久转回来
  fallHero: 6, fallFoe: 34,    // 从齿轮台掉下去：她受的伤、敌人受的伤
  hop: 0.8,                    // 她换了台子以后，敌人隔多久跳过来
  crowd: 4,                    // 场上最多同时站几个敌人
  floors: 8,                   // 一共几层
};

function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sg = (v) => v < 0 ? -1 : 1;
const BODY = { w: 9, h: 56, low: 30 }; // 她的受击框：半宽、高、闪避时的高

class Game {
  // o.seed 种子；o.steal 关掉就没有偷招；o.wild 留给特别关
  constructor(o = {}) {
    this.o = Object.assign({ seed: 1, steal: true, wild: false }, o); this.T = TUNE; this.r = rng(this.o.seed * 7919 + 13);
    this.t = 0; this.frame = 0; this.sceneT = 0; this.floor = 1; this.deck = [...START]; this.relics = []; this.mid = null;
    Object.assign(this, { foes: [], shots: [], marks: [], boards: [], plats: [], fx: [], nums: [], spots: [], pile: [], fires: [], ev: [], steal: null, stop: 0, shake: 0, slow: 0, combo: 0, comboT: 0, drawT: 0, shufT: 0, stealT: 0, id: 0, sinceWarn: 9, src: 'dJ', endT: 0 });
    this.stat = { fight: 0, hurt: 0, steal: 0, stealUse: 0, dodge: 0, j: 0, k: 0, shuffle: 0, dJ: 0, dK: 0, dS: 0, dBurn: 0, dOther: 0, play: {}, dmg: {}, hitn: {}, from: {}, hits: 0, multi: 0, maxCombo: 0, heal: 0, block: 0, by: {}, own: {}, floorT: [], floorHurt: [], falls: 0, foeFalls: 0, lamp: 0 };
    this.p = { x: 90, y: GY, vx: 0, vy: 0, dir: 1, air: 0, gy: GY, hp: TUNE.hp, max: TUNE.hp, act: null, dodge: 0, df: 0, dodgeCd: 0, airDodge: 0, inv: 0, hurt: 0, guard: 0, guardM: 1, fast: 0, fastM: 1, walk: 0, jk: 0, jkT: 0, coyote: 0, buf: { atk: 0, dodge: 0, card: 0, up: 0 }, lastCard: null, fell: 0 };
    this.prev = {}; this.fight(FLOORS[1].doors[0]);
  }
  has(k) { return this.relics.includes(k); }
  snd(n, x, o) { this.ev.push({ n, x, ...o }); } // 只记下发生了什么，放不放声音是 sound.js 的事
  get mine() { const n = SETS.map((s) => this.deck.filter((c) => CARDS[c].set === s && c !== '撑伞').length), top = Math.max(...n); return top ? SETS[n.indexOf(top)] : null; } // 正在凑哪一套
  pickN(a, n) { a = [...a]; const out = []; while (n-- > 0 && a.length) out.push(a.splice(Math.floor(this.r() * a.length), 1)[0]); return out; }

  // ───────── 换场 ─────────
  enter(room, mode) {
    const R = ROOMS[room]; this.room = room; this.R = R; this.mode = mode; this.sceneT = 0; this.L = R.L; this.Rr = R.R; this.ceil = R.ceil || -999; this.plats = R.plats || [];
    this.boards = []; if (R.boards) { const w = (R.R - R.L) / R.boards; for (let i = 0; i < R.boards; i++) this.boards.push({ x0: R.L + i * w, x1: R.L + (i + 1) * w, t: 0, st: '好' }); }
    this.lamp = R.lamp ? { ...R.lamp, a: 0, cd: 0 } : null; this.foes = []; this.shots = []; this.marks = []; this.fires = []; this.spots = []; this.steal = null; this.combo = 0; this.slow = 0; this.endT = 0; this.near_ = -1;
    const p = this.p; Object.assign(p, { x: this.L + 50, y: GY, vx: 0, vy: 0, dir: 1, air: 0, gy: GY, act: null, dodge: 0, dodgeCd: 0, hurt: 0, guard: 0, fast: 0, lastCard: null, endCard: null, fell: 0, jk: 0, drop: null }); for (const k in p.buf) p.buf[k] = 0;
  }
  fight(d) {
    this.enter(d.room, '打'); this.door = d; this.pace = PACE[this.floor]; this.wave = 0; this.waveT = 0; this.stolen = 0; this.stat.own[this.floor] = this.deck.filter((c) => CARDS[c].set !== '底' && c !== '撑伞').map((c) => CARDS[c].set).join(''); this.spawnT = .7; this.queue = []; this.adds = d.adds ? [...d.adds] : []; this.sinceWarn = 0; this.fT = 0; this.h0 = this.stat.hurt;
    this.p.x = this.R.boards ? 290 : this.L + (this.R.ceil ? 150 : 170); this.reshuffle(true);
  }
  // 打完一层：楼梯间里挂三张牌（或两件遗物，精英两样都有），右边是下一层的门
  stairs(d) {
    this.enter('楼梯间', '楼梯'); const xs = [84, 166, 248], relic = d.prize === '遗物', set = d.set || (d.both ? this.mine : null);
    if (d.prize === '牌' || d.both) {
      const a = set ? this.pickN(POOL.filter((c) => CARDS[c].set === set), 3) : this.pickN(SETS, 3).map((s) => this.pickN(POOL.filter((c) => CARDS[c].set === s), 1)[0]);
      while (a.length < 3) a.push(this.pickN(POOL.filter((q) => !a.includes(q) && CARDS[q].set !== set), 1)[0]); a.forEach((id, i) => this.spots.push({ k: '牌', id, x: xs[i] }));
    }
    if (relic) this.pickN(Object.keys(RELICS).filter((k) => !this.has(k)), 2).forEach((id, i) => this.spots.push({ k: '遗物', id, x: d.both ? 334 + i * 62 : xs[i] + 40 }));
    this.addDoors([458, 564], 564);
  }
  nextDoors() {
    const f = this.floor + 1; if (f === 4) { this.mid = [ELITE, REST]; return this.mid; } if (f === 5) return this.mid;
    // 门牌上写着打赢能拿哪一套的牌。两扇里总有一扇是你正在凑的那一套，另一扇是别的
    const mine = this.mine, other = this.pickN(SETS.filter((s) => s !== mine), 2), sets = this.pickN(mine ? [mine, other[0]] : other, 2);
    const ds = FLOORS[f].doors; if (ds.length > 1 && mine && ds[1].prize !== '牌') sets.splice(0, 1, mine); return ds.map((d, i) => d.prize === '牌' ? { ...d, set: sets[i] } : d);
  }
  addDoors(two, one) { const ds = this.nextDoors(); ds.forEach((d, i) => this.spots.push({ k: '门', d, x: ds.length > 1 ? two[i] : one })); }
  choose(i) {
    const s = this.spots[i]; if (!s) return; const drop = (k) => { this.spots = this.spots.filter((q) => q.k !== k); };
    if (s.k === '门') { if (this.spots.some((q) => q.k === '牌')) { this.heal(TUNE.skipHeal); this.snd('skip'); } this.snd('door', s.x); this.floor++; if (this.mid && this.floor <= 5) this.mid = this.mid.filter((d) => d !== s.d); if (s.d.rest) { this.enter('茶室', '茶室'); this.spots = [{ k: '茶', x: 190 }, { k: '火', x: 410 }]; return; } return this.fight(s.d); }
    if (s.k === '牌') { this.deck.push(s.id); drop('牌'); this.snd('pick', s.x); this.fxs('take', s.x, 150, 1, 40, { card: s.id, life: .5 }); }
    if (s.k === '遗物') { this.relics.push(s.id); drop('遗物'); this.snd('relic', s.x); this.fxs('take', s.x, 230, 1, 40, { relic: s.id, life: .5 }); }
    if (s.k === '茶') { this.snd('rest_tea', s.x); this.heal(Math.round(this.p.max * TUNE.restHeal)); this.p.sit = 1.8; this.p.x = 160; this.p.dir = 1; this.spots = []; this.addDoors([500, 570], 570); }
    if (s.k === '火') { this.mode = '烧牌'; const n = this.deck.length; this.spots = this.deck.map((id, j) => ({ k: '烧', id, j, x: 60 + (n > 1 ? j * Math.min(58, 480 / (n - 1)) : 0) })); }
    if (s.k === '烧') { this.deck.splice(s.j, 1); this.snd('burn_card', s.x); this.fxs('burn', s.x, 150, 1, 40, { card: s.id, life: .7, x1: 410, y1: 246 }); this.mode = '茶室'; this.spots = []; this.addDoors([500, 570], 570); }
  }

  // ───────── 牌堆 ─────────
  reshuffle(first) {
    this.pile = this.pickN(this.deck, this.deck.length); const at = (c) => c === '回味' ? 0 : c === '压轴' ? 2 : 1; this.pile = this.pile.map((c, i) => [c, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((q) => q[0]); this.p.guard = 0; this.first = 1; this.shufT = 0; this.drawT = first ? .3 : 0; if (first) return; this.stat.shuffle++; this.snd('deck_ready');
    if (this.has('空茶杯')) { this.fxs('ring', this.p.x, this.p.y - 30, 1, 100, { c: '空' }); this.src = 'dOther'; this.around(this.p, 98, 16, { big: 1 }); }
  }
  get cur() { return this.steal ? this.steal.id : this.shufT > 0 ? null : this.pile[0] || null; }
  get next() { return this.steal ? (this.shufT > 0 ? null : this.pile[0] || null) : this.shufT > 0 ? null : this.pile[1] || null; }

  // ───────── 地面 ───────── 从 y0 往下走到 y1，踩到什么：返回高度和台子，没踩到返回 null
  floorAt(x, y0, y1, w = 0) {
    for (const q of this.plats) if (y0 <= q.y + .01 && y1 >= q.y && x + w > q.x0 && x - w < q.x1) return { y: q.y, q };
    if (y0 <= GY + .01 && y1 >= GY) { if (!this.boards.length) return { y: GY }; const b = this.boardAt(x); if (b && b.st !== '翻') return { y: GY, b }; } return null;
  }
  boardAt(x) { return this.boards.find((b) => x >= b.x0 && x < b.x1) || null; }
  groundUnder(x, y) { let g = GY; for (const q of this.plats) if (x > q.x0 && x < q.x1 && q.y >= y - 2 && q.y < g) g = q.y; return g; }

  // ───────── 她打人 ─────────
  front(p, w, up = 78, back = 12, down = 10) { return { x0: p.dir > 0 ? p.x - back : p.x - w, x1: p.dir > 0 ? p.x + w : p.x + back, y0: p.y - up, y1: p.y + down }; }
  foesIn(b) { return this.foes.filter((f) => f.st !== '来' && f.st !== '掉' && f.hp > 0 && f.x + f.w / 2 > b.x0 && f.x - f.w / 2 < b.x1 && f.y > b.y0 && f.y - f.h < b.y1); }
  swing(p, w, d, o = {}) { return this.hitAll(this.foesIn(this.front(p, w, o.up, o.back)), d, o); }
  around(p, r, d, o = {}) { return this.hitAll(this.foesIn({ x0: p.x - r, x1: p.x + r, y0: p.y - 90, y1: p.y + 14 }), d, o); }
  hitAll(q, d, o) { for (const f of q) this.hurtFoe(f, d, o); if (q.length > 1) this.stat.multi++; return q.length; }
  gather(p, gap) { this.foes.forEach((f, i) => { if (!f.big && f.st !== '来' && f.st !== '掉') f.pull = { x: clamp(p.x + p.dir * (gap + (i % 3) * 9), this.L + f.w / 2, this.Rr - f.w / 2), y: p.gy, t: .2 }; }); }
  shoot(p, o) { this.shots.push(Object.assign({ x: p.x + p.dir * 16, y: p.y, dir: p.dir, vy: 0, mine: 1, hit: new Set(), src: this.src, by: this.by }, o)); }
  fxs(k, x, y, dir, w, o) { this.fx.push(Object.assign({ k, x, y, dir, w, t: 0, life: .26, id: ++this.id }, o)); }
  ghost(who, move, x, y, dir, i = 0) { this.fx.push({ k: 'ghost', who, move, x, y, dir, i, w: 0, t: 0, life: .42, id: ++this.id }); } // 她借来的影子，只给画面看
  near() { let b = null, q = 1e9; for (const f of this.foes) { const e = Math.abs(f.x - this.p.x) + Math.abs(f.y - this.p.y) * .6; if (f.st !== '来' && f.st !== '掉' && e < q) { q = e; b = f; } } return b; }
  hurtFoe(f, d, o = {}) {
    if (f.st === '来' || f.st === '掉' || f.st === '换' || f.hp <= 0) return; const p = this.p, open = f.st === '晕' || f.st === '破绽', away = sg(f.x - p.x); let blk = 0;
    if (f.shield && !open && !o.pierce && !o.dot && -away === f.dir) { d *= TUNE.shield; blk = 1; } if (open && !o.dot) d *= TUNE.star; d = Math.max(1, Math.round(d));
    f.hp -= d; f.fl = o.dot ? .4 : 1; this.stat[o.dot ? 'dBurn' : this.src] += d; const by = o.by || (o.dot ? '燃烧' : this.src === 'dJ' ? '普攻' : this.src === 'dOther' ? '场地' : this.by), gp = CARDS[by] ? CARDS[by].set : by === '燃烧' ? '火' : by, B = this.stat.by[this.floor] = this.stat.by[this.floor] || {}; this.stat.dmg[by] = (this.stat.dmg[by] || 0) + d; this.stat.hitn[by] = (this.stat.hitn[by] || 0) + 1; B[gp] = (B[gp] || 0) + d; this.nums.push({ x: f.x + (this.frame * 7 + f.id * 5) % 19 - 9, y: f.y - f.h - 10, n: d, t: 0, c: o.dot ? '火' : blk ? '挡' : open ? '重' : '', b: d >= 20, f: f.id });
    if (o.dot) this.snd('burn', f.x); else {
      this.snd(blk ? 'block' : o.big ? 'hit_big' : 'hit', f.x); this.combo++; this.comboT = TUNE.comboT; this.stat.hits++; this.stat.maxCombo = Math.max(this.stat.maxCombo, this.combo); if (this.has('玻璃珠') && this.combo % 8 === 0) this.drawT = 0;
      if (o.tie) f.tie = Math.max(f.tie || 0, o.tie); if (o.burn && !blk) f.burn = Math.min(TUNE.burnMax, f.burn + o.burn); this.stop = Math.max(this.stop, o.big ? TUNE.stopBig : TUNE.stopHit); this.shake = Math.max(this.shake, o.big ? 5 : 2);
      this.fxs(blk ? 'block' : 'hit', f.x - away * f.w * .3, clamp(p.y - 28, f.y - f.h + 6, f.y - 8), away, o.big ? 30 : 18, { life: .16, big: o.big });
      if (!f.big && !(f.tie > 0 && !o.away)) { f.vx += (o.away ? away : p.dodge ? p.dir : away) * (o.kb || (blk ? 0 : 34)); if (o.kb > 300) f.vy = Math.min(f.vy, -90); }
      if (o.stun && !f.big && f.hp > 0) this.stun(f, o.stun, o.wall); else if (d >= TUNE.heavy && !f.big && !blk && f.hp > 0 && f.st !== '晕') this.stun(f, TUNE.heavyT); // 够重就打断
      if (p.fast > 0 && this.src === 'dJ' && !o.by && f.hp > 0) { this.fxs('nick', f.x, f.y - f.h * .55, p.dir, 26, { life: .14 }); this.hurtFoe(f, 5 * p.fastM, { by: '快手', pierce: 1 }); if (f.hp <= 0) return; } // 快手：每打中一下补一刀
    }
    if (f.hp <= 0) this.kill(f, o); else if (f.d.boss && f.ph === 1 && f.hp <= f.max * .5) { f.ph = 2; f.st = '换'; f.t = 1.6; f.burn = 0; f.mv = null; f.deck = f.d.deck2; f.pile = []; this.shots = this.shots.filter((s) => s.mine); this.marks = []; this.shake = 12; this.fxs('ring', f.x, f.y - 80, 1, 260, { life: .5 }); this.snd('phase2', f.x); }
  }
  stun(f, t, wall = 0) { f.st = '晕'; f.t = t; f.mv = null; f.wall = wall; f.leap = 0; f.run = 0; }
  kill(f, o = {}) {
    if (f.st === '倒') return; this.snd('die', f.x, { who: f.d.art }); f.hp = 0; f.st = '倒'; if (f.big) for (const q of this.foes) if (q !== f && q.hp > 0) { q.hp = 0; this.fxs('dead', q.x, q.y, 1, q.w, { who: q.k, h: q.h, life: .5 }); }
    this.fxs('dead', f.x, f.y, f.dir, f.w, { who: f.k, h: f.h, life: f.big ? 2.4 : .5, f }); if (!o.dot) { this.stop = Math.max(this.stop, f.big ? 16 : 7); this.shake = Math.max(this.shake, f.big ? 14 : 5); }
  }
  heal(n) { const p = this.p; this.stat.heal += n; this.snd('heal'); p.hp = Math.min(p.max, p.hp + n); this.nums.push({ x: p.x, y: p.y - 78, n: '+' + n, t: 0, c: '回', b: 1 }); }

  // ───────── 敌人打她 ───────── a = { d 伤害, id 招式名, f 谁打的, x 从哪边来, drag 往回拉 }；b = 打到哪里。返回 0 没碰到 1 打中 2 躲掉
  strike(a, b) {
    if (a.done) return a.done; const p = this.p, h = p.dodge ? BODY.low : BODY.h, on = (x) => x + BODY.w > b.x0 && x - BODY.w < b.x1 && p.y > b.y0 && p.y - h < b.y1, hit = on(p.x), early = p.dodge && p.df <= TUNE.stealWin;
    if (!hit && !(early && on(p.x0))) return 0; // 闪避开始时站的地方也算：闪得准，就不会因为滑开了偷不到
    if (p.dodge && p.df <= TUNE.dodgeInv) { if (early && a.id) this.take(a); this.stat.dodge++; return a.done = 2; }
    if (!hit || p.inv > 0 || this.endT || p.fell) return 0;
    if (p.guard > 0) { // 伞影撑着：疼四成，不会被打断，还把贴身的弹开
      const d = Math.max(1, Math.round(a.d * TUNE.guardCut)); p.inv = .5; p.hp = Math.max(1, p.hp - d); this.stat.block++; this.stat.hurt += d; this.stat.from.伞影漏 = (this.stat.from.伞影漏 || 0) + d; this.nums.push({ x: p.x, y: p.y - 74, n: d, t: 0, c: '挡' });
      this.src = 'dK'; this.by = '撑伞'; this.snd('counter', p.x); this.fxs('counter', p.x, p.y - 34, p.dir, 90); this.stop = 4; this.around(p, 90, 8 * p.guardM, { kb: 200, big: 1, pierce: 1, away: 1 }); return a.done = 2;
    }
    this.hurtHero(a.d, a.x === undefined ? (b.x0 + b.x1) / 2 : a.x, a.drag, a.id); return a.done = 1;
  }
  hurtHero(d, from, drag, by) {
    const p = this.p, s = sg(p.x - from); this.snd('hurt', p.x); this.stat.from[by] = (this.stat.from[by] || 0) + d; p.hp -= d; p.hurt = TUNE.hurtF; p.inv = TUNE.hurtInv; p.act = null; p.dodge = 0; p.vx = drag ? -s * 420 : s * 230; p.vy = -110; p.air = 1; this.combo = 0; this.stop = 7; this.shake = 9; this.stat.hurt += d;
    this.nums.push({ x: p.x, y: p.y - 74, n: d, t: 0, c: '伤', b: 1 }); this.fxs('hurt', p.x, p.y - 34, s, 40); if (p.hp <= 0) { p.hp = 0; this.finish('倒下'); this.snd('lose'); }
  }
  // 偷招：那一招变成一张一次性的牌，插到「下一张」。最多留一张，新的顶掉旧的
  take(a) {
    if (!this.o.steal || !CARDS[a.id]) return; const f = a.f; this.steal = { id: a.id, n: this.has('旧怀表') ? 2 : 1, from: f ? f.k : '' }; this.stealT = 1; this.stat.steal++; this.snd('steal', this.p.x, { k: Math.min(3, this.stolen++) }); this.stop = Math.max(this.stop, TUNE.stealStop); this.slow = TUNE.stealSlow;
    const on = f && f.hp > 0; this.fxs('steal', on ? f.x : this.p.x, on ? f.y - f.h * .6 : this.p.y - 40, 1, 60, { life: .55, card: a.id }); if (f) f.dim = 1.2; // 特别关在这里把这张牌从 f.deck 里拿走
    if (this.has('小闹钟')) for (const q of this.foes) if (!q.big && q.st !== '来' && q.st !== '掉') this.stun(q, 1);
  }
  finish(m) { this.stat.floorT.push(+this.fT.toFixed(1)); this.stat.floorHurt.push(this.stat.hurt - this.h0); this.mode = m; this.sceneT = 0; this.spots = []; this.steal = null; }

  // ───────── 一步 ─────────
  step(dt, inp = {}) {
    this.ev = []; this.frame++; const p = this.p; for (const k of ['atk', 'dodge', 'card', 'up']) { if (inp[k] && !this.prev[k]) p.buf[k] = TUNE.buffer + 1; this.prev[k] = !!inp[k]; }
    if (this.mode === '倒下' || this.mode === '登顶') { this.sceneT += dt; this.t += dt; this.age(dt); for (const f of this.foes) if (f.d.boss) stepFace(f, this, dt); return; }
    if (this.stop > 0) { this.stop--; this.shake *= .9; return; } for (const k in p.buf) if (p.buf[k] > 0) p.buf[k]--;
    this.t += dt; this.sceneT += dt; this.age(dt);
    if (this.mode !== '打') return this.walkabout(dt, inp);
    this.fT += dt; this.stat.fight += dt; this.hero(dt, inp); if (this.mode !== '打') return;
    const edt = this.slow > 0 ? (this.slow--, dt * .35) : dt; this.foeStep(edt); if (this.mode !== '打') return; this.shotStep(dt, edt); if (this.mode !== '打') return; this.fireStep(dt); this.roomStep(dt); if (this.mode !== '打') return;
    this.foes = this.foes.filter((f) => f.hp > 0); this.waves(dt);
  }
  // 楼梯间和茶室：走到东西下面，按打
  walkabout(dt, inp) {
    const p = this.p; if (p.sit > 0) { p.sit -= dt; p.buf.atk = 0; return; } if (inp.pick >= 0) return this.choose(inp.pick);
    let n = -1, q = 34; this.spots.forEach((s, i) => { const e = Math.abs(s.x - p.x); if (e < q) { q = e; n = i; } }); this.near_ = n; if (n >= 0 && p.buf.atk && this.sceneT > .25) { p.buf.atk = 0; return this.choose(n); } p.buf.card = 0; this.hero(dt, inp);
  }
  waves(dt) {
    const d = this.door; this.spawnT -= dt; const cap = d.most || {}, i = this.queue.findIndex((q) => !cap[q.k] || this.foes.filter((f) => f.k === q.k).length < cap[q.k]); if (i >= 0 && this.spawnT <= 0) { this.spawn(this.queue.splice(i, 1)[0]); this.spawnT = .55; }
    this.waveT += dt; const n = this.foes.length, due = d.every && this.waveT > d.every && n < (d.crowd || TUNE.crowd); // 清得差不多了，或者到点了，下一波就来
    if (!this.queue.length && this.wave < d.waves.length && this.spawnT <= 0 && (n <= (this.wave ? d.left || 0 : 0) || due)) { this.queue = [...d.waves[this.wave++]]; this.spawnT = .1; this.waveT = 0; }
    const el = this.adds.length && this.foes.find((f) => f.big); if (el && el.hp < el.max * this.adds[0][0]) this.queue.push(...this.adds.shift()[1]);
    if (!this.queue.length && this.wave >= d.waves.length && !this.foes.length) { const big = d.boss || d.elite; this.endT += dt; if (this.endT < (big ? 2.6 : 1)) return; this.finish('楼梯'); if (this.floor >= TUNE.floors) { this.mode = '登顶'; return; } this.heal(TUNE.winHeal); this.stairs(d); this.snd('floor_clear'); }
  }
  spawn(o) {
    const d = FOES[o.k], p = this.p, at = o.at; let x, y = GY, from = 'side'; const pl = { A: 0, B: 1, C: 2 }[at];
    if (pl !== undefined) { const q = this.plats[pl]; x = (q.x0 + q.x1) / 2 + (pl === 2 ? 0 : pl ? 24 : -24); y = q.y; from = 'drop'; } else if (at === 'L') x = this.L + d.w / 2 + 14; else if (at === 'R') x = this.Rr - d.w / 2 - 14;
    else if (at === 'T') { from = 'drop'; let i = 0; do { x = this.L + 40 + this.r() * (this.Rr - this.L - 80); } while ((Math.abs(x - p.x) < 90 || (this.boards.length && this.boardAt(x).st !== '好')) && i++ < 20); } else { x = at; from = 'stand'; }
    const t = d.boss ? 2.2 : d.big ? 1.6 : .6; this.foes.push({ id: ++this.id, k: o.k, d, x, y, vx: 0, vy: 0, dir: sg(p.x - x), hp: Math.round(d.hp * this.pace.hp), max: Math.round(d.hp * this.pace.hp), w: d.w, h: d.h, big: d.big, shield: d.shield, st: '来', from, t, t0: t, cd: .4 + this.r() * .7, burn: 0, burnT: 0, fl: 0, ph: 1, deck: d.deck, pile: [], wait: 0, plat: pl === undefined ? null : this.plats[pl], air: 0, leap: 0, dim: 0 }); this.snd('foe_in', x);
  }
  age(dt) { for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < f.life); for (const n of this.nums) n.t += dt; this.nums = this.nums.filter((n) => n.t < .7); this.shake *= .86; this.stealT = Math.max(0, this.stealT - dt); }

  // ───────── 她 ─────────
  hero(dt, inp) {
    const p = this.p, B = p.buf, x = inp.x || 0; for (const k of ['inv', 'fast', 'jkT']) p[k] = Math.max(0, p[k] - dt); if (!p.jkT) p.jk = 0; if (p.dodgeCd) p.dodgeCd--; if (p.coyote) p.coyote--; if (this.drawT > 0 && (this.drawT -= dt) <= 0) { this.drawT = 0; if (this.mode === '打' && !this.steal && this.pile.length) this.snd('card_ready'); }
    if (p.fell) { p.fell -= dt; if (p.fell <= 0) this.climb(p); return; }
    if (this.shufT > 0) { const q = Math.ceil(this.shufT / TUNE.shuffle); this.shufT -= dt; if (this.shufT <= 0) this.reshuffle(); else if (Math.ceil(this.shufT / TUNE.shuffle) !== q) this.snd('riffle'); } if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;
    if (p.hurt) { p.hurt--; p.vx *= .9; }
    else if (p.dodge) {
      p.df++; p.vx = p.dir * TUNE.dodgeV * (p.df < 13 ? 1 : .55); p.vy = 0; if (this.has('长围巾')) for (const f of this.foes) if (!p.dh.has(f) && Math.abs(f.x - p.x) < f.w / 2 + 10 && Math.abs(f.y - p.y) < 40) { p.dh.add(f); this.src = 'dOther'; this.hurtFoe(f, 9, { pierce: 1 }); }
      if (p.df >= TUNE.dodgeF) { p.dodge = 0; p.dodgeCd = TUNE.dodgeCd; }
    } else {
      const a = p.act, free = !a || a.f >= a.can;
      if (B.dodge && !p.dodgeCd && !(p.air && p.airDodge)) { B.dodge = 0; p.act = null; p.dodge = 1; p.df = 0; p.x0 = p.x; p.dh = new Set(); if (p.air) p.airDodge = 1; if (x) p.dir = x; p.vx = p.dir * TUNE.dodgeV; p.vy = 0; this.snd('dodge', p.x); this.fxs('dust', p.x, p.y, -p.dir, 26); }
      else if (free && B.up && (!p.air || p.coyote)) { B.up = 0; p.act = null; p.vy = -TUNE.jump; p.air = 1; p.coyote = 0; p.cut = 0; this.snd('jump', p.x); this.fxs('dust', p.x, p.y, 0, 20); }
      else if (free && B.card && this.mode === '打' && this.cur && (this.steal || this.drawT <= 0)) this.play(x);
      else if (free && B.atk) { B.atk = 0; this.aim(x, 70); const k = p.jk; p.act = { j: 1, k, f: 0, ev: [TUNE.jUp[k] + 1], can: TUNE.jCan[k], end: TUNE.jEnd[k], sp: p.fast > 0 ? 2 : 1, pose: ['atk1', 'atk2', 'pop'][k] }; p.jk = (k + 1) % 3; p.jkT = .5; this.stat.j++; this.snd(k === 2 ? 'atk_pop' : 'atk', p.x, { rate: p.fast > 0 ? 1.35 : 1 }); }
      const c = p.act; if (c) {
        const f0 = c.f; c.f += c.sp || 1; c.ev.forEach((v, i) => { if (f0 < v && c.f >= v) this.fire(c, i); });
        if (p.act === c) {
          const close = this.foes.some((f) => f.hp > 0 && Math.abs(f.y - p.y) < 50 && (f.x - p.x) * p.dir > 0 && (f.x - p.x) * p.dir < f.w / 2 + 16); if (c.dash && c.f >= c.dash[0] && c.f <= c.dash[1]) p.vx = p.dir * c.dash[2]; else if (c.j && c.f < c.ev[0] + 3 && !close) p.vx = p.dir * TUNE.jStep; else p.vx *= .72;
          if (p.air) p.vy = Math.min(p.vy, 60); if (c.f >= c.end || (c.f >= c.can && x)) p.act = null;
        }
      } else { if (x) p.dir = x; p.vx += (x * TUNE.speed - p.vx) * Math.min(1, dt * (p.air ? TUNE.accelAir : TUNE.accel)); }
    }
    this.moveHero(dt, inp);
  }
  moveHero(dt, inp) {
    const p = this.p, x0 = p.x; p.glide = p.air && p.vy > 0 && inp.up && !p.hurt && !p.act && !p.dodge; if (p.air && p.vy < 0 && !inp.up && !p.cut && !p.hurt) { p.vy *= TUNE.jumpCut; p.cut = 1; } // 早松手就跳得矮
    p.x = clamp(p.x + p.vx * dt, this.L + 12, this.Rr - 12); if (p.dodge) { if (!p.air && !this.floorAt(p.x, p.y, p.y, 5)) { p.air = 1; p.coyote = TUNE.coyote; } return; }
    if (p.air) {
      const y0 = p.y; p.vy += TUNE.gravity * dt; if (p.glide) p.vy = Math.min(p.vy, TUNE.glide); p.y += p.vy * dt; if (p.y - 70 < this.ceil) { p.y = this.ceil + 70; p.vy = Math.max(0, p.vy); }
      if (p.vy >= 0) { const g = this.floorAt(p.x, y0, p.y, 5) || (p.y > GY && p.y < GY + TUNE.lip && this.floorAt(p.x, GY, GY, 5)); if (g && !(p.drop && g.q === p.drop)) this.land(p, g); } if (p.y > GY + 90) { p.fell = .8; p.act = null; this.stat.falls++; }
    } else { const g = this.floorAt(p.x, p.y, p.y, 5); if (!g) { p.air = 1; p.vy = 0; p.coyote = TUNE.coyote; } else if (inp.down && g.q) { p.drop = g.q; p.air = 1; p.vy = 40; } p.walk += Math.abs(p.x - x0); if (p.walk > 29 && !p.act) { p.walk = 0; this.snd(this.boards.length || p.y < GY ? 'step_wood' : 'step_tile', p.x); } }
  }
  land(p, g) { if (p.vy > 50) this.snd('land', p.x, { v: p.vy > 260 ? 1 : .5 }); if (p.vy > 260) this.fxs('dust', p.x, g.y, 0, 24); p.y = g.y; p.gy = g.y; p.landT = this.t; p.vy = 0; p.air = 0; p.airDodge = 0; p.drop = null; }
  // 从齿轮台掉下去：挨一下，从最近的好板子上回来
  climb(p) { p.fell = 0; const b = this.boards.filter((q) => q.st === '好').sort((a, c) => Math.abs(a.x0 + 37 - p.x) - Math.abs(c.x0 + 37 - p.x))[0]; p.x = b ? (b.x0 + b.x1) / 2 : 320; p.y = GY - 60; p.vy = 0; p.air = 1; this.hurtHero(TUNE.fallHero, p.x + p.dir, 0, '掉下去'); p.vx = 0; p.inv = 1.1; }
  aim(x, r) { const p = this.p; if (x) { p.dir = x; return; } const q = (d) => this.foes.some((f) => f.st !== '来' && (f.x - p.x) * d > -8 && Math.abs(f.x - p.x) < r + f.w / 2 && Math.abs(f.y - p.y) < 90); if (!q(p.dir) && q(-p.dir)) p.dir = -p.dir; }
  play(x) {
    const p = this.p, st = this.steal; p.buf.card = 0; let id = this.cur, mul = 1, echo = null; p.last = 0; p.left = this.shufT > 0 ? 0 : this.pile.length;
    if (st) { this.stat.stealUse++; if (--st.n <= 0) this.steal = null; }
    else {
      this.pile.shift(); if (this.first && this.has('重墨水')) mul = 2; this.first = 0; p.left = this.pile.length; p.last = p.left ? 0 : 1;
      if (p.last) this.shufT = this.shufT0 = this.has('橡皮筋') && this.deck.length <= 5 ? .05 : TUNE.shuffle * this.deck.length; else this.drawT = TUNE.draw;
    }
    this.stat.k++; this.stat.play[id] = (this.stat.play[id] || 0) + 1; if (id === '回味') echo = p.endCard || '重挥'; p.lastCard = echo || id; if (!st && p.last) p.endCard = p.lastCard; if (echo === '见底') p.left = p.lastLeft || 0; if (id === '见底') p.lastLeft = p.left; this.snd('card', p.x);
    const c = CARDS[echo || id], h = c.hero; this.aim(x, Math.min(h.r, 150)); p.act = { card: c.id, show: id, f: 0, ev: h.ev, can: h.can, end: h.end, dash: h.dash, pose: h.pose, mul, st: c.set === '偷' }; if (h.inv) p.inv = Math.max(p.inv, h.inv / 60); if (h.pre) h.pre(this, p); if (p.act.st) this.snd('ghost', p.x); if (id === '回味') this.snd('echo', p.x); if (h.snd && !h.each && c.set !== '偷') this.snd(h.snd, p.x);
  }
  fire(c, i) {
    const p = this.p; if (!c.j) { this.src = c.st ? 'dS' : 'dK'; this.by = c.show; const h = CARDS[c.card].hero; if (h.each) this.snd(h.snd, p.x, { rate: 1 + i * .05 }); else if (c.st && (!i || c.card !== '落钟')) this.snd(h.snd, p.x, { k: i }); h.run(this, p, c.mul, i); return; }
    this.src = 'dJ'; const k = c.k; this.fxs(['swing1', 'swing2', 'pop'][k], p.x, p.y, p.dir, TUNE.jReach[k], { life: .16 }); this.swing(p, TUNE.jReach[k], TUNE.jDmg[k], { big: k === 2, kb: k === 2 ? 110 : 0, up: k === 1 ? 96 : 78, burn: k === 2 && this.has('火柴盒') ? 5 : 0 });
  }

  // ───────── 敌人 ─────────
  // 从自己的牌堆里抽一张现在用得上的招
  drawMove(f) {
    if (!f.pile.length) f.pile = this.pickN(f.deck, f.deck.length); const dx = Math.abs(this.p.x - f.x), dy = f.y - this.p.gy;
    const i = f.pile.findIndex((id) => { const m = CARDS[id].foe; if (dx > m.range || dx < (m.near || 0)) return false; if (m.kind === 'leap') return dy < 90 && dy > -140; if (m.kind === 'lob' || m.kind === 'bells') return true; return Math.abs(dy) < 30; }); return i < 0 ? null : f.pile.splice(i, 1)[0];
  }
  // 抛过去要的速度：从 (x0, y0) 到 (x1, y1)，最高点比两头高 up
  toss(x0, y0, x1, y1, up, g = TUNE.gravity) { const top = Math.min(y0, y1) - up, vy = -Math.sqrt(2 * g * (y0 - top)), T = -vy / g + Math.sqrt(2 * (y1 - top) / g); return { vx: (x1 - x0) / T, vy, T }; }
  foeStep(dt) {
    const p = this.p; this.sinceWarn += dt; let busy = 0; for (const f of this.foes) if (f.st === '亮' || f.st === '打') busy++;
    for (const f of [...this.foes]) {
      if (f.d.boss) stepFace(f, this, dt); if (f.hp <= 0) continue; f.fl = Math.max(0, f.fl - dt * 7); f.dim = Math.max(0, f.dim - dt); f.tie = Math.max(0, (f.tie || 0) - dt); f.cd -= f.tie > 0 ? dt * TUNE.tieSlow : dt; f.t -= dt;
      if (f.burn > 0 && f.st !== '来') { f.burnT += dt; if (f.burnT >= TUNE.burnT) { f.burnT = 0; this.hurtFoe(f, f.burn, { dot: 1 }); f.burn--; if (f.hp <= 0) continue; } }
      if (f.st === '来') { if (f.t <= 0) { f.st = '走'; f.t = 0; } continue; } if (f.st === '掉') { if (f.t <= 0) this.foeBack(f); continue; }
      this.moveFoe(f, dt); if (f.hp <= 0 || f.st === '掉') continue; const dx = p.x - f.x, ad = Math.abs(dx), m = f.mv;
      if (f.st === '晕' || f.st === '破绽' || f.st === '歇' || f.st === '换') { if (f.t <= 0) { if (f.st === '换') f.cd = .1; f.st = '走'; f.wall = 0; } continue; }
      if (f.st === '走') {
        if (f.air) continue; if (sg(dx) === f.dir) f.turnT = .26; else if ((f.turnT = (f.turnT || .26) - dt) <= 0) { f.dir = sg(dx); f.turnT = .26; }
        this.walkFoe(f, dt, dx, ad); if (f.air) continue;
        if (f.cd <= 0 && busy < this.pace.atk && this.sinceWarn > this.pace.gap && sg(dx) === f.dir && !p.fell) { const id = this.drawMove(f); if (id) { const q = CARDS[id].foe; f.mv = q; f.mvId = id; f.i = 0; f.st = '亮'; f.t0 = f.t = q.warn * (f.ph === 2 ? .88 : 1) * this.pace.warn / (f.tie > 0 ? TUNE.tieSlow : 1); f.got = 0; f.a = null; f.no = ++this.id; this.snd('tell', f.x, { f, id, t: f.t }); busy++; this.sinceWarn = 0; } }
      } else if (f.st === '亮') { if (m.kind !== 'bells' && f.t > .2) f.dir = sg(dx); if (f.t <= 0) { f.st = '打'; f.t = m.act; f.a = { d: Math.round(m.d * this.pace.d), id: f.mvId, f, x: f.x, drag: m.drag, n: ++this.id, no: f.no + '.' + f.i }; this.begin(f, m); } }
      else if (f.st === '打') { this.acting(f, m, dt); if (this.mode !== '打') return; }
    }
  }
  walkFoe(f, dt, dx, ad) {
    if (f.tie > 0) return; // 被缠住，走不开，但还能出招
    const D = f.d, p = this.p, same = Math.abs(f.y - p.gy) < 20; let want = 0;
    if (D.keep) {
      want = ad < D.keep - 80 ? -1 : ad > D.keep + 90 ? 1 : 0;
      if (same && ad < 80 && this.plats.length && !f.hopped && (f.wait += dt) > 1.2) { f.wait = 0; f.hopped = 1; // 只躲一次，之后就站住跟她打
        const q = this.plats.filter((k) => k !== f.plat).sort((a, b) => Math.abs((b.x0 + b.x1) / 2 - p.x) - Math.abs((a.x0 + a.x1) / 2 - p.x))[0]; return this.hopTo(f, (q.x0 + q.x1) / 2, q); }
    } else if (!same && !p.air) { f.wait += dt; if (f.wait > TUNE.hop) { f.wait = 0; const q = this.plats.find((k) => k.y === p.gy && p.x > k.x0 - 8 && p.x < k.x1 + 8) || null; return this.hopTo(f, clamp(p.x - sg(dx) * 46, (q ? q.x0 : this.L) + 18, (q ? q.x1 : this.Rr) - 18), q); } want = ad > 40 ? 1 : 0; }
    else { f.wait = 0; want = ad > (f.shield ? 84 : 52) + f.w / 2 ? 1 : 0; }
    let v = want * sg(dx) * D.v; for (const q of this.foes) if (q !== f && q.hp > 0 && Math.abs(q.x - f.x) < 30 && Math.abs(q.y - f.y) < 20) v += (f.x > q.x || (f.x === q.x && f.id > q.id) ? 1 : -1) * 34;
    const nx = f.x + v * dt, a = (f.plat ? f.plat.x0 : this.L) + f.w / 2, b = (f.plat ? f.plat.x1 : this.Rr) - f.w / 2; f.x = clamp(nx, Math.min(a, f.x), Math.max(b, f.x)); f.mvg = v;
  }
  hopTo(f, x, q) { const s = this.toss(f.x, f.y, x, q ? q.y : GY, 26); f.vx = s.vx; f.vy = s.vy; f.air = 1; f.hop = 1; f.y -= .5; f.dir = sg(x - f.x); }
  moveFoe(f, dt) {
    if (f.pull) { const k = Math.min(1, dt * 18); f.x += (f.pull.x - f.x) * k; f.y += (f.pull.y - f.y) * k; f.pull.t -= dt; f.vx = 0; f.vy = 0; f.air = 1; if (f.pull.t <= 0) { f.y = Math.min(f.y, f.pull.y - .5); f.pull = null; } return; }
    f.x += f.vx * dt; if (!f.hop && !f.leap && !f.run) f.vx *= Math.exp(-dt * (f.air ? 2.5 : 6)); const lx = this.L + f.w / 2, rx = this.Rr - f.w / 2;
    if (f.x < lx || f.x > rx) {
      f.x = clamp(f.x, lx, rx); if (f.wall && Math.abs(f.vx) > 60) { const w = f.wall; f.wall = 0; f.vx = 0; this.src = 'dK'; this.fxs('wall', f.x + (f.x > 320 ? 1 : -1) * f.w / 2, f.y - 26, f.x > 320 ? -1 : 1, 40); this.hurtFoe(f, w, { stun: 1.1, big: 1, pierce: 1 }); if (f.hp <= 0) return; } f.vx = 0; if (f.run) f.run = 0;
    }
    if (f.air || f.vy < 0) {
      const y0 = f.y; f.air = 1; f.vy += TUNE.gravity * dt; f.y += f.vy * dt; if (f.vy >= 0) { const g = this.floorAt(f.x, y0, f.y, 6); if (g) { f.y = g.y; f.vy = 0; f.air = 0; f.hop = 0; f.plat = g.q || null; if (f.leap) { f.leap = 0; f.vx = 0; } } }
      if (f.y > GY + 90) { f.st = '掉'; f.t = 1.5; f.mv = null; f.burn = 0; this.stat.foeFalls++; f.hp -= TUNE.fallFoe; this.stat.dOther += TUNE.fallFoe; if (f.hp <= 0) this.kill(f, { dot: 1 }); }
    } else if (!this.floorAt(f.x, f.y, f.y, 6)) { f.air = 1; f.vy = 0; f.plat = null; }
  }
  foeBack(f) { const ok = this.boards.filter((b) => b.st === '好' && Math.abs((b.x0 + b.x1) / 2 - this.p.x) > 70), b = ok[Math.floor(this.r() * ok.length)] || this.boards[0]; f.x = (b.x0 + b.x1) / 2; f.y = GY; f.vy = f.vx = 0; f.air = 0; f.hop = f.leap = f.run = 0; f.plat = null; f.st = '来'; f.from = 'drop'; f.t = f.t0 = .6; f.cd = .6; }
  begin(f, m) { // 亮完，出手。缠住的扑不远、撞不动
    const p = this.p, far = f.tie > 0 && !f.big ? TUNE.tieFar : 1; if (m.kind !== 'slam') this.snd(CARDS[f.mvId].hero.snd, f.x, { k: f.i }); if (m.kind === 'leap') { const s = this.toss(f.x, f.y, clamp(f.x + (p.x + f.dir * 18 - f.x) * far, this.L + f.w / 2, this.Rr - f.w / 2), far < 1 ? f.y : p.gy, 26); f.vx = s.vx; f.vy = s.vy; f.air = 1; f.leap = 1; f.y -= .5; f.t = s.T; }
    if (m.kind === 'charge') { f.run = 1; f.vx = f.dir * m.v * far; }
    if (m.kind === 'slam') { const tx = clamp(p.x, f.x - 46, f.x + 46); f.vx = (clamp(tx, this.L + f.w / 2, this.Rr - f.w / 2) - f.x) / m.act; f.vy = -TUNE.gravity * m.act / 2; f.air = 1; f.leap = 1; f.y -= .5; }
    if (m.kind === 'lob') { const T = clamp(Math.hypot(p.x - f.x, p.y - f.y) / m.v, .42, .95), g = 420, x = f.x + f.dir * 12, y = f.y - 44; this.shots.push({ k: 'bell', x, y, vx: (p.x - x) / T, vy: (p.y - 28 - y - .5 * g * T * T) / T, g, w: 8, a: f.a, eta: T }); }
    if (m.kind === 'waves') { for (const d of [-1, 1]) this.shots.push({ k: 'wave', x: f.x + d * 24, y: f.y, vx: d * m.v, vy: 0, g: 0, w: 14, h: 40, roll: 1, a: { ...f.a } }); this.shake = 6; this.fxs('ring', f.x, f.y - 6, 1, 60); }
    if (m.kind === 'bells') this.marks.push({ x: p.x, y: this.groundUnder(p.x, p.y), w: m.w, t: m.fall, t0: m.fall, a: { ...f.a, x: p.x } });
    if (m.kind === 'front') this.fxs(m.drag ? 'hook' : f.d.boss ? 'sweep' : 'claw', f.x, f.y, f.dir, m.len, { life: .2, foe: 1, i: f.i });
  }
  acting(f, m, dt) {
    const w = f.w / 2, a = f.a; a.x = f.x - f.dir * 20;
    if (m.kind === 'leap') this.strike(a, { x0: f.x - w, x1: f.x + w, y0: f.y - f.h, y1: f.y + 4 });
    if (m.kind === 'charge') { const px = f.x - f.vx * dt; this.strike(a, { x0: Math.min(px, f.x) - w, x1: Math.max(px, f.x) + w, y0: f.y - f.h, y1: f.y + 4 }); const e = f.plat; if (e && (f.x < e.x0 + 10 || f.x > e.x1 - 10)) f.run = 0; if (!f.run) f.t = Math.min(f.t, 0); }
    if (m.kind === 'front') this.strike(a, { x0: f.dir > 0 ? f.x - 8 : f.x - m.len, x1: f.dir > 0 ? f.x + m.len : f.x + 8, y0: f.y - m.up, y1: f.y + 4 });
    if (m.kind === 'slam' && !f.air) { this.snd('cask_slam', f.x); this.fxs('quake', f.x, f.y, 1, m.len); this.shake = 9; this.strike(a, { x0: f.x - m.len, x1: f.x + m.len, y0: f.y - 34, y1: f.y + 6 }); for (const b of this.boards) if (b.st === '好' && Math.abs((b.x0 + b.x1) / 2 - f.x) < 60) { b.st = '裂'; b.t = 0; } f.t = 0; }
    if (a.done === 1) f.got = 1; if (this.mode !== '打' || f.hp <= 0 || f.st !== '打') return; const over = m.kind === 'leap' || m.kind === 'slam' ? !f.air : f.t <= 0; if (!over) return;
    f.i++; f.run = 0; if (m.kind === 'charge') f.vx = 0;
    if (m.n && f.i < m.n) { f.st = '亮'; f.t = f.t0 = m.gap; this.snd('tell', f.x, { f, id: f.mvId, t: f.t }); if (m.step) { f.dir = sg(this.p.x - f.x); f.vx = f.dir * m.step * 6; } return; }
    f.st = f.got ? '歇' : '破绽'; const tired = { dial: 'dial_stuck', ball: 'unwind', cask: 'unwind' }[f.d.art]; if (!f.got && tired) this.snd(tired, f.x); f.t = f.got ? m.rest : m.tired * (f.ph === 2 ? .85 : 1); f.cd = m.cd * (.8 + this.r() * .5) * this.pace.cd; f.mv = null;
  }

  // ───────── 飞着的东西 ─────────
  shotStep(dt, edt) {
    for (const s of this.shots) {
      const t = s.mine ? dt : edt, x0 = s.x, y0 = s.y; if (s.mine) s.x += s.dir * s.v * t; else { s.x += s.vx * t; s.vy += (s.g || 0) * t; s.y += s.vy * t; if (s.eta) s.eta = Math.max(.001, s.eta - t); }
      if (s.roll) { const g = this.groundUnder(s.x, s.y); if (g > s.y) s.y = Math.min(g, s.y + 300 * t); }
      if (s.mine) { this.src = s.src; this.by = s.by; for (const f of this.foesIn({ x0: Math.min(x0, s.x) - s.w, x1: Math.max(x0, s.x) + s.w, y0: s.y - (s.h || 20), y1: s.y + 8 })) if (!s.hit.has(f)) { s.hit.add(f); this.hurtFoe(f, s.d, { burn: s.burn, kb: s.kb, big: s.d > 12, pierce: s.kb ? 1 : 0 }); } }
      else {
        s.a.x = s.x - sg(s.vx) * 16; const r = this.strike(s.a, { x0: Math.min(x0, s.x) - s.w, x1: Math.max(x0, s.x) + s.w, y0: Math.min(y0, s.y) - (s.h || s.w), y1: Math.max(y0, s.y) + (s.h ? 4 : s.w) }); if (this.mode !== '打') return; if (r) s.gone = 1;
        if (!s.roll && s.y > GY - 4) { s.gone = 1; this.fxs('puff', s.x, GY, 1, 16); } // 台子挡不住铃铛，站在底下也不安全
      }
      if (s.x < this.L - 20 || s.x > this.Rr + 20 || s.y > 380) s.gone = 1;
    }
    this.shots = this.shots.filter((s) => !s.gone);
    for (const k of this.marks) { k.t -= edt; if (k.t <= 0) { this.fxs('bellfall', k.x, k.y, 1, k.w, { life: .34 }); this.shake = 4; this.strike(k.a, { x0: k.x - k.w, x1: k.x + k.w, y0: k.y - 110, y1: k.y + 6 }); if (this.mode !== '打') return; } } this.marks = this.marks.filter((k) => k.t > 0);
  }
  // 她留下的火：踩在上面的敌人就烧起来
  fireStep(dt) {
    for (const z of this.fires) { z.t += dt; for (const f of this.foes) if (f.hp > 0 && f.st !== '来' && f.st !== '掉' && Math.abs(f.y - z.y) < 14 && f.x + f.w / 2 > z.x0 && f.x - f.w / 2 < z.x1 && (f.fireT || -9) < this.t - .6) { f.fireT = this.t; if (f.burn < z.n) { f.burn = z.n; this.snd('burn', f.x); } } }
    this.fires = this.fires.filter((z) => z.t < z.life);
  }
  // ───────── 场地自己会动的 ─────────
  lampAt(t) { const l = this.lamp, a = l.amp * Math.sin(t / l.T * 6.2832); return { a, x: l.x + Math.sin(a) * l.len, y: l.y + Math.cos(a) * l.len }; }
  roomStep(dt) {
    const l = this.lamp, p = this.p; if (l) {
      const q = this.lampAt(this.sceneT), v = q.x - (l.px === undefined ? q.x : l.px); l.px = q.x; l.a = q.a; l.v = v / dt; l.cd = Math.max(0, l.cd - dt); const b = { x0: q.x - 26, x1: q.x + 26, y0: q.y - 20, y1: q.y + 20 }, s = sg(v);
      if (!l.cd && !p.inv && !p.dodge && !this.endT && p.x + 8 > b.x0 && p.x - 8 < b.x1 && p.y - BODY.h < b.y1 && p.y > b.y0 && Math.abs(l.v) > 90) { l.cd = .8; this.snd('lamp_hit', p.x); this.hurtHero(TUNE.lampHero, p.x - s, 0, '吊灯'); this.stat.lamp++; if (this.mode !== '打') return; }
      for (const f of this.foesIn(b)) if ((f.lampT || -9) < this.t - .9 && Math.abs(l.v) > 90) { f.lampT = this.t; this.src = 'dOther'; this.combo--; this.snd('lamp_hit', f.x); this.hurtFoe(f, TUNE.lampFoe, { pierce: 1, big: 1, stun: .7 }); if (!f.big) f.vx = s * 240; this.stat.lamp++; }
    }
    for (const b of this.boards) {
      const on = !p.air && !p.fell && p.x >= b.x0 && p.x < b.x1; if (b.st === '好') { b.t = on ? b.t + dt : Math.max(0, b.t - dt * 1.4); if (b.t > TUNE.boardHold) { b.st = '裂'; b.t = 0; this.snd('board_loose', b.x0); } }
      else if (b.st === '裂') { b.t += dt; if (b.t > TUNE.boardCrack) { b.st = '翻'; b.t = 0; this.snd('board_flip', b.x0); this.fxs('plank', (b.x0 + b.x1) / 2, GY, 1, 60); this.shake = Math.max(this.shake, 3); } } else { b.t += dt; if (b.t > TUNE.boardBack) { b.st = '好'; b.t = 0; } }
    }
  }
  hash() { return [this.frame, this.floor, this.mode, Math.round(this.p.x * 100), Math.round(this.p.y * 100), this.p.hp, this.foes.map((f) => f.hp).join('.'), this.stat.hits, this.deck.join('')].join('|'); }
}
Object.assign(root.Tower, { Game, TUNE, rng });
})(globalThis);
