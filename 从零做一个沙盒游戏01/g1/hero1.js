// 主角的手感。一步 = 1/60 秒；所有数字在 fx1.js 的 TUNE 里，片子里念的就是它们。
// 状态 p.st：站 走 跑 起跳 上升 顶点 下落 落地 横斩 上挑 下劈 砍树 挖 翻滚 受伤 倒下 喝茶 种树 说话 坐
import { clamp, lerp, sm } from '../terra.js'; import { TUNE, C, strike, sparks, chips, dust } from './fx1.js'; import { ITEMS } from './items1.js';
const T = 16;
export const KEYS = ['left', 'right', 'jump', 'down', 'up', 'attack', 'roll', 'use', 'walk', 'bag'];
// 攻击框：相对脚底，朝右；[x0, y0, x1, y1]，伤害倍率，往前送的速度，打退力度
export const SWING = [{ n: '横斩', box: [2, -50, 50, -10], k: 1, push: 70, kb: 120 }, { n: '上挑', box: [0, -74, 46, -8], k: 1, push: 80, kb: 110 }, { n: '下劈', box: [0, -70, 58, 4], k: 1.75, push: 120, kb: 210, big: 1 }];
export class Hero {
  constructor(g) { this.g0 = g; Object.assign(this, { x: 100, y: 100, vx: 0, vy: 0, w: 14, h: 42, dir: 1, hp: 100, max: 100, dead: 0, inv: 0, dist: 0, speed: 126, slowSpeed: 56, jumpV: 334, skin: 'aria', at: 0, coyote: TUNE.coyote, buffer: TUNE.buffer, air: 0, bufT: 0, st: '站', stT: 0, atk: null, combo: 0, comboT: 0, atkBuf: 0, roll: 0, rollCd: 0, hurtT: 0, landT: 0, drinkT: 0, plantT: 0, light: 0, lean: 0, sqx: 1, sqy: 1, item: '', mine: null }); this.onland = (v) => { this.landT = v > 300 ? .16 : .09; this.sqx = 1 + v / 2600; this.sqy = 1 - v / 2200; g.snd('land', Math.min(.9, v / 460)); dust(g, this.x, this.y, v > 300 ? 7 : 4, { v: 70 }); }; }
  get busy() { return !!(this.atk || this.roll > 0 || this.hurtT > 0 || this.drinkT > 0 || this.plantT > 0 || this.dead); }
  // 攻击进行到哪一段：起手 / 判定 / 收招
  get phase() { const a = this.atk; return !a ? '' : a.f < TUNE.up ? '起手' : a.f < TUNE.up + TUNE.act ? '判定' : '收招'; }
  get hitBox() { const a = this.atk; if (!a || a.tool) return null; const b = SWING[a.k].box, d = this.dir; return d > 0 ? [this.x + b[0], this.y + b[1], this.x + b[2], this.y + b[3]] : [this.x - b[2], this.y + b[1], this.x - b[0], this.y + b[3]]; }
  get body() { return this.roll > 0 ? [this.x - 9, this.y - 24, this.x + 9, this.y] : [this.x - 7, this.y - 46, this.x + 7, this.y]; }
  start(k, tool) { const g = this.g0; this.atk = { k, f: 0, tool, hit: new Set() }; this.atkBuf = 0; this.done = 0; if (!tool) { this.combo = (k + 1) % 3; this.comboT = .45; } }
  step(dt) {
    const g = this.g0, i = g.inp, E = g.edge; this.at += dt; this.stT += dt; this.sqx = lerp(this.sqx, 1, 1 - Math.exp(-dt * 14)); this.sqy = lerp(this.sqy, 1, 1 - Math.exp(-dt * 14)); for (const k of ['inv', 'hurtT', 'landT', 'rollCd', 'comboT', 'atkBuf']) this[k] = Math.max(0, this[k] - dt);
    if (this.dead) { this.dead += dt; this.vx *= Math.exp(-dt * 5); g.move(this, dt); return this.set('倒下'); } if (this.held) return; if (this.comboT <= 0) this.combo = 0;
    const cur = g.bag.cur, it = cur ? ITEMS[cur.id] : null; this.item = cur ? cur.id : ''; const lock = g.talk || this.pose || g.bagOpen;
    // ── 走
    const ax = lock ? 0 : (i.right ? 1 : 0) - (i.left ? 1 : 0), top = i.walk ? this.slowSpeed : this.speed; let acc = this.ground ? 1150 : 760;
    if (this.roll > 0) { this.roll -= dt; const u = 1 - this.roll / TUNE.roll; this.vx = this.dir * (u < .7 ? 268 : lerp(268, 120, (u - .7) / .3)); if (this.roll <= 1e-6) { this.roll = 0; this.rollCd = .12; this.sqy = .9; } }
    else if (this.hurtT > 0) { this.vx *= Math.exp(-dt * 3); }
    else if (this.atk && !this.atk.tool) { const a = this.atk, s = SWING[a.k]; if (a.f >= 3 && a.f < TUNE.up + TUNE.act) { const v = g.foes().some((m) => { const q = m.box && m.box(); return q && Math.abs(m.y - this.y) < 50 && (this.dir > 0 ? q[0] < this.x + 26 && q[2] > this.x : q[2] > this.x - 26 && q[0] < this.x); }) ? 0 : s.push * (ax === this.dir ? 1.7 : .8); this.vx = lerp(this.vx, this.dir * v, .4); } else this.vx *= Math.exp(-dt * (this.ground ? 14 : 3)); }
    else if (this.drinkT > 0 || this.plantT > 0) this.vx *= Math.exp(-dt * 16);
    else if (ax) { const t = ax * top; if (Math.sign(this.vx) !== ax) acc *= 1.7; this.vx += clamp(t - this.vx, -acc * dt, acc * dt); if (!this.atk) { if (this.dir !== ax && Math.abs(this.vx) > 70 && this.ground) dust(g, this.x, this.y, 3, { dir: -ax, v: 60 }); this.dir = ax; } if (this.atk) this.vx = clamp(this.vx, -50, 50); }
    else this.vx -= clamp(this.vx, -acc * 1.1 * dt, acc * 1.1 * dt);
    // ── 跳：土狼时间 = 离开地面后还能跳的那一小会儿；跳跃缓冲 = 提前按的那一下先记着
    if (this.ground) { this.air = 0; this.jumped = 0; } else this.air += dt; const press = E.jump && !lock; if (press) this.bufT = this.buffer; else this.bufT = Math.max(0, this.bufT - dt);
    const can = this.ground || (!this.jumped && this.air <= this.coyote + 1e-6 && this.vy >= 0); if ((press || this.bufT > 1e-6) && can && !this.busy2()) { if (this.atk && this.atk.f >= TUNE.up + TUNE.act) this.atk = null; this.savedBy = this.ground ? (press ? '' : '缓冲') : '土狼'; this.vy = -this.jumpV; this.ground = false; this.jumped = 1; this.bufT = 0; this.jh = 1; this.sqx = .84; this.sqy = 1.16; g.snd('jump', .7); dust(g, this.x, this.y, 4, { v: 50 }); this.set('起跳'); this.onjump && this.onjump(); }
    if (this.jh && !i.jump) { if (this.vy < -120) this.vy *= .45; this.jh = 0; } if (this.vy >= 0) this.jh = 0; this.g = this.vy > 0 ? 1080 : Math.abs(this.vy) < 46 && i.jump ? 520 : 860; this.down = !!i.down && !lock;
    // ── 翻滚：可以取消收招
    if (E.roll && !lock && this.roll <= 0 && this.rollCd <= 0 && this.hurtT <= 0 && this.ground && (!this.atk || this.atk.f >= TUNE.up + TUNE.act)) { if (ax) this.dir = ax; this.atk = null; this.drinkT = 0; this.roll = TUNE.roll; this.inv = Math.max(this.inv, 0); this.rollI = TUNE.rollInv; g.snd('roll', 1); dust(g, this.x - this.dir * 6, this.y, 5, { dir: -this.dir, v: 70 }); this.set('翻滚'); } this.rollI = Math.max(0, (this.rollI || 0) - dt);
    // ── 出手
    if (E.attack && !lock) this.atkBuf = .22; const want = !lock && (this.atkBuf > 0 || (i.attack && it && (it.axe || it.pick))); if (want && this.hurtT <= 0 && this.roll <= 0 && this.drinkT <= 0 && this.plantT <= 0) { const a = this.atk; if (!it) this.atkBuf = 0; else if (it.heal) { if (!a) { this.drinkT = .8; this.atkBuf = 0; g.snd('sip', .8); } } else if (cur.id === 'seed') { this.atkBuf = 0; if (this.ground && g.canPlant(this.x + this.dir * 18)) { this.plantT = .9; } } else if (cur.id === 'torch') { this.atkBuf = 0; g.placeTorch(); } else if (it.axe || it.pick) { if (!a) { if (it.pick) this.aimTile(); this.start(0, it.axe ? 'axe' : 'pick'); } } else if (it.sword) { if (!a) { if (ax) this.dir = ax; this.start(this.combo); } else if (!a.tool && a.f >= TUNE.up + TUNE.act + TUNE.link) { if (ax) this.dir = ax; this.start(this.combo); } } else this.atkBuf = 0; }
    if (this.atk) this.swing(it);
    if (this.drinkT > 0) { this.drinkT -= dt; if (this.drinkT <= 0) { this.drinkT = 0; if (g.bag.take('tea')) { const h = Math.min(this.max - this.hp, 40); this.hp += h; g.float('+' + h, this.x, this.y - 62, { c: '#a8f0b8' }); g.fx('glint', this.x, this.y - 50, { d: .4, c: '#ffe9b0', r: 12 }); g.snd('sparkle', .6); } } }
    if (this.plantT > 0) { this.plantT -= dt; if (this.plantT <= 0) { this.plantT = 0; if (g.bag.take('seed')) g.plant(this.x + this.dir * 18); } }
    const x0 = this.x, vy0 = this.vy; g.move(this, dt); this.dist += Math.abs(this.x - x0); const sp = Math.abs(this.vx); if (this.ground && sp > 20 && !this.roll) { const s = Math.floor(this.dist / (sp > 80 ? 30 : 18)); if (s !== this.sn) { this.sn = s; g.snd(g.under > .5 ? 'step_stone' : 'step_grass', g.under > .5 ? 1 : .28, .92 + (s % 3) * .08); if (sp > 100) dust(g, this.x - this.dir * 5, this.y, 1, { dir: -this.dir, v: 26, s: 2, d: .35 }); } }
    this.lean = lerp(this.lean, this.ground && !this.atk ? this.vx / 126 * .07 : 0, 1 - Math.exp(-dt * 10)); if (E.use && !this.busy && !g.bagOpen) g.use(); if (E.bag && !g.talk) { g.bagOpen = g.bagOpen ? 0 : 1; g.snd(g.bagOpen ? 'drawer' : 'tick', .5); }
    this.set(this.roll > 0 ? '翻滚' : this.hurtT > 0 ? '受伤' : this.atk ? (this.atk.tool === 'axe' ? '砍树' : this.atk.tool ? '挖' : SWING[this.atk.k].n) : this.drinkT > 0 ? '喝茶' : this.plantT > 0 ? '种树' : !this.ground ? (this.vy < -70 ? (this.stT < .05 && this.st === '起跳' ? '起跳' : '上升') : this.vy < 70 ? '顶点' : '下落') : this.landT > 0 && sp < 30 ? '落地' : g.talk ? '说话' : this.pose === 'sit' ? '坐' : sp > 80 ? '跑' : sp > 8 ? '走' : '站');
  }
  busy2() { return this.roll > 0 || this.hurtT > 0 || this.drinkT > 0 || this.plantT > 0 || (this.atk && this.atk.f < TUNE.up + TUNE.act); }
  set(s) { if (s !== this.st) { this.st = s; this.stT = 0; } }
  swing(it) {
    const g = this.g0, a = this.atk, f = a.f; if (f === 2) g.snd(a.tool ? 'sword2' : ['sword1', 'sword2', 'sword3'][a.k], 1); if (!a.tool && f === 4) g.fx('slash', this.x, this.y, { n: a.k, dir: this.dir, on: this, d: 11 / 60, tint: this.item === 'sword_wood' ? 1 : 0 });
    if (f >= TUNE.up && f < TUNE.up + TUNE.act) { if (a.tool) { if (f === TUNE.up) (a.tool === 'axe' ? g.chop(this, it) : this.dig(it)); } else { const s = SWING[a.k], b = this.hitBox; for (const m of g.foes()) { if (a.hit.has(m) || !m.box) continue; const q = m.box(); if (!q || q[0] > b[2] || q[2] < b[0] || q[1] > b[3] || q[3] < b[1]) continue; a.hit.add(m); const n = Math.round(((it && it.dmg) || 5) * s.k + (g.r() * 3 | 0) - 1), hx = clamp((Math.max(b[0], q[0]) + Math.min(b[2], q[2])) / 2, this.x - 50, this.x + 50), hy = (Math.max(b[1], q[1]) + Math.min(b[3], q[3])) / 2; m.take(n, this.dir, { big: s.big, kb: s.kb, x: hx, y: hy, k: a.k }); } g.cut(b); } }
    a.f++; if (a.f >= TUNE.up + TUNE.act + TUNE.rec) this.atk = null;
  }
  // 挖哪一格：鼠标在够得着的砖上就挖那一格；没有鼠标就看按着的方向
  aimTile() { const g = this.g0, i = g.inp, m = g.mouse, cx = this.x, cy = this.y - 24, ok = (x, y) => g.solid(x, y) && Math.hypot(x * T + 8 - cx, y * T + 8 - cy) < 62; if (g.cursorOn) { const x = Math.floor(m.x / T), y = Math.floor(m.y / T); if (ok(x, y)) { this.aim = [x, y]; if (Math.abs(x * T + 8 - this.x) > 4) this.dir = x * T + 8 > this.x ? 1 : -1; return; } } const fx = Math.floor((this.x + this.dir * 16) / T), fy = Math.floor((this.y - 1) / T), L = i.down ? [[Math.floor(this.x / T), fy + 1], [fx, fy + 1]] : i.up ? [[Math.floor(this.x / T), fy - 3], [fx, fy - 3], [fx, fy - 2]] : [[fx, fy - 1], [fx, fy], [fx, fy - 2], [fx + this.dir, fy - 1], [fx + this.dir, fy], [fx, fy + 1]]; this.aim = L.find((q) => ok(...q)) || null; }
  dig(it) { const g = this.g0, a = this.aim; if (!a || !g.solid(...a)) { const b = this.hitTool(); for (const m of g.foes()) { const q = m.box && m.box(); if (q && q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]) { m.take(it.dmg, this.dir, { kb: 90, x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2 }); break; } } return; } g.mineHit(a[0], a[1], it, this); }
  hitTool() { return this.dir > 0 ? [this.x, this.y - 48, this.x + 40, this.y] : [this.x - 40, this.y - 48, this.x, this.y]; }
}
