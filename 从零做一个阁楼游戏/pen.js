// 阁楼里 · 一支会抖的笔。线条每秒换七次抖法，来回三种，所以看着是活的，又不会乱跳。
(function (R) {
  const C = R.C = { paper: '#f6f0e3', floor: '#ece2dc', wall: '#e3d6da', ink: '#3b2b57', soft: '#8f82aa', faint: 'rgba(91,72,128,.26)', lilac: '#d3c7ea', deep: '#6c5a90', rose: '#eaa9bf', blush: '#f3c9d5', cream: '#fffaf1', mint: '#bfe0d0', ice: '#cfe3f3', wood: '#dbcdbf', wood2: '#c7b5a6', foe: '#dcd6e4', foe2: '#b9afcb', amber: '#ea9a28', white: '#ffffff', jam: '#b7a0dc' };
  const h = (a) => { let x = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); x ^= x >>> 16; return (x >>> 0) / 2147483648 - 1; };
  class Pen {
    constructor(g) { this.g = g; this.v = 0; this.s = 1; this.c = 0; this.k = 1; g.lineCap = g.lineJoin = 'round'; }
    seed(n) { this.s = (n | 0) * 1013 + this.v * 7919; this.c = 0; return this; }
    j(a) { return h(this.s + (this.c++) * 31) * a * this.k; }
    jit(P, a) { return P.map(([x, y]) => [x + this.j(a), y + this.j(a)]); }
    // 顺着点画一条软软的线
    soft(P, close) { const g = this.g, n = P.length; g.beginPath(); if (close) g.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2); else g.moveTo(P[0][0], P[0][1]); for (let i = 0; i < n - (close ? 0 : 1); i++) { const a = P[i], b = P[(i + 1) % n]; if (!close && i === 0) continue; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } if (close) g.closePath(); else g.lineTo(P[n - 1][0], P[n - 1][1]); }
    ink(col, w) { const g = this.g; g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
    line(P, w = 2.4, col = C.ink, a = 0.8) { this.soft(this.jit(P, a), false); this.ink(col, w); return this; }
    // 软边的块：颜色比线偏一点点，像印歪了
    blob(P, fill, col = C.ink, w = 2.4, a = 0.8) { const g = this.g, Q = this.jit(P, a); if (fill) { g.save(); g.translate(1.1, 1.2); this.soft(Q, true); g.fillStyle = fill; g.fill(); g.restore(); } if (col) { this.soft(Q, true); this.ink(col, w); } return this; }
    oval(x, y, rx, ry = rx, fill = null, col = C.ink, w = 2.4, a = 0.8, rot = 0) { const n = rx + ry > 60 ? 14 : 9, P = [], cs = Math.cos(rot), sn = Math.sin(rot); for (let i = 0; i < n; i++) { const t = i / n * 6.2832 + 0.3, X = Math.cos(t) * rx * 1.045, Y = Math.sin(t) * ry * 1.045; P.push([x + X * cs - Y * sn, y + X * sn + Y * cs]); } return this.blob(P, fill, col, w, a); }
    // 硬边的块：每条边单独画，转角稍微出头
    poly(P, fill, col = C.ink, w = 2.4, a = 0.9, over = 1.6) { const g = this.g, Q = this.jit(P, a); if (fill) { g.save(); g.translate(1.1, 1.2); g.beginPath(); Q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); g.restore(); } if (col) { g.beginPath(); for (let i = 0; i < Q.length; i++) { const A = Q[i], D = Q[(i + 1) % Q.length], dx = D[0] - A[0], dy = D[1] - A[1], l = Math.hypot(dx, dy) || 1, ux = dx / l * over, uy = dy / l * over, b = this.j(Math.min(1.6, l * 0.02)); g.moveTo(A[0] - ux, A[1] - uy); g.quadraticCurveTo((A[0] + D[0]) / 2 - dy / l * b, (A[1] + D[1]) / 2 + dx / l * b, D[0] + ux, D[1] + uy); } this.ink(col, w); } return this; }
    box(x, y, w, h2, fill, col = C.ink, lw = 2.4, a = 0.9) { return this.poly([[x, y], [x + w, y], [x + w, y + h2], [x, y + h2]], fill, col, lw, a); }
    dot(x, y, r, col = C.ink) { const g = this.g; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); return this; }
    // 斜排线，当阴影用。P 是要填的形状
    hatch(P, gap = 7, col = C.faint, w = 1.6, ang = -0.8) { const g = this.g; g.save(); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, r = Math.hypot(Math.max(...X) - cx, Math.max(...Y) - cy) + 4; g.translate(cx, cy); g.rotate(ang); g.beginPath(); for (let u = -r; u < r; u += gap) { g.moveTo(-r, u + this.j(1.6)); g.lineTo(r, u + this.j(1.6)); } g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.restore(); return this; }
    star(x, y, r, fill, col = C.ink, w = 1.6, rot = 0) { const P = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 - 1.5708 + rot, q = i % 2 ? r * 0.46 : r; P.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } return this.poly(P, fill, col, w, 0.4, 0.3); }
    heart(x, y, s, fill, col = C.ink, w = 2) { const g = this.g, a = [this.j(0.5), this.j(0.5), this.j(0.5), this.j(0.5)], path = () => { g.beginPath(); g.moveTo(x + a[0], y + s * 0.8); g.bezierCurveTo(x - s * 1.35 + a[1], y - s * 0.1, x - s * 0.62, y - s * 1.05 + a[2], x, y - s * 0.34); g.bezierCurveTo(x + s * 0.62 + a[3], y - s * 1.05, x + s * 1.35, y - s * 0.1, x + a[0], y + s * 0.8); }; if (fill) { g.save(); g.translate(0.8, 0.9); path(); g.fillStyle = fill; g.fill(); g.restore(); } if (col) { path(); this.ink(col, w); } return this; }
    text(s, x, y, size, col = C.ink, al = 'center', halo) { const g = this.g; g.font = `${size}px ${R.FONT}`; g.textAlign = al; g.textBaseline = 'middle'; if (halo) { g.strokeStyle = halo; g.lineWidth = size * 0.26; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); return this; }
  }
  R.FONT = 'Xiaolai,"PingFang SC","Microsoft YaHei",sans-serif'; R.Pen = Pen; R.hash = h;
  R.mix = (a, b, u) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), A = p(a), D = p(b); return '#' + A.map((v, i) => Math.round(v + (D[i] - v) * u).toString(16).padStart(2, '0')).join(''); };
  // 小贴图缓存：同一个小东西只画三次（三种抖法），之后直接贴
  R.Stamps = class { constructor() { this.m = new Map(); this.k = 0; } reset(k) { if (Math.abs(k - this.k) > 1e-6) { this.m.clear(); this.k = k; } } get(key, v, r, fn) { const id = key + '|' + v; let c = this.m.get(id); if (!c) { const n = Math.ceil(r * 2 * this.k) + 2; c = R.canvas(n, n); const g = c.getContext('2d'); g.setTransform(this.k, 0, 0, this.k, n / 2, n / 2); const p = new Pen(g); p.v = v; p.seed([...key].reduce((a, q) => a * 31 + q.charCodeAt(0) | 0, 7)); fn(p); c.r = n / 2 / this.k; this.m.set(id, c); } return c; } };
  R.canvas = (w, h2) => { if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h2; return c; } return new OffscreenCanvas(w, h2); };
})(globalThis.Rooms = globalThis.Rooms || {});
