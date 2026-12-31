// 沙盒引擎：一格 16 像素的横版世界。逻辑和画面分开：step(dt) 只算，draw(…) 只画，所以没有画面也能跑（排时间表用）。
// 世界坐标 = 像素画的像素，x 右 y 下；放大几倍由 cam.z 决定。操作只有一个入口 inp（按键）和 mouse（鼠标），人玩和排练走同一条路。
import { T, rng, Tex, ID, ridge, mix, hex } from './tex.js';
export { T, ID, rng };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = 6.2831853;
// 一天的天色：时刻, 天顶, 天边, 亮度 r g b
const DAY = [[0, '#14122e', '#33295a', .20, .22, .42], [.2, '#2a2656', '#7a5a8e', .30, .29, .46], [.255, '#6d78bd', '#ffc3a4', .82, .68, .64], [.31, '#86aee6', '#fbe3dc', 1, .94, .90], [.42, '#74b2ec', '#e4f2fa', 1, 1, 1], [.62, '#7ab0e8', '#eaf0f4', 1, .99, .96], [.72, '#8b93d8', '#ffd3a6', 1, .86, .72], [.775, '#574890', '#f2918a', .70, .52, .56], [.83, '#231d4a', '#53407e', .28, .27, .48], [1, '#14122e', '#33295a', .20, .22, .42]];
const DAY2 = [[0, '#0d1038', '#1d2560', .5, .5, .8], [.2, '#0d1038', '#1d2560', .5, .5, .8], [.26, '#7ec3f5', '#bfe6ff', 1, 1, 1], [.74, '#7ec3f5', '#bfe6ff', 1, 1, 1], [.8, '#0d1038', '#1d2560', .5, .5, .8], [1, '#0d1038', '#1d2560', .5, .5, .8]];
export function sky(t, plain) { const K = plain ? DAY2 : DAY; t = ((t % 1) + 1) % 1; let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++; const a = K[i], b = K[i + 1], k = sm(a[0], b[0], t); return { top: mix(a[1], b[1], k), bot: mix(a[2], b[2], k), l: [lerp(a[3], b[3], k), lerp(a[4], b[4], k), lerp(a[5], b[5], k)] }; }

