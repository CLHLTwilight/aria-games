// 晚安庭院 · 第二夜的画面。接在 paint.js 后面载入，把 Paint 换成会画这些的版本。只读 G，不改规则；前三关的画法不变。
(function (root) {
'use strict';
const { TUNE, WILD: W, clamp } = root.TD, S = root.STAGE, X = S.X, Y = S.Y, { sin, cos, abs, max, min, floor, round, PI, hypot } = Math, TAU = PI * 2;
const lerp = (a, b, u) => a + (b - a) * u, ease = (u) => 1 - (1 - u) * (1 - u), inout = (u) => u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), hump = (u) => sin(clamp(u) * PI), INK = '#120c22', CREAM = '#fff3cf', FOOT = .5 + S.foot;
const lights0 = S.lights; S.lights = (G, V) => { const L = lights0(G); if (V && V.glows) for (const g of V.glows) L.push(g); return L; };          // 沟里的火、篝火这类一闪而过的光
// 开会那张画里，每个影子的外框（320×180 的坐标），让他们各自动一下
const FOLK = [['chief', 198, 48, 64, 72], ['flag', 181, 54, 42, 32], ['smoker', 208, 120, 54, 49], ['umb', 257, 92, 55, 71], ['march', 50, 52, 40, 78], ['digger', 3, 107, 58, 58], ['note', 64, 125, 54, 45]];

// 蜗牛每一关从哪里开始爬（脚底中点）：高度跟着院子走，前院 263、水池 305、后院 308
const SNAIL = { 1: [556, 263], 2: [470, 305], 3: [392, 308], 4: [276, 263], 5: [190, 308], 6: [104, 305] };

class Night extends root.Paint {
  reset() { super.reset(); this.cells = []; this.glows = []; this.sq = {}; this.gotT = -9; this.digKey = ''; this.lines = null; }
  yard(G) { return G.L.yard || super.yard(G); }
  isLast(G) { return G.level > 10 || !G.wild ? super.isLast(G) : G.level === 3 ? 1 : G.level === 6 ? 2 : 0; }      // 第三晚那杯是凉的；最后一晚，终于是热的
  words(G, win) { if (!win || !G.wild || G.level > 10) return super.words(G, win); return G.level === 3 ? ['茶凉了', '第二夜', 34] : G.level === 6 ? ['茶还热着', '从头再玩', 30] : super.words(G, win); }
  layout(w, h, dpr) { // 手上有哨子时，多一个按钮
    super.layout(w, h, dpr); const B = this.buttons, s = this.s, sw = B.find((q) => q.k === 'swing').px, tk = B.find((q) => q.k === 'take').px, q = this.touch ? { k: 'blow', round: 1, x: sw.x - 58, y: sw.y + 14, w: 50, h: 50 } : { k: 'blow', x: tk.x + 43, y: tk.y, w: 40, h: 40 }; B.push({ ...q, x: q.x * s / dpr, y: q.y * s / dpr, w: q.w * s / dpr, h: q.h * s / dpr, px: q });
  }
  // 画一只影子：描边、本体、被灯照到的边。过场里用
  ink(c, name, fr, x, y, o = {}) { const s = this.A[name]; if (!s) return; const q = { raw: 1, flip: o.flip, sx: o.sx, sy: o.sy }; if (!o.bare) this.blob(c, x, o.floor ?? y, 13, .42); for (const [i, j] of [[-1, 0], [1, 0], [0, -1]]) this.spr(c, name, fr, x + i, y + j, { ...q, how: 'edge' }); this.spr(c, name, fr, x, y, q); let [l, r] = this.rims(x, y - 4); if (o.flip) [l, r] = [r, l]; if (this.A[name + '_rl']) { this.spr(c, name + '_rl', fr, x, y, { ...q, a: l }); this.spr(c, name + '_rr', fr, x, y, { ...q, a: r }); } }
  has(k, n) { return this.A[k + '_' + n] ? k + '_' + n : 'walk_' + n; }
  loop(name, k) { const n = this.A[name]?.n || 1; return ((floor(k) % n) + n) % n; }
  huh(c, x, y, ch) { if (ch === '!') this.bang(c, x, y); else this.text(c, '?', x, y + 4); }

  // ── 影子此刻是什么姿势；返回 null 就照第一版画
  pose(f, G, st, x, y0, ph, has) {
    if (!G.n2) return null; const t = this.t, k = f.k, s = f.sq; if (f.boss) return f.coat ? this.coat(f, G, st, ph) : null; if (f.soak) return this.bath(f, st, G);
    if (G.show && !G.busy(f)) { const u = G.show.t - .25 - (f.id % 5) * .07, l = f.k === 'march' && f.sq.order === 'down'; return { name: l ? 'march_prone' : has('move'), fr: l ? 0 : 2, flip: f.x < G.show.f.x ? 1 : 0, after: (c, gx, gy) => { if (u > 0 && u < 1.5) this.huh(c, gx + 1, gy - 82, u < .5 ? '!' : '?'); } }; }
    if (f.lost > 0) { if (Math.random() < .3) this.bits.push({ t: 0, x: x - 10 + Math.random() * 20, y: y0 - 60 + Math.random() * 30, vx: -8 + Math.random() * 16, vy: 6, g: 40, d: .7, s: 1 + floor(Math.random() * 2), col: '#e6def2' }); const go = f.ld && f.lost < W.lost - .55; return { name: go ? has('move') : has('dizzy'), fr: go ? t * 9 : t * 5, how: 'flour', dx: go ? 0 : round(sin(t * 30) * 1.2) }; }
    if (G.busy(f)) { st.down = 0; return null; }
    if (f.bk) return this.backing(f, G, st, has, x);
    if (f.digging) { const fr = floor(t * 8) % 4; if (fr === 1 && st.dq !== 1) this.onsnd('dig', 1, f.x); if (fr === 2 && st.dq !== 2) { for (let i = 0; i < 9; i++) this.bits.push({ t: 0, x: x + 4, y: y0 - 14, vx: 30 + Math.random() * 80, vy: -90 - Math.random() * 70, d: .5 + Math.random() * .3, g: 420, s: 1 + floor(Math.random() * 2), col: ['#5a4636', '#7a5f48', '#3b2e2a'][floor(Math.random() * 3)] }); } st.dq = fr; const deep = G.low(f) ? 1 : 0; return { name: 'digger_dig', fr, dy: deep * 9, cut: deep ? 2 : undefined, bare: deep }; }
    if (f.hid || (G.low(f) && !f.turn)) { const peek = f.hid && f.hidT % 2.2 > 1.5 ? 5 : 0; return { name: has('move'), fr: 2, dy: 17 - peek, cut: 1, bare: 1 }; }
    if (f.arm > 0) { const u = 1 - f.arm / W.arm; return { name: 'smoker_raise', fr: u < .35 ? 0 : 1, em: .45 + .55 * clamp(u * 1.4), dx: u > .5 && sin(t * 70) > 0 ? 1 : 0 }; } if (f.threw > 0) return { name: 'smoker_throw', fr: f.threw > .18 ? 0 : 1 };
    if (k === 'chief') {
      if (s.order === 'free') return null; if (f.blow > 0) { const n = f.blasts || 1, q = (1 - f.blow / (.4 + n * .2)) * (n + .3); st.point = n === 1 ? t : 0; return { name: 'chief_blow', fr: q < .3 ? 0 : (q - .3) % 1 < .72 ? 2 : 1 }; }
      if (t - (st.point || -9) < .75) return { name: 'chief_point', fr: t - st.point < .1 ? 0 : 1 }; return f.still ? { name: 'chief_move', fr: 2, dy: sin(t * 2.4) > .6 ? -1 : 0 } : { name: 'chief_move', fr: ph };
    }
    if (k !== 'march') return f.rush > 0 && !(f.tell > 0) && !(f.rest > 0) ? { name: has('move'), fr: ph * 1.15, dy: -abs(round(sin(t * 16) * 3)) } : null;
    if (s.order === 'panic') return { name: 'march_move', fr: t * 16 + f.id, flip: f.pn && f.pn.vx > 0 && !f.turn ? 1 : 0, dy: -abs(round(sin(t * 15 + f.id) * 3)), after: (c, gx, gy) => this.sweat(c, gx, gy, f.id) };
    if (f.tell > 0 || f.rest > 0) return null; if (s.order === 'free') return { name: 'march_move', fr: ph }; if (s.order === 'stop') { st.down = 0; return { name: 'march_move', fr: 2 }; }
    const w = s.walk * 56; if (s.order === 'down') { if (!st.down) { st.down = t; if (Math.random() < .6) this.fx.push({ k: 'dust', x: x - 8, y: y0, t: 0, d: .35 }); } const u = (t - st.down) / .13; return u < 1 ? { name: 'march_prone', fr: 0, dy: -round((1 - u) * 14), wide: 26 } : { name: 'march_crawl', fr: w / 22 * 4, wide: 28 }; }
    if (st.down) { st.down = 0; st.up = t; } const u = clamp((t - (st.up ?? -9)) / .2); return { name: 'march_move', fr: w / 52 * 6, dy: u < 1 ? -round(hump(u) * 9) : 0 };
  }
  sweat(c, x, y, id) { const a = (this.t * 2.4 + id * .37) % 1; c.fillStyle = '#bfe3ff'; c.globalAlpha = 1 - a; for (const d of [-1, 1]) c.fillRect(round(x + d * (9 + a * 9)), round(y - 62 - a * 7), 2, 2); c.globalAlpha = 1; }
  // 艾莉娅吹了哨子：声音传到谁，谁就一愣；然后一起向后转，正步走回去；走着走着觉得不对
  backing(f, G, st, has, x) {
    const B = G.back; if (!B) return { name: has('move'), fr: 2 }; const t = B.t, a = W.halt, b = a + W.back, hit = hypot(f.x - (this.blowAt || [4, 2])[0], f.row - (this.blowAt || [4, 2])[1]) / 13, mark = (ch, u) => (c, gx, gy) => { if (u > 0 && u < 1) this.huh(c, gx + 1, gy - 82 - round(hump(min(1, u * 5) * .5) * 5), ch); };
    if (f.k === 'chief') return t < a ? { name: 'chief_move', fr: 2, after: mark('!', (t - hit) / .7) } : { name: 'chief_point', fr: floor(this.t * 7) % 2, dy: -abs(round(sin(this.t * 14) * 3)), after: (c, gx, gy) => this.sweat(c, gx, gy, 3) };         // 真的指挥官在一旁急得直跳
    if (t < a) { const u = (t - hit) / .75; return { name: has('move'), fr: 2, dy: u > 0 && u < .25 ? -round(hump(u * 4) * 5) : 0, after: mark('!', u) }; } if (t < b) { const d = (t - a) * f.v * W.backV * 56; return { name: has('move'), fr: d / (this.A[has('move')].stride || 42) * 6, flip: 1, dy: t - a < .12 ? -3 : 0 }; }
    const u = (t - b) / W.look; return { name: has('move'), fr: 2, flip: u < .45 ? 1 : 0, after: mark('?', (u - .12) / .8) };
  }
  bath(f, st, G) { // 泡在热茶里：头上顶着小毛巾，一起一伏
    const s = f.soak, u = f.climb > 0 ? 1 - f.climb / W.climb : 0, base = Y(s.r) + 30, y0 = Y(f.y + FOOT), k = f.k === 'run' ? 'run' : f.umb ? 'umb' : 'walk'; if (f.climb > 0) { const fr = min(2, floor(u * 3)); return { name: 'soak_climb', fr, dy: (fr < 2 ? base : Y(s.r) + 38) - y0, bare: 1, nostar: 1, noumb: 1 }; }
    if (s.t < 1.25 && (st.first ??= G.count.soaked === 1 ? 1 : 0)) { const x1 = X(s.c + 1) + 4, u = s.t, dip = u > .5 && u < 1.05, name = dip ? 'march_move' : k === 'run' ? 'run_move' : 'walk_move'; if (dip && !st.dip) { st.dip = 1; this.onsnd('dip', 1, f.x); } return { name: dip ? 'walk_move' : name, fr: dip ? 0 : k === 'run' ? 5 : 2, dx: x1 - X(f.x) + (dip ? -7 + (u > .8 && sin(this.t * 50) > 0 ? 1 : 0) : 0), dy: dip ? -2 : 0, bare: 1, noumb: 1, after: (c, gx, gy) => { if (dip) for (let q = 0; q < 2; q++) { const a = ((u - .5) * 2.2 + q * .5) % 1, r = 3 + a * 9; c.globalAlpha = (1 - a) * .9; c.fillStyle = '#ffe3cf'; for (let i = 0; i < 14; i++) { const w = i / 14 * TAU; c.fillRect(round(gx - 17 + cos(w) * r), round(gy - 1 + sin(w) * r * .4), 1, 1); } c.globalAlpha = 1; } } }; }
    const s0 = st.first ? 1.25 : 0, v = clamp((s.t - s0) / .35); if (s.t < s0 + .4 && !st.plop) { st.plop = 1; this.fx.push({ k: 'spr', n: 'fx_splash', x: X(s.c + .5), y: base + 4, t: 0, d: .35 }); } return { name: 'soak_' + k, fr: this.t * 2.4 + f.id, dy: base - y0 + round(sin(this.t * 1.8 + f.id) * 1.2) - round((1 - v) * 12), bare: 1, nostar: 1, noumb: 1, after: (c, gx, gy) => this.comfy(c, gx, gy, f.id, s.t - s0) };
  }
  // 舒服：头顶一会儿冒个小音符，一会儿呼一口白气
  comfy(c, x, y, id, t) {
    if (t < .8) return; const q = (t * .42 + id * .37) % 1, n = floor(t * .42 + id * .37) + id; if (q > .62) return; const u = q / .62, hx = round(x + 8 + sin(u * 6) * 3), hy = round(y - 25 - u * 17); c.globalAlpha = u > .7 ? (1 - u) / .3 : 1;
    if (n % 2) { for (const [g, col] of [[1, INK], [0, CREAM]]) { c.fillStyle = col; c.fillRect(hx - g, hy + 4 - g, 3 + g * 2, 3 + g * 2); c.fillRect(hx + 2 - g, hy - 2 - g, 1 + g * 2, 7 + g * 2); c.fillRect(hx + 3 - g, hy - 1 - g, 2 + g * 2, 1 + g * 2); } } else { c.fillStyle = '#efe9ff'; for (const [i, j, r] of [[0, 2, 2], [4, 0, 3], [8, 3, 2]]) this.disc(c, hx - 4 + i, hy + j, r * (.6 + u * .5), '#efe9ff'); } c.globalAlpha = 1;
  }
  // 大衣：三只叠着 → 两只 → 一只
  coat(f, G, st, ph) {
    const t = this.t, sh = G.show && G.show.f === f ? G.show : null, stars = (top, r, dx = 0) => (c, gx, gy) => { for (let i = 0; i < 3; i++) { const a = t * 5 + i * TAU / 3; this.spr(c, 'star', t * 8 + i, gx + dx + cos(a) * r, gy - top + sin(a) * r * .3); } };
    if (sh) { const u = sh.t; return { name: 'boss_open', fr: u < .3 ? 0 : u < .55 ? 1 : 1 + floor(u * 9) % 2, wide: 60 }; }
    if (f.coat === 3) { if (!f.opened || !(f.star > 0)) return null; const u = f.star; return { name: 'boss_open', fr: u < .25 ? 0 : 1 + floor(t * 9) % 2, nostar: 1, wide: 60, after: stars(150, 24) }; }
    if (f.coat === 2) {
      const since = this.slamT === undefined ? 9 : t - this.slamT, q = ph * 26 / 70; if (f.star > 0) return { name: 'boss2_move', fr: 1, dx: round(sin(t * 9) * 2), nostar: 1, wide: 36, after: stars(116, 18) };
      if (f.tell > 0) { const u = 1 - f.tell / f.tellMax, em = clamp(u * 1.5) * .8 + .2 * abs(sin(t * 16)); return f.tell < .07 ? { name: 'boss2_slam', fr: 0, em } : u < .4 ? { name: 'boss2_lift', fr: floor(u / .4 * 3), em } : { name: 'boss2_hold', fr: t * 14, em, dx: sin(t * 60) > 0 ? 1 : 0 }; }
      if (since < .62) return { name: 'boss2_slam', fr: since < .3 ? 1 : 2 }; return { name: 'boss2_move', fr: q, wide: 36 };
    }
    if (f.star > 0) return { name: 'boss1_sit', fr: 0, nostar: 1, wide: 26, after: stars(74, 12, 4) }; if (f.sit > 0) return { name: 'boss1_sit', fr: f.sit > W.sit - .4 ? 0 : 1, wide: 26, dy: f.sit <= W.sit - .4 && sin(t * 7) > 0 ? 1 : 0, after: (c, gx, gy) => this.sweat(c, gx - 4, gy + 6, 1) };
    if (f.tryT > 0) { const u = 1 - f.tryT / W.tryT; return { name: 'boss1_try', fr: u < .18 ? 0 : u > .9 ? 3 : 1 + floor(t * 9) % 2, dx: u > .2 && sin(t * 55) > 0 ? 1 : 0, wide: 26, after: (c, gx, gy) => this.sweat(c, gx, gy + 4, 2) }; } return { name: 'boss1_drag', fr: ph, wide: 26 };
  }

  // ── 规则里发生的事
  feed(ev) {
    const add = (o) => this.fx.push({ t: 0, d: .4, ...o }), bit = (n, x, y, f) => { for (let i = 0; i < n; i++) this.bits.push({ t: 0, x, y, vx: 0, vy: 0, g: 160, d: .5, s: 1, col: '#fff', ...f(i) }); }, R = Math.random; super.feed(ev.filter((e) => !(e.k === 'kill' && e.coat)));
    for (const e of ev) { const x = X(e.x || 0), y = Y(e.y || 0), foot = y + S.ch * S.foot, k = e.k;
      if (k === 'whistle') for (let i = 0; i < e.n; i++) add({ k: 'spr', n: 'fx_blow', x: x - 20, y: foot - 51, d: .26, wait: .14 + i * .22 });
      else if (k === 'blow') { this.blowAt = [e.x, e.y - .5]; for (let i = 0; i < 3; i++) add({ k: 'ring', x: x + 16, y: foot - 40, d: .85, wait: i * .13 }); this.shake = max(this.shake, 1); }
      else if (k === 'gotWhistle') { this.gotT = this.t; bit(10, x, foot - 10, () => ({ vx: -40 + R() * 80, vy: -70 - R() * 50, d: .5 + R() * .3, col: CREAM })); }
      else if (k === 'drop') this.dropT = this.t; else if (k === 'panic') { this.shake = max(this.shake, 1.2); } else if (k === 'bump') { add({ k: 'spr', n: 'fx_hit', x, y: y - 8, d: .16 }); bit(8, x, y - 14, () => ({ vx: -70 + R() * 140, vy: -60 - R() * 40, d: .35, col: '#fff8e6' })); }
      else if (k === 'ducked') this.shake = max(this.shake, .6);
      else if (k === 'dug') { add({ k: 'dust', x, y: foot, big: 1 }); bit(12, x, y, () => ({ vx: -80 + R() * 160, vy: -90 - R() * 60, d: .5 + R() * .3, g: 420, s: 1 + floor(R() * 2), col: ['#5a4636', '#7a5f48'][floor(R() * 2)] })); }
      else if (k === 'fire') { const s = this.A.fx_trench_fire; add({ k: 'tfire', x: X(floor(e.x)) + 28, y: Y(floor(e.y)) + 30, a: Y(e.a) - 8, b: Y(e.b + 1) + 4, d: .8, s }); this.glows.push({ k: 'orb', x, y: (Y(e.a) + Y(e.b + 1)) / 2, rx: 120, ry: 50 + 34 * (e.b - e.a), p: 1, t: 0, d: .8, fire: 1 }); for (let r = e.a; r <= e.b; r++) bit(9, x, Y(r) + 26, () => ({ vx: -30 + R() * 60, vy: -120 - R() * 90, d: .5 + R() * .5, g: 90, col: ['#ffe0b8', '#ffa99a', '#fffbe8'][floor(R() * 3)], s: 1 + floor(R() * 2) })); }
      else if (k === 'fizz') add({ k: 'spr', n: 'tea_steam', x, y: foot, d: .8 }); else if (k === 'rush') { for (let i = -1; i <= 1; i++) add({ k: 'dust', x, y: y + i * 30, big: 1 }); this.shake = max(this.shake, 1); }
      else if (k === 'puff') { add({ k: 'spr', n: 'fx_flour', x, y: foot, d: .32 }); bit(e.own ? 26 : 14, x, foot - (e.own ? 52 : 10), () => ({ vx: -80 + R() * 160, vy: -70 - R() * 70, d: .5 + R() * .6, g: 90, s: 1 + floor(R() * 2), col: ['#f1ecf8', '#cfc6e2'][floor(R() * 2)] })); }
      else if (k === 'coat') { this.shake = 2.6; bit(20, x, y - 60, () => ({ vx: -130 + R() * 260, vy: -60 - R() * 50, d: .6 + R() * .4, g: 60, col: ['#4d3f7c', '#2a2350', '#c9a24a'][floor(R() * 3)], s: 2 })); }
      else if (k === 'fall') { add({ k: 'dust', x: x - 42, y: Y(floor(e.y) + FOOT), big: 1 }); this.shake = max(this.shake, 2); } else if (k === 'sit') { add({ k: 'dust', x, y: foot, big: 1 }); this.shake = max(this.shake, 1.4); }
      else if (k === 'kill' && e.coat) { add({ k: 'empty', x, y: Y(e.y + 1) + S.ch * S.foot, d: 1.6 }); bit(30, x, y + 30, () => ({ vx: -26 + R() * 52, vy: -40 - R() * 34, d: .7 + R() * .8, g: -14, col: R() < .4 ? '#fff3b0' : '#2a2350', s: R() < .5 ? 2 : 1, fly: 1 })); }
    }
  }
  effects(c, G, dt, top) {
    if (top) for (const f of this.fx) { if (f.wait > 0) continue; const u = clamp(f.t / f.d);
      if (f.k === 'ring') { const r = 10 + 420 * u, n = round(r * 2.2); c.globalAlpha = (1 - u) * .95; for (let i = 0; i < n; i++) { const a = i / n * TAU; c.fillStyle = i % 5 ? CREAM : '#c9a9ff'; c.fillRect(round(f.x + cos(a) * r), round(f.y + sin(a) * r * .72), 2, 2); } c.globalAlpha = 1; }
      if (f.k === 'tfire' && f.s) { c.save(); c.beginPath(); c.rect(f.x - 60, f.a, 120, f.b - f.a); c.clip(); this.spr(c, 'fx_trench_fire', floor(u * 7.99), f.x, f.y, { raw: 1 }); c.restore(); }
      if (f.k === 'empty') { if (u < .55) this.ink(c, 'boss1_sit', 1, f.x, f.y, { floor: f.y }); else this.melt(c, 'boss1_sit', 1, f.x, f.y, (u - .55) / .45, 0); } }
    super.effects(c, G, dt, top);
  }

  // ── 地面：战壕画进两张底图里，跟院子一起受光
  bake(G) {
    const k0 = this.bakeKey; super.bake(G); if (!G.n2) return; const fr = floor(this.t * 3) % 2, cells = []; for (let c = 0; c < 9; c++) for (let r = 4; r >= 0; r--) { const dug = G.map[r][c] === 't', u = G.digs[c + ',' + r]; if (!dug && u === undefined) continue; const up = r > 0 && G.map[r - 1][c] === 't', dn = r < 4 && G.map[r + 1][c] === 't', tea = dug ? G.wet(c, r) : 0; cells.push([c, r, dug ? 0 : 1 + min(2, floor(u * 3)), up ? 1 : 0, dn ? 1 : 0, tea > .05 ? 1 + floor(tea * 7.99) : 0, tea > .05 ? fr : 0]); }
    const key = cells.join('|'); if (key === this.digKey && this.bakeKey === k0) return; const cols = new Set([...cells.map((q) => q[0]), ...(this.digKey ? this.digKey.split('|').map((q) => +q[0]) : [])]); this.digKey = key; if (!cells.length && !cols.size) return;
    for (const [cv, L] of [[this.night, ''], [this.lit, '_lit']]) { const g = cv.getContext('2d'), y = this.A['yard' + this.lv + L].img; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; for (const c of cols) { const x = X(c) - 10; g.drawImage(y, x, 44, 78, 290, x, 44, 78, 290); }
      this.dig(g, L, cells); }
    this.cells = cells;
  }
  dayOver(g) { if (this.last && this.last.n2 && this.cells && this.cells.length) this.dig(g, '_lit', this.cells); }                   // 天亮以后沟还在
  // 把沟一格一格画上去，从下往上
  dig(g, L, cells) {
      const part = (n, f, q, a = 1) => { const [c, r, , up, dn] = q; g.globalAlpha = a; if (!up && !dn) { for (const [p, y0, h] of [['top', -20, 44], ['bot', 24, 44]]) { g.save(); g.beginPath(); g.rect(X(c) - 10, Y(r) + y0, 78, h); g.clip(); this.spr(g, n + p + L, f, X(c), Y(r), { raw: 1, a }); g.restore(); } } else this.spr(g, n + (up ? dn ? 'mid' : 'bot' : 'top') + L, f, X(c), Y(r), { raw: 1, a }); g.globalAlpha = 1; };
      for (const q of cells) { if (q[2]) part('trench_dig_', q[2] - 1, q); else part('trench_', 0, q); if (q[5]) part('trench_tea_', q[6], q, min(1, q[5] / 8)); }
  }
  marks(c, G) { // 沟里的蜡烛会烧到哪：整条沟
    const I = G.items, pit = G.n2 ? I.filter((i) => i.k === 'candle' && G.g(i.c, i.r).low) : []; if (!pit.length) return super.marks(c, G); G.items = I.filter((i) => !pit.includes(i)); super.marks(c, G); G.items = I;
    for (const i of pit) { const K = G.comb(i.c, i.r), q = i.t / 0.9, x = X(K.c) + 5, y = Y(K.a) - 2, h = Y(K.b + 1) - y - 2; this.dith(c, x, y, 46, h, '#ffc3b4', 2 + 5 * q); c.fillStyle = '#ffd9cc'; const n = floor(this.t * 14) % 6; for (let k = -n; k < h; k += 6) { const p = max(0, k), l = min(3 + min(0, k), h - p); if (l > 0) { c.fillRect(x, round(y + p), 1, l); c.fillRect(x + 46, round(y + h - p - l), 1, l); } } }
  }
  light(G) { for (const g of this.glows) { g.t += 1 / 60; if (g.fire) g.p = max(0, 1 - g.t / g.d); } this.glows = this.glows.filter((g) => !g.d || g.t < g.d); return super.light(G); }
  under(c, G) {
    const t = this.t; this.snail(c, G); if (!G.n2) return;
    // 茶炉往沟里倒茶
    for (const i of G.items) if (i.k === 'stove' && i.pour) { const right = G.comb(i.c + 1, i.r), d = right ? 1 : -1, x0 = X(i.c + .5) + d * 10, y0 = Y(i.r + FOOT) - 26, x1 = X(i.c + (right ? 1 : 0)) + d * 8, y1 = Y(i.r) + 32; for (let k = 0; k <= 14; k++) { const u = k / 14, x = lerp(x0, x1, u), y = lerp(y0, y1, u * u), w = 2 + (sin(t * 22 + k) > .3 ? 1 : 0); c.fillStyle = k % 5 === floor(t * 20) % 5 ? '#e0a184' : '#a14f38'; c.fillRect(round(x), round(y), w, 3); } }
    // 教一次：这里可以放什么
    if (!this.scene) for (const q of G.tips()) { const x = X(q.c + .5), y = Y(q.r) + 20 + round(sin(t * 5) * 3), w = 52, h = 44; this.dith(c, X(q.c) + 2, Y(q.r) + 2, w, h, CREAM, 3 + 2 * sin(t * 5)); this.icon(c, 'icon_' + (q.n === 'swing' ? 'swing' : q.n === 4 ? 'candle' : 'stove'), x, y, { a: .85 }); }
  }
  // 从头到尾的小暗线：一只蜗牛也在往屋子爬，每一关近一点。不参加打架
  snail(c, G) {
    const q = SNAIL[G.level]; if (!q || !this.A.snail) return; const home = this.home6(G); if (home) { this.spr(c, 'snail_tea', this.t * 2, 70, 234); return; } const x = q[0] - 46 * clamp(G.t / G.endT), y = q[1], [a, b] = this.rims(x, y - 2), k = clamp(a + b + this.dayAt(x, y) * 2); this.spr(c, 'snail', this.t, x, y, { how: 'dim' }); if (k > .05) this.spr(c, 'snail', this.t, x, y, { a: k });
  }
  home6(G) { return G.level === 6 && G.wild && this.scene && this.scene.k === 'win' && this.A.snail_tea; }
  more(Q, c, G) {
    if (!G.n2) return; const t = this.t, A = this.A;
    for (const w of G.things) Q.push([w.y + S.foot, () => { const x = X(w.x), y = Y(w.y + S.foot), a = t - (this.dropT ?? -9), z = a < .7 ? abs(sin(a / .7 * PI * 2)) * 20 * (1 - a / .7) : abs(round(sin(t * 3) * 2)); this.blob(c, x, y, 7, .4); this.halo(c, x, y - 8 - z, 18, '255,243,207', .5 + .2 * sin(t * 5)); this.spr(c, 'whistle', t * 3, x, y - z); }]);
    for (const o of G.outs) Q.push([o.y + FOOT, () => { const u = o.t, x = X(o.x), y = Y(o.y + FOOT), land = clamp(u / .25); if (o.wet) { this.spr(c, 'walk_float', t * 4, x, y - 4 + round(sin(t * 5) * 1.4)); return; } this.ink(c, 'fallout', u < 1.2 ? 0 : u < 2.4 ? 1 : 2, x, y - round((1 - land) * 40 + hump(clamp((u - .25) / .16)) * 6) - (u > 2.4 ? abs(round(sin(u * 11) * 3)) : 0), { flip: u > 1.8 && u < 2.4 ? 1 : 0, floor: y }); }]);
    for (const f of G.foes) if (f.soak && !f.climb) Q.push([f.y + .82, () => this.spr(c, 'tea_steam', t * 6 + f.id, X(f.soak.c + .5) + 6, Y(f.soak.r) + 24, { a: .8 })]);
    if (this.scene && this.scene.k === 'off') this.crew(Q, c, G);
  }
  above(c, G) {
    if (!G.n2) return; const t = this.t, H = G.p; if (!this.scene && G.foes.some((f) => !f.soak && !f.hid && f.y + .5 > H.y && f.y + .5 - H.y < 1.25 && abs(f.x - H.x) < .75)) { c.globalAlpha = .5; this.seeThrough = 1; this.her(c, G); this.seeThrough = 0; c.globalAlpha = 1; }
    for (const b of G.bags) { const u = b.t / W.fly, x = X(lerp(b.x0, b.x1, u)), y = Y(b.r + FOOT) - lerp(47, 6, u) - hump(u) * 54; this.blob(c, x, Y(b.r + FOOT), 6, .35); this.spr(c, 'flour', t * 12, x, y); }
    for (const s of G.smokes) { const x = X(s.c + 1.5), y = Y(s.r + 1) - 12; if (s.out) { const u = clamp(s.out.t / W.fan); if (s.out.dir) this.spr(c, 'smoke_away', floor(u * 4.99), x, y, { raw: 1, a: u > .8 ? (1 - u) * 5 : 1 }); else this.melt(c, 'smoke_plain', floor(t * 5) % 4, x, y - round(u * 14), u, 0); continue; }
      const a = s.t < .25 ? 1 - s.t / .25 : s.t > W.smoke - 1.2 ? (s.t - W.smoke + 1.2) / 1.2 : 0, f = floor(t * 5) % 4; if (a > 0) this.melt(c, 'smoke_plain', f, x, y, a * .95, 0); else this.spr(c, 'smoke_plain', f, x, y, { raw: 1 });
      if (a < .5) for (const q of G.foes) if (!q.boss && q.row >= s.r && q.row < s.r + 2 && q.x > s.c && q.x < s.c + 3) this.spr(c, 'smoke_eyes', (t * .7 + q.id * .31) % 1 < .08 ? 1 : 0, X(q.x) - 2, Y(q.y + FOOT) - 46, { raw: 1 });
      const p = G.p; if (!this.scene && p.x > s.c - .2 && p.x < s.c + 3.2 && p.y > s.r - .1 && p.y < s.r + 2.2) { c.globalAlpha = .62; this.her(c, G); c.globalAlpha = 1; } }
    // 第一回：指挥官头上一个小箭头，提醒先打谁
    if (G.L.teach.chief && !G.used.chief && !G.count.chiefs && !this.scene) for (const f of G.foes) if (f.k === 'chief' && f.x < 9.6 && f.sq.order !== 'free') { const x = round(X(f.x)) - 2, y = round(Y(f.y + FOOT) - 104 + sin(t * 6) * 3); for (const [g, col] of [[1, INK], [0, CREAM]]) { c.fillStyle = col; for (let i = 0; i < 6; i++) c.fillRect(x - 5 + i - g, y + i - g, 11 - i * 2 + g * 2, 1 + g * 2); c.fillRect(x - 1 - g, y - 6 - g, 3 + g * 2, 6 + g * 2); } }
  }
  warn(c, G) { const seen = {}, q0 = G.warns; if (G.n2) { const L = q0.call(G).filter((w) => { const k = w.row + w.k; if (seen[k] || w.k === 'chief') return 0; return seen[k] = 1; }); G.warns = () => L; } super.warn(c, G); if (G.n2) delete G.warns; }

  // ── 艾莉娅吹哨子
  her(c, G) { const P = G.p; if (G.show) { const x = X(P.x), y = Y(P.y + S.foot), u = G.show.t, go = this.lastP && abs(x - this.lastP[0]) > .3; this.lastP = [x, y]; this.blob(c, x, y, 13, .45); this.spr(c, go ? 'aria_run_side' : 'ep1_aria_stand', go ? this.t * 12 : (u > 1.1 && u < 1.24) || (u > 1.4 && u < 1.54) ? 2 : 0, x, y, { raw: 1 }); return; } if (!(P.blow > .25)) return super.her(c, G); const x = X(P.x), y = Y(P.y + S.foot), u = 1 - P.blow, k = clamp(.68 + this.rims(x, y - 4).reduce((a, b) => a + b)); this.lastP = [x, y]; this.blob(c, x, y, 13, .45); const d = round(hump(u * 2.4) * 2); this.spr(c, 'ep1_aria_stand', 2, x, y - d, { raw: 1, how: 'soft' }); this.spr(c, 'ep1_aria_stand', 2, x, y - d, { raw: 1, a: k }); this.spr(c, 'whistle', 0, x + 16, y - 36 - d, { raw: 1, flip: 1 }); }
  hints(c, G) { const h = G.hint; if (h !== 'blow' && h !== 'right') return super.hints(c, G); this.glow = h === 'blow' ? 'blow' : 'swing'; const x = X(G.p.x), y = max(6 - this.sy, Y(G.p.y + S.foot) - 100 + round(sin(this.t * 6) * 2)); if (this.touch) { if (h === 'blow') this.spr(c, 'icon_whistle', 0, x, y + 6); else { this.spr(c, 'icon_swing', 0, x - 12, y + 6); this.disc(c, x + 14, y + 6, 10, INK); this.disc(c, x + 14, y + 6, 9, '#fff8e8'); c.fillStyle = '#33234f'; const ax = round(x) + 14, ay = round(y) + 6; for (let i = 0; i < 5; i++) c.fillRect(ax + 5 - i, ay - i, 1, i * 2 + 1); c.fillRect(ax - 5, ay - 1, 6, 3); } return; } if (h === 'blow') this.keycap(c, 'E', x, y); else { this.keycap(c, 'D', x - 20, y); this.keycap(c, '空格', x + 8, y); } }
  hud(c, G) {
    super.hud(c, G); if (!G.n2 || G.whistle < 1) return; const b = this.buttons.find((q) => q.k === 'blow'), q = b.px, nu = this.t - this.gotT, gl = this.glow === 'blow', dy = nu < .8 ? -round(abs(sin(nu * 8)) * 8 * (1 - nu)) : gl ? -round(abs(sin(this.t * 7)) * 3) : 0, y = q.y + dy; if (q.round) { this.disc(c, q.x + 25, y + 25, 25, INK); this.disc(c, q.x + 25, y + 25, 23, CREAM); this.disc(c, q.x + 25, y + 25, 21, '#3a2f66'); } else this.plate(c, q.x, y, q.w, q.h, { on: 1, edge: CREAM });
    this.spr(c, 'icon_whistle', 0, q.x + q.w / 2, y + q.h / 2 - (this.touch ? 0 : 4), G.back ? { how: 'dim' } : {}); if (!this.touch) { const w = 11, x = q.x + (q.w - w) / 2; c.fillStyle = INK; c.fillRect(round(x), y + q.h - 9, w, 11); c.fillStyle = '#6a5a9a'; c.fillRect(round(x) + 1, y + q.h - 8, w - 2, 9); this.text(c, 'E', q.x + q.w / 2 + .5, y + q.h - 3, { col: '#fff8e8', out: null }); } if (G.whistle > 1) this.text(c, G.whistle, q.x + q.w - 5, y + 7);
    if (nu < .9) for (let k = 0; k < 8; k++) { const a = k * PI / 4 + .4, r = 22 + ease(nu / .9) * 16; this.spr(c, 'star', this.t * 9 + k, q.x + q.w / 2 + cos(a) * r, y + q.h / 2 + sin(a) * r, { a: 1 - nu / .9 }); }
  }

  // ── 过场：第四关开头先放影子开会；第二夜天亮时，影子看看表，下班
  begin(k, G) {
    if (k === 'intro' && G.n2 && G.level === 4 && !this.met && this.A.meeting_bg) { this.met = 1; this.scene = { k: 'meeting', t: 0, lv: this.yard(G), said: {} }; return; } super.begin(k, G);
    if (k === 'win' && G.n2 && G.foes.length) { const s = this.scene; s.k = 'off'; s.nofoes = 1; s.act = this.roster(G); s.end = s.act.end; }
  }
  get busy() { return !!(this.scene && (this.scene.k === 'intro' || this.scene.k === 'meeting')); }
  get ready() { const s = this.scene; return !s || (s.k !== 'intro' && s.k !== 'meeting' && !!s.card); }
  skip() { const s = this.scene; if (s && s.k === 'meeting') { this.endMeet(); return true; } if (s && s.k === 'off') { this.dawn = 1; this.onsnd('bow', 1, 4); this.scene = { k: 'win', t: 1.5, lv: s.lv, said: {}, nofoes: 1 }; return true; } return super.skip(); }
  endMeet() { const lv = this.scene.lv; if (!this.scene.said.go) this.onsnd('meet_go', 1, 4); this.scene = { k: 'intro', t: 0, lv, said: {} }; }
  play(c, G, dt) {
    const s = this.scene; if (s.k === 'meeting') { s.t += dt; if (s.t > .9) this.say('meet', .8); for (const [i, a] of [[0, 1.95], [1, 2.2], [2, 3.5], [3, 3.75], [4, 4]]) if (s.t > a) this.say('tap' + i); if (s.t > 5.6 && !s.said.go) { s.said.go = 1; this.onsnd('meet_go', 1, 4); } if (s.t > 6.5) this.endMeet(); return false; }
    if (s.k === 'win' && this.home6(G) && s.from !== undefined && s.t > s.end - .9 && !s.card) { s.t += dt; const u = s.t - s.end + .9, e = inout(clamp(u / .9)), b = inout(clamp((u - 2.7) / .7)); this.dawn = 1; s.bar = 1; this.seat(c, u > 3.1, 0); this.zoom = lerp(lerp(2, 4, e), 3, b); this.focus = [lerp(lerp(58, 74, e), 66, b), lerp(lerp(176, 216, e), 194, b)]; if (u > 1) this.say('snail', .6); if (u > 3.6) { s.t = s.end; s.card = 1; } return false; }
    if (s.k === 'win' && this.home6(G) && s.card && s.from !== undefined) { this.seat(c, this.t % 4 < 1.1, 0); this.dawn = 1; s.bar = 1; this.zoom = 3; this.focus = [66, 194]; return false; }
    if (s.k !== 'off') return super.play(c, G, dt); s.t += dt; this.dawn = min(1, max(this.dawn, s.t * .3)); s.bar = 0; if (s.t > s.act.end) this.scene = { k: 'win', t: 1.5, lv: s.lv, said: {}, nofoes: 1 }; return false;
  }
  // 开会：黑板上画着院子的地图，她被画得比房子还高。整张画放大两倍
  meeting(c, t) {
    const A = this.A, k = 2, at = t - 1.25, tap = [1.95, 2.2, 3.5, 3.75, 4].some((a) => t > a && t < a + .09) ? 1 : 0, go = clamp((t - 5.6) / .3); c.fillStyle = '#05040e'; c.fillRect(0, 0, 640, 360); if (at < 0) { const a = min(1, t * 4, -at * 6); c.globalAlpha = a; this.text(c, '第二夜', 320, 168, { size: 44 }); c.globalAlpha = 1; return; }
    c.drawImage(A.meeting_bg.img, 0, 0, 640, 360); this.halo(c, 320, 292, 64, '255,236,180', .32 + .08 * sin(t * 9) + .05 * sin(t * 23)); const P = A.meeting_people.img, nod = (i) => t > 2.3 && t < 5.5 ? (sin(t * (2.1 + i * .23) + i * 1.9) > .72 ? 1 : 0) : 0, hop = (i) => -round(hump(clamp((t - 5.68 - i * .03) / .28)) * 5);
    FOLK.forEach(([n, x, y, w, h], i) => { let dx = 0, dy = n === 'flag' ? 0 : nod(i); if (n === 'chief') dy = 0; if (n === 'flag') { dx = -tap * 2; dy = tap; } if (n !== 'chief' && n !== 'flag') dy += hop(i); c.drawImage(P, x, y, w, h, (x + dx) * k, (y + dy) * k, w * k, h * k); });
    for (let q = 0; q < 3; q++) { const a = (t * .6 + q / 3) % 1; c.globalAlpha = hump(a) * .5; c.fillStyle = '#efe9ff'; c.fillRect(round(364 + sin(a * 7 + q) * 4), round(302 - a * 26), 2, 4); c.globalAlpha = 1; } if (go > 0 && A.fx_blow) this.spr(c, 'fx_blow', floor(go * 2.99), 444, 144, { raw: 1, sx: 2, sy: 2 });
    const d = at < .4 ? 16 * (1 - at / .4) : t > 6.15 ? 16 * clamp((t - 6.15) / .3) : 0; if (d > 0) this.dith(c, 0, 0, 640, 360, '#05040e', round(d));
  }
  // 下班的队伍：谁站哪个位子。先按排分成一到三列，每列靠门的先走
  roster(G) {
    const L = []; for (const f of G.foes) if (f.coat && f.boss) for (let i = 0; i < f.coat; i++) L.push({ k: 'walk', x: f.x - .5 + i * .5, y: f.row + 1, from: i ? 0 : f, coat: f.coat }); else if (f.x < 10.5) L.push({ k: f.k, x: min(9.2, f.x), y: f.soak ? f.soak.r : f.row, soak: f.soak ? 1 : 0, umb: f.umb, down: G.low(f) && !f.soak ? 1 : 0 });
    const n = L.length, m = n > 14 ? 3 : n > 6 ? 2 : 1, mid = this.lv === 2 || G.rows.length === 5 ? 2 : 2, rows = m === 1 ? [mid] : m === 2 ? [mid, mid + 1] : [mid - 1, mid, mid + 1]; L.sort((a, b) => a.y - b.y); const per = Math.ceil(n / m); let far = 0; const G3 = rows.map((_, i) => L.slice(i * per, (i + 1) * per).sort((a, b) => b.x - a.x));
    G3.forEach((g, i) => g.forEach((a, j) => { a.tx = 8.5 - j * .6; a.ty = rows[i]; a.wait = Math.random() * .35; far = max(far, abs(a.tx - a.x), abs(a.ty - a.y)); })); const gather = clamp(far / 2.4, .9, 2.2); let last = null; for (const g of G3) for (const a of g) if (!last || a.tx < last.tx || (a.tx === last.tx && a.ty === mid)) last = a; last.last = 1; L.t2 = 3.1; L.t3 = 3.1 + gather + .35; const v = 1.9; L.v = v; L.bow = L.t3 + max(0, 7.7 - last.tx) / v; L.end = L.bow + 3.5; L.last = last; return L;
  }
  crew(Q, c, G) {
    const s = this.scene, L = s.act, t = s.t, p = G.p; if (t > 1.5) this.say('watch'); if (t > 2.1) this.say('watch2'); if (t > L.t3) this.say('off_go'); if (t > L.bow + .5) this.say('bow');
    Q.push([p.y + S.foot, () => { const x = X(p.x), y = Y(p.y + S.foot), nod = t > L.bow + .95 && t < L.bow + 1.6 ? 1 : 0; this.blob(c, x, y, 13, .45); this.spr(c, 'ep1_aria_stand', nod ? 2 : (t % 3 < .12 ? 2 : 0), x, y + nod * 2, { raw: 1 }); }]);
    for (const a of L) { let x = a.x, y = a.y, name = this.has(a.k, 'move'), fr = 2, flip = 0, dy = 0; const day = clamp((this.dayAt(X(a.x), Y(a.y) + 30) - .25) * 4), gt = inout(clamp((t - L.t2 - a.wait) / (L.t3 - .35 - L.t2 - .35)));
      if (a.soak && t < 1.5 + a.wait) { const u = clamp((t - .5) / 1); if (u < 1) { name = t < .5 ? 'soak_' + (a.umb ? 'umb' : 'walk') : 'soak_climb'; fr = t < .5 ? floor(t * 3) : min(2, floor(u * 3)); const base = Y(a.y) + (name === 'soak_climb' && fr === 2 ? 38 : 30); Q.push([y + .8, () => this.ink(c, name, fr, X(x), base, { bare: 1 })]); continue; } }
      if (t < 1.3 + a.wait) { if (a.down) dy = 14; if (day > .1 && day < 1) dy -= round(hump(day) * 5); } else if (t < L.t2 + a.wait) { name = 'leave_watch'; fr = floor((t + a.wait) * 2.6) % 2; }
      else if (t < L.t3) { x = lerp(a.x, a.tx, gt); y = lerp(a.y, a.ty, gt); flip = a.tx > a.x ? 1 : 0; fr = gt < 1 ? floor((t * 1.5 + a.wait) * 6) % 6 : 2; if (gt >= 1) flip = 1; }
      else { const d = (t - L.t3) * L.v; x = a.tx + d; y = a.ty; flip = 1; fr = this.loop(name, d * 56 / (this.A[name].stride || 42) * 6); if (a.last && t > L.bow) { const u = t - L.bow; x = 7.7 + (a.tx > 7.7 ? a.tx - 7.7 : 0); if (u < .3) { fr = 2; flip = u < .15 ? 1 : 0; } else if (u < 2.35) { name = 'leave_bow'; fr = u < .65 ? 0 : u < .85 ? 1 : u < 1.75 ? 2 : u < 2 ? 1 : 0; flip = 0; } else { x += (u - 2.35) * 3; fr = this.loop(name, (u - 2.35) * 14); } } } if (x > 11) continue;
      const X0 = X(x), Y0 = Y(y + FOOT); Q.push([y + .8, () => { this.ink(c, name, fr, X0, Y0 + dy, { flip, floor: Y0 }); if (a.umb && name.endsWith('move')) this.spr(c, 'umb_top', 0, X0 + (flip ? 12 : -12), Y0 - 44, { raw: 1, flip }); }]); }
  }
  draw(G, dt) {
    if (!this.scene || this.scene.k !== 'meeting') return super.draw(G, dt); const v = this.v; this.t += dt; if (this.last !== G) this.last = G; this.bake(G); this.play(v, G, dt); if (!this.scene || this.scene.k !== 'meeting') return super.draw(G, 0);
    v.setTransform(1, 0, 0, 1, 0, 0); v.globalAlpha = 1; v.globalCompositeOperation = 'source-over'; v.imageSmoothingEnabled = false; const mk = [this.vw, this.vh, this.sx, this.sy].join(); if (this.meetK !== mk) { this.meetK = mk; const q = this.mk(640, 360), g = q.getContext('2d'); g.imageSmoothingEnabled = false; const M = this.A.meeting_bg.img; g.drawImage(M, 0, 0, 640, 360); g.drawImage(M, 258, 0, 32, 27, 576, 0, 64, 54); g.drawImage(M, 98, 130, 46, 34, 296, 260, 92, 68); const e = this.meetEdge = this.rim(q, 70), h = e.getContext('2d'); h.save(); h.imageSmoothingEnabled = false; h.beginPath(); h.rect(0, 0, this.sx, this.vh); h.clip(); h.translate(this.sx, 0); h.scale(-1, 1); h.drawImage(e, this.sx, 0, 640, this.vh, 0, 0, 640, this.vh); h.restore(); for (let d = 1; d <= this.sx; d++) { h.fillStyle = `rgba(5,6,20,${min(.86, d / 70).toFixed(3)})`; h.fillRect(this.sx - d, 0, 1, this.vh); } } const at = this.scene.t - 1.25; v.fillStyle = '#05040e'; v.fillRect(0, 0, this.vw, this.vh); if (at > 0) { v.globalAlpha = clamp(at * 2.5) * (1 - clamp((this.scene.t - 6.15) * 3.4)); v.drawImage(this.meetEdge, 0, 0); v.globalAlpha = 1; } v.save(); v.translate(this.sx, this.sy); this.meeting(v, this.scene.t); v.restore(); this.zoom = 1; this.shake = 0; this.blit(G);
  }
}
root.Paint = Night;
})(globalThis);
