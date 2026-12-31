// 特别关「接舷战」的规则，只在第四条路用。game.js 每一步来问它几次，它不在时就是第一版。
// 每样东西都说得出一句因为所以：
// · 因为钩伞就是海盗的钩子，所以并排够近，就能侧过身来对打。
// · 因为他晃的时候抓不稳车把，所以这时候钩得住，能跳到他车上去抢。抢赢了，车归你，他只好骑你的车追。
// · 因为他也会跳，所以蹲在车座上就是要跳到你后座。因为惯性，急刹车他会从前面飞出去。
// · 因为车是借的，所以台面上放好车钱，自己的摩托拖在后面，茶也在后面，撞一下不洒。因为他有自己要去的地方，所以到站就得下车。
// · 因为自己的车摔坏了，所以扫码骑共享单车；因为它窄，所以能从车缝里钻。
// · 因为后座那位一直没被甩下去，所以二十秒后他就当是搭车了，到终点付车钱。
(() => {
'use strict';
const { TUNE, VEH, Veh, plan, clamp, lerp } = globalThis.MOTO, near = (v, to, d) => v < to ? Math.min(to, v + d) : Math.max(to, v - d);

const WILD = {
  // 并排对打
  sideZ: 2.4,       // 前后多近算并排
  sideX: 4.4,       // 左右多近算并排
  sideT: 0.5,       // 并排多久，镜头转到侧面
  cruise: 49,       // 对打时他大约多快
  gain: 9,          // 按着右，每秒比他多跑几米
  lose: 10,         // 按着左，每秒少跑几米
  lane: 6.2,        // 上下换道每秒几米
  lead: 1.35,       // 他喜欢待在前面或后面半个车身，两个人才不叠在一起
  away: 4.6,        // 前后差出多远就算拉开，两个车身
  peace: 5,         // 拉开以后他多久不再缠上来
  quiet: 2.5,       // 拉开以后别人多久也不来
  shove: 6.5,       // 打中一下，把他往外推多快
  // 跳上车
  leapZ: 4.4,       // 他晃的时候，多近按 K 能跳过去
  leapT: 0.42,      // 跳多久
  tugN: 3,          // 抢车把要按几下 J
  tugGap: 0.16,     // 两下之间至少隔多久
  tugT: 1.5,        // 多久之内抢不到就被甩回来
  crouch: 0.75,     // 他蹲多久才跳
  hop: 0.36,        // 他跳多久
  miss: 0.85,       // 他落下来的时候，我比原来慢出几米，他就从前面飞过去
  grabV: 43,        // 后座有个手舞足蹈的，最快只能这么快
  shake: 0.3,       // 急刹多久能把后座那位甩出去
  polite: 20,       // 一直没甩下去，多久以后他当是搭车
  // 借车
  reel: 0.45,       // 松开以后多久内再按 K 就是爬上去
  climb: 0.4,       // 爬上去要多久
  ride: [300, 400], // 开多远他就到站
  scan: 1.0,        // 共享单车扫码多久
  breaks: 2,        // 摔几次，自己的车就坏了
};
// 借来的车：top 和摩托平时比（摩托打倒人、弹射时会快得多），heavy = 谁碰谁飞
const RIDE = {
  truck:     { hw: 1.20, hl: 3.6, h: 3.2,  top: 1.02, acc: 1, steer: .62, heavy: 1 },
  sprinkler: { hw: 1.05, hl: 3.0, h: 2.7,  top: 1.04, acc: 1, steer: .7,  wet: 1 },
  trike:     { hw: 0.72, hl: 1.6, h: 2.5,  top: 1.08, acc: 1.1, steer: .9,  drops: 1 },
  sedan:     { hw: 0.95, hl: 2.0, h: 1.46, top: 1.1, acc: 1.1, steer: .8 },
  van:       { hw: 0.95, hl: 2.1, h: 1.94, top: 1.04, acc: 1, steer: .7 },
  pickup:    { hw: 0.90, hl: 2.1, h: 1.85, top: 1.06, acc: 1, steer: .75 },
};
// 抢来的车各有各的好：送冰的重，推人推得远；送报的灵；邮差的快
const STOLEN = { ice: { ...VEH.bike, shove: 1.7 }, paper: { ...VEH.bike, steer: 1.28 }, post: { ...VEH.bike, top: 1.07 }, aria: VEH.bike };

class Wild {
  constructor(G) {
    this.G = G; this.duel = null; this.cand = null; this.candT = 0; this.quiet = 3; this.hop = null; this.tug = null; this.pas = null; this.reel = null; this.drive = null; this.own = null; this.falls = 0; this.broken = 0; this.wet = []; this.parcels = []; this.boxT = 0; this.paid = 0;
    this.stat = { duel: 0, duelT: 0, away: 0, leap: 0, steal: 0, thrown: 0, onMe: 0, flew: 0, shaken: 0, polite: 0, drive: 0, driveT: 0, ram: 0, slip: 0, parcel: 0, saved: 0, bike: 0 };
  }
  get zone() { return this.G.zoneI(this.G.p.z); }
  with(f) { return !!this.duel && this.duel.f === f; }                                                     // 正在和我对打的那个
  busy() { return !!(this.tug || this.hop || this.drive || this.pas && !this.pas.polite); }

  // ── 每一步开头：看按键 ──
  pre(dt, inp) {
    const G = this.G, p = G.p, take = (k) => p.bufT > 0 && p.buf === k ? (p.bufT = 0, true) : false; this.quiet -= dt; for (const f of G.foes) f.peace = Math.max(0, (f.peace || 0) - dt);
    // 钩着普通车：松开以后很快再按一次 K，就是爬上去开
    if (p.hook && !p.hook.r) this.reel = { v: p.hook.v, t: WILD.reel }; else if (this.reel && (this.reel.t -= dt) <= 0) this.reel = null;
    if (this.reel && !p.hook && p.st === 'ride' && !this.busy() && G.phase === 'race' && p.bufT > 0 && p.buf === 'k') { const v = this.reel.v; if (G.cars.includes(v) && v.z - p.z < 12 && v.z - p.z > -4 && Math.abs(v.x - p.x) < 4.5) { p.bufT = 0; return this.climb(v); } }
    if (this.drive) { if (p.st === 'ride' && take('k')) this.getOff('off'); else if (take('j')) { if (this.drive) this.drive.honk = G.t; G.say('horn2', p.x, p.z); } p.bufT = 0; }
    if (this.pas && !this.pas.polite) p.bufT = 0;                                                         // 后座那位闹着，腾不出手
    if (p.st === 'tug' && G.t - this.tug.kick > WILD.tugGap && take('j')) { this.tug.n++; this.tug.kick = G.t; G.say('tug', p.x, p.z, { n: this.tug.n }); }
    const D = this.duel; if (D && p.st === 'ride' && p.bufT > 0 && p.buf === 'k' && D.f.st === 'open' && Math.abs(D.f.z - p.z) < WILD.leapZ && !this.pas) { p.bufT = 0; this.leap(D.f); }
    if (!D && !this.busy() && !this.pas && p.st === 'ride' && !p.hook && G.phase === 'race' && this.quiet <= 0) {
      const f = G.foes.find((q) => ['ride', 'wind', 'open'].includes(q.st) && !q.seat && !q.fin && !(q.peace > 0) && !(q.kicked > 0) && Math.abs(q.z - p.z) < WILD.sideZ && Math.abs(q.x - p.x) < WILD.sideX);
      if (!f) { this.cand = null; this.candT = 0; } else if (f !== this.cand) { this.cand = f; this.candT = 0; } else if ((this.candT += dt) > WILD.sideT && f.st === 'ride') this.start(f, inp);
    }
  }
  start(f, inp) { const G = this.G; this.duel = { f, t: 0, held: { ...inp }, lead: f.z >= G.p.z ? WILD.lead : -WILD.lead };                                // held：转过去之前就按着的键先不算，松开再按才算，免得一直踩着油门就换了道
    this.cand = null; this.candT = 0; f.cd = Math.max(f.cd, .9); f.path = undefined; this.stat.duel++; G.say('duel', f.x, f.z, { foe: f }); }
  end(why) { const D = this.duel; if (!D) return; this.duel = null; this.quiet = why === 'away' ? WILD.quiet : 1.4; if (why === 'away') { D.f.peace = WILD.peace; this.stat.away++; } D.f.cd = Math.max(D.f.cd, 1.6); if (D.f.st === 'crouch') { D.f.st = 'ride'; D.f.stT = 0; } this.G.say('duelend', D.f.x, D.f.z, { why, foe: D.f }); }

  // ── 我 ── 返回 true = 这一步的位置由这里算
  player(dt, inp) {
    const G = this.G, p = G.p, g = G.geo(p.z);
    if (p.st === 'leap') { this.roll(p, dt); if (p.stT >= WILD.leapT) this.landOn(); return true; }
    if (p.st === 'tug') {                                                                                  // 站在他车上抢车把：来得及按三下，就把他请下去
      const T = this.tug; if (T.n >= WILD.tugN) this.steal(); else if (p.stT >= WILD.tugT || T.f.st === 'down') this.throwBack(); return true;
    }
    if (p.st === 'thrown') { this.roll(p, dt); if (p.stT >= .5) { G.set('ride'); p.safe = 1.2; p.calm = 0; } return true; }
    if (p.st === 'climb') { const v = this.hop.car, u = 1 - Math.exp(-dt * 9); p.v = near(p.v, v.v, 90 * dt); p.z += v.v * dt + (v.z - v.K.hl - 1.4 - p.z) * u; p.x += (v.x + (p.x >= v.x ? 1 : -1) * .5 - p.x) * u * .6; if (p.stT >= WILD.climb) this.takeWheel(); return true; }   // 缎带一收，人和车都被拉到它后面
    if (p.st === 'hopoff') { p.z += p.v * dt; if (p.stT >= .35) { G.set('ride'); p.safe = 1.4; } return true; }
    if (p.st === 'run' && this.broken) {                                                                   // 自己的车坏了，跑到路边的共享单车那里
      p.v = 0; p.hz = Math.max(0, p.hz - TUNE.runV * dt); p.hx *= Math.exp(-dt * 2); if (p.hz <= .6) { G.set('scan'); G.say('scan', p.x, p.z); } return true;
    }
    if (p.st === 'scan') {
      p.hz = p.hx = 0; if (p.stT < WILD.scan) return true; G.board(p, new Veh(900 + ++G.nid, 'bicycle', { z: p.z, x: p.x, owner: 'bicycle' })); G.set('ride'); p.v = TUNE.restart; p.hp = TUNE.hp; p.safe = 2; p.s = p.px = p.calm = 0;
      for (const f of G.foes) f.cd = Math.max(f.cd, TUNE.mercy + f.id * .4); this.stat.bike++; G.say('bike', p.x, p.z); return true;
    }
    const D = this.duel; if (!D || p.st !== 'ride') return false;
    // 对打：画面上哪边就按哪边。左右 = 慢一点快一点，上下 = 往里往外换道
    const H = D.held, on = (k) => { if (!inp[k]) H[k] = 0; return inp[k] && !H[k] ? 1 : 0; }, ix = on('right') - on('left'), iy = on('down') - on('up'), b = clamp(D.f.v, 44, 54), K = p.veh.K, k = p.wob > 0 ? .75 : 1;
    p.v = near(p.v, D.f.st === 'hop' && ix < 0 ? 14 : clamp(b + (ix > 0 ? WILD.gain : ix < 0 ? -WILD.lose : 0) * k, 12, 66), (ix > 0 ? 64 : ix < 0 ? 42 : 24) * dt);         // 他正跳过来的时候按着左，就是急刹
    p.last.down = ix < 0; p.last.up = ix >= 0;
    p.s += (iy * k - p.s) * (1 - Math.exp(-dt / .09)); p.px *= Math.exp(-dt * 5); p.vx = p.s * WILD.lane * K.steer + p.px; p.x += p.vx * dt; p.z += p.v * dt;
    if (Math.abs(p.x) > g.rail) { p.x = Math.sign(p.x) * g.rail; if (p.safe <= 0) { p.v -= TUNE.railLoss; p.px = -Math.sign(p.x) * 4; p.safe = .4; G.shake = .4; G.say('scrape', p.x, p.z); } }
    G.attack(dt, {}); return true;
  }
  roll(p, dt) { p.v = near(p.v, 47, 12 * dt); p.z += p.v * dt; }                                            // 人不在车把上，车自己稳稳往前
  leap(f) { const G = this.G, p = G.p; this.hop = { f, x: p.x, z: p.z }; p.atk = null; G.set('leap'); this.stat.leap++; f.stT = Math.min(f.stT, .2); G.say('leap', p.x, p.z, { foe: f }); }
  landOn() {
    const G = this.G, p = G.p, f = this.hop.f, own = p.veh; this.hop = null; if (f.st === 'down') { G.set('ride'); return; }
    this.own = own; own.seats[0] = null; f.veh.seats[1] = p; p.veh = f.veh; p.seat = 1; f.st = 'ride'; f.stT = 0; f.cd = 9; this.tug = { f, n: 0, kick: -9 }; G.set('tug'); G.stop = TUNE.stopK; G.shake = .3; G.say('aboard', p.x, p.z, { foe: f });
  }
  // 抢到了：车归我，他掉下去，过一会儿骑我原来那辆追上来
  steal() {
    const G = this.G, p = G.p, f = this.tug.f, v = f.veh, own = this.own; this.tug = null; this.own = null; this.end('steal'); v.seats[0] = p; v.seats[1] = null; p.seat = 0; v.K = STOLEN[v.owner] || VEH.bike;
    own.z = v.z - 1; own.x = clamp(own.x, -6.6, 6.6); own.v = v.v; own.seats[0] = f; own.K = VEH.bike; f.veh = own; f.seat = 0; G.set('ride'); p.safe = 1.2; p.hp = TUNE.hp; p.calm = 0; p.s = p.px = 0; G.down(f, 'env', null, 'road'); p.boost = 5; this.stat.steal++; G.say('steal', p.x, p.z, { foe: f, owner: v.owner });
  }
  throwBack() {
    const G = this.G, p = G.p, f = this.tug.f, own = this.own; this.tug = null; this.own = null; f.veh.seats[1] = null; p.veh = own; p.seat = 0; own.seats[0] = p; own.seats[1] = null; f.cd = 1.5; p.v = Math.max(16, p.v - 9); G.set('thrown'); this.end('thrown'); this.stat.thrown++; G.shake = .5; G.say('thrown', p.x, p.z, { foe: f });
  }

  // ── 对手 ── 返回 true = 他这一步由这里算
  foe(f, dt) {
    const G = this.G, p = G.p, D = this.duel, r = G.rnd, g = G.geo(f.z), hot = this.hop && this.hop.f === f || this.tug && this.tug.f === f;
    if (hot && f.st !== 'down') { f.stT += dt; f.v = near(f.v, 47, 14 * dt); f.z += f.v * dt; f.vx = f.px = 0; f.s = Math.sin(G.t * 13) * .4; const c = plan(G, f, f.x, 1.6); f.x += clamp((c.x - f.x) * 3, -5, 5) * dt; return true; }
    if (f.st === 'hop') { f.stT += dt; f.veh.v = near(f.veh.v, 40, 10 * dt); f.veh.z += f.veh.v * dt; if (f.stT >= WILD.hop) this.foeLands(f); return true; }                              // 正跳向我的后座
    f.slipT = Math.max(0, (f.slipT || 0) - dt); if (!D || f.st === 'down') return false;
    if (D.f !== f) {                                                                                       // 别人在对打：让开一截，也先不动手
      f.cd = Math.max(f.cd, 1.2); const dz = f.z - p.z; if (f.st !== 'ride' || Math.abs(dz) > 15) return false; f.stT += dt; f.fl = Math.max(0, f.fl - dt); f.v = near(f.v, p.v + (dz >= 0 ? 8 : -9), 16 * dt); f.z += f.v * dt; const q = plan(G, f, f.x, 1.9); f.vx = clamp((q.x - f.x) * 4, -7, 7); f.x += f.vx * dt; f.s = f.vx / 9; f.kicked = 0; return true;
    }
    const dz = f.z + f.v * dt - p.z, dx = f.x - p.x, side = dx >= 0 ? 1 : -1, here = p.st === 'ride' && G.phase === 'race', K = f.D; let want = WILD.cruise, tx = f.x, lat = 5.6;
    f.stT += dt; f.cd -= dt; f.fl = Math.max(0, f.fl - dt); f.kicked = Math.max(0, f.kicked - dt); f.calm += dt; f.px *= Math.exp(-dt * 4); D.t += dt; this.stat.duelT += dt; if (f.calm > TUNE.foeRegen) f.hp = K.hp;
    const follow = clamp(p.v - WILD.cruise, -2.2, 2.2) + clamp((D.lead - dz) * 1.4, -2.2, 2.2);                       // 他跟不了太紧，所以想走总走得掉
    if (f.st === 'open') { want += clamp(-dz, -1.5, 1.5); tx = f.x + Math.sin(f.stT * 14) * .4; if (f.stT > TUNE.openT) { f.st = 'ride'; f.stT = 0; f.cd = lerp(...K.cd, r()) * .8; } }
    else if (f.st === 'wind') {
      if (f.stT < K.up - TUNE.foeLock) { want += follow; tx = p.x + f.side * 1.5; f.hold = f.v; } else want = f.hold;
      if (f.stT >= K.up) { const hit = here && p.safe <= 0 && Math.abs(dz) < TUNE.foeHitZ && Math.abs(dx) < TUNE.foeHitX; f.stT = 0; f.swing = G.t; f.swingSide = -side; if (hit) { f.st = 'ride'; f.cd = lerp(...K.cd, r()) * .8; G.hurt(f); } else { f.st = 'open'; if (here) { G.stat.dodge++; G.say('dodge', f.x, f.z, { foe: f }); } } }
    } else if (f.st === 'crouch') { want = clamp(p.v + clamp((D.lead - dz) * 2.2, -6, 6), 30, WILD.cruise + 3); tx = p.x + side * 1.6; if (f.stT >= WILD.crouch) { f.st = 'hop'; f.stT = 0; f.from = { z: f.z, x: f.x, v: p.v, dz: p.z }; G.say('foehop', f.x, f.z, { foe: f }); return true; } }
    else {
      want += follow; tx = p.x + side * (f.cd < .7 ? 1.75 : 2.9); if (Math.abs(tx) > g.half - .3) tx = p.x - side * 1.6;
      if (f.cd <= 0 && here && p.safe <= 0 && Math.abs(dz) < 1.6 && Math.abs(dx) < 2.3) {
        if (this.zone >= 1 && !this.pas && r() < (f.k === 'ice' ? .3 : .45)) { f.st = 'crouch'; f.stT = 0; f.side = side; G.say('crouch', f.x, f.z, { who: f.k, foe: f }); } else { f.st = 'wind'; f.stT = 0; f.side = side; f.hold = f.v; f.byTow = false; G.say('tell', f.x, f.z, { who: f.k, foe: f }); }
      }
    }
    // 前面来车他也会躲，可是抬手、晃、蹲着的时候顾不上
    if (f.st === 'ride' && f.kicked <= 0) { if ((G.tick + f.id) % 3 === 0 || f.path === undefined) f.path = plan(G, f, tx, 1.5).x; tx = f.path; }
    const slow = f.st === 'open' || f.kicked > 0 ? .3 : 1; f.vx += (clamp((tx - f.x) * 4, -lat, lat) * slow - f.vx) * (1 - Math.exp(-dt / .12)); f.x += (f.vx + f.px) * dt; f.s = clamp((f.vx + f.px) / 9, -1.4, 1.4); if (f.kicked <= 0) f.x = clamp(f.x, -g.half, g.half);
    f.v = near(f.v, want, 20 * dt); f.z += f.v * dt; if (f.kicked > 0 && Math.abs(f.x) > g.out) G.down(f, 'env');
    return true;
  }
  struck(f) { if (!this.with(f)) return; const p = this.G.p; f.kicked = .34; f.px = (Math.sign(f.x - p.x) || 1) * WILD.shove * (p.veh.K.shove || 1); }                                                // 对打时打中一下，把他往外推一条道
  // 他落到我的后座上。中间我急刹过，他就从前面飞过去
  foeLands(f) {
    const G = this.G, p = G.p, late = f.from.dz + f.from.v * WILD.hop - p.z; if (p.st !== 'ride' || late > WILD.miss) { f.veh.z = p.z + 3.4; f.veh.x = p.x; f.veh.v = Math.max(f.from.v, 40); f.st = 'ride'; this.stat.flew++; G.say('flew', p.x, p.z, { foe: f }); G.down(f, 'env', null, 'road'); return; }
    f.bike = f.veh; f.bike.seats[0] = null; f.veh = p.veh; f.seat = 1; p.veh.seats[1] = f; f.st = 'seat'; f.stT = 0; this.pas = { f, t: 0, hold: 0 }; this.end('onme'); this.stat.onMe++; G.shake = .4; G.say('onme', p.x, p.z, { foe: f });
  }
  // 后座那位下车：急刹把他甩出去，或者我自己摔了
  drop(why) {
    const G = this.G, p = G.p, P = this.pas; if (!P) return; this.pas = null; const f = P.f, b = f.bike; if (f.veh.seats[1] === f) f.veh.seats[1] = null; f.seat = 0; b.z = p.z + (why === 'brake' ? 3.6 : 1); b.x = clamp(p.x + (why === 'brake' ? 0 : 1.5), -6.6, 6.6); b.v = Math.max(p.v, 30); b.vx = b.px = b.s = 0; b.seats[0] = f; f.veh = b; f.st = 'ride'; f.cd = 3;
    if (why === 'brake') { this.stat.shaken++; G.say('flew', p.x, p.z, { foe: f }); G.down(f, 'env', null, 'road'); } else G.down(f);
  }

  // ── 借车 ──
  climb(v) { const G = this.G, p = G.p; this.reel = null; if (this.duel) this.end('climb'); p.fling = 0; p.atk = null; this.hop = { car: v, x: p.x, z: p.z }; G.set('climb'); G.say('climb', p.x, p.z, { car: v }); }
  takeWheel() {
    const G = this.G, p = G.p, v = this.hop.car, own = p.veh; this.hop = null; if (!G.cars.includes(v) || Math.abs(v.z - p.z) > 16) { G.set('ride'); return; } G.cars = G.cars.filter((q) => q !== v); v.npc = false; own.seats[0] = null; v.seats[0] = p; p.veh = v; p.seat = 0; this.own = own; v.K = RIDE[v.kind] || VEH[v.kind]; G.set('ride'); p.v = Math.max(v.v, 46); p.s = p.px = 0; p.safe = .6; p.boost = p.fling = 0;
    const [a, b] = WILD.ride; this.drive = { v, kind: v.kind, t: 0, left: a + G.rnd() * (b - a), honk: -9 }; this.boxT = .5; this.stat.drive++; G.say('drive', p.x, p.z, { kind: v.kind });
  }
  // 下车：到站、自己要走、撞坏了。自己的摩托一直拖在后面，跳回去就行
  getOff(why) {
    const G = this.G, p = G.p, d = this.drive, v = d.v, own = this.own; this.drive = null; this.own = null; v.seats[0] = null; own.z = v.z - v.K.hl - 1.6; own.x = clamp(v.x + (v.x > 3 ? -2.2 : 2.2), -6.4, 6.4); own.v = v.v; own.s = own.px = own.vx = 0; own.seats[0] = p; own.seats[1] = null; p.veh = own; p.seat = 0; G.set('hopoff'); p.safe = 1.6; this.quiet = 1.5;
    v.K = VEH[v.kind]; v.bye = why; if (why !== 'crash') { v.npc = true; v.dir = 1; v.v = 24; v.lane = 1; v.off = v.x - G.laneX(v.z, 1, 1); G.cars.push(v); } G.say('getoff', p.x, p.z, { why, kind: d.kind, car: v });
  }
  // 我撞上了车。大货车把它撞飞；别的车替我挡一下，车坏了，茶没洒
  hit(c) {
    const G = this.G, p = G.p, d = this.drive; if (!d) return false; G.cars = G.cars.filter((q) => q !== c); G.shake = .8; G.stop = TUNE.stopDown; G.say('flung', c.x, c.z, { kind: c.kind, side: Math.sign(c.x - p.x) || 1, dir: c.dir, car: c });
    if (d.v.K.heavy) { p.v = Math.max(20, p.v - 7); p.safe = .1; this.stat.ram++; } else { this.stat.saved++; this.getOff('crash'); } return true;
  }
  fell() { this.falls++; if (this.falls >= WILD.breaks) this.broken = 1; if (this.pas) this.drop('fall'); if (this.duel) this.end('fall'); this.reel = null; }

  // ── 每一步结尾 ──
  post(dt) {
    const G = this.G, p = G.p, D = this.duel;
    if (D) { const f = D.f; if (f.st === 'down') this.end('down'); else if (p.st === 'fall') this.end('fall'); else if (p.hook) this.end('hook'); else if (p.st === 'ride' && f.st !== 'hop' && Math.abs(f.z - p.z) > WILD.away) this.end('away'); }
    if (this.own && this.tug) { const o = this.own, f = this.tug.f; o.v = f.v; o.z = f.z - .3; o.x += clamp((f.x + (o.x >= f.x ? 1.7 : -1.7)) - o.x, -3 * dt, 3 * dt); }                  // 我的车空着，跟在旁边
    // 后座那位
    const P = this.pas; if (P) {
      P.t += dt; P.f.stT += dt; if (!P.polite) {
        p.v = Math.min(p.v, WILD.grabV - (P.f.k === 'ice' ? 3 : 0)); p.x += Math.sin(P.t * 4.3) * 1.5 * dt; P.hold = p.last.down && p.v > 14 && p.st === 'ride' ? P.hold + dt : 0; if (P.hold > WILD.shake) this.drop('brake');
        else if (P.t > WILD.polite) { P.polite = true; this.stat.polite++; G.say('polite', p.x, p.z, { foe: P.f }); }
      }
    }
    // 借来的车
    const d = this.drive; if (d && p.st === 'ride') {
      const v = d.v; d.t += dt; d.left -= p.v * dt; this.stat.driveT += dt; this.own.z = v.z - v.K.hl - 2.4; this.own.x += (v.x - this.own.x) * (1 - Math.exp(-dt * 5)); this.own.v = v.v;
      for (const f of G.foes) if (f.st !== 'down' && !f.seat && Math.abs(f.z - v.z) < v.K.hl + .9 && Math.abs(f.x - v.x) < v.K.hw + .45) { if (v.K.heavy) { this.stat.ram++; G.down(f, 'env'); } else if (!(f.kicked > 0)) { f.px = (Math.sign(f.x - v.x) || 1) * 10; f.kicked = .5; f.fl = .1; G.say('scrape', f.x, f.z); } }
      if (v.K.wet) { const L = this.wet[this.wet.length - 1]; if (!L || L.end) this.wet.push({ a: v.z, b: v.z, x: v.x }); else { L.b = v.z - v.K.hl; L.x = v.x; } }
      if (v.K.drops && (this.boxT -= dt) <= 0) { this.boxT = .55 + G.rnd() * .4; this.parcels.push({ id: ++G.nid, z: v.z - v.K.hl, x: v.x + (G.rnd() - .5), v: v.v * .55, t: 0, k: G.rnd() * 3 | 0 }); G.say('parcel', v.x, v.z - v.K.hl); }
      if (d.left <= 0) this.getOff('stop');
    } else for (const L of this.wet) L.end = 1;
    this.wet = this.wet.filter((L) => L.b > p.z - 160);
    for (const L of this.wet) for (const f of G.foes) if (f.st === 'ride' && !f.seat && !(f.slipT > 0) && f.z > L.a && f.z < L.b - 1 && Math.abs(f.x - L.x) < 3.4 && f.z < p.z) this.slip(f, 14);              // 洒水车后面全是湿的
    for (const q of this.parcels) { q.t += dt; q.v = near(q.v, 0, 16 * dt); q.z += q.v * dt; for (const f of G.foes) if (f.st === 'ride' && !f.seat && !(f.slipT > 0) && !q.hit && f.z < p.z && Math.abs(f.z - q.z) < 1.3 && Math.abs(f.x - q.x) < .95) { q.hit = 1; this.stat.parcel++; this.slip(f, 10); } }
    this.parcels = this.parcels.filter((q) => !q.hit && q.z > p.z - 70 && q.t < 9);
  }
  slip(f, loss) { f.slipT = 3.6; f.st = 'open'; f.stT = 0; f.v = Math.max(12, f.v - loss); this.stat.slip++; this.G.say('slip', f.x, f.z, { foe: f }); }
  // 到终点：客人看着剩下的茶打星；搭车的那位付车钱
  finish(o) { const P = this.pas; o.stars = o.tea >= 9 ? 5 : o.tea >= 6 ? 4 : o.tea >= 3 ? 3 : o.tea >= 1 ? 2 : 1; if (P && P.polite) { o.pay = P.f.k; this.paid = 1; } if (this.duel) this.end('over'); if (this.drive) this.getOff('goal'); }
}
Object.assign(globalThis.MOTO, { WILD, RIDE, STOLEN, Wild });
})();