export class Game {
  constructor(o = {}) {
    Object.assign(this, { W: 200, H: 70, style: 'v4', seed: 3, time: .4, dayRate: 0, grav: 860, wind: 1, light: true, weather: '', name: '艾莉娅' }, o); const n = this.W * this.H; this.tiles = new Uint8Array(n); this.walls = new Uint8Array(n); this.r = rng(this.seed); this.t = 0;
    this.props = []; this.mobs = []; this.parts = []; this.shots = []; this.items = []; this.floats = []; this.toasts = []; this.inp = {}; this.mouse = { x: 0, y: 0, sx: 1100, sy: 700, down: false }; this.cam = { x: 0, y: 0, z: 3, ax: .40, ay: .60, k: 5, sh: 0, lock: null }; this.hud = null; this.death = null; this.heap = null; this.boss = null; this.flash = 0; this.slow = 1; this.ver = 0; this.skyY = null; this.onsnd = null; this.lamp = []; this.p = new Player(this);
  }
  snd(n, v = 1, rate = 1) { this.onsnd && this.onsnd(n, v, rate); }
  get(x, y) { return x < 0 || x >= this.W ? ID.stone : y < 0 ? 0 : y >= this.H ? ID.stone : this.tiles[y * this.W + x]; }
  set(x, y, v) { if (x < 0 || y < 0 || x >= this.W || y >= this.H) return; this.tiles[y * this.W + x] = v; this.ver++; this.dirty(x, y); this.skyY = null; }
  wset(x, y, v) { if (x < 0 || y < 0 || x >= this.W || y >= this.H) return; this.walls[y * this.W + x] = v; this.dirty(x, y); }
  dirty(x, y) { if (this.chunks) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) this.chunks.delete(((x + i) >> 3) + ',' + ((y + j) >> 3)); }
  solid(x, y) { const t = this.get(x, y); return t !== 0 && t !== ID.plat; }
  fill(x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, v); return this; }
  wfill(x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.wset(x, y, v); return this; }
  // 起伏的地面：f(x) 给出这一列第几行是草
  land(f, deep = 7) { this.gy = []; for (let x = 0; x < this.W; x++) { const y = Math.round(f(x)); this.gy[x] = y; for (let j = y; j < this.H; j++) this.set(x, j, j === y ? ID.grass : j < y + deep + (this.r() * 2 | 0) ? ID.dirt : ID.stone); for (let j = y + 1; j < this.H; j++) this.walls[j * this.W + x] = j < y + deep ? ID.dirt : ID.stone; } return this; }
  ground(px) { const x = clamp(Math.floor(px / T), 0, this.W - 1); let y = 0; while (y < this.H && !this.solid(x, y)) y++; return y * T; } // 从天上往下第一块实地
  // ── 物理：方块碰撞，能自动迈上一格高的坎
  move(e, dt) {
    const g = this, hw = e.w / 2; e.hit = 0; if (!e.fly) e.vy = Math.min(e.vy + (e.g ?? g.grav) * dt, e.maxFall ?? 520); let nx = e.x + e.vx * dt; const top = () => Math.floor((e.y - e.h + 1) / T), bot = () => Math.floor((e.y - 1) / T), wall = (X, a, b) => { const c = Math.floor(X / T); for (let y = a; y <= b; y++) if (g.solid(c, y)) return y; return -1; };
    if (e.vx) { const s = Math.sign(e.vx), X = nx + s * hw, w = wall(X, top(), bot()); if (w < 0) e.x = nx; else { const b = bot(), up = Math.floor((e.y - 1 - T) / T); if (e.ground && w === b && wall(X, Math.floor((e.y - e.h + 1 - T) / T), up) < 0 && !e.nostep) { const d = e.y - (b * T); e.y = b * T; e.sy = (e.sy || 0) + d; e.x = nx; } else { e.x = s > 0 ? Math.floor(X / T) * T - hw - .01 : (Math.floor(X / T) + 1) * T + hw + .01; e.vx = 0; e.hit = s; } } }
    const y0 = e.y; let ny = e.y + e.vy * dt; const xa = Math.floor((e.x - hw + .5) / T), xb = Math.floor((e.x + hw - .5) / T); e.was = e.ground; e.ground = false;
    if (e.vy >= 0) { const c0 = Math.floor((y0 - .01) / T), c1 = Math.floor(ny / T); for (let c = c0; c <= c1; c++) { let ok = false; for (let x = xa; x <= xb; x++) { const q = g.get(x, c); if (q && (q !== ID.plat || (c * T >= y0 - 2 && !e.down))) ok = true; } if (ok && c * T >= y0 - 2.5) { ny = c * T; if (e.vy > 260 && !e.was && e.onland) e.onland(e.vy); e.vy = 0; e.ground = true; break; } } }
    else { const c = Math.floor((ny - e.h) / T); for (let x = xa; x <= xb; x++) if (g.solid(x, c)) { ny = (c + 1) * T + e.h; e.vy = 0; break; } }
    e.y = ny; if (e.sy) { e.sy *= Math.exp(-dt * 16); if (Math.abs(e.sy) < .3) e.sy = 0; }
  }
  // ── 小东西
  puff(x, y, n, o = {}) { const r = this.r; for (let i = 0; i < n; i++) { const a = o.a0 !== undefined ? lerp(o.a0, o.a1, r()) : r() * TAU, v = (o.v || 60) * (.35 + .8 * r()); this.parts.push({ x: x + (r() - .5) * (o.w || 4), y: y + (r() - .5) * (o.h || 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g ?? 420, c: Array.isArray(o.c) ? o.c[r() * o.c.length | 0] : o.c || '#fff', s: (o.s || 2) * (.6 + .8 * r()) | 0 || 1, t: 0, d: (o.d || .6) * (.6 + .7 * r()), k: o.k || '', dr: o.dr || 0, glow: o.glow || 0, col: o.col ?? true, sw: r() * 6 }); } if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900); }
  float(text, x, y, o = {}) { this.floats.push({ text: String(text), x, y, t: 0, c: '#ffb14a', d: 1, s: 1, ...o }); }
  toast(text, icon) { const q = this.toasts.find((z) => z.text === text && z.t < 2.4); if (q) { q.n++; q.t = Math.min(q.t, .3); } else this.toasts.push({ text, icon, n: 1, t: 0 }); }
  drop(name, x, y, o = {}) { const r = this.r; this.items.push({ name, x, y, vx: (r() - .5) * 90, vy: -120 - 80 * r(), w: 8, h: 8, t: 0, ...o }); }
  shake(k) { this.cam.sh = Math.max(this.cam.sh, k); }
  // ── 挖：有洞、有碎屑、掉东西
  dig(tx, ty) { const id = this.get(tx, ty); if (!id || ty >= this.H - 1) return false; const P = this.style === 'v2' ? { 1: '#a06a3c', 2: '#58c94b', 3: '#8b8f98', 4: '#b98148', 5: '#5f6ea8', 7: '#ffcf5a' } : { 1: '#8d6257', 2: '#7cbf86', 3: '#81809c', 4: '#b58a6a', 5: '#6b6299', 7: '#ffd97a' }; this.set(tx, ty, 0); this.puff(tx * T + 8, ty * T + 8, 12, { c: [P[id] || '#999', mix(P[id] || '#999', '#000000', .25)], v: 90, up: 40, w: 14, h: 14, s: 3 }); this.snd(id === 3 || id === 7 ? 'dig_stone' : 'dig'); this.drop({ 1: '土块', 2: '土块', 3: '石块', 4: '木板', 5: '砖', 7: '金矿' }[id] || '土块', tx * T + 8, ty * T + 8, { id }); return id; }
  hurt(n, dir = 0) { const p = this.p; if (p.dead || p.inv > 0) return false; p.hp = Math.max(0, p.hp - n); p.inv = .9; p.hurtT = .35; p.vx = dir * 130; p.vy = -170; this.float(n, p.x, p.y - 58, { c: '#ff5b6a', s: 1.15 }); this.snd('hurt'); this.shake(5); return true; }
  kill(msg, o = {}) { const p = this.p; if (p.dead) return; p.dead = 1; p.hp = 0; this.snd('die'); this.shake(8); this.puff(p.x, p.y - 26, 34, { c: ['#fff6fb', '#cdb0e8', '#f3c3d8', '#8d6bb3'], v: 170, up: 50, s: 4, d: 1.1, w: 16, h: 40 }); if (!o.nograve) this.props.push({ k: 'grave', v: this.r() * 3 | 0, x: p.x, y: p.y - 30, vy: -190, phys: true, w: 14, h: 18, t: 0, text: o.grave }); this.death = { t: 0, msg, coins: o.coins || '', title: o.title || '', fast: o.fast }; }
  respawn(x, y) { const p = this.p; p.dead = 0; p.hp = p.max; p.x = x; p.y = y ?? this.ground(x); p.vx = p.vy = 0; p.inv = 1.2; this.death = null; this.puff(p.x, p.y - 26, 16, { c: ['#fff', '#e2cdf6'], v: 60, g: -40, s: 3, d: .8, w: 20, h: 44 }); }
  step(dt) {
    dt *= this.slow; this.t += dt; this.time = (this.time + this.dayRate * dt) % 1; const c = this.cam; this.p.step(dt); for (const m of this.mobs) m.step(dt); this.mobs = this.mobs.filter((m) => !m.gone); if (this.boss) this.boss.step(dt); if (this.heap) this.heap.step(dt); for (const q of this.props) q.step ? q.step(dt, this) : this.stepProp(q, dt); this.props = this.props.filter((q) => !q.gone);
    for (const s of this.shots) { s.t = (s.t || 0) + dt; s.vy += (s.g || 0) * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.k === 'star' && this.r() < .5) this.puff(s.x, s.y, 1, { c: ['#fff3b0', '#ffd45e', '#fff'], v: 20, g: 0, d: .4, s: 2, glow: 1 }); if (this.solid(Math.floor(s.x / T), Math.floor(s.y / T))) { s.dead = 1; this.puff(s.x, s.y, 5, { c: '#ffe69a', v: 70, g: 0, d: .3, glow: 1 }); } if (s.t > (s.d || 2.2)) s.dead = 1; if (this.boss && !s.dead && this.boss.take(s)) s.dead = 1; } this.shots = this.shots.filter((s) => !s.dead);
    for (const q of this.parts) { q.t += dt; q.vy += q.g * dt; if (q.dr) { q.vx += (this.wind * 26 - q.vx) * dt * q.dr; q.vy = Math.min(q.vy, 26); q.x += Math.sin(this.t * 2 + q.sw) * 14 * dt; } q.x += q.vx * dt; q.y += q.vy * dt; if (q.col && q.g > 0 && !q.dr && this.solid(Math.floor(q.x / T), Math.floor(q.y / T))) { q.y = Math.floor(q.y / T) * T - .1; q.vy *= -.35; q.vx *= .6; } } this.parts = this.parts.filter((q) => q.t < q.d);
    for (const i of this.items) { i.t += dt; const p = this.p; if (i.t > (i.wait ?? .55) && !p.dead && !i.still) { const dx = p.x - i.x, dy = p.y - 24 - i.y, d = Math.hypot(dx, dy); if (d < (i.mag || 70)) { i.x += dx / d * 230 * dt; i.y += dy / d * 230 * dt; if (d < 14) { i.dead = 1; this.snd(i.coin ? 'coin' : 'pickup', .6, 1 + this.r() * .1); if (!i.coin && !i.quiet) this.toast(i.name, i.id); this.onpick && this.onpick(i); } continue; } } this.move(i, dt); if (i.ground) { i.vx *= Math.exp(-dt * 9); if (i.bounce && i.was === false) { i.vy = -i.bounce; i.bounce *= .5; if (i.bounce < 25) i.bounce = 0; } } } this.items = this.items.filter((i) => !i.dead);
    for (const f of this.floats) { f.t += dt; f.y -= 30 * dt * (f.v ?? 1); } this.floats = this.floats.filter((f) => f.t < f.d); for (const q of this.toasts) q.t += dt; this.toasts = this.toasts.filter((q) => q.t < 3.2); if (this.death) this.death.t += dt; this.flash = Math.max(0, this.flash - dt * 2.4);
    if (this.weather === 'petal' && this.r() < dt * 15) this.parts.push({ x: c.x + this.r() * 900 - 60, y: c.y - 10 + this.r() * 180, vx: 20, vy: 8, g: 14, c: ['#ffd9ea', '#e9cdfb', '#fff4fb'][this.r() * 3 | 0], s: 2, t: 0, d: 7, dr: 1.2, sw: this.r() * 6, col: false, k: 'petal' }); if (this.weather === 'fly' && this.r() < dt * 7) this.parts.push({ x: c.x + this.r() * 860, y: c.y + 200 + this.r() * 200, vx: (this.r() - .5) * 16, vy: -5 - this.r() * 8, g: 0, c: '#ffe9a0', s: 2, t: 0, d: 5, sw: this.r() * 6, col: false, k: 'fly', glow: 1 });
    // 镜头：跟着人，不出地图
    { const vw = 2560 / c.z, vh = 1440 / c.z, f = c.lock || this.p, tx = (c.lock ? f.x : f.x + (f.dir || 1) * 14) - vw * c.ax, ty = (c.lock ? f.y : f.y - 30) - vh * c.ay, k = c.init ? 1 - Math.exp(-dt * c.k) : 1; c.init = 1; c.x += (tx - c.x) * k; c.y += (ty - c.y) * k; if (!c.free) { c.x = clamp(c.x, 0, Math.max(0, this.W * T - vw)); c.y = clamp(c.y, c.minY ?? -600, Math.max(0, this.H * T - vh)); } c.sh *= Math.exp(-dt * 7); }
    this.mouse.x = c.x + this.mouse.sx / c.z; this.mouse.y = c.y + this.mouse.sy / c.z;
  }
  stepProp(q, dt) {
    q.t = (q.t || 0) + dt; if (q.phys) { q.vx = q.vx || 0; this.move(q, dt); if (q.ground) q.vx *= .8; }
    if (q.k === 'tree') { q.shk = Math.max(0, (q.shk || 0) - dt * 3); if (q.a0 !== undefined) { // 正在倒
      q.av += (.9 + Math.sin(Math.min(Math.abs(q.a), 1.5)) * 5.4) * dt * (q.fast || 1); q.a += q.av * dt * q.fall; if (Math.abs(q.a) >= (q.stop || 1.5)) { q.a = q.fall * (q.stop || 1.5); q.a0 = undefined; q.down = 0; this.snd('timber'); this.shake(11); const X = q.x + q.fall * 74; this.puff(X, q.y - 10, 40, { c: q.leaf || ['#7cbf86', '#4f9474', '#c3e8a4'], v: 130, up: 60, w: 90, h: 24, s: 3, d: 1.2 }); this.puff(X, q.y - 2, 14, { c: ['#d9c8b0', '#b8a28c'], v: 90, up: 10, w: 120, h: 4, g: 60, d: .8 }); q.onfall && q.onfall(X); } } else if (q.down !== undefined) { q.down += dt; if (q.down > (q.stay ?? 1.1)) { q.gone = 1; for (let i = 0; i < 5; i++) this.drop('木头', q.x + q.fall * (24 + i * 18), q.y - 12, { id: 'wood' }); this.props.push({ k: 'stump', x: q.x, y: q.y }); this.puff(q.x + q.fall * 60, q.y - 10, 20, { c: ['#fff', '#d8b08a'], v: 60, w: 110, h: 14, g: 40 }); } } }
    if (q.k === 'door') { q.o = clamp((q.o || 0) + (q.open ? 1 : -1) * dt * 7); }
  }
}

