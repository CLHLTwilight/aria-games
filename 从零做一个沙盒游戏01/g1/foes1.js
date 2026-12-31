// 小怪。都是同一个圈：看见 → 预兆 → 攻击 → 破绽。讲解画面直接读 m.st（现在哪一步）、m.stT（过了几秒）、m.stD（这一步多长）。
import { clamp, lerp, sm } from '../terra.js'; import { C, strike, chips, dust, sparks, leaves } from './fx1.js'; import { nightK } from './time1.js';
const T = 16;
export const CYCLE = ['看见', '预兆', '攻击', '破绽'];
export const FOE = { slime: { name: '史莱姆', hp: 34, dmg: 10, see: .4, tell: .5, open: 1.0 }, moth: { name: '灯蛾', hp: 24, dmg: 12, see: 1.3, tell: .6, open: .9 }, beetle: { name: '石背虫', hp: 60, dmg: 18, see: .5, tell: .5, open: 1.4 } };
class Foe {
  constructor(g, k, x, y, o = {}) { const F = FOE[k]; Object.assign(this, { g0: g, k, foe: 1, name: F.name, x, y: y ?? g.ground(x), vx: 0, vy: 0, w: 20, h: 18, dir: -1, at: g.r() * 3, hp: F.hp, max: F.hp, st: '闲着', stT: 0, stD: 0, F, fl: 0, sqx: 1, sqy: 1, hpS: F.hp, hpT: 0, rounds: 0, home: x }, o); }
  go(st, d = 0) { this.st = st; this.stT = 0; this.stD = d; if (st === '破绽') this.rounds++; }
  base(dt) { this.at += dt; this.stT += dt; this.fl = Math.max(0, this.fl - dt * 9); this.hpT = Math.max(0, this.hpT - dt); if (this.hpT < 2.0) this.hpS = lerp(this.hpS, this.hp, 1 - Math.exp(-dt * 7)); this.sqx = lerp(this.sqx, 1, 1 - Math.exp(-dt * 9)); this.sqy = lerp(this.sqy, 1, 1 - Math.exp(-dt * 9)); this.stun = Math.max(0, (this.stun || 0) - dt); }
  box() { return this.dying ? null : [this.x - this.w / 2, this.y - this.h, this.x + this.w / 2, this.y]; }
  near(d, dy = 60) { const p = this.g0.p; return !p.dead && !this.calm && Math.abs(p.x - this.x) < d && Math.abs(p.y - this.y) < dy; }
  bite(dmg = this.F.dmg) { const p = this.g0.p, a = this.box(), b = p.body; if (a && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) return this.g0.hurt(dmg, Math.sign(p.x - this.x) || 1, { by: this }); }
  wound(n, dir, o) { const g = this.g0; this.hp -= n; this.fl = 1; this.hpT = 2.4; strike(g, o.x, o.y, dir, { big: o.big, c: this.col }); g.float(n, this.x + (g.r() - .5) * 10, this.y - this.h - 12, { c: o.big ? '#ffd36e' : '#fff6e6', s: o.big ? 1.25 : 1 }); if (this.hp <= 0) this.die(dir); return true; }
  die(dir) { const g = this.g0; this.dying = .001; this.hp = 0; this.go('倒下', .5); g.stop(.07); g.count.kill++; this.ondie && this.ondie(this); }
}
export class Slime1 extends Foe {
  constructor(g, x, y, o) { super(g, 'slime', x, y, { w: 24, h: 20, col: C.gel, hop: .5 + g.r(), ...o }); }
  step(dt) {
    this.base(dt); const g = this.g0, p = g.p; if (this.dying) { this.dying += dt; this.vx *= Math.exp(-dt * 6); g.move(this, dt); if (this.dying > .42) { this.gone = 1; g.snd('pop', .7); chips(g, this.x, this.y - 8, 0, 14, C.gel, { v: 150, x: 16 }); g.fx('ring', this.x, this.y - 8, { d: .3, r: 24, c: '#8fe3a2', sq: .6 }); g.give('gel', this.x, this.y - 10, 1 + (g.r() < .5 ? 1 : 0)); } return; }
    const was = this.ground; if (this.ground && this.st !== '攻击') this.vx *= Math.exp(-dt * 10); g.move(this, dt); const land = !was && this.ground; if (land) { this.sqx = 1.32; this.sqy = .66; g.snd('squash', .4, .95 + g.r() * .15); dust(g, this.x, this.y, 5, { v: 60 }); } if (this.stun > 0) return;
    if (this.st === '闲着') { this.hop -= dt; if (this.ground && this.hop < 0) { this.hop = 1.1 + g.r() * 1.2; this.dir = this.x > this.home + 40 ? -1 : this.x < this.home - 40 ? 1 : g.r() < .5 ? -1 : 1; if (!this.still) { this.vy = -130; this.vx = this.dir * 34; g.snd('boing', .16, 1.2); } } if (this.near(this.eye || 135) && this.ground) { this.dir = p.x < this.x ? -1 : 1; this.go('看见', this.F.see); this.vy = -110; g.fx('bang', this.x, this.y - 26, { d: .5 }); g.snd('ding', .3, 1.4); } }
    else if (this.st === '看见') { this.dir = p.x < this.x ? -1 : 1; if (this.stT >= this.stD && this.ground) { if (!this.near(210, 90)) return this.go('闲着'); this.go('预兆', this.F.tell); g.snd('charge', .3, 1.5); } }
    else if (this.st === '预兆') { const u = clamp(this.stT / this.stD); this.sqx = 1 + .30 * sm(0, .7, u) + .03 * Math.sin(this.at * 60) * u; this.sqy = 1 - .36 * sm(0, .7, u); if (this.stT < this.stD * .75) this.dir = p.x < this.x ? -1 : 1; if (this.stT >= this.stD) { const d = clamp(p.x - this.x, -120, 120); this.go('攻击', .6); this.vy = -262; this.vx = d / .60 * 1.02; this.ground = false; this.sqx = .74; this.sqy = 1.34; this.bit = 0; g.snd('boing', .6, .9); dust(g, this.x, this.y, 6, { v: 60 }); } }
    else if (this.st === '攻击') { if (!this.bit && this.bite()) this.bit = 1; this.vx *= this.ground ? 0 : 1; if (this.ground && this.stT > .1) { this.vx = 0; this.go('破绽', this.F.open); g.shake(1.6); } }
    else if (this.st === '破绽') { const k = 1 - clamp(this.stT / .3); if (k <= 0) { this.sqx = 1.10 + .03 * Math.sin(this.at * 9); this.sqy = .88; } if (this.stT >= this.stD) this.go('看见', .35); }
  }
  take(n, dir, o) { if (this.dying) return; this.wound(this.st === '破绽' ? Math.round(n * 1.25) : n, dir, o); const g = this.g0; g.snd('squash', .8, 1.1); chips(g, o.x, o.y, dir, 6, C.gel, { v: 120 }); this.vx = dir * o.kb; this.vy = o.big ? -150 : -80; this.sqx = .78; this.sqy = 1.2; this.stun = .18; if (!this.dying) { if (this.st === '闲着' || this.st === '预兆') this.go('看见', .45); } }
}
export class Moth1 extends Foe {
  constructor(g, x, y, o) { super(g, 'moth', x, y ?? g.ground(x) - 90, { w: 20, h: 18, fly: 1, col: C.moth, side: g.r() < .5 ? -1 : 1, lit: .6, ...o }); }
  step(dt) {
    this.base(dt); const g = this.g0, p = g.p, ty = g.ground(this.x); if (this.dying) { this.dying += dt; this.fly = 0; this.vx *= Math.exp(-dt * 4); g.move(this, dt); if (g.r() < dt * 40) sparks(g, this.x, this.y - 8, 0, 1, C.moth, 60); if (this.dying > .6) { this.gone = 1; g.fx('ring', this.x, this.y - 8, { d: .4, r: 26, c: '#ffd98a' }); chips(g, this.x, this.y - 8, 0, 12, C.moth, { v: 90 }); g.snd('sparkle', .6, 1.2); g.give('gel', this.x, this.y - 8, 1); } return; }
    if (g.night < .25 && !this.calm && !this.keep && this.st !== '攻击') { this.vy = -60; this.y += this.vy * dt; this.x += this.dir * 30 * dt; if ((this.leave = (this.leave || 0) + dt) > 4) this.gone = 1; return; }
    const hover = (tx, hy, k) => { this.vx = lerp(this.vx, clamp((tx - this.x) * 2.2, -120, 120), 1 - Math.exp(-dt * k)); this.vy = lerp(this.vy, clamp((hy - this.y) * 3, -120, 120) + Math.cos(this.at * 5) * 22, 1 - Math.exp(-dt * k)); this.x += this.vx * dt; this.y += this.vy * dt; };
    if (this.stun > 0 && this.st !== '破绽') { this.x += this.vx * dt; this.vx *= Math.exp(-dt * 5); return; }
    if (this.st === '闲着') { hover(this.home + Math.sin(this.at * .7) * 60, ty - 88 + Math.sin(this.at * 1.3) * 14, 3); if (this.near(170, 200)) { this.go('看见', this.F.see); g.fx('bang', this.x, this.y - 22, { d: .5 }); } }
    else if (this.st === '看见') { hover(p.x + this.side * 78 + Math.sin(this.at * 2) * 16, p.y - 104, 4); this.dir = p.x < this.x ? -1 : 1; if (this.stT >= this.stD && Math.abs(p.x - this.x) > 36) { this.go('预兆', this.F.tell); g.snd('moth_charge', 1); } if (this.stT > 6 || p.dead) this.go('闲着'); }
    else if (this.st === '预兆') { this.vx *= Math.exp(-dt * 12); this.vy *= Math.exp(-dt * 12); this.x += this.vx * dt; this.y += this.vy * dt - 10 * dt; this.dir = p.x < this.x ? -1 : 1; if (this.stT >= this.stD) { const dx = p.x - this.x, dy = p.y - 12 - this.y, d = Math.hypot(dx, dy) || 1; this.go('攻击', 1); this.vx = dx / d * 340; this.vy = Math.max(120, dy / d * 340); this.bit = 0; g.snd('moth_dive', 1); } }
    else if (this.st === '攻击') { this.x += this.vx * dt; this.y += this.vy * dt; if (!this.bit && this.bite()) this.bit = 1; if (g.solid(Math.floor(this.x / T), Math.floor((this.y + 1) / T)) || this.stT > 1) { let gy = Math.floor((this.y + 1) / T) * T; if (this.stT > 1) gy = ty; this.y = gy; this.side = -this.side; this.vx = 0; this.go('破绽', this.F.open); g.snd('land', .7, 1.2); g.shake(2); dust(g, this.x, this.y, 8, { v: 70 }); this.sqx = 1.3; this.sqy = .7; } }
    else if (this.st === '破绽') { this.vy = 0; if (this.stT >= this.stD) { this.go('看见', this.F.see); this.vy = -90; } }
  }
  box() { return this.dying ? null : this.st === '破绽' ? [this.x - 13, this.y - 18, this.x + 13, this.y] : [this.x - 10, this.y - 18, this.x + 10, this.y]; }
  take(n, dir, o) { if (this.dying) return; this.wound(this.st === '破绽' ? Math.round(n * 1.25) : n, dir, o); this.g0.snd('starhit', .5, 1.3); chips(this.g0, o.x, o.y, dir, 6, C.moth, { v: 90 }); if (this.st !== '破绽') { this.vx = dir * o.kb; this.stun = .2; if (!this.dying) this.go('看见', .8); } else this.x += dir * 5; }
}
export class Beetle1 extends Foe {
  constructor(g, x, y, o) { super(g, 'beetle', x, y, { w: 30, h: 22, col: C.stone, ...o }); }
  step(dt) {
    this.base(dt); const g = this.g0, p = g.p; if (this.dying) { this.dying += dt; this.vx *= Math.exp(-dt * 8); g.move(this, dt); if (this.dying > .6) { this.gone = 1; g.snd('bonebreak', .6, .9); chips(g, this.x, this.y - 10, 0, 18, C.stone, { v: 160, x: 24, s: 3 }); dust(g, this.x, this.y, 10, { v: 70, c: C.stone }); g.give('stone', this.x, this.y - 10, 2); g.give('iron', this.x, this.y - 10, 1); } return; }
    if (this.st === '闲着') { if (this.hit) this.dir = this.hit > 0 ? -1 : 1; if (this.x > this.home + 60) this.dir = -1; if (this.x < this.home - 60) this.dir = 1; this.vx = this.dir * 22; if (this.near(170, 30)) { this.go('看见', this.F.see); this.vx = 0; this.dir = p.x < this.x ? -1 : 1; g.fx('bang', this.x, this.y - 30, { d: .5 }); } }
    else if (this.st === '看见') { this.vx = 0; this.dir = p.x < this.x ? -1 : 1; if (this.stT >= this.stD) { if (!this.near(230, 50)) return this.go('闲着'); this.go('预兆', this.F.tell); this.sn = -1; } }
    else if (this.st === '预兆') { this.vx = -this.dir * 10; const n = Math.floor(this.stT / .17); if (n !== this.sn) { this.sn = n; g.snd('stamp', .5, 1.1); dust(g, this.x - this.dir * 10, this.y, 3, { dir: -this.dir, v: 50 }); g.shake(1.2); this.sqy = .86; } if (this.stT >= this.stD) { this.go('攻击', 3); this.bit = 0; g.snd('whoosh', .6, .9); } }
    else if (this.st === '攻击') { this.vx = this.dir * Math.min(215, 90 + this.stT * 520); if (g.r() < dt * 30) dust(g, this.x - this.dir * 14, this.y, 1, { dir: -this.dir, v: 40 }); if (!this.bit && this.bite()) this.bit = 1; }
    else if (this.st === '破绽') { if (this.ground) this.vx *= Math.exp(-dt * 7); if (this.stT >= this.stD) { this.flip = 0; this.dir = p.x < this.x ? -1 : 1; this.go('看见', .5); this.vy = -90; } }
    const vx = this.vx; g.move(this, dt); if (this.st === '攻击') { if (this.hit) { this.flip = 1; this.vx = -this.dir * 70; this.vy = -170; this.go('破绽', this.F.open); g.snd('boom', .6, 1.3); g.shake(6); g.stop(.05); chips(g, this.x + this.dir * 16, this.y - 14, -this.dir, 12, C.stone, { v: 170 }); g.fx('ring', this.x + this.dir * 14, this.y - 12, { d: .3, r: 26, c: '#c9c6de' }); } else if (this.stT >= this.stD) { this.vx = 0; this.go('破绽', .6); } }
  }
  take(n, dir, o) { if (this.dying) return; const g = this.g0; if (!this.flip) { const front = dir !== this.dir; if (front || this.st !== '破绽') { g.snd('clang', 1); g.fx('clang', o.x, o.y, { dir, d: .2 }); sparks(g, o.x, o.y, -dir, 7, C.amber, 200); g.stop(.03); g.shake(1.5); g.p.vx = -dir * 110; g.float('叮', this.x, this.y - 32, { c: '#cfcbe6', s: .9 }); this.clang = (this.clang || 0) + 1; if (this.st === '闲着') this.go('看见', .3); return; } } this.wound(this.flip ? Math.round(n * 1.5) : n, dir, o); g.snd('bonehit', .7, .9); chips(g, o.x, o.y, dir, 5, C.stone); this.x += dir * 2; }
}
// 夜里出灯蛾：天黑开始来，最多三只，天亮就走
export function spawnFoes(G, dt) { if (!G.spawnOn) return; G.spT = (G.spT || 0) - dt; if (G.spT > 0) return; G.spT = 2.5 + G.r() * 2; if (nightK(G.hour) > .6 && G.under < .5 && G.mobs.filter((m) => m.k === 'moth').length < 3 && G.p.x > 52 * T && G.p.x < 112 * T) { const s = G.r() < .5 ? -1 : 1, x = clamp(G.p.x + s * (150 + G.r() * 80), 54 * T, 112 * T); G.mobs.push(new Moth1(G, x, G.ground(x) - 130 - G.r() * 40)); } }
