// 第四条路「跨海大桥」的景：满月、海、灯塔的光、悬索桥。全部用代码画，风格跟着前三条路。
(() => {
'use strict';
const { clamp, lerp } = globalThis.MOTO, { A, light, glow, mk, ctx, hex, BAYER } = globalThis.PX, X = globalThis.PAINT.api, { hs, R0, line, blit, add, thing, put, each, wall, lampLight, bearing, BACK, SIDE, LOOK } = X, reg = (k, c, o) => { A[k] = { img: c, w: c.width, h: c.height, n: 1, ax: c.width >> 1, ay: c.height, m: 67, ...o }; return A[k]; };
const noise = (x, k) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return lerp(hs(i * 13 + k), hs(i * 13 + 13 + k), s); };

// ── 天 ── 一圈 960 格宽，左右能接：深蓝到淡青的十几档，星星，被月光照亮上沿的云
function sky() {
  if (A['~bsky']) return A['~bsky']; const w = 960, h = 230, c = mk(w, h), z = ctx(c), D = z.createImageData(w, h), B = new Uint32Array(D.data.buffer), P = ['#060b26', '#081030', '#0b173c', '#0f1f4a', '#152a59', '#1d376a', '#28477c', '#385b8e', '#4d73a0', '#6a8fb0', '#8fabb9', '#b8c4bc', '#dcd9be'].map(hex), n = P.length - 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = y / h, v = n * (u * .62 + u ** 6 * .38) + (BAYER[(y & 3) << 2 | (x & 3)] - .5) * .9; B[y * w + x] = P[clamp(Math.round(v), 0, n)]; }
  for (let i = 0; i < 150; i++) { const x = hs(i) * w | 0, y = hs(i + 400) ** 1.5 * 150 | 0, b = hs(i + 800); B[y * w + x] = b > .7 ? 0xfff4fbff : b > .35 ? 0xffd9c3a8 : 0xffa8805a; if (b > .93) for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) B[clamp(y + e, 0, h - 1) * w + (x + a + w) % w] = 0xffd9b896; }
  const T = ['#1a2f5e', '#2c4877', '#4a6a94', '#86a3b8', '#d3d6c4'].map(hex); for (let i = 0; i < 13; i++) { const cx = hs(i + 50) * w, cy = 78 + hs(i + 60) * 118, L = 90 + hs(i + 70) * 190, th = 3 + hs(i + 80) * 8 * (1 - (cy - 78) / 190); for (let a = 0; a < L; a++) { const u = a / L, e = Math.sin(u * Math.PI) ** .7, up = R0(th * e * (.35 + noise(a / 9, i * 7))), dn = R0(th * .45 * e * (.4 + noise(a / 15, i * 7 + 3))), x = R0(cx + a) % w; for (let y = -up; y <= dn; y++) { const k = up ? -y / up : 0, q = cy + y | 0; if (q < 0 || q >= h) continue; B[q * w + x] = T[y === -up ? 4 : k > .55 ? 3 : k > .1 ? 2 : y < dn ? 1 : 0]; } } }
  z.putImageData(D, 0, 0); return reg('~bsky', c, { ax: 0, ay: h });
}
// 满月：边上暗一圈，几块浅浅的影子
function moon(r) {
  const k = '~full' + r; if (A[k]) return A[k]; const n = r * 2 + 3, c = mk(n, n), z = ctx(c), D = z.createImageData(n, n), B = new Uint32Array(D.data.buffer), P = ['#fffef2', '#fff8de', '#f6ecc9', '#e6d8b2', '#cfc0a2'].map(hex), S = [[-.3, -.28, .34], [.22, -.42, .2], [.34, .08, .3], [-.12, .3, .26], [-.52, .16, .16], [.05, -.05, .17], [.5, .42, .15]];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (x - r - 1) / r, b = (y - r - 1) / r, d = Math.hypot(a, b); if (d > 1.005) continue; let v = d > .93 ? 1.7 : d > .8 ? .9 : .3; for (const [p, q, s] of S) { const e = Math.hypot(a - p, (b - q) * 1.15) / s + (noise(a * 9 + 20, 5) - .5) * .35; if (e < 1) v += 1.5 * (1 - e) + .55; } v += (BAYER[(y & 3) << 2 | (x & 3)] - .5) * .9; B[y * n + x] = P[clamp(Math.round(v), 0, 4)]; }
  z.putImageData(D, 0, 0); return reg(k, c, { ax: r + 1, ay: r + 1 });
}
// 灯塔的光：两道，慢慢扫；正对着这边的一瞬整个灯亮起来
function beam(x, y, k = 1) {
  const g = X.g, a = X.t * .9; for (const o of [0, Math.PI]) { const c = Math.cos(a + o), s = Math.sin(a + o), L = 620 * c * k, w = 20 + 46 * (1 - Math.abs(c)); if (s < -.1 && Math.abs(c) < .4) continue; const F = g.createLinearGradient(x, 0, x + L, 0); F.addColorStop(0, 'rgba(255,244,207,1)'); F.addColorStop(.45, 'rgba(255,244,207,.8)'); F.addColorStop(1, 'rgba(255,244,207,0)'); g.fillStyle = F;                    // 越远越淡，末端看不出断口
    for (const [m, al] of [[1, .07], [.62, .09], [.3, .13]]) { g.globalAlpha = al * (.55 + .45 * Math.max(0, s)); g.beginPath(); g.moveTo(x, y - 1); g.lineTo(x + L, y - w * m); g.lineTo(x + L, y + w * m * .8); g.lineTo(x, y + 1); g.closePath(); g.fill(); } g.globalAlpha = 1; const f = Math.max(0, s) ** 14; if (f > .02) { add(glow(46, '#fff6d8'), x, y, f); add(glow(120, '#dfe9ff'), x, y, f * .6); } }
}
const progress = () => clamp(X.G.p.z / X.G.R.len, 0, 1);
BACK.bridge = () => {
  const g = X.g, W = X.W, hy = X.hy, S = sky(), y = hy + 1 - S.h, o = ((-look() * X.cam.f * .5 - X.t * .5) % S.w + S.w) % S.w | 0; g.fillStyle = '#060b26'; g.fillRect(0, 0, W, hy + 2); for (let x = o - S.w; x < W; x += S.w) g.drawImage(S.img, x, y);
  const mx = R0(bearing(0)), M = moon(62); add(glow(190, '#7fb0ff'), mx, hy - 42, .45); add(glow(110, '#ffeec4'), mx, hy - 42, .5); g.drawImage(M.img, mx - M.ax, hy - 42 - M.ay);
  // 前面的岬角和灯塔，越骑越近
  const u = progress(), n = u < .4 ? 1 : u < .78 ? 2 : 3, c = A.sea_cape, lx = R0(bearing(.2)); if (c) { const im = light('sea_cape', 0, { id: 'bcape', mul: '#4a66a8', rim: '#dfe6ff', rimA: .5 }), T = A['lighthouse_' + n], y0 = hy - c.ay + 2; g.drawImage(im, lx - c.top[0], y0); for (let x2 = lx - c.top[0] + 219, f = 1; x2 < W; x2 += 159, f ^= 1) blit(im, 60, 0, 159, c.h, x2, y0, 159, c.h, 1e9, f); if (T) { const tl = light('lighthouse_' + n, 0, { id: 'btower', mul: '#c3d0f2', rim: '#ffffff', rimA: .4 }); g.drawImage(tl, lx - T.ax, y0 + c.top[1] - T.ay); beam(lx, y0 + c.top[1] - T.h + 6, .7 + .5 * u); add(glow(9 + n * 3, '#fff6d8'), lx, y0 + c.top[1] - T.h + 6, .9); } }
  g.fillStyle = '#dfe6cf'; g.globalAlpha = .5; g.fillRect(0, hy - 1, W, 1); g.globalAlpha = 1;
};
const look = () => X.G.heading(X.G.eye.z) - X.cam.yaw;