// ───── 主角 ─────
export class Player {
  constructor(g) { this.g0 = g; Object.assign(this, { x: 100, y: 100, vx: 0, vy: 0, w: 16, h: 42, dir: 1, hp: 100, max: 100, dead: 0, inv: 0, sw: 0, dist: 0, item: '', speed: 104, jumpV: 332, skin: 'aria', at: 0 }); this.onland = (v) => { g.snd('land', Math.min(1, v / 420)); g.puff(this.x, this.y - 1, 5, { c: ['#e9dccb', '#cdbba8'], v: 50, a0: 3.3, a1: 6.1, g: 60, d: .4 }); }; }
  step(dt) {
    const g = this.g0, i = g.inp; this.at += dt; if (this.dead) return; this.inv = Math.max(0, this.inv - dt); this.hurtT = Math.max(0, (this.hurtT || 0) - dt); if (this.pose || this.held) { if (!this.held) { this.vx = 0; g.move(this, dt); } return; }
    const ax = (i.right ? 1 : 0) - (i.left ? 1 : 0), acc = this.ground ? 900 : 620; if (this.hurtT <= 0) { if (ax) { this.vx = clamp(this.vx + ax * acc * dt, -this.speed, this.speed); if (!(this.sw > 0) && !this.aim) this.dir = ax; } else this.vx -= clamp(this.vx, -acc * dt, acc * dt); }
    if (i.jump && this.ground) { this.vy = -this.jumpV * (this.jk || 1); this.ground = false; g.snd('jump', .8); this.jh = .22; this.onjump && this.onjump(); } if (this.jh > 0) { this.jh -= dt; if (!i.jump && this.vy < -150) { this.vy *= .5; this.jh = 0; } } this.down = !!i.down;
    this.glide = !!(i.up && !this.ground && this.vy > 20 && this.canGlide); this.maxFall = this.glide ? 62 : 520; if (this.glide) { this.vy = Math.min(this.vy, lerp(this.vy, 62, 1 - Math.exp(-dt * 6))); if (ax) this.vx = clamp(this.vx + ax * 300 * dt, -150, 150); }
    const x0 = this.x; g.move(this, dt); this.dist += Math.abs(this.x - x0); if (this.ground && Math.abs(this.vx) > 20) { const s = Math.floor(this.dist / 26); if (s !== this.sn) { this.sn = s; g.snd('step_grass', .35, .9 + (s % 3) * .08); } }
    if (this.sw > 0) this.sw = Math.max(0, this.sw - dt / (this.swT || .3)); if (g.mouse.down && this.item && this.sw <= 0 && !this.aim) { this.sw = 1; this.hitDone = false; this.dir = g.mouse.x < this.x ? -1 : 1; g.snd('swoosh', .5, 1.1); } if (this.sw > 0 && this.sw < .55 && !this.hitDone) { this.hitDone = true; this.use(); } if (this.aim) this.dir = g.mouse.x < this.x ? -1 : 1;
  }
  use() {
    const g = this.g0, m = g.mouse, mx = m.x, my = m.y; if (this.item === 'axe') { for (const q of g.props) if (q.k === 'tree' && q.a0 === undefined && q.down === undefined && Math.abs(q.x - mx) < 16 && Math.abs(q.x - this.x) < 60) { q.hp = (q.hp ?? 4) - 1; q.shk = 1; g.snd('chop'); g.puff(q.x + (this.x < q.x ? -7 : 7), my, 7, { c: ['#d8b08a', '#b58a6a', '#f0d8b4'], v: 90, s: 2 }); if (g.r() < .9) g.puff(q.x, q.y - 100, 4, { c: q.leaf || ['#7cbf86', '#c3e8a4'], v: 30, w: 70, h: 30, g: 60, d: 1.4 }); if (q.hp <= 0) { q.fall = q.to || (this.x < q.x ? 1 : -1); q.a = 0; q.av = 0; q.a0 = 0; g.snd('crack'); } g.onchop && g.onchop(q); return; } }
    if (this.item === 'pick') { const tx = Math.floor(mx / T), ty = Math.floor(my / T); if (g.solid(tx, ty) && Math.hypot(mx - this.x, my - this.y + 20) < 90) { const k = tx + ',' + ty; this.mine = this.mine && this.mine.k === k ? this.mine : { k, n: 0, x: tx, y: ty }; this.mine.n++; const need = g.get(tx, ty) >= 3 ? 3 : 2; if (this.mine.n >= need) { g.dig(tx, ty); this.mine = null; } else { g.snd(need > 2 ? 'dig_stone' : 'dig', .5); g.puff(mx, my, 4, { c: '#b79a86', v: 60 }); } } return; }
    if (this.item === 'parasol' || this.item === 'sword') { g.onhit && g.onhit(this); for (const e of g.mobs) if (e.take && Math.abs(e.x - (this.x + this.dir * 26)) < 34 && Math.abs(e.y - this.y + 10) < 44) e.take(12 + (g.r() * 5 | 0), this.dir); if (g.boss) g.boss.melee(this); }
  }
}

