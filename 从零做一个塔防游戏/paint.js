// 晚安庭院 · 第一版的画面。只读 G，不改规则。所有东西画在 640×360 的像素格上，再整数倍放大。
// 光是主角：每一关有三张逐像素对齐的院子：没灯的夜色、被灯照亮的、天亮的。每盏灯给一圈亮度，分五档，档和档之间用 8×8 有序抖动过渡。
// 图都在 art/ 里，每张多大、几格、锚点在哪，登记在 art.js。
(function (root) {
'use strict';
const { TUNE, ITEMS, clamp } = root.TD, S = root.STAGE, TAU = Math.PI * 2, { sin, cos, abs, max, min, floor, round, PI, hypot } = Math;
const W = 640, H = 360, X = S.X, Y = S.Y, lerp = (a, b, u) => a + (b - a) * u, ease = (u) => 1 - (1 - u) * (1 - u), inout = (u) => u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), hump = (u) => sin(clamp(u) * PI);
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], B8 = (() => { const m = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { let v = 0; for (let b = 0; b < 3; b++) { const i = x >> b & 1, j = y >> b & 1; v |= ((i ^ j) << 1 | j) << (4 - b * 2); } m.push(v); } return m; })(), INK = '#120c22', CREAM = '#fff3cf', LILAC = '#c9a9ff', AMB = '#ffb02e', DIM = '#8f86b8';
const HAND = 'TDHand,"Xiaolai SC","Kaiti SC",serif', PX = 'TDPixel,"Fusion Pixel 12px",monospace';

// 每一关她坐在哪喝茶：x y 是裙底，flip 朝左；mask 是桌子的轮廓，再盖一遍桌子，腿就藏在桌布后面了；yard3 坐在台阶上
const TEA = {
  1: { x: 21, y: 247, flip: 0, look: [66, 214], mask: [[27, 233], [30, 227], [37, 223], [39, 219], [37, 216], [40, 215], [43, 219], [45, 214], [48, 212], [51, 212], [54, 216], [58, 215], [61, 218], [59, 223], [68, 225], [75, 229], [76, 234], [80, 244], [77, 250], [71, 254], [60, 257], [50, 258], [41, 256], [33, 252], [27, 246]] },
  2: { x: 65, y: 204, flip: 1, look: [58, 176], mask: [[7, 198], [10, 192], [15, 190], [13, 184], [15, 181], [18, 182], [21, 177], [27, 176], [32, 180], [37, 181], [35, 187], [44, 189], [50, 193], [51, 205], [47, 211], [38, 214], [27, 214], [15, 212], [8, 207]] },
  3: { x: 34, y: 184, flip: 0, look: [64, 158], mask: null },
};