// ── 桥 ──
function rail() {
  if (A.bridge_rail) return; const w = 128, h = 74, c = mk(w, h), z = ctx(c), r = (x, y, a, b, f) => { z.fillStyle = f; z.fillRect(x, y, a, b); };
  for (let x = 4; x < w; x += 16) { r(x, 8, 3, h - 14, '#26345f'); r(x, 8, 2, h - 14, '#8fa3cc'); } r(0, 0, w, 9, '#1a2550'); r(0, 1, w, 3, '#eef3ff'); r(0, 4, w, 4, '#a9bade'); r(0, 34, w, 5, '#26345f'); r(0, 34, w, 3, '#93a7d0'); r(0, h - 9, w, 9, '#1a2550'); r(0, h - 8, w, 3, '#a9bade'); r(0, h - 5, w, 4, '#5a6ea0');
  for (const x of [56, 120]) { r(x, 0, 9, h, '#1a2550'); r(x + 1, 1, 4, h - 2, '#dfe8fb'); r(x + 5, 1, 3, h - 2, '#7c90be'); r(x - 1, 0, 11, 3, '#eef3ff'); } reg('bridge_rail', c, { m: 67, ax: 0, ay: h });
}
// 桥塔：整座门画成一张，1 米 30 格
const TOWER = { m: 30, w: 24, h: 40 };
function tower() {
  if (A['~tower']) return; const m = TOWER.m, w = TOWER.w * m, h = TOWER.h * m, c = mk(w, h), z = ctx(c), r = (x, y, a, b, f) => { z.fillStyle = f; z.fillRect(R0(x), R0(y), R0(a), R0(b)); }, C = ['#16214c', '#2b3b70', '#4a5f98', '#7489bd', '#a8b9de', '#eef3ff'];
  const leg = (x) => { const lw = 2.3 * m; r(x - 2, 0, lw + 4, h, C[0]); r(x, 0, lw, h, C[2]); r(x, 0, lw * .3, h, C[4]); r(x, 0, 3, h, C[5]); r(x + lw * .3, 0, lw * .28, h, C[3]); r(x + lw * .84, 0, lw * .16, h, C[1]); for (let y = 0; y < h; y += m * 2.4) { r(x, y, lw, 2, C[1]); r(x, y + 2, lw, 1, C[4]); } for (let y = m; y < h; y += m * .6) r(x + lw * .46, y, 3, 3, C[1]); }; leg(0); leg(w - 2.3 * m);
  const bar = (y, bh) => { r(0, y - 2, w, bh + 4, C[0]); r(0, y, w, bh, C[2]); r(0, y, w, 3, C[5]); r(0, y + 3, w, bh * .3, C[4]); r(0, y + bh * .82, w, bh * .18, C[1]); for (let x = m; x < w - m; x += m * 1.6) { r(x, y, 2, bh, C[1]); r(x + m * .5, y + bh * .5, 3, 3, C[1]); } };
  bar(0, 2.2 * m); bar(12 * m, 2 * m); bar(26 * m, 2.4 * m); for (const [y0, y1] of [[2.2, 12], [14, 26]]) for (let i = 0; i < 2; i++) { const n = 60; for (let k = 0; k < n; k++) { const u = k / n, a = i ? 1 - u : u, x = lerp(2.3 * m, w - 2.3 * m, a), y = lerp(y0, y1, u) * m; r(x - 7, y - 2, 20, (y1 - y0) * m / n + 6, C[0]); r(x - 4, y, 14, (y1 - y0) * m / n + 2, C[3]); r(x - 4, y, 4, (y1 - y0) * m / n + 2, C[4]); } }
  for (const x of [2.3 * m / 2, w - 2.3 * m / 2]) { r(x - 5, -1, 10, 8, '#ff9ab8'); } reg('~tower', c, { m, ax: w >> 1, ay: h });
}
const SP = 320, T0 = 170, HI = 36, LO = 3.4, cableY = (z) => { const u = (((z - T0) % SP + SP) % SP) / SP; return LO + (HI - LO) * (2 * u - 1) ** 2; };           // 桥塔隔多远、第一座在哪、缆绳最高最低离桥面几米
SIDE.bridge = () => {
  rail(); tower(); const G = X.G, cam = X.cam, V = X.V, bins = X.bins; wall('bridge_rail', (z) => -G.geo(z).out - .15, 1.1); wall('bridge_rail', (z) => G.geo(z).out + .15, 1.1);
  // 主缆和吊索，一段一段按远近排
  const P = cam.pts, col = (d) => d < 40 ? ['#17224e', '#a9badf', '#f2f6ff'] : d < 110 ? ['#22315f', '#8ba0ca', '#c9d6ee'] : ['#3a5284', '#7f97c2', '#a5b8d6'];
  for (const s of [-1, 1]) for (let n = Math.ceil((cam.cz + 1.2) / 8); n * 8 < G.eye.z + 236; n++) { const z = n * 8, X0 = s * (G.geo(z).out + .7), a = cam.at(z, X0, cableY(z)), b = cam.at(z + 8, X0, cableY(z + 8)), f = cam.at(z, X0, .9); if (!a || !b || !f || a.d < .6) continue; bins[b.i].push([b.d, () => { const C = col(a.d), w = clamp(R0(a.s * .3), 1, 26), v = clamp(R0(a.s * .07), 1, 6); if (w > 3) { quad(a.x, a.y, b.x, b.y, w + 2, Math.max(2, b.s * .3 + 2), C[0]); quad(a.x, a.y, b.x, b.y, w, Math.max(1, b.s * .3), C[1]); quad(a.x, a.y - w * .25, b.x, b.y - w * .15, w * .3, Math.max(1, b.s * .08), C[2]); } else line(a.x, a.y, b.x, b.y, C[1], w); const g = X.g; g.fillStyle = C[0]; const hx = R0(a.x); if (v > 2) g.fillRect(hx - (v >> 1) - 1, R0(a.y), v + 2, R0(f.y - a.y)); g.fillStyle = C[1]; g.fillRect(hx - (v >> 1), R0(a.y), v, R0(f.y - a.y)); if (v > 2) { g.fillStyle = C[2]; g.fillRect(hx - (v >> 1), R0(a.y), 1, R0(f.y - a.y)); } }]); }
  each(SP, T0, (z, n, Z, ge) => put(z, 0, (q) => { thing('~tower', q, { k: 2 * (ge.out + 1.9) / (TOWER.w - 2.3) }); for (const s of [-1, 1]) add(glow(clamp(R0(q.s * .8), 3, 40), '#ff9ab8'), q.x + s * (ge.out + 1.9) * q.s, q.y - TOWER.h * q.s, .5 + .5 * Math.sin(X.t * 3)); }));
  each(32, 14, (z, n, Z, ge) => { for (const s of [-1, 1]) { const q = cam.at(z + (s > 0 ? 16 : 0), s * (ge.out + .3)); if (!q || q.d < .9) continue; const k = A.city_lamp ? q.s / 45 : 0; bins[q.i].push([q.d, () => { thing('city_lamp', q); for (const d of [-44, 44]) if (q.y - 178 * k < V.clip[q.i]) add(glow(clamp(R0(q.s * .6), 2, 60), '#fff0c8'), q.x + d * k, q.y - 178 * k, .75); }]); if (q.s > 1.6) V.em.push({ x: q.x - s * 22 * k, y: q.y, l: q.s * 4, w: Math.max(1, q.s * .3), a: 4 }); } });
  void P; void LOOK; void lampLight;
};
// 一头粗一头细的一段，边是硬的
function quad(x0, y0, x1, y1, w0, w1, c) { const g = X.g, n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2))); g.fillStyle = c; if (n > 700) return; for (let i = 0; i <= n; i++) { const u = i / n, w = lerp(w0, w1, u); g.fillRect(R0(lerp(x0, x1, u) - w / 2), R0(lerp(y0, y1, u) - w / 2), Math.max(1, R0(w)), Math.max(1, R0(w))); } }
globalThis.BRIDGE = { sky, moon, beam, rail, tower, cableY, SP, T0, HI, LO, TOWER, quad, noise, reg };
})();