// ───── 怪物和伙伴 ─────
class Mob { constructor(g, x, y, o) { Object.assign(this, { g0: g, x, y: y ?? g.ground(x), vx: 0, vy: 0, w: 16, h: 20, dir: -1, at: g.r() * 3, hp: 30 }, o); } step(dt) { this.at += dt; this.g0.move(this, dt); if (this.say && (this.say.t += dt) > this.say.d) this.say = null; } talk(text, d = 2.2) { this.say = { text, t: 0, d }; return this; } }
export class Slime extends Mob {
  constructor(g, x, y, o = {}) { super(g, x, y, { k: 'slime', w: 22, h: 18, hp: 24, hop: .6 + g.r() * .5, ...o }); }
  step(dt) { super.step(dt); const g = this.g0, p = g.p; if (this.ground) { this.vx *= Math.exp(-dt * 12); if (!this.was) { this.sq = 1; if (!this.mute) g.snd('squash', .35, 1 + g.r() * .2); } this.hop -= dt; if (this.hop < 0 && !this.calm) { this.hop = .8 + g.r() * .7; this.vy = -190 - g.r() * 60; const d = this.to !== undefined ? this.to - this.x : p.x - this.x; this.dir = Math.sign(d) || 1; this.vx = this.dir * (40 + g.r() * 26); if (!this.mute) g.snd('boing', .35, .9 + g.r() * .3); } } this.sq = Math.max(0, (this.sq || 0) - dt * 4); this.fl = Math.max(0, (this.fl || 0) - dt * 5); if (this.atk && !p.dead && Math.abs(p.x - this.x) < 18 && Math.abs(p.y - 20 - this.y + 8) < 30) g.hurt(this.atk, Math.sign(p.x - this.x)); }
  take(n, dir) { const g = this.g0; this.fl = 1; this.vx = dir * 90; this.vy = -120; g.float(n, this.x, this.y - 28); g.snd('squash', .8); g.puff(this.x, this.y - 8, 8, { c: ['#8fe3a2', '#5cc07e', '#d8ffe0'], v: 90 }); if (g.onslime) return g.onslime(this, n, dir); this.hp -= n; if (this.hp <= 0) { this.gone = 1; g.snd('pop'); g.puff(this.x, this.y - 8, 18, { c: ['#8fe3a2', '#5cc07e', '#d8ffe0'], v: 120, s: 3 }); g.drop('凝胶', this.x, this.y - 8, { id: 'gel' }); } }
}
export class Zombie extends Mob {
  constructor(g, x, y, o = {}) { super(g, x, y, { k: 'zombie', w: 14, h: 44, v: 0, st: 'walk', sp: 24, ...o }); }
  step(dt) { if (this.st === 'sit') { this.at += dt; return; } if (this.st === 'walk' && this.to !== undefined) { const d = this.to - this.x; if (Math.abs(d) < 3) { this.vx = 0; if (this.then) { const f = this.then; this.then = null; f(this); } } else { this.dir = Math.sign(d); this.vx = this.dir * this.sp; } } else this.vx = 0; super.step(dt); if (this.st === 'knock') { this.kn = (this.kn || 0) + dt; } }
}
export class Npc extends Mob {
  constructor(g, x, y, o = {}) { super(g, x, y, { w: 14, h: 42, sp: 46, ...o }); }
  step(dt) { if (this.to !== undefined) { const d = this.to - this.x; if (Math.abs(d) < 2) { this.vx = 0; this.to = undefined; if (this.then) { const f = this.then; this.then = null; f(this); } } else { this.dir = Math.sign(d); this.vx = this.dir * this.sp; } } else this.vx = 0; super.step(dt); }
}
export class Bunny extends Mob {
  constructor(g, x, y, o = {}) { super(g, x, y, { k: 'bunny', w: 12, h: 12, hop: .8, home: x, ...o }); }
  step(dt) { super.step(dt); if (this.ground) { this.vx = 0; this.hop -= dt; if (this.hop < 0 && !this.calm) { this.hop = 1 + this.g0.r() * 1.4; this.dir = this.x > this.home + 26 ? -1 : this.x < this.home - 26 ? 1 : this.g0.r() < .5 ? -1 : 1; this.vx = this.dir * 38; this.vy = -120; this.g0.snd('bunny', .15, 1); } } }
}
// 史莱姆堆：几百只一起挤。圆和圆互相推开，主角也在里面，会被顶上去
export class Heap {
  constructor(g, x0, x1, floor) { this.g0 = g; this.x0 = x0; this.x1 = x1; this.f = floor; this.q = []; this.r = 11; this.t = 0; }
  add(x, y, vx = 0, vy = 0) { this.q.push({ x, y, px: x - vx / 60, py: y - vy / 60, s: 0, d: this.g0.r() < .5 ? 1 : -1, a: this.g0.r() * 6 }); }
  double(n = this.q.length) { const g = this.g0, L = this.q.slice(0, n); for (const q of L) { this.add(q.x + (g.r() - .5) * 8, q.y - 6, (g.r() - .5) * 160, -120 - g.r() * 120); q.s = .3; } }
  step(dt) { this.t += dt; const Q = this.q, R = this.r, p = this.g0.p, h = R * 2.2, G = 1500 * dt * dt; for (const q of Q) { const vx = (q.x - q.px) * .985, vy = (q.y - q.py) * .985; q.px = q.x; q.py = q.y; q.x += clamp(vx, -7, 7); q.y += clamp(vy, -9, 7) + G; q.s = Math.min(1, q.s + dt * 5); } const me = p.riding ? { x: p.x, y: p.y - 14, px: p.x, py: p.y - 14, r: 15, me: 1 } : null;
    for (let it = 0; it < 5; it++) { const M = new Map(), key = (x, y) => (Math.floor(x / h) + 500) * 4096 + Math.floor(y / h) + 500; for (const q of Q) { const k = key(q.x, q.y); let l = M.get(k); if (!l) M.set(k, (l = [])); l.push(q); } const sep = (a, b, ra, rb, wa) => { const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, m = ra + rb; if (d2 >= m * m || d2 < 1e-6) return; const d = Math.sqrt(d2), u = (m - d) / d; a.x -= dx * u * wa; a.y -= dy * u * wa; b.x += dx * u * (1 - wa); b.y += dy * u * (1 - wa); };
      for (const q of Q) { const ra = R * (.5 + .5 * q.s), cx = Math.floor(q.x / h), cy = Math.floor(q.y / h); for (let j = 0; j < 2; j++) for (let i = -1; i < 2; i++) { if (!j && i < 0) continue; const l = M.get((cx + i + 500) * 4096 + cy + j + 500); if (l) for (const o of l) if (o !== q && (i || j || o.a > q.a)) sep(q, o, ra, R * (.5 + .5 * o.s), .5); } if (me && this.t < 1e9 && !p.top) sep(me, q, me.r, ra, .12); }
      for (const q of Q) { q.x = clamp(q.x, this.x0 + R, this.x1 - R); if (q.y > this.f - R) { q.y = this.f - R; q.px = lerp(q.px, q.x, .3); } } if (me) { me.y = Math.min(me.y, this.f - 14); me.x = clamp(me.x, this.x0 + 40, this.x1 - 40); } }
    if (me) { p.held = 1; const ty = me.y + 14; p.vy = 0; p.x += (me.x - p.x) * .25; p.y += (ty - p.y) * .35; let top = 1e9; for (const q of Q) if (Math.abs(q.x - p.x) < 13) top = Math.min(top, q.y - R); if (top < 1e8) p.y += (top + 2 - p.y) * Math.min(1, dt * (p.y > top ? 3.4 : 5)); } }
}