class Paint {
  // 载图。base 是 art/ 的地址；每载好一张叫一次 on(已载, 总数)
  static async load(base = 'art/', on = () => {}, open = null) {
    const R = root.ART;
    const A = {}, L = Object.entries(R); let n = 0; open ||= (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; });
    const work = async () => { while (L.length) { const [k, v] = L.shift(), img = await open(base + v.file); if (img) A[k] = { ...v, img }; on(++n, n + L.length); } }; await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(work)); return A;
  }
  constructor(cv, A, mk) {
    this.cv = cv; this.c = cv.getContext('2d', { alpha: false }); this.A = A; this.mk = mk || ((w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; });
    this.t = 0; this.touch = false; this.stick = null; this.inset = 0; this.onsnd = () => {}; this.tints = {}; this.texts = {}; this.halos = {}; this.seen = {};
    this.night = this.mk(W, H); this.lit = this.mk(W, H); this.mask = this.mk(W, H); this.over = this.mk(W, H); this.mc = this.mask.getContext('2d'); this.md = this.mc.createImageData(W, H); this.stat = new Uint8ClampedArray(W * H); this.lev = new Uint8ClampedArray(W * H); this.fogs = this.makeFog(); this.reset();
  }
  reset() { this.fx = []; this.bits = []; this.kick = {}; this.pop = {}; this.unl = {}; this.birds = null; this.sit = []; this.shake = 0; this.cam = { x: 0, y: 0, vx: 0, vy: 0 }; this.zoom = 1; this.focus = [320, 180]; this.dawn = 0; this.flash = 0; this.dark = []; this.step = {}; this.walked = 0; this.scene = null; this.bakeKey = ''; this.statKey = ''; this.lastP = null; this.last = null; this.blink = 0; }

  // ── 摆位：画面按 1 像素格 = scale 个屏幕像素整数倍放大；窗口比 16:9 宽或高时，多出来的地方是院子外的黑树林
  layout(w, h, dpr) {
    const pw = w * dpr, ph = h * dpr, T = this.touch, r0 = min(pw / W, ph / (T ? 330 : H)), s = this.s = r0 < 2 ? r0 : floor(r0), vw = this.vw = Math.ceil(pw / s - 1e-6), vh = this.vh = Math.ceil(ph / s - 1e-6), ins = Math.ceil(this.inset * dpr / s), B = [];
    this.sx = T ? max(ins, min(vw - 706 - ins, floor((vw - W) / 2))) : floor((vw - W) / 2); if (T && vw - 706 - ins < ins) this.sx = min(ins, max(0, vw - W)); this.sy = vh >= H ? (vh - H <= 64 ? 0 : floor((vh - H - 64) / 2)) : -floor((H - vh) * .3); this.dpr = dpr; this.w = w; this.h = h;
    const css = (q) => ({ ...q, x: q.x * s / dpr, y: q.y * s / dpr, w: q.w * s / dpr, h: q.h * s / dpr, px: q });
    if (T) { const ch = min(52, floor((vh - 12) / 5) - 4), x = vw - ins - 50, y0 = floor((vh - (ch + 4) * 5 + 4) / 2); for (let n = 1; n <= 5; n++) B.push(css({ k: 'place', n, x, y: y0 + (n - 1) * (ch + 4), w: 46, h: ch })); B.push(css({ k: 'swing', round: 1, x: x - 68, y: vh - 72, w: 64, h: 64 })); B.push(css({ k: 'take', x: x - 54, y: vh - 116, w: 46, h: 38 })); }
    else { const y = min(this.sy + H + 22, vh - 2) - 42, x0 = this.sx + 196; for (let n = 1; n <= 5; n++) B.push(css({ k: 'place', n, x: x0 + (n - 1) * 43, y, w: 40, h: 40 })); B.push(css({ k: 'swing', x: x0 + 226, y, w: 40, h: 40 })); B.push(css({ k: 'take', x: x0 + 269, y, w: 40, h: 40 })); }
    this.V = { buttons: B, touch: T ? 1 : 0, W: w, H: h }; this.buttons = B; if (!this.view || this.view.width !== vw || this.view.height !== vh) { this.view = this.mk(vw, vh); this.v = this.view.getContext('2d', { alpha: false }); this.edge = null; } this.bakeKey = '';
  }

  // ── 图的几种样子：夜里压暗的、纯白的、纯黑的
  tint(name, how) { const k = name + '|' + how; if (this.tints[k]) return this.tints[k]; const s = this.A[name], q = this.mk(s.img.width, s.img.height), c = q.getContext('2d'); c.drawImage(s.img, 0, 0); if (how === 'white' || how === 'black' || how === 'cream' || how === 'edge') { c.globalCompositeOperation = 'source-in'; c.fillStyle = { white: '#fffaf0', black: '#05040e', cream: '#fff1bf', edge: '#4d4a92' }[how]; c.fillRect(0, 0, q.width, q.height); } else { c.globalCompositeOperation = 'multiply'; if (how === 'flour') { c.globalCompositeOperation = 'difference'; c.fillStyle = '#fff'; c.fillRect(0, 0, q.width, q.height); c.globalCompositeOperation = 'saturation'; c.fillStyle = '#808080'; c.fillRect(0, 0, q.width, q.height); c.globalCompositeOperation = 'multiply'; } c.fillStyle = { dim: '#7f86c4', soft: '#b9bdea', flour: '#e6def2' }[how]; c.fillRect(0, 0, q.width, q.height); c.globalCompositeOperation = 'destination-in'; c.drawImage(s.img, 0, 0); } return this.tints[k] = q; }
  frame(s, f) { return s.seq ? s.seq[((f | 0) % s.seq.length + s.seq.length) % s.seq.length] : s.loop === false ? clamp(f | 0, 0, s.n - 1) : (((f | 0) % s.n) + s.n) % s.n; }
  // 画一帧。x y 是锚点；o：flip 左右翻，how 换样子，a 透明度，raw 直接用第几格不走 seq
  spr(c, name, f, x, y, o = {}) {
    const s = this.A[name]; if (!s) return false; const i = o.raw ? clamp(f | 0, 0, s.n - 1) : this.frame(s, f), im = o.how ? this.tint(name, o.how) : s.img; x = round(x); y = round(y); const a = c.globalAlpha; if (o.a !== undefined) { if (o.a <= .02) return true; c.globalAlpha = a * min(1, o.a); }
    if (o.flip || o.sx || o.sy || o.rot) { c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1); c.drawImage(im, i * s.w, 0, s.w, s.h, -s.ax, -s.ay, s.w, s.h); c.restore(); } else c.drawImage(im, i * s.w, 0, s.w, s.h, x - s.ax, y - s.ay, s.w, s.h); c.globalAlpha = a; return true;
  }
  // 小头像、图标：按中心摆，不管登记里的锚点
  icon(c, name, x, y, o = {}) { const s = this.A[name]; if (s) this.spr(c, name, 0, round(x - s.w / 2) + s.ax, round(y - s.h / 2) + s.ay, { raw: 1, ...o }); }
  // 圆的光晕，四档亮度抖出来的。r 半径，rgb 颜色
  halo(c, x, y, r, rgb, a) { if (a <= .02) return; r = round(r); const k = r + rgb; let h = this.halos[k]; if (!h) { h = this.halos[k] = this.mk(r * 2, r * 2); const g = h.getContext('2d'), d = g.createImageData(r * 2, r * 2), [R, G, B] = rgb.split(',').map(Number); for (let j = 0; j < r * 2; j++) for (let i = 0; i < r * 2; i++) { const q = 1 - hypot(i - r + .5, j - r + .5) / r; if (q <= 0) continue; const v = q * q * 5, b = floor(v) + (v % 1 * 16 > BAY[(j & 3) * 4 + (i & 3)] ? 1 : 0), o = (j * r * 2 + i) * 4; d.data[o] = R; d.data[o + 1] = G; d.data[o + 2] = B; d.data[o + 3] = b * 40; } g.putImageData(d, 0, 0); } c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = min(1, a); c.drawImage(h, round(x - r), round(y - r)); c.restore(); }
  // 字：先按像素格描好、去掉毛边，再缓存。size 12 用像素字，大字用手写字
  text(c, str, x, y, o = {}) {
    str = String(str); const size = o.size || 12, col = o.col || CREAM, out = o.out === undefined ? INK : o.out, k = str + size + col + out; let t = this.texts[k];
    if (!t) { const font = `${size}px ${size === 12 ? PX : HAND}`, m = this.mk(8, 8).getContext('2d'); m.font = font; const w = Math.ceil(m.measureText(str).width) + 6, h = size + 8, a = this.mk(w, h), g = a.getContext('2d'); g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(str, 3, round(size * .86) + 3); const d = g.getImageData(0, 0, w, h), hex = (q) => [1, 3, 5].map((i) => parseInt(q.slice(i, i + 2), 16)), A = hex(col), B = out ? hex(out) : null, on = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) on[i] = d.data[i * 4 + 3] > (size === 12 ? 110 : 120) ? 1 : 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i; let p = null; if (on[q]) p = A; else if (B) for (let v = -1; v <= 1 && !p; v++) for (let u = -1; u <= 1; u++) if (on[(j + v) * w + i + u] && i + u >= 0 && i + u < w) { p = B; break; } d.data[q * 4 + 3] = p ? 255 : 0; if (p) [d.data[q * 4], d.data[q * 4 + 1], d.data[q * 4 + 2]] = p; } g.putImageData(d, 0, 0); t = this.texts[k] = { a, w: w - 6, h }; }
    const al = o.al || 'c', px = round(al === 'c' ? x - t.w / 2 : al === 'r' ? x - t.w : x); c.drawImage(t.a, px - 3, round(y - size * .5) - 3); return t.w;
  }

  // ── 雾：几团值噪声，抖成四档，慢慢漂
  makeFog() { const w = 384, h = 96, out = []; for (let n = 0; n < 2; n++) { const q = this.mk(w, h), g = q.getContext('2d'), d = g.createImageData(w, h), R = [], cell = 24; let s = 91 + n * 7; const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; for (let i = 0; i < (w / cell) * (h / cell + 2) * 2; i++) R.push(r()); const cw = w / cell, at = (i, j) => R[((j % 6) * cw + ((i % cw) + cw) % cw) | 0], sm = (u) => u * u * (3 - 2 * u), val = (x, y) => { const i = floor(x), j = floor(y), u = sm(x - i), v = sm(y - j); return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (val(x / cell, y / cell * 1.7) * .65 + val(x / cell * 2, y / cell * 3 + 3) * .35 - .42) * 3.4 * hump(y / h), b = floor(clamp(v, 0, 3)) + ((clamp(v, 0, 3) % 1) * 16 > BAY[(y & 3) * 4 + (x & 3)] ? 1 : 0), o = (y * w + x) * 4; d.data[o] = 140; d.data[o + 1] = 152; d.data[o + 2] = 226; d.data[o + 3] = b * 34; } g.putImageData(d, 0, 0); out.push(q); } return out; }
  fog(c, x, y, w, h, a, sp, n = 0) { const f = this.fogs[n], off = floor(this.t * sp) % f.width; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalAlpha = a; for (let i = -f.width - ((off % f.width) + f.width) % f.width + x; i < x + w; i += f.width) c.drawImage(f, i, y, f.width, h); c.restore(); }

  yard(G) { return G.level > 10 ? (G.rows.length === 3 ? 1 : 3) : G.level; }          // 测规则的五关借用长得最像的院子
  // ── 不动的东西：院子两张底图，加上这一关特有的碎石路、木桥；窗口多出来的边用树林补
  bake(G) {
    const lv = this.yard(G), key = [lv, G.level, G.mapV, this.vw, this.vh].join(); if (key === this.bakeKey) return; this.bakeKey = key; this.lv = lv; const A = this.A;
    for (const [cv, lit] of [[this.night, 0], [this.lit, 1]]) { const c = cv.getContext('2d'), L = lit ? '_lit' : ''; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.drawImage((A['yard' + lv + L] || A['yard' + lv]).img, 0, 0);
      this.bridge(c, lit, G); }
    if (!this.edge || this.edgeLv !== lv) { this.edgeLv = lv; this.edge = this.rim(A['yard' + lv].img, 60); this.edgeDay = null; }
    if (!this.vig || this.vig.width !== this.vw || this.vig.height !== this.vh) { const w = this.vw, h = this.vh, q = this.vig = this.mk(w, h), g = q.getContext('2d'), d = g.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = (i / w - .5) * 2, v = (j / h - .5) * 2, e = clamp((hypot(u * .9, v * .96) - .98) * 2.4) * 3, b = floor(e) + ((e % 1) * 16 > BAY[(j & 3) * 4 + (i & 3)] ? 1 : 0), o = (j * w + i) * 4; d.data[o] = 6; d.data[o + 1] = 5; d.data[o + 2] = 22; d.data[o + 3] = b * 40; } g.putImageData(d, 0, 0); }
  }
  // 窗口多出来的边：右边把院子镜像着接下去，左边接一段树林，下边镜像；离院子越远越暗，看不出接缝
  rim(y, far) { const w = this.vw, h = this.vh, q = this.mk(w, h), c = q.getContext('2d'), x0 = this.sx, y0 = this.sy; c.fillStyle = '#070817'; c.fillRect(0, 0, w, h); c.drawImage(y, x0, y0); c.save(); c.translate(x0 + W * 2, y0); c.scale(-1, 1); c.drawImage(y, 0, 0); c.restore(); c.drawImage(y, x0 - W, y0);
      { const b = y0 + H, n = min(H, h - b); if (n > 0) { const m = this.mk(w, h); m.getContext('2d').drawImage(q, 0, 0); c.save(); c.translate(0, b * 2); c.scale(1, -1); c.drawImage(m, 0, b - n, w, n, 0, b - n, w, n); c.restore(); } if (y0 > 0) { c.fillStyle = '#070817'; c.fillRect(0, 0, w, y0); } }
      const dim = (d) => `rgba(5,6,20,${min(.86, d / far).toFixed(3)})`; for (let d = 1; d <= max(x0, w - x0 - W); d++) { c.fillStyle = dim(d); if (x0 - d >= 0) c.fillRect(x0 - d, 0, 1, h); if (x0 + W + d - 1 < w) c.fillRect(x0 + W + d - 1, 0, 1, h); } for (let d = 1; d <= max(y0, h - y0 - H); d++) { c.fillStyle = dim(d); if (y0 + H + d - 1 < h) c.fillRect(0, y0 + H + d - 1, w, 1); }
    return q;
  }
  bridge(c, lit, G) { const b = this.A['bridge' + (lit ? '_lit' : '')]; if (b && G.level < 10 && G.g(4, 2).k === 'bridge') c.drawImage(b.img, ...b.at); }

  // ── 光：先把不动的灯加好存着，会动的每帧再加
  add(buf, l) { const x0 = max(0, floor(l.x - l.rx)), x1 = min(W - 1, Math.ceil(l.x + l.rx)), y0 = max(0, floor(l.y - l.ry)), y1 = min(H - 1, Math.ceil(l.y + l.ry)), soft = l.soft || .5; for (let y = y0; y <= y1; y++) { const b = (y - l.y) / l.ry, bb = b * b; for (let x = x0; x <= x1; x++) { const a = (x - l.x) / l.rx, d = a * a + bb; if (d >= 1) continue; const v = (1 - Math.sqrt(d)) / soft; buf[y * W + x] += (v > 1 ? 1 : v) * l.p * 255; } } }
  light(G) {
    const L = this.L = S.lights(G, this), fix = L.filter((l) => l.k === 'lamp' || l.k === 'stove'), key = fix.map((l) => [l.x | 0, l.y | 0, l.rx | 0, l.ry | 0]).join('|'); if (key !== this.statKey) { this.statKey = key; this.stat.fill(0); for (const l of fix) this.add(this.stat, l); }
    const lev = this.lev; lev.set(this.stat); for (const l of L) if (l.k !== 'lamp' && l.k !== 'stove') this.add(lev, l); for (const d of this.dark) if (d.v > 0) this.add(lev, { x: d.x, y: d.y, rx: d.rx, ry: d.ry, p: d.v });
    if (this.flash > 0) { const y0 = Y(this.flashRow) - 4, y1 = Y(this.flashRow + 1) + 4, v = this.flash * 255; for (let y = max(0, y0); y < y1; y++) for (let x = 84; x < 600; x++) lev[y * W + x] += v; }
    const dawn = this.dawn, D = this.md.data; for (let y = 0, i = 0; y < H; y++) { const by = (y & 7) * 8; for (let x = 0; x < W; x++, i++) { const v = lev[i]; if (!v) { D[i * 4 + 3] = 0; continue; } const q = v * .0196, b = q | 0; D[i * 4 + 3] = (b + ((q - b) * 64 > B8[by + (x & 7)] ? 1 : 0)) * 48; } }
    this.mc.putImageData(this.md, 0, 0); if (dawn) this.sunrise(dawn); const o = this.over.getContext('2d'); o.globalCompositeOperation = 'copy'; o.drawImage(this.mask, 0, 0); o.globalCompositeOperation = 'source-in'; o.drawImage(this.lit, 0, 0); return L;
  }

  // 天亮：晨光从右边的天边一格一格漫过来（第三张院子图）。k 0–1
  sunrise(k) { const n = this.day ||= this.mk(W, H), a = this.A['yard' + this.lv + '_dawn']; if (!a) return; const g = n.getContext('2d'), m = this.dm ||= g.createImageData(W, H), D = m.data; for (let y = 0, i = 3; y < H; y++) { const by = (y & 7) * 8, o = -y * .55 - lerp(660, -420, k); for (let x = 0; x < W; x++, i += 4) { const q = clamp((x + o) / 230) * 5, b = q | 0; D[i] = min(255, (b + ((q - b) * 64 > B8[by + (x & 7)] ? 1 : 0)) * 51); } } g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.putImageData(m, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(a.img, 0, 0); if (this.lv === 2 && this.A.bridge_lit) { g.globalCompositeOperation = 'source-atop'; g.drawImage(this.A.bridge_lit.img, ...this.A.bridge_lit.at); } g.globalCompositeOperation = 'source-atop'; this.dayOver(g); g.globalCompositeOperation = 'source-over'; }
  dayOver() {}
  dayAt(x, y) { return this.dawn ? clamp((x - y * .55 - lerp(660, -420, this.dawn)) / 230) : 0; }       // 这一点天亮了多少

  // ── 规则里发生的事 → 画面（声音在 sound.js）
  feed(ev) {
    const add = (o) => this.fx.push({ t: 0, d: .4, ...o }), bit = (n, x, y, f) => { for (let i = 0; i < n; i++) this.bits.push({ t: 0, x, y, vx: 0, vy: 0, g: 160, d: .5, s: 1, col: '#fff', ...f(i) }); }, R = Math.random;
    for (const e of ev) { const x = X(e.x || 0), y = Y(e.y || 0), foot = y + S.ch * S.foot, k = e.k;
      if (k === 'shake') this.shake = max(this.shake, e.a >= 12 ? 3.4 : e.a >= 7 ? 2 : .8);
      else if (k === 'pick') { add({ k: 'spr', n: 'fx_pick', x, y: y + 4, d: .25 }); add({ k: 'num', x: this.lastP ? this.lastP[0] : x, y: (this.lastP ? this.lastP[1] : y + 20) - 74, s: '+1', d: .7 }); }
      else if (k === 'take') { add({ k: 'num', x, y: foot - 74, s: '+' + e.back, d: .8 }); add({ k: 'dust', x, y: foot }); }
      else if (k === 'swing') add({ k: 'gust', dir: e.dir, face: e.face, d: .24, wait: TUNE.swingUp * .7 });
      else if (k === 'hit') { add({ k: 'spr', n: 'fx_hit', x: x + 8, y: y - 8, d: .17, big: e.boss }); const q = e.boss ? 80 : 52; if (e.dy) this.cam.vy += e.dy * q; else this.cam.vx += q; bit(e.boss ? 16 : 8, x + 8, y - 10, () => ({ vx: 40 + R() * 90, vy: -50 + R() * 90 + (e.dy || 0) * 60, d: .3 + R() * .25, col: R() < .5 ? '#fff8e6' : LILAC, g: 60 })); }
      else if (k === 'clang') add({ k: 'spr', n: 'fx_block', x: x + 6, y: y - 10, d: .16 }); else if (k === 'block') add({ k: 'spr', n: 'fx_block', x: x + 4, y: y - 8, d: .15 }); else if (k === 'wallhit') add({ k: 'spr', n: 'fx_block', x: x + 2, y: y - 8, d: .15 });
      else if (k === 'hurt') { if (e.src === 'lamp') add({ k: 'spr', n: 'fx_spark', x: x - 5, y: y - 12, d: .17 }); }
      else if (k === 'place') { this.pop[floor(e.x) + ',' + floor(e.y)] = this.t; add({ k: 'dust', x, y: foot }); }
      else if (k === 'no') this.kick[e.n] = .28; else if (k === 'unlock') this.unl[e.n] = this.t; else if (k === 'jump') add({ k: 'dust', x, y: foot });
      else if (k === 'boom') { add({ k: 'boom', x, y: Y(floor(e.y)) + S.ch * (.5 + S.foot), a: X(e.a), b: X(e.b), d: .62 }); this.flash = 1; this.flashRow = floor(e.y); }
      else if (k === 'kill') { add({ k: 'poof', x, y: e.boss ? Y(e.y + 1) + S.ch * S.foot : foot, big: e.boss, kind: e.kind, d: e.boss ? 3 : .5 }); bit(e.boss ? 40 : 9, x, y - (e.boss ? 0 : 12), () => ({ vx: -26 + R() * 52, vy: -40 - R() * 34, d: .7 + R() * .8, g: -14, col: R() < .4 ? '#fff3b0' : '#2a2350', s: R() < .5 ? 2 : 1, fly: 1 })); }
      else if (k === 'broken') { add({ k: 'spr', n: 'fx_break', x, y: foot, d: .35 }); add({ k: 'dust', x, y: foot }); const C = e.n === 1 ? ['#fff1c4', '#6b5a78', '#3a3150'] : e.n === 3 ? ['#8d86ad', '#6d6690', '#b3add0'] : ['#7a5a48', '#4a3a4a', '#c9a27a']; bit(12, x, foot - 14, () => ({ vx: -60 + R() * 120, vy: -90 - R() * 60, d: .45 + R() * .35, g: 420, col: C[floor(R() * 3)], s: 1 + floor(R() * 2) })); if (e.n === 1) this.dark.push({ x: x + 7, y: foot - 4, rx: 70, ry: 48, t: 0, v: 0 }); }
      else if (k === 'umbOff') add({ k: 'umb', x, y: y - 10, d: .95 }); else if (k === 'splash') add({ k: 'spr', n: 'fx_splash', x, y: foot - 2, d: .43 }); else if (k === 'ashore') add({ k: 'spr', n: 'fx_splash', x, y: foot - 2, d: .3, raw: 3 });
      else if (k === 'slam') { this.slamT = this.t; add({ k: 'slam', x: x - 34, y: Y(floor(e.y) + 1) + 20, d: .45 }); bit(26, x - e.r * 26, y + 34, () => ({ vx: -130 + R() * 260, vy: -60 - R() * 110, d: .5 + R() * .4, g: 380, col: ['#8d86ad', '#5d5880', '#c9c2e6'][floor(R() * 3)], s: 1 + floor(R() * 2) })); }
      else if (k === 'wall') { add({ k: 'spr', n: 'fx_wall', x, y: Y(floor(e.y) + 1) - 1, d: .45 }); bit(22, x, y - 6, () => ({ vx: -150 + R() * 150, vy: -110 - R() * 80, d: .6 + R() * .4, g: 420, col: ['#a4627a', '#7c4761', '#c98a92'][floor(R() * 3)], s: 2 })); }
      else if (k === 'enter') { for (let n = this.sit.length; n < e.n; n++) this.sit.push({ k: e.kind, t: this.t + .8 }); add({ k: 'enter', x: X(-.1), y: Y(e.y) + 14, d: .8, kind: e.kind }); }
    }
  }

  // ── 小工具：像素圆、抖动填色、脚下的影、被灯拉长的影、按抖动一点点散掉
  disc(c, x, y, r, col) { c.fillStyle = col; x = round(x); y = round(y); r = max(.5, r); for (let j = -floor(r); j <= r; j++) { const w = floor(Math.sqrt(max(0, r * r - j * j))); c.fillRect(x - w, y + j, w * 2 + 1, 1); } }
  tile(col, n) { const k = col + n; if (this.halos[k]) return this.halos[k]; const q = this.mk(4, 4), g = q.getContext('2d'); g.fillStyle = col; for (let i = 0; i < 16; i++) if (BAY[i] < n) g.fillRect(i & 3, i >> 2, 1, 1); return this.halos[k] = this.v.createPattern(q, 'repeat'); }
  dith(c, x, y, w, h, col, n) { if (n <= 0) return; c.fillStyle = n >= 16 ? col : this.tile(col, floor(n)); c.fillRect(round(x), round(y), round(w), round(h)); }
  blob(c, x, y, rx, a = .5) { const ry = max(2, round(rx * .3)); c.globalAlpha = a; for (let j = -ry; j <= ry; j++) { const w = round(rx * Math.sqrt(1 - j * j / ry / ry)); if (w > 0) { c.fillStyle = '#04040f'; c.fillRect(round(x) - w, round(y) + j, w * 2, 1); } } c.globalAlpha = 1; }
  cast(c, name, f, x, y, flip) { // 离得最近的那盏灯把它的影子拉到另一边
    let b = null, bs = .06; for (const l of this.L) { if (l.k === 'orb' || l.k === 'door') continue; const dx = x - l.x, dy = (y - l.y) * 1.35, d = hypot(dx, dy); if (d < 13) continue; const v = (1.15 - d / (l.rx * 1.3)) * l.p; if (v > bs) { bs = v; b = [dx / d, dy / d, d]; } } if (!b) return; const q = .3 + b[2] / 130, ux = b[0] * q, uy0 = b[1] * q * .6, uy = abs(uy0) < .14 ? (uy0 < 0 ? -.14 : .14) : uy0, s = this.A[name]; if (!s) return; c.save(); c.globalAlpha = min(.62, bs * .8); c.transform(1, 0, -ux, -uy, round(x), round(y)); if (flip) c.scale(-1, 1); c.drawImage(this.tint(name, 'black'), this.frame(s, f) * s.w, 0, s.w, s.h, -s.ax, -s.ay, s.w, s.h); c.restore();
  }
  melt(c, name, f, x, y, u, flip) { const s = this.A[name]; if (!s || u >= 1) return; const q = this.tmp && this.tmp.width >= s.w && this.tmp.height >= s.h ? this.tmp : (this.tmp = this.mk(max(200, s.w), max(204, s.h))), g = q.getContext('2d'), n = floor(u * 17); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, q.width, q.height); g.drawImage(s.img, this.frame(s, f) * s.w, 0, s.w, s.h, 0, 0, s.w, s.h); if (n) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = this.tile('#000', n); g.fillRect(0, 0, s.w, s.h); } c.save(); c.translate(round(x), round(y)); if (flip) c.scale(-1, 1); c.drawImage(q, 0, 0, s.w, s.h, -s.ax, -s.ay, s.w, s.h); c.restore(); }
  // 影子身上的亮边：左边来的光亮左边，右边来的亮右边
  rims(x, y) { let l = 0, r = 0; for (const q of this.L) { const a = (x - q.x) / (q.rx * 1.12), b = (y - q.y) / (q.ry * 1.25), d = a * a + b * b; if (d >= 1) continue; const v = (1 - d) * q.p * 1.5; if (q.x < x) l += v; else r += v; } if (this.flash > .05 && abs((y - 68) / 48 - this.flashRow - .8) < .5) l = r = 1; return [min(1, l), min(1, max(r, this.dayAt(x, y)))]; }

  // ── 影子
  pose() { return null; }
  foe(c, f, G) {
    const k = f.k, A = this.A, has = (n) => A[k + '_' + n] ? k + '_' + n : A['walk_' + n] ? 'walk_' + n : null, x = X(f.x), y0 = Y((f.boss ? f.row + 1 : f.y) + .5 + S.foot), st = this.step[f.id] ||= { x, y: y0, d: 0, n: 0 }; st.d += min(9, hypot(x - st.x, y0 - st.y)); st.x = x; st.y = y0; st.seen = this.t;
    let name, fr = 0, dx = 0, dy = 0, rot = 0, em = 0, sq = 0; const ph = st.d / ({ walk: 36, run: 40, umb: 34, jump: 38, boss: 26 }[k] || A[k + '_move']?.stride || 36) * 6 + f.id, P = this.pose(f, G, st, x, y0, ph, has) || {};
    if (P.gone) return; if (P.name) { name = P.name; fr = P.fr || 0; dx = P.dx || 0; dy = P.dy || 0; rot = P.rot || 0; em = P.em || 0; sq = P.sq || 0; }
    else if (f.boss) {
      const since = this.slamT === undefined ? 9 : this.t - this.slamT; name = 'boss_move'; fr = ph;
      if (f.star > 0) { const u = TUNE.bossStar - f.star; name = 'boss_stun'; fr = u < .22 ? 0 : u < .62 ? 1 : 2; if (u > 2.8) { name = 'boss_move'; fr = 2; } }
      else if (f.tell > 0) { const u = 1 - f.tell / f.tellMax; em = clamp(u * 1.5) * .8 + .2 * abs(sin(this.t * 16)); if (f.tell < .07) { name = 'boss_slam'; fr = 0; } else if (u < .4) { name = 'boss_lift'; fr = floor(u / .4 * 3); } else { name = 'boss_hold'; fr = this.t * 14; dx = sin(this.t * 60) > 0 ? 1 : 0; } }
      else if (since < .62) { name = 'boss_slam'; fr = since < .3 ? 1 : 2; } else { const q = floor(ph) % 6; if (q !== st.q && (q === 0 || q === 3) && st.q !== undefined) { this.onsnd('step_boss', 1, f.x); this.shake = max(this.shake, .7); this.fx.push({ k: 'dust', x: x - 14, y: y0, t: 0, d: .4 }); } st.q = q; }
    } else if (f.wet) { name = has('float'); fr = this.t * 3; dy = round(sin(this.t * 4 + f.id) * 1.4) - 4; }
    else if (f.air > 0) { const u = 1 - f.air / TUNE.hopTime; name = has('leap') || has('move'); fr = floor(u * 4); dy = -hump(u) * 40; }
    else if (f.hop > 0) { const u = 1 - f.hop / TUNE.herdTime; name = has('blown'); dy = -hump(u) * 26 - (1 - u) * 6; rot = (f.row > f.hopY ? 1 : -1) * (u - .5) * .9; st.fly = 1; }
    else if (f.pushT > 0) { const u = 1 - f.pushT / .16; name = has('blown'); dy = -hump(u) * 12; st.fly = 1; }
    else if (f.star > 0) { name = has('dizzy'); fr = this.t * 4 + f.id; }
    else if (f.tell > 0) { const u = 1 - f.tell / TUNE.biteTell; name = has('tell'); fr = u < .45 ? 0 : 1; em = .45 + .55 * clamp(u * 1.4); dx = u > .5 && sin(this.t * 70) > 0 ? 1 : 0; }
    else if (f.rest > TUNE.biteRest - .2) { name = has('bite'); fr = f.rest > TUNE.biteRest - .07 ? 0 : 1; dx = -6; }
    else if (f.rest > 0) { name = has('move'); fr = 2; } else { name = has('move'); fr = ph; }
    if (st.fly) this.bits.push({ t: 0, x: x - 8 + Math.random() * 16, y: y0 + dy - 12 - Math.random() * 28, vx: -10 + Math.random() * 20, vy: -8 + Math.random() * 16, g: 0, d: .22, s: Math.random() < .4 ? 2 : 1, col: Math.random() < .5 ? '#fff8e6' : LILAC });
    // 落地：扬尘，压扁一下
    if (st.fly && !(f.hop > 0) && !(f.pushT > 0)) { st.fly = 0; st.land = this.t; if (!f.wet) { this.fx.push({ k: 'dust', x, y: y0, t: 0, d: .4, big: 1 }); } } const la = this.t - (st.land ?? -9); if (la < .12) sq = 1 - la / .12;
    if (!name) name = 'walk_move'; const air = min(1, -dy / 40), gx = x + dx, gy = y0 + dy; if (!f.wet && !P.bare) { this.blob(c, x, y0, (P.wide || (f.boss ? 46 : 13)) * (1 - air * .4), .42 - air * .2); if (!f.boss || f.star > 0) this.cast(c, name, fr, x, y0, P.flip); } if (P.cut !== undefined) { c.save(); c.beginPath(); c.rect(gx - 90, gy - 200, 180, 200 + P.cut); c.clip(); }
    const o = { rot, sx: sq ? 1 + sq * .22 : 0, sy: sq ? 1 - sq * .25 : 0, flip: P.flip }; let [rl, rr] = P.how ? [0, 0] : this.rims(x, y0 - 4); if (P.flip) [rl, rr] = [rr, rl];
    const body = (gx) => { for (const [i, j] of [[-1, 0], [1, 0], [0, -1]]) this.spr(c, name, fr, gx + i, gy + j, { ...o, how: 'edge' }); this.spr(c, name, fr, gx, gy, P.how ? { ...o, how: P.how } : o); if (A[name + '_rl']) { this.spr(c, name + '_rl', fr, gx, gy, { ...o, a: rl }); this.spr(c, name + '_rr', fr, gx, gy, { ...o, a: rr }); } if (f.fl > .55) this.spr(c, name, fr, gx, gy, { ...o, how: 'cream', a: f.boss ? .24 : .7 }); };
    if (f.boss && (name === 'boss_move' || name === 'boss2_move') && (this.t + f.id) % 3.4 > .7) { // 腿：左右两半各抖一个像素，错开；每秒十来次
      const q = floor(this.t * 23) % 2, X0 = round(gx), top = round(gy) - 12; for (const [x0, y1, w, h, dx] of [[-130, top - 210, 260, 210, 0], [-130, top, 130, 40, q], [0, top, 130, 40, 1 - q]]) { c.save(); c.beginPath(); c.rect(X0 + x0, y1, w, h); c.clip(); body(X0 + dx); c.restore(); }
    } else body(gx);
    if (em) { this.halo(c, gx - (f.boss ? 4 : 2), gy - (f.boss ? 62 : 32), f.boss ? 78 : 30, '255,120,20', em * .55); if (A[name + '_em']) { c.save(); c.globalCompositeOperation = 'lighter'; this.spr(c, name + '_em', fr, gx, gy, { a: em * .3 }); c.restore(); } }
    if (f.umb && !P.noumb) { const s = A[name], i = this.frame(s, fr), h = s.hand ? s.hand[min(i, s.hand.length - 1)] : [7, 28], ux = P.flip ? gx + s.ax - h[0] : gx - s.ax + h[0], uy = gy - s.ay + h[1]; for (const [n, a] of [['umb_top', 1], ['umb_top_rl', rl], ['umb_top_rr', rr]]) if (A[n]) this.spr(c, n, 0, ux, uy, { raw: 1, a, flip: P.flip, how: P.how }); } if (P.cut !== undefined) c.restore(); if (P.after) P.after(c, gx, gy);
    if (f.star > 0 && !P.nostar) { const late = f.boss && TUNE.bossStar - f.star > .62, top = y0 - (f.boss ? (late ? 104 : 152) : k === 'jump' ? 58 : 66), r = f.boss ? 24 : 12; for (let i = 0; i < 3; i++) { const a = this.t * 5 + i * TAU / 3; this.spr(c, 'star', this.t * 8 + i, x - (f.boss ? (late ? -8 : 18) : 1) + cos(a) * r, top + sin(a) * r * .3); } }
    if (!f.boss && f.hp < f.max * .5 && Math.random() < .05) this.bits.push({ t: 0, x: x - 5 + Math.random() * 10, y: y0 - 14 - Math.random() * 26, vx: -4 + Math.random() * 8, vy: -16, g: -6, d: .8, s: 1, col: '#fff3b0', fly: 1 });
  }
  // ── 摆件：只在被照到时才是本来的颜色
  thing(c, i, G) {
    const A = this.A, I = ITEMS[i.n], x = X(i.c + .5), y = Y(i.r + .5 + S.foot), born = this.pop[i.c + ',' + i.r], u = born === undefined ? 1 : clamp((this.t - born) / .16), o = u < 1 ? { sx: 1 + .22 * (1 - u), sy: 1 - .3 * (1 - u) * cos(u * 6) } : {}, dx = i.fl > 0 ? (sin(this.t * 90) > 0 ? 1 : -1) : 0; let name = i.k, f = this.t * (A[i.k]?.fps || 4) + i.id, raw = 0;
    if (i.k === 'lamp' && i.cd > I.every - .2 && A.lamp_shoot) { name = 'lamp_shoot'; f = floor((I.every - i.cd) / .2 * 3); } if (i.k === 'stove' && A.stove_ready && (i.cd > I.every - .4 && i.t > 1 || i.cd < .25)) { name = 'stove_ready'; f = i.cd < .25 ? (sin(this.t * 40) > 0 ? 1 : 0) : floor((I.every - i.cd) / .4 * 4); raw = 1; } if (i.k === 'stone') { f = i.hp > 8 ? 0 : i.hp > 4 ? 1 : 2; raw = 1; } if (i.k === 'candle') { f = floor(clamp(i.t / I.fuse) * 3.99); raw = 1; } if (i.k === 'chime') { const q = floor(this.t * 6 + i.id) % 10; f = q < 6 ? q : 10 - q; raw = 1; }
    const own = { lamp: 1, stove: .75, candle: 1 }[i.k] || 0, [a, b] = own < 1 ? this.rims(x, y - 2) : [0, 0], k = clamp(max(own, (a + b) * .9, .18)); this.blob(c, x, y - 1, i.k === 'stone' ? 20 : 11, .45); if (i.k !== 'lamp' && i.k !== 'candle') this.cast(c, name, raw ? f : this.frame(A[name], f), x, y);
    if (i.k === 'lamp') { c.save(); c.globalAlpha = .3; c.transform(1, 0, .62, -.3, x - 2, y); const s = A[name]; c.drawImage(this.tint(name, 'black'), this.frame(s, f) * s.w, 0, s.w, s.h, -s.ax, -s.ay, s.w, s.h); c.restore(); }
    this.spr(c, name, f, x + dx, y, { ...o, raw, how: 'dim' }); this.spr(c, name, f, x + dx, y, { ...o, raw, a: k }); if (i.fl > .4) this.spr(c, name, f, x + dx, y, { ...o, raw, how: 'white', a: .7 });
    const s = A[name], lp = s.lamp && s.lamp[raw ? clamp(f | 0, 0, s.n - 1) : this.frame(s, f)]; if (lp && u >= 1) { const gx = x + dx + lp[0] - s.ax, gy = y + lp[1] - s.ay, day = 1 - this.dayAt(x, y) * .85, fire = day * (i.k === 'lamp' ? (name === 'lamp_shoot' ? .9 : .5) : i.k === 'candle' ? .5 + i.t / I.fuse * .5 : .28); this.halo(c, gx, gy, i.k === 'lamp' ? 26 : i.k === 'candle' ? 22 + 14 * clamp(i.t / I.fuse) : 13, i.k === 'candle' ? '255,206,190' : i.k === 'stove' ? '255,190,150' : '255,236,180', fire); }
    if (i.hp < i.max && i.k !== 'stone' && i.k !== 'candle') for (let n = 0; n < i.max; n++) { c.fillStyle = INK; c.fillRect(x - 7 + n * 5, y + 3, 5, 4); c.fillStyle = n < i.hp ? CREAM : '#4b4370'; c.fillRect(x - 6 + n * 5, y + 4, 3, 2); }
  }
  wall(c, r, k, G) { const A = this.A, x = X(k + .5), y = Y(r + 1) - 1, B = G.foes.find((f) => f.boss), f = G.g(k, r).k === 'rubble' ? 2 : B && B.x < 9.1 && abs(B.row - r) < 2 ? 1 : 0, [a, b] = this.rims(x, y - 12), q = clamp(a + b); if (!A.wall) return; const jx = f === 1 && B.tell > 0 && sin(this.t * 80) > .4 ? 1 : 0; this.spr(c, 'wall', f, x + jx, y, { raw: 1 }); if (A.wall_lit) this.spr(c, 'wall_lit', f, x + jx, y, { raw: 1, a: floor(q * 4) / 4 }); }

  // ── 艾莉娅
  her(c, G) {
    const P = G.p, x = X(P.x), y = Y(P.y + S.foot), A = this.A, v = P.face < 0 ? 'back' : P.face > 0 ? 'front' : 'side', flip = v === 'side' && P.dir < 0; if (this.lastP) this.walked += min(12, hypot(x - this.lastP[0], y - this.lastP[1])); this.lastP = [x, y]; const go = hypot(P.vx, P.vy) > .5; let name = go ? 'aria_run_' + v : 'aria_idle_' + v, f = go ? this.walked / 13 : this.t * 4, o = { flip };
    if (P.sw) { const a = TUNE.swingUp, b = TUNE.swingHit, e = TUNE.swingEnd; name = 'aria_swing_' + v; f = P.sw === 1 ? (P.swT < a * .5 ? 0 : 1) : P.sw === 2 ? (P.swT < a + b * .55 ? 2 : 3) : P.swT < a + b + e * .6 ? 4 : 5; } else if (P.lock > 0) { if (A.aria_place) { name = 'aria_place'; f = floor((1 - P.lock / TUNE.placeLock) * 3); o.flip = P.dir < 0; } else if (A.ep1_aria_plant) { name = 'ep1_aria_plant'; f = 1; o.flip = P.dir < 0; } }
    if (go && !P.sw && floor(this.walked / 26) !== this.foot) { this.foot = floor(this.walked / 26); this.fx.push({ k: 'spr', n: 'fx_dust', x: x - Math.sign(P.vx) * 7, y, t: 0, d: .26, a: .6 }); this.onsnd('step', 1, P.x); }
    const [a, b] = this.rims(x, y - 4), k = clamp(.68 + a + b + this.dayAt(x, y) * 2); this.blob(c, x, y, 13, .45); this.cast(c, name, f, x, y, o.flip); this.spr(c, name, f, x, y, { ...o, how: 'soft' }); this.spr(c, name, f, x, y, { ...o, a: k });
    if (P.cd > .02 && !G.over) { const w = 22, u = 1 - P.cd / TUNE.swingCd; c.fillStyle = INK; c.fillRect(round(x) - w / 2 - 1, round(y) + 4, w + 2, 4); c.fillStyle = '#4b4370'; c.fillRect(round(x) - w / 2, round(y) + 5, w, 2); c.fillStyle = LILAC; c.fillRect(round(x) - w / 2, round(y) + 5, round(w * u), 2); }
  }

  // ── 地上的记号
  marks(c, G) {
    const [a, b] = G.cell(), t = this.t; if (!G.over && G.g(a, b).put) { const x = X(a) + 3, y = Y(b) + 3, w = 50, h = 42, m = 7; c.globalAlpha = .8; c.fillStyle = CREAM; for (const [u, v, i, j] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { c.fillRect(i > 0 ? u : u - m, j > 0 ? v : v - 1, m, 1); c.fillRect(i > 0 ? u : u - 1, j > 0 ? v : v - m, 1, m); } c.globalAlpha = 1; }
    for (const i of G.items) if (i.k === 'candle') { const [u, v] = G.blast(i.c, i.r), q = i.t / ITEMS[4].fuse, x = X(u), w = X(v) - x, y = Y(i.r) + 4; this.dith(c, x, y, w, 40, '#ffc3b4', 2 + 5 * q); c.fillStyle = '#ffd9cc'; const n = floor(t * 14) % 6; for (let k = -n; k < w; k += 6) { const p = max(0, k), l = min(3 + min(0, k), w - p); if (l > 0) { c.fillRect(round(x + p), y, l, 1); c.fillRect(round(x + w - p - l), y + 39, l, 1); } } }
    for (const i of G.items) if (i.k === 'chime') for (let k = 0; k < 4; k++) { const s = (t * .11 + k / 4 + i.id * .13) % 1, x = X(s * 9), y = Y(i.r) + 26 + sin(s * 26) * 5; c.globalAlpha = hump(s) * .75; c.fillStyle = '#bfe3ff'; c.fillRect(round(x), round(y), 3, 2); c.fillRect(round(x) + 2, round(y) - 6, 1, 6); c.fillRect(round(x) + 3, round(y) - 6, 2, 1); c.globalAlpha = 1; }
    const B = G.foes.find((f) => f.boss); if (B && B.tell > 0) { const u = 1 - B.tell / B.tellMax, x0 = X(max(0, B.x - .7 - TUNE.bossReach)), x1 = X(B.x - .5), low = B.coat < 3 ? 1 : 0, y = Y(B.row - 1 + low) + 2, h = 140 - 48 * low; this.dith(c, x0, y, x1 - x0, h, AMB, 2 + 5 * u); c.fillStyle = AMB; c.fillRect(round(x0), y, round(x1 - x0), 1); c.fillRect(round(x0), y + h, round(x1 - x0), 1); c.fillRect(round(x0), y, 1, h); }
  }
  // 会被扇去哪格：那一格亮一圈，淡淡一个影子站在那里，一串箭头流过去
  aim(c, G, top) {
    const Q = G.aim(); if (!Q || G.p.sw || G.over || this.scene) return; const f = Q.f, on = G.p.cd <= .12, x0 = X(f.x), y0 = Y(f.y + .5), x1 = X(Q.x), y1 = Y(Q.row + .5), t = this.t; if (f.boss && !Q.ok) return; c.save(); c.globalAlpha = on ? 1 : .3;
    if (!top) { if (Q.ok && !f.boss) { const x = round(x1) - 25, y = round(y1) - 20, w = 50, h = 41; this.dith(c, x, y, w, h, CREAM, 4); c.fillStyle = CREAM; const n = floor(t * 12) % 8; for (let k = -n; k < w; k += 8) { const p = max(0, k), l = min(5 + min(0, k), w - p); if (l > 0) { c.fillRect(x + p, y, l, 1); c.fillRect(x + w - p - l, y + h, l, 1); } } for (let k = -n; k < h; k += 8) { const p = max(0, k), l = min(5 + min(0, k), h - p); if (l > 0) { c.fillRect(x + w, y + p, 1, l); c.fillRect(x, y + h - p - l, 1, l); } } const g = this.A[f.k + '_dizzy'] ? f.k + '_dizzy' : 'walk_dizzy'; this.spr(c, g, 0, x1, y1 + 14, { how: 'cream', a: .3, raw: 1 }); } c.restore(); return; }
    const cx = (p) => { c.fillStyle = INK; c.fillRect(p[0] - 5, p[1] - 5, 11, 11); }; void cx;
    if (!Q.ok) { const x = round(x0), y = round(y0 + Q.dy * 24); for (const [col, w] of [[INK, 4], ['#ff8f9a', 2]]) { c.fillStyle = col; for (let i = -6; i <= 6; i++) { c.fillRect(x + i - w / 2, y + i - w / 2, w, w); c.fillRect(x + i - w / 2, y - i - w / 2, w, w); } } c.restore(); return; }
    if (f.boss) { const x = round(X(f.x) - 26), y = round(clamp(Y(G.p.y) - 24, Y(f.row - .5), Y(f.row + 1.5))), r = 13 + (floor(t * 9) % 3) * 2; c.fillStyle = CREAM; for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4, u = cos(a), v = sin(a); for (let i = 0; i < 7; i++) c.fillRect(round(x + u * (r + i)) - 1, round(y + v * (r + i)) - 1, 2, 2); } c.restore(); return; }
    let P; if (Q.wet && Q.dy) P = [[x0 + 4, y0 + Q.dy * 8], [x0 + 12, (y0 + y1) / 2], [x0 + 30, y1], [x1 - 14, y1]]; else if (Q.dy) P = [[x0 + 14, y0 + Q.dy * 2], [x0 + 14, y1 - Q.dy * 8]]; else P = [[x0 + 14, y0 - 6], [x1 - 6, y0 - 6]];
    const len = []; let sum = 0; for (let i = 1; i < P.length; i++) { len.push(hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); sum += len[i - 1]; } const gap = 11, n = max(1, floor(sum / gap)), off = (t * 34) % gap; for (let k = 0; k < n + 1; k++) { let d = k * gap + off, i = 0; if (d > sum) continue; const e = clamp(min(d, sum - d) / 8 + .3); while (i < len.length - 1 && d > len[i]) d -= len[i++]; const u = d / len[i], x = round(lerp(P[i][0], P[i + 1][0], u)), y = round(lerp(P[i][1], P[i + 1][1], u)), ax = Math.sign(round((P[i + 1][0] - P[i][0]) / len[i])), ay = Math.sign(round((P[i + 1][1] - P[i][1]) / len[i])); c.globalAlpha = (on ? 1 : .3) * e; for (const [col, g] of [[INK, 1], [CREAM, 0]]) { c.fillStyle = col; for (let q = -4; q <= 4; q++) { const bx = ax ? x + ax * (3 - abs(q)) : x + q, by = ay ? (ax ? y + q : y + ay * (3 - abs(q))) : y + q; c.fillRect(bx - g, by - g, 2 + g * 2, 2 + g * 2); } } } c.restore();
  }

  // ── 特效
  fire(c, a, b, y, k, sd) { // 一排火苗：两像素一列，粉红的边、奶油白的芯
    const t = floor(this.t * 16) + sd, n = (x) => { const s = sin(x * 12.9898 + t * 78.233) * 43758.5453; return s - floor(s); }; for (let x = round(a); x < b; x += 2) { const e = min(1, min(x - a + 6, b - x + 6) / 26), q = .5 + .5 * sin(x * .21 + t * .9) * sin(x * .083 - t * .55), h = (9 + 25 * q * q + n(x) * 9) * e * k; if (h < 1) continue; for (const [col, f, w] of [['#b8406a', 1.12, 0], ['#ee6f7f', 1, 0], ['#ffa99a', .72, 1], ['#ffe0b8', .48, 2], ['#fffbe8', .26, 3]]) { c.fillStyle = col; const g = round(h * f); c.fillRect(x, round(y) - g, 2, max(0, g - w)); } if (n(x + 7) > .93) { c.fillStyle = '#ffe0b8'; c.fillRect(x, round(y - h - 4 - n(x) * 12), 1, 2); } }
  }
  effects(c, G, dt, top) {
    for (const f of this.fx) { if (!top) { if (f.wait > 0) { f.wait -= dt; continue; } f.t += dt; } if (f.wait > 0) continue; const under = f.k === 'dust' || f.k === 'poof' || f.k === 'slam' || f.k === 'enter'; if (under === !!top) continue; const u = clamp(f.t / f.d);
      if (f.k === 'spr') { const s = this.A[f.n]; if (s) { const i = f.raw !== undefined ? min(s.n - 1, f.raw + floor(u * (s.n - f.raw))) : min(s.n - 1, floor(u * s.n)); this.spr(c, f.n, i, f.x, f.y, { raw: 1, a: f.a }); if (f.big) { this.spr(c, f.n, i, f.x - 14, f.y - 12, { raw: 1 }); this.spr(c, f.n, i, f.x + 12, f.y + 9, { raw: 1 }); } } }
      if (f.k === 'num') { const y = f.y - 4 - 16 * ease(u); c.globalAlpha = u > .7 ? (1 - u) / .3 : 1; const w = this.text(c, f.s, f.x + 4, y, { col: '#bfe9ff' }); this.drip(c, f.x - w / 2 - 6, y - 3); c.globalAlpha = 1; }
      if (f.k === 'gust') { const x = X(G.p.x), y = Y(G.p.y + S.foot), i = min(4, floor(u * 5)); if (f.face) this.spr(c, 'fx_gust_v', i, x + (f.face < 0 ? -4 : 0), f.face < 0 ? y - 52 : y - 14, { raw: 1, sy: f.face > 0 ? -1 : 1 }); else this.spr(c, 'fx_gust', i, x + f.dir * 18, y - 28, { raw: 1, flip: f.dir < 0 }); }
      if (f.k === 'dust') { const i = min(3, floor(u * 4)), d = (f.big ? 9 : 5) + 9 * ease(u); this.spr(c, 'fx_dust', i, f.x - d, f.y + 1, { raw: 1 }); this.spr(c, 'fx_dust', i, f.x + d, f.y + 1, { raw: 1, flip: 1 }); }
      if (f.k === 'poof') { if (f.big) { const i = u < .3 ? 0 : u < .5 ? 1 : u < .62 ? 2 : u < .74 ? 3 : 4; this.blob(c, f.x, f.y, 40, .4); if (u < .86) this.spr(c, 'boss_end', i, f.x, f.y, { raw: 1 }); else this.melt(c, 'boss_end', 4, f.x, f.y, (u - .86) / .14, 0); } else { this.melt(c, this.A[f.kind + '_dizzy'] ? f.kind + '_dizzy' : 'walk_dizzy', 0, f.x, f.y - 6 * u, clamp(u * 2.6), 0); this.spr(c, 'fx_poof', floor(u * 7), f.x, f.y, { raw: 1 }); } }
      if (f.k === 'umb') { const x = f.x + 96 * u, y = f.y - sin(u * 2.5) * 66 + 10 * u; this.spr(c, 'umb_top_blown', floor(f.t * 12) % 4, x, y, { raw: 1, a: u > .8 ? (1 - u) * 5 : 1 }); }
      if (f.k === 'boom') { if (this.A.fx_boom) { const s = this.A.fx_boom; c.save(); c.beginPath(); c.rect(f.a, 0, f.b - f.a, H); c.clip(); this.spr(c, 'fx_boom', min(s.n - 1, floor(u * s.n)), f.x, f.y, { raw: 1 }); c.restore(); } else { const e = ease(clamp(u * 3.2)), k = u < .45 ? 1 : 1 - (u - .45) / .55; this.fire(c, lerp(f.x, f.a, e), lerp(f.x, f.b, e), f.y, k, 0); } if (u < .16) { c.globalAlpha = 1 - u / .16; c.fillStyle = '#fffaf0'; c.fillRect(round(f.a), round(f.y - 40), round(f.b - f.a), 42); c.globalAlpha = 1; } }
      if (f.k === 'slam') { if (this.A.fx_slam) this.spr(c, 'fx_slam', min(this.A.fx_slam.n - 1, floor(u * this.A.fx_slam.n)), f.x, f.y, { raw: 1 }); else { const r = 20 + 62 * ease(u), n = 22; for (let k = 0; k < n; k++) { const a = k / n * TAU, q = (1 - u) * 7 * (.7 + (k * 7 % 5) / 8); if (q < 1) continue; this.disc(c, f.x + cos(a) * r, f.y - 46 + sin(a) * r * .62 - 9 * u, q, k % 2 ? '#8f88b4' : '#655e8c'); } } }
      if (f.k === 'enter') { const [dx, dy] = this.door, e = u < .6 ? ease(u / .6) : 1, x = lerp(f.x, dx - 8, e) - (u > .6 ? (u - .6) * 60 : 0), y = lerp(f.y, dy, e) - (u > .6 ? (u - .6) * 70 : 0), k = f.kind + '_move', nm = this.A[k] ? k : 'walk_move'; c.globalAlpha = u > .75 ? (1 - u) * 4 : 1; this.spr(c, nm, this.t * 13, x, y); c.globalAlpha = 1; } }
    if (!top) { this.fx = this.fx.filter((f) => f.t < f.d); return; }
    for (const b of this.bits) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt + (b.fly ? sin(b.t * 6 + b.y) * .25 : 0); b.y += b.vy * dt; const u = b.t / b.d; if (u > .7 && (b.t * 30 | 0) % 2) continue; c.fillStyle = b.col; c.fillRect(round(b.x), round(b.y), b.s, b.s); } this.bits = this.bits.filter((b) => b.t < b.d);
  }
  drip(c, x, y) { x = round(x); y = round(y); const R = ['..o..', '.oao.', '.oao.', 'oabbo', 'obbbo', '.ooo.'], C = { o: '#2b5f9e', a: '#e8faff', b: '#8fd3ff' }; R.forEach((r, j) => [...r].forEach((q, i) => { if (C[q]) { c.fillStyle = C[q]; c.fillRect(x + i, y + j - 1, 1, 1); } })); }

  // ── 屋里：炉火、窗光、坐在炉边的影子
  home(c, G) {
    const A = this.A, lv = this.lv, h = A['hearth' + lv], Q = A['yard' + lv].seats || S.seats, t = this.t; this.door = A['yard' + lv].door || S.door; if (A['house_lit' + lv]) { c.globalAlpha = .82 + .1 * sin(t * 2.1) + .06 * sin(t * 5.3); c.drawImage(A['house_lit' + lv].img, 0, 0); c.globalAlpha = 1; } if (h) this.spr(c, 'hearth' + lv, t * 8, h.at[0], h.at[1]); const ax = h ? h.at[0] + h.w / 2 : 40, ay = h ? h.at[1] + h.h / 2 : 118; this.halo(c, ax, ay + 4, 40, '255,170,110', .32 + .06 * sin(t * 7));
    const big = this.sit.find((s) => s.k === 'boss'); if (big && t > big.t && A.boss_warm) { this.blob(c, 84, 200, 40, .4); this.spr(c, 'boss_warm', t * 2, 84, 202); return; }
    this.sit.forEach((s, i) => { if (t < s.t || !Q[i]) return; const [x, y] = Q[i], u = clamp((t - s.t) * 5), b = sin(t * 2.3 + i * 1.7) > .2 ? 1 : 0, n = A['sit_' + s.k] ? 'sit_' + s.k : 'sit_walk'; if (this.dayAt(x, y) > .5) { const m = clamp((this.dayAt(x, y) - .5) * 2.4); if (!s.gone) { s.gone = 1; for (let k = 0; k < 10; k++) this.bits.push({ t: 0, x, y: y - 8, vx: -16 + k * 3.4, vy: -18 - (k * 7 % 16), g: -10, d: 1 + (k % 4) * .2, s: 1, col: k % 2 ? '#fff3b0' : '#3a3168', fly: 1 }); } this.melt(c, n, 0, x, y - 9 * m, m, 0); return; } this.blob(c, x, y, 8, .4); this.spr(c, n, 0, x, y + (u < 1 ? -round(hump(u) * 5) : 0), { raw: 1, sx: b ? 1.06 : 0, sy: b ? .94 : 1 }); // 舒服地一起一伏，头顶冒一颗小暖心
      const a = (t * .45 + i * .37) % 1; if (u >= 1 && a < .75) { const hx = round(x + 5 + sin(a * 7) * 2), hy = round(y - 17 - a * 14); c.globalAlpha = a > .5 ? (.75 - a) * 4 : 1; c.fillStyle = '#ffb7a8'; c.fillRect(hx, hy, 2, 2); c.fillRect(hx + 3, hy, 2, 2); c.fillRect(hx, hy + 1, 5, 2); c.fillRect(hx + 1, hy + 3, 3, 1); c.fillRect(hx + 2, hy + 4, 1, 1); c.globalAlpha = 1; } });
  }

  // ── 过场。intro 端起茶→雾里亮眼睛→放下杯子站起来；win 坐回去端起茶→又被打断；lose 镜头推到炉边。按任意键跳到底
  begin(k, G) { this.scene = { k, t: 0, lv: this.yard(G), said: {} }; }
  get busy() { return !!(this.scene && this.scene.k === 'intro'); }              // 开场时规则先不走
  get ready() { return !this.scene || (this.scene.k !== 'intro' && this.scene.card); }    // 结算牌出来了没有
  skip() { const s = this.scene; if (!s) return false; if (s.k === 'intro') { this.scene = null; this.zoom = 1; this.focus = [320, 180]; return true; } if (!s.card) { s.t = max(s.t, s.end || 0); s.card = 1; s.jump = 1; this.dawn = s.k === 'win' ? 1 : 0; return true; } return false; }
  say(n, v) { const s = this.scene; if (s && !s.said[n]) { s.said[n] = 1; this.onsnd(n, v || .7, 1); } }
  seat(c, sip, bang) { const T = TEA[this.scene.lv], y = T.y, x = T.x; if (!this.A.ep1_aria_sit_tea) return; this.spr(c, 'ep1_aria_sit_tea', sip ? 1 : 0, x, y, { raw: 1, flip: T.flip }); if (T.mask) { c.save(); c.beginPath(); T.mask.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.closePath(); c.clip(); c.drawImage(this.night, 0, 0); c.drawImage(this.over, 0, 0); if (this.A['house_lit' + this.lv]) c.drawImage(this.A['house_lit' + this.lv].img, 0, 0); c.restore(); } const hx = x + (T.flip ? -13 : 13), hy = y - (sip ? 34 : 28); for (let k = 0; k < 3; k++) { const a = (this.t * .7 + k / 3) % 1; c.globalAlpha = hump(a) * .55; c.fillStyle = '#efe9ff'; c.fillRect(round(hx + sin(a * 7 + k) * 2), round(hy - a * 13), 1, 2); c.globalAlpha = 1; } if (bang) this.bang(c, x + (T.flip ? -2 : 2), y - 72); }
  bang(c, x, y) { x = round(x); y = round(y); for (const [col, g] of [[INK, 1], [CREAM, 0]]) { c.fillStyle = col; c.fillRect(x - 1 - g, y - g, 3 + g * 2, 6 + g * 2); c.fillRect(x - 1 - g, y + 8 - g, 3 + g * 2, 2 + g * 2); } }
  eyes(c, x, y, u, gap = 7) { if (u <= 0) return; const r = u < .3 ? .6 : 2, b = (this.t * 1.1 + x) % 2.6 < .1; for (const s of [0, gap]) { c.fillStyle = '#fff3cf'; const q = round(x + s), w = round(y); if (b || r < 1) c.fillRect(q - 1, w, 3, 1); else { c.fillRect(q - 1, w - 2, 2, 4); c.fillRect(q - 2, w - 1, 4, 2); } } this.halo(c, x + gap / 2, y, 14, '255,243,207', .35 * u); }
  // 走到哪一步了：返回这一刻要不要画场上的她
  play(c, G, dt) {
    const s = this.scene, T = TEA[s.lv], t = s.t += dt, cut = (z, x, y) => { this.zoom = z; this.focus = [x, y]; }, pan = (u, z0, a, z1, b) => { const e = inout(clamp(u)); this.zoom = lerp(z0, z1, e); this.focus = [lerp(a[0], b[0], e), lerp(a[1], b[1], e)]; }, runTo = (x0, y0, x1, y1, u) => { const e = clamp(u), x = lerp(x0, x1, e), y = lerp(y0, y1, e); if (e < 1) { this.walked += hypot(x1 - x0, y1 - y0) * dt / s.run; this.blob(c, x, y, 13, .45); this.spr(c, abs(x1 - x0) > abs(y1 - y0) * .6 ? 'aria_run_side' : y1 > y0 ? 'aria_run_front' : 'aria_run_back', this.walked / 13, x, y, { flip: x1 < x0 }); } return e; }; s.bar = 0;
    if (s.k === 'intro') {
      const x1 = X(G.p.x), y1 = Y(G.p.y + S.foot), gx = T.x + (T.flip ? 24 : 34), gy = T.y + 20;
      if (t < 1.6) { cut(2, ...T.look); s.bar = 1; this.seat(c, t > .55 && t < 1.55); if (t > .5) this.say('cup'); }
      else if (t < 2.75) { cut(3, 600 - (t - 1.6) * 6, 184); s.bar = 1; s.fog = 1; if (t > 1.85) this.say('eyes', .9); }
      else if (t < 3.35) { cut(2, ...T.look); s.bar = 1; this.seat(c, 0, t > 2.85); if (t > 2.8) this.say('cup_down'); }
      else { const u = (t - 3.35) / 1.15; pan(u * 1.1, 2, T.look, 1, [320, 180]); s.bar = 1 - clamp(u * 1.4); s.run = 1; this.say('stand', .6); if (u < .12) this.seat(c, 0, 1); else if (runTo(gx, gy, x1, y1, (u - .12) / .88) >= 1) { this.scene = null; this.zoom = 1; this.focus = [320, 180]; return true; } }
      return false;
    }
    if (s.k === 'win') {
      if (t > .45) this.dawn = min(1, this.dawn + dt * .37); if (s.from === undefined) { s.from = [X(G.p.x), Y(G.p.y + S.foot)]; s.to = [T.x + (T.flip ? 24 : 34), T.y + 20]; s.run = clamp(hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) / 190, .5, 1.7); s.end = 1.9 + s.run + (this.isLast(G) === 2 ? 3.6 : 2); } const a = 1.9, b = a + s.run; this.morning(c, t);
      if (t < a) { cut(1, 320, 180); const n = this.A.aria_win; this.blob(c, ...s.from, 13, .45); if (n) this.spr(c, 'aria_win', min(n.n - 1, floor(max(0, t - .3) * n.fps)), ...s.from, { raw: 1 }); else this.spr(c, 'aria_idle_front', t > .45 && t < .8 ? 2 : 0, s.from[0], s.from[1] - round(abs(sin(t * 8)) * 3), { raw: 1 }); }
      else if (t < b) { runTo(...s.from, ...s.to, (t - a) / s.run); pan((t - a) / s.run, 1, [320, 180], 2, T.look); s.bar = clamp((t - a) / s.run); }
      else { cut(2, ...T.look); s.bar = 1; const q = t - b, last = this.isLast(G); this.seat(c, q > .55 && q < (last === 2 ? 2.7 : 1.35), !last && q > 1.45); if (q > .5) this.say('cup'); if (q > 1.35) this.say(last ? 'sigh' : 'eyes', .8); if (!last && q > 1.35) { const e = ease(clamp((q - 1.35) * 6)); if (s.lv === 2) { const x = 270, y = 236; c.save(); c.beginPath(); c.rect(x - 40, y - 60, 80, 62); c.clip(); this.spr(c, 'jump_float', this.t * 3, x, y + 26 * (1 - e) + round(sin(this.t * 4))); c.restore(); if (e < 1 || q < 1.7) this.spr(c, 'fx_splash', min(5, floor((q - 1.35) * 14)), x, y, { raw: 1 }); } else this.icon(c, 'warn_walk', T.look[0] + 48, T.look[1] + 74 - 22 * e); } if (t > s.end) s.card = 1; }
      return false;
    }
    const D = (this.A['yard' + this.lv].seats || S.seats)[1]; pan((t - .3) / .7, 1, [320, 180], 2, [D[0] + 46, D[1] - 6]); s.bar = clamp((t - .3) / .7); s.end = 1.6; if (t > s.end) s.card = 1; const L = this.A.aria_lose; this.blob(c, X(G.p.x), Y(G.p.y + S.foot), 13, .45); if (L) this.spr(c, 'aria_lose', min(L.n - 1, floor(t * 4)), X(G.p.x), Y(G.p.y + S.foot), { raw: 1 }); else this.spr(c, 'aria_idle_front', 2, X(G.p.x), Y(G.p.y + S.foot), { raw: 1 }); return false;
  }

  // 清晨：露水一颗颗亮一下，林子里还在等的眼睛一双双合上，几只鸟飞过去
  morning(c, t) {
    for (const [x, y, w] of [[604, 128, .5], [618, 196, .8], [600, 236, 1.05]]) { const k = clamp((t - w) * 3); if (k < 1) this.eyes(c, x, y, clamp(t * 4) * (1 - k), 6); }
    if (this.dawn > 0) for (let i = 0; i < 26; i++) { const x = 90 + (i * 197 % 500), y = 76 + (i * 89 % 226), d = this.dayAt(x, y), q = (d - .25) * 3; if (q > 0 && q < 1) { this.spr(c, 'fx_pick', min(3, floor(q * 4)), x, y, { raw: 1 }); } }
    if (t > 1.3) for (let i = 0; i < 5; i++) { const u = (t - 1.3 - i * .16) / 4.2; if (u <= 0 || u >= 1) continue; const x = round(660 - u * 760), y = round(30 + (i % 3) * 9 - sin(u * PI) * 14 + sin(t * 3 + i) * 2), up = floor(t * 7 + i) % 2; c.fillStyle = '#4b3f7e'; c.fillRect(x, y, 2, 1); if (up) { c.fillRect(x - 2, y - 1, 2, 1); c.fillRect(x + 2, y - 1, 2, 1); c.fillRect(x - 3, y - 2, 1, 1); c.fillRect(x + 4, y - 2, 1, 1); } else { c.fillRect(x - 2, y + 1, 2, 1); c.fillRect(x + 2, y + 1, 2, 1); } }
  }

  // ── 一帧
  draw(G, dt) {
    const v = this.v, t = this.t += dt, A = this.A; if (!A.yard1) return; if (this.last !== G) { this.last = G; } this.bake(G);
    // 没有演完的结尾自己接上
    if (G.over && !this.scene && G.overT > .15) this.begin(G.over, G);
    this.shake = max(0, this.shake - dt * 9); this.flash = max(0, this.flash - dt * 4.2); for (const k in this.kick) this.kick[k] = max(0, this.kick[k] - dt); { const q = this.cam; for (const a of ['x', 'y']) { q['v' + a] += (-q[a] * 210 - q['v' + a] * 17) * dt; q[a] += q['v' + a] * dt; } }
    for (const d of this.dark) { d.t += dt; const u = d.t; d.v = u < .05 ? 1.25 : u < .12 ? .1 : u < .2 ? .8 : u < .27 ? 0 : u < .33 ? .4 : 0; } this.dark = this.dark.filter((d) => d.t < 1.5);
    if (this.lv === 2 && A.water) { const f = floor(t * A.water.fps) % A.water.n; if (f !== this.waterF || this.waterK !== this.bakeKey) { this.waterF = f; this.waterK = this.bakeKey; for (const [cv, n] of [[this.night, 'water'], [this.lit, 'water_lit']]) if (A[n]) { const g = cv.getContext('2d'), s = A[n]; g.drawImage(s.img, f * s.w, 0, s.w, s.h, s.at[0], s.at[1], s.w, s.h); this.bridge(g, n !== 'water', G); } } }
    this.light(G); const sc = this.scene, focusing = this.zoom !== 1;
    v.setTransform(1, 0, 0, 1, 0, 0); v.globalAlpha = 1; v.globalCompositeOperation = 'source-over'; v.imageSmoothingEnabled = false; v.drawImage(this.edge, 0, 0); if (this.dawn && A['yard' + this.lv + '_dawn']) { this.edgeDay ||= this.rim(A['yard' + this.lv + '_dawn'].img, 110); for (let x = 0; x < this.vw; x += 24) { v.globalAlpha = this.dayAt(x - this.sx + 12, 200); if (v.globalAlpha > .01) v.drawImage(this.edgeDay, x, 0, 24, this.vh, x, 0, 24, this.vh); } v.globalAlpha = 1; } v.save(); v.translate(this.sx, this.sy);
    v.drawImage(this.night, 0, 0); v.drawImage(this.over, 0, 0); if (this.dawn && this.day) v.drawImage(this.day, 0, 0);
    // 灯刚灭的那一块：比夜色还暗一下，心里一紧
    for (const d of this.dark) if (d.t > .33) { const a = (1.5 - d.t) / 1.17 * .75; for (const [q, n] of [[1, 2], [.84, 3], [.66, 4], [.46, 5]]) { v.globalAlpha = a; v.fillStyle = this.tile('#04040f', n + 1); for (let j = -round(d.ry * q); j <= d.ry * q; j++) { const w = round(d.rx * q * Math.sqrt(max(0, 1 - j * j / (d.ry * d.ry * q * q)))); v.fillRect(round(d.x) - w, round(d.y + j), w * 2, 1); } } v.globalAlpha = 1; }
    this.home(v, G); if (!sc) this.marks(v, G); this.aim(v, G, 0); this.effects(v, G, dt, 0); this.under(v, G, dt);
    for (const d of G.dews) { if (d.life - d.t < 2.5 && sin(t * 18) > .35) continue; const x = X(d.x), y = Y(d.y) + 8, z = d.z * 30; v.globalAlpha = .4; v.fillStyle = '#04040f'; v.fillRect(round(x) - 4, round(y), 8, 2); v.globalAlpha = 1; if (z > 14) { v.fillStyle = 'rgba(190,228,255,.55)'; v.fillRect(round(x), round(y - z - 30), 1, 14); } this.halo(v, x, y - z - 6, 13, '120,190,255', .42); this.spr(v, 'dew', t * 5 + d.id, x, y - z - (z < 1 ? round(abs(sin(t * 3 + d.id)) * 2) : 0)); }
    const Q = []; for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) { const g = G.g(k, r).k; if (g === 'wall') Q.push([r + .97, () => this.wall(v, r, k, G)]); if (g === 'rubble') Q.push([r + .3, () => this.wall(v, r, k, G)]); }
    for (const i of G.items) Q.push([i.r + .78, () => this.thing(v, i, G)]); if (!sc || !sc.nofoes) for (const f of G.foes) Q.push([f.boss ? f.row + 1.86 : f.y + .8, () => this.foe(v, f, G)]); if (!sc) Q.push([G.p.y + S.foot, () => this.her(v, G)]); if (this.lv === 2 && G.level < 10 && G.g(4, 2).k === 'bridge') Q.push([2.93, () => this.rail(v)]); this.more(Q, v, G, dt); Q.sort((a, b) => a[0] - b[0]); for (const q of Q) q[1]();
    for (const h of G.shots) { const x = X(h.x), y = Y(h.r + .8) - 26; this.halo(v, x, y, 14, '255,236,180', .6); this.spr(v, 'orb', t * 12, x, y); }
    this.above(v, G, dt); if (sc) this.play(v, G, dt); this.effects(v, G, dt, 1);
    // 雾从右边漫进来，下边也有一层
    const fa = sc && sc.fog && this.zoom === 2 ? 2 : 1, day = max(0, 1 - this.dawn * 1.6); if (day > 0) for (let k = 0; k < fa; k++) { this.fog(v, 520, 60 + k * 40, 160, 96, .55 * day, 7 + k * 5, k % 2); this.fog(v, 556, 150, 130, 96, .8 * day, 9, 1); this.fog(v, 500, 236, 180, 96, .6 * day, 6, 0); } if (day > 0) this.fog(v, -60, 286, 780, 96, .5 * day, -5, 1); if (sc && sc.k === 'intro' && sc.fog && sc.t < 2.75) { v.fillStyle = 'rgba(4,4,20,.42)'; v.fillRect(-60, -40, 800, 460); this.fog(v, 480, 130, 240, 96, .9, 16, 0); this.fog(v, 480, 172, 240, 96, .9, 11, 1); for (const [x, y, w, g] of [[588, 176, 1.8, 7], [610, 158, 2.12, 6], [604, 200, 2.3, 6], [566, 196, 2.42, 6], [624, 184, 2.5, 5]]) this.eyes(v, x, y, clamp((sc.t - w) * 5), g); }
    if (this.dawn) { v.globalCompositeOperation = 'lighter'; v.globalAlpha = this.dawn * .14; const g = v.createLinearGradient(640, 0, 300, 200); g.addColorStop(0, '#ff9f8a'); g.addColorStop(.5, '#7a3f6a'); g.addColorStop(1, 'rgba(20,10,40,0)'); v.fillStyle = g; v.fillRect(-this.sx, -this.sy, this.vw, this.vh); v.globalAlpha = 1; v.globalCompositeOperation = 'source-over'; } else this.flies(v, t);
    v.restore(); v.drawImage(this.vig, 0, 0); v.save(); v.translate(this.sx, this.sy); this.aim(v, G, 1); if (!sc) { this.warn(v, G); this.hints(v, G); } v.restore(); if (!sc) this.hud(v, G);
    this.blit(G, focusing);
  }
  under() {}
  more() {}
  above() {}
  flies(c, t) { for (let i = 0; i < 9; i++) { const a = t * (.16 + i * .013) + i * 2.1, x = 110 + ((i * 83) % 460) + sin(a) * 26, y = 84 + ((i * 47) % 210) + cos(a * 1.3) * 16, b = sin(t * 1.7 + i * 1.9); if (b < .1) continue; c.globalAlpha = b; c.fillStyle = '#d9f7a6'; c.fillRect(round(x), round(y), 1, 1); this.halo(c, x, y, 6, '190,240,140', b * .5); c.globalAlpha = 1; } }
  rail(c) { const b = this.A.bridge_front, q = this.A.bridge_front_lit; if (!b) return; c.drawImage(b.img, ...b.at); const [l, r] = this.rims(300, 206), k = max(l + r, this.dawn); if (q && k > .05) { c.globalAlpha = min(1, floor(k * 4 + .5) / 4); c.drawImage(q.img, ...q.at); c.globalAlpha = 1; } }
  // 把画布放大到屏幕：平时整数倍；过场推近时按焦点裁一块。镜头的轻推和震动在这一步加，按屏幕像素走，不会糊
  blit(G) {
    const c = this.c, cw = this.cv.width, ch = this.cv.height, s = this.s * this.zoom, q = this.shake; c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; let ox, oy; const jx = round((Math.random() - .5) * q * this.s * 1.2 - this.cam.x * this.s * .5), jy = round((Math.random() - .5) * q * this.s * 2 - this.cam.y * this.s * .5);
    if (this.zoom === 1) { ox = floor((cw - this.vw * s) / 2); oy = floor((ch - this.vh * s) / 2); } else { const fx = this.sx + this.focus[0], fy = this.sy + this.focus[1]; ox = clamp(cw / 2 - fx * s, cw - this.vw * s, 0); oy = clamp(ch / 2 - fy * s, ch - this.vh * s, 0); }
    if (jx || jy) { c.fillStyle = '#05040e'; c.fillRect(0, 0, cw, ch); } c.drawImage(this.view, round(ox) + jx, round(oy) + jy, round(this.vw * s), round(this.vh * s)); { const sc = this.scene; if (sc && sc.bar && sc.bars !== 0) { const h = round(ch * .085 * sc.bar / this.s) * this.s; c.fillStyle = '#05040e'; c.fillRect(0, 0, cw, h); c.fillRect(0, ch - h, cw, h); } if (sc && sc.card) this.card(G); } if (this.stick) this.pad();
  }
  pad() { const k = this.stick, c = this.c, d = this.dpr, s = this.s; c.save(); c.globalAlpha = .55; for (const [x, y, r, col] of [[k.x0, k.y0, 42, '#2a2350'], [k.x, k.y, 18, '#e9defc']]) { const R = round(r * d / s); c.fillStyle = col; for (let j = -R; j <= R; j++) { const w = floor(Math.sqrt(R * R - j * j)); if (col === '#2a2350' && abs(j) < R - 1) { const w2 = floor(Math.sqrt((R - 2) * (R - 2) - j * j)); c.globalAlpha = .28; c.fillRect(x * d - w2 * s, y * d + j * s, w2 * 2 * s, s); c.globalAlpha = .7; c.fillRect(x * d - w * s, y * d + j * s, (w - w2) * s, s); c.fillRect(x * d + w2 * s, y * d + j * s, (w - w2) * s, s); } else c.fillRect(x * d - w * s, y * d + j * s, w * 2 * s, s); } } c.restore(); }

  // ── 界面：字尽量少
  plate(c, x, y, w, h, o = {}) { x = round(x); y = round(y); c.globalAlpha = o.a ?? .9; c.fillStyle = INK; c.fillRect(x + 1, y, w - 2, h); c.fillRect(x, y + 1, w, h - 2); c.fillStyle = o.fill || (o.on ? '#3a2f66' : '#231c40'); c.fillRect(x + 2, y + 1, w - 4, h - 2); c.fillRect(x + 1, y + 2, w - 2, h - 4); c.fillStyle = o.edge || (o.on ? '#8f7cc8' : '#40366a'); c.fillRect(x + 2, y + 1, w - 4, 1); c.fillRect(x + 1, y + 2, 1, h - 4); c.fillRect(x + w - 2, y + 2, 1, h - 4); c.fillRect(x + 2, y + h - 2, w - 4, 1); c.globalAlpha = 1; }
  keycap(c, s, x, y) { const w = s.length > 1 ? 30 : 15; x = round(x - w / 2); y = round(y); c.fillStyle = INK; c.fillRect(x - 1, y - 1, w + 2, 18); c.fillStyle = '#b9a8dc'; c.fillRect(x, y, w, 16); c.fillStyle = '#fff8e8'; c.fillRect(x, y, w, 14); this.text(c, s, x + w / 2 + (s.length > 1 ? 0 : .5), y + 7, { col: '#33234f', out: null }); }
  warn(c, G) { for (const w of G.warns()) { const n = 'warn_' + w.k, k = this.A[n] ? n : 'warn_walk', x = 604 + 8 * (1 - w.u), y = Y(w.row) + 26, b = sin(this.t * 9) > -.3; c.globalAlpha = b ? 1 : .55; this.plate(c, x - 12, y - 12, 26, 22, { on: 1, fill: '#4b3f7e', edge: CREAM }); c.fillStyle = CREAM; for (let i = 0; i < 4; i++) c.fillRect(round(x) - 13 - i, round(y) - 4 + i, 1, 7 - i * 2); this.icon(c, k, x + 1, y - 1); c.globalAlpha = 1; } }
  hints(c, G) {
    const h = G.hint; this.glow = 0; if (!h) return; const T = this.touch, x = X(G.p.x), y = max(6 - this.sy, Y(G.p.y + S.foot) - 100 + round(sin(this.t * 6) * 2));
    if (h === 'move') { if (!T) { this.keycap(c, 'W', x, y - 19); this.keycap(c, 'A', x - 18, y); this.keycap(c, 'S', x, y); this.keycap(c, 'D', x + 18, y); } else { const u = (this.t % 1.5) / 1.5, bx = 128, by = 250; this.disc(c, bx, by, 25, CREAM); this.disc(c, bx, by, 23, '#2a2350'); this.disc(c, bx + 14 * ease(clamp(u * 1.7)), by, 9, '#e9defc'); } return; }
    if (h === 'swing' || h === 'up' || h === 'down') { this.glow = 'swing'; const a = h === 'up' ? -1 : h === 'down' ? 1 : 0; if (T) { if (a) { this.disc(c, x, y + 6, 10, INK); this.disc(c, x, y + 6, 9, '#fff8e8'); c.fillStyle = '#33234f'; const ax = round(x), ay = round(y) + 6; for (let i = 0; i < 5; i++) c.fillRect(ax - i, ay + a * (5 - i), i * 2 + 1, 1); c.fillRect(ax - 1, a > 0 ? ay - 5 : ay, 3, 6); } return; } if (a) { this.keycap(c, a < 0 ? 'W' : 'S', x - 20, y); this.keycap(c, '空格', x + 8, y); } else this.keycap(c, '空格', x, y); return; }
    const n = +h.slice(5); this.glow = n; if (!T) this.keycap(c, String(n), x, y); else this.spr(c, 'icon_' + ITEMS[n].k, 0, x, y + 6);
  }
  hud(c, G) {
    const A = this.A, t = this.t, T = this.touch, cx = T ? this.sx + 336 : floor(this.vw / 2), y = max(0, this.sy) + 9;
    // 夜走到哪了：月亮沿着一串小点走到太阳那边
    { const w = 62, e = clamp(G.t / G.endT); c.globalAlpha = .5; c.fillStyle = INK; c.fillRect(cx - w - 10, y - 7, w * 2 + 32, 17); c.fillRect(cx - w - 12, y - 5, w * 2 + 36, 13); c.globalAlpha = 1; for (let i = 0; i <= 20; i++) { const u = i / 20, x = round(cx - w + u * w * 2), yy = y + 3 - round(sin(u * PI) * 5); c.fillStyle = INK; c.fillRect(x - 1, yy - 1, 3, 3); c.fillStyle = u < e ? '#5a4f86' : CREAM; c.fillRect(x, yy, 1, 1); } const sx = cx + w + 11, sy = y + 3; this.disc(c, sx, sy, 5, INK); this.disc(c, sx, sy, 4, '#ffe2a0'); c.fillStyle = '#ffe2a0'; for (const [a, b] of [[0, -7], [0, 7], [-7, 0], [7, 0], [-5, -5], [5, -5], [-5, 5], [5, 5]]) c.fillRect(sx + a, sy + b, 1, 1); this.spr(c, 'icon_moon', 0, cx - w + e * w * 2, y + 2 - round(sin(e * PI) * 5)); }
    const B = G.foes.find((f) => f.boss); if (B) { const w = 118, x = cx - w / 2, yy = y + 15; this.plate(c, x - 24, yy - 6, 22, 19, { on: 1, fill: '#6a5a9a' }); this.icon(c, 'warn_boss', x - 13, yy + 3); c.fillStyle = INK; c.fillRect(x - 1, yy, w + 2, 7); c.fillStyle = '#40366a'; c.fillRect(x, yy + 1, w, 5); c.fillStyle = '#e8708a'; c.fillRect(x, yy + 1, round(w * clamp(B.hp / B.max)), 5); c.fillStyle = '#ffb3b8'; c.fillRect(x, yy + 1, round(w * clamp(B.hp / B.max)), 1); }
    for (const b of this.buttons) {
      if (b.k === 'blow') continue; const q = b.px, on = b.k === 'place' ? G.can(b.n) : b.k === 'swing' ? G.p.cd <= 0 : !!G.at(...G.cell()), lock = b.k === 'place' && !G.open(b.n), gl = this.glow === (b.k === 'place' ? b.n : b.k), dx = b.k === 'place' && this.kick[b.n] > 0 ? (sin(t * 70) > 0 ? 2 : -2) : 0, nu = b.k === 'place' && this.unl[b.n] !== undefined ? t - this.unl[b.n] : 9, dy = nu < .8 ? -round(abs(sin(nu * 8)) * 8 * (1 - nu)) : gl ? -round(abs(sin(t * 7)) * 3) : 0, x = q.x + dx, yy = q.y + dy;
      if (lock) { this.plate(c, x, yy, q.w, q.h, { a: .45 }); continue; } if (q.round) { this.disc(c, x + 32, yy + 32, 32, INK); this.disc(c, x + 32, yy + 32, 30, gl ? CREAM : on ? '#8f7cc8' : '#40366a'); this.disc(c, x + 32, yy + 32, 28, on ? '#3a2f66' : '#231c40'); } else this.plate(c, x, yy, q.w, q.h, { on, edge: gl || nu < 1.6 ? CREAM : 0 }); if (nu < .9) for (let k = 0; k < 8; k++) { const a = k * PI / 4 + .4, r = 22 + ease(nu / .9) * 16; this.spr(c, 'star', t * 9 + k, x + q.w / 2 + cos(a) * r, yy + q.h / 2 + sin(a) * r, { a: 1 - nu / .9 }); }
      const ic = 'icon_' + (b.k === 'place' ? ITEMS[b.n].k : b.k), ix = x + q.w / 2, iy = yy + q.h / 2 + (T ? 0 : -3), tag = (tx, ty, w, col) => { c.fillStyle = INK; c.fillRect(round(tx), round(ty), w, 11); c.fillStyle = col; c.fillRect(round(tx) + 1, round(ty) + 1, w - 2, 9); }; this.spr(c, ic, 0, ix, iy, on ? {} : { how: 'dim' }); if (!on) this.spr(c, ic, 0, ix, iy, { how: 'black', a: .38 });
      if (b.k === 'place') { const cost = ITEMS[b.n].cost, rich = G.dew >= cost; tag(x + q.w - 19, yy + q.h - 11, 19, rich ? '#2d4f86' : '#4a2f55'); this.drip(c, x + q.w - 17, yy + q.h - 8); this.text(c, cost, x + q.w - 6.5, yy + q.h - 5, { col: rich ? '#e8faff' : '#ff9aa8', out: null }); if (!T) { tag(x, yy, 10, on ? '#6a5a9a' : '#40366a'); this.text(c, b.n, x + 5.5, yy + 6, { col: on ? '#fff8e8' : '#b9a8dc', out: null }); } }
      else if (!T) { const w = b.k === 'swing' ? 28 : 11; tag(x + (q.w - w) / 2, yy + q.h - 9, w, on ? '#6a5a9a' : '#40366a'); this.text(c, b.k === 'swing' ? '空格' : 'X', x + q.w / 2 + .5, yy + q.h - 3, { col: on ? '#fff8e8' : '#b9a8dc', out: null }); }
      if (b.k === 'swing' && G.p.cd > 0) { const u = 1 - G.p.cd / TUNE.swingCd, w = q.w - (q.round ? 28 : 8), xx = x + (q.w - w) / 2, y2 = q.round ? yy + q.h - 14 : yy + 3; c.fillStyle = INK; c.fillRect(round(xx) - 1, round(y2) - 1, w + 2, 4); c.fillStyle = LILAC; c.fillRect(round(xx), round(y2), round(w * u), 2); }
    }
    // 手上的露水
    { const x = T ? max(6, this.sx < 40 ? this.inset + 6 : this.sx - 40) : this.buttons[0].px.x - 50, yy = T ? 8 : this.buttons[0].px.y + 8; this.plate(c, x, yy, 42, 22, { on: 1 }); this.spr(c, 'icon_dew', 0, x + 11, yy + 11); this.text(c, G.dew, x + 21, yy + 11, { al: 'l', col: '#e8faff' }); }
    if (G.gift && G.t < 4.4 && !G.over) { c.globalAlpha = min(1, G.t * 3, (4.4 - G.t) * 2); this.text(c, '今晚月色好，露水多', cx, max(0, this.sy) + 94); c.globalAlpha = 1; }                       // 连着输了几次，开局多给了露水
    if (G.t < 2.4 && G.L.name && !G.over) { const a = min(1, G.t * 5, (2.4 - G.t) * 2.5); c.globalAlpha = a; this.text(c, G.L.name, cx, max(0, this.sy) + 62, { size: 34 }); c.globalAlpha = 1; }
  }
  isLast(G) { return this.yard(G) === 3 ? 1 : 0; }                                // 这一关没人来打断她：1 = 喝到的茶是凉的，2 = 还热着
  words(G, win) { const last = win && this.isLast(G) === 1; return [last ? '茶凉了' : win ? '天亮了' : '炉边坐满了', last ? '从头再玩' : win ? '下一晚' : '再来一次', win ? 34 : 26]; }
  // 结算牌：画在放大之后的屏幕上，字还是一格一格的
  card(G) {
    const c = this.c, s = this.s, sc = this.scene, q = this.view2 ||= this.mk(150, 84), g = q.getContext('2d'), win = sc.k === 'win', [title, str, big] = this.words(G, win); sc.cardT = (sc.cardT || 0) + 1 / 60; const a = ease(clamp(sc.cardT * 4)); g.clearRect(0, 0, 150, 84); this.plate(g, 0, 0, 150, 84, { on: 1, a: .94, fill: '#241b44', edge: '#8f7cc8' }); this.text(g, title, 75, 28, { size: big }); const T = this.touch, w = str.length * 12; if (!T) this.keycap(g, '空格', 75 - w / 2 - 6, 54); this.text(g, str, T ? 75 : 75 + 16, 61, { col: LILAC }); c.save(); c.globalAlpha = a; const x = round(this.cv.width * .68 - 75 * s), y = round(this.cv.height * .5 - 42 * s + (1 - a) * 12 * s); c.drawImage(q, min(x, this.cv.width - 156 * s), y, 150 * s, 84 * s); c.restore();
  }
}
root.Paint = Paint;
})(globalThis);
