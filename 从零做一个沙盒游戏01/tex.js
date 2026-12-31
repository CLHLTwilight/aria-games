// 地形和背景的像素画：全部由程序按调色板画出来。一格 16 像素。mk(w,h) 由外面给（浏览器用 OffscreenCanvas，服务器检查时用 node 的画布）。
export const T = 16;
export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const hex = (c) => c.length === 4 ? [1, 2, 3].map((i) => parseInt(c[i] + c[i], 16)) : [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)], mix = (a, b, k) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
// 配色：v2 = 第二版（素材拼起来的，艳、平），v4 = 成品（奶油、丁香、柔绿）
export const PAL = {
  v2: { out: '#4a2f22', dirt: ['#a06a3c', '#8a5830', '#b97f4c'], stone: ['#8b8f98', '#737780', '#a5a9b2'], grass: ['#58c94b', '#3fa03c', '#8bea6c'], wood: ['#b98148', '#935f30', '#d7a066'], brick: ['#5f6ea8', '#4a5688', '#7e8dc6'], roof: ['#c8584e', '#9c3f3a', '#e47a6a'], ore: ['#ffcf5a', '#d99a2b', '#fff0a8'], wall: .42 },
  v4: { out: '#3b2746', dirt: ['#8d6257', '#74493f', '#a87c6a'], stone: ['#81809c', '#66647f', '#a09fba'], grass: ['#7cbf86', '#4f9474', '#c3e8a4'], wood: ['#b58a6a', '#8d6149', '#d8b08a'], brick: ['#6b6299', '#524a7c', '#8f86bd'], roof: ['#9a78b8', '#74558f', '#c0a0da'], ore: ['#ffd97a', '#d9a63e', '#fff4c4'], wall: .4 },
};
export const ID = { air: 0, dirt: 1, grass: 2, stone: 3, wood: 4, brick: 5, plat: 6, ore: 7, roof: 8, glass: 9 }, NAME = Object.fromEntries(Object.entries(ID).map(([k, v]) => [v, k]));
const px = (g, x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
// 无缝的底纹，64×64
function base(mk, kind, P, seed) {
  const N = 64, c = mk(N, N), g = c.getContext('2d'), r = rng(seed), [a, d, l] = P[kind === 'grass' ? 'dirt' : kind === 'plat' ? 'wood' : kind === 'glass' || kind === 'ore' ? 'stone' : kind]; px(g, 0, 0, a, N, N);
  const dot = (x, y, w, h, col) => { for (const ox of [0, -N]) for (const oy of [0, -N]) px(g, x + ox, y + oy, col, w, h); };
  if (kind === 'dirt' || kind === 'grass') { for (let i = 0; i < 46; i++) { const x = r() * N | 0, y = r() * N | 0, w = 2 + (r() * 3 | 0); dot(x, y, w, 2, d); if (r() < .5) dot(x + 1, y - 1, w - 1, 1, d); } for (let i = 0; i < 30; i++) dot(r() * N | 0, r() * N | 0, 1 + (r() * 2 | 0), 1, l); for (let i = 0; i < 7; i++) { const x = r() * N | 0, y = r() * N | 0; dot(x, y, 3, 2, mix(P.stone[0], a, .3)); dot(x, y, 2, 1, mix(P.stone[2], a, .2)); } }
  else if (kind === 'stone' || kind === 'ore') { for (let i = 0; i < 17; i++) { const x = r() * N | 0, y = r() * N | 0, w = 6 + (r() * 8 | 0), h = 4 + (r() * 5 | 0); dot(x, y, w, h, mix(a, l, .22)); dot(x, y + h, w, 1, d); dot(x + w, y + 1, 1, h, d); dot(x + 1, y, w - 2, 1, mix(a, l, .6)); } for (let i = 0; i < 24; i++) dot(r() * N | 0, r() * N | 0, 2, 1, d); if (kind === 'ore') for (let y = 0; y < N; y += 16) for (let x = 0; x < N; x += 16) for (let i = 0; i < 4; i++) { const u = x + 2 + (r() * 10 | 0), v = y + 2 + (r() * 10 | 0); dot(u, v, 3, 3, P.ore[1]); dot(u, v, 2, 2, P.ore[0]); dot(u, v, 1, 1, P.ore[2]); } }
  else if (kind === 'wood' || kind === 'plat') { for (let y = 0; y < N; y += 8) { px(g, 0, y, mix(a, l, .35), N, 1); px(g, 0, y + 7, d, N, 1); const o = (y / 8 % 2) * 16 + 8; for (let x = o; x < N; x += 32) px(g, x, y, d, 1, 8); for (let i = 0; i < 5; i++) dot(r() * N | 0, y + 2 + (r() * 4 | 0), 3 + (r() * 6 | 0), 1, mix(a, d, .5)); } }
  else if (kind === 'brick') { for (let y = 0; y < N; y += 8) { const o = (y / 8 % 2) * 8; for (let x = -8; x < N; x += 16) { const k = mix(a, r() < .5 ? l : d, r() * .28); dot(x + o, y, 15, 7, k); dot(x + o, y, 15, 1, mix(k, l, .5)); dot(x + o, y + 6, 15, 1, mix(k, d, .6)); } px(g, 0, y + 7, mix(d, P.out, .5), N, 1); for (let x = o - 1; x < N; x += 16) if (x >= 0) px(g, x, y, mix(d, P.out, .5), 1, 7); } }
  else if (kind === 'roof') { for (let y = 0; y < N; y += 8) { const o = (y / 8 % 2) * 4; for (let x = -8; x < N; x += 8) { dot(x + o, y, 7, 7, r() < .4 ? mix(a, l, .25) : a); dot(x + o, y, 7, 1, l); dot(x + o + 1, y + 6, 5, 1, d); dot(x + o + 7, y, 1, 7, d); } px(g, 0, y + 7, d, N, 1); } }
  else { px(g, 0, 0, '#bfe3ee', N, N); for (let i = 0; i < 9; i++) dot(r() * N | 0, r() * N | 0, 5, 1, '#e8f8ff'); }
  return c;
}
export class Tex {
  constructor(mk, pal = 'v4', seed = 7) { this.mk = mk; this.P = PAL[pal]; this.kind = pal; this.b = {}; for (const k in ID) if (k !== 'air') this.b[ID[k]] = base(mk, k, this.P, seed + ID[k] * 31); this.r = rng(seed); this.gt = Array.from({ length: 64 }, () => { const r = this.r; return [r(), r(), r(), r()]; }); }
  // 画一格：n = 上右下左有没有同类实心
  tile(g, id, tx, ty, X, Y, n) {
    const b = this.b[id], P = this.P, u = ((tx % 4) + 4) % 4 * T, v = ((ty % 4) + 4) % 4 * T; if (id === ID.plat) { px(g, X, Y, P.wood[1], T, 5); px(g, X, Y, P.wood[2], T, 1); px(g, X, Y + 1, P.wood[0], T, 2); px(g, X, Y + 5, P.out, T, 1); if (!n[3]) px(g, X, Y, P.out, 1, 6); if (!n[1]) px(g, X + 15, Y, P.out, 1, 6); if (tx % 4 === 0) px(g, X + 7, Y + 5, P.wood[1], 2, 6); return; }
    if (id === ID.glass) { g.globalAlpha = .45; g.drawImage(b, u, v, T, T, X, Y, T, T); g.globalAlpha = 1; px(g, X, Y, P.wood[1], T, 1); px(g, X, Y + 15, P.wood[1], T, 1); px(g, X, Y, P.wood[1], 1, T); px(g, X + 15, Y, P.wood[1], 1, T); return; }
    g.drawImage(b, u, v, T, T, X, Y, T, T); const [tU, tR, tD, tL] = n, o = P.out, nm = id === ID.grass ? 'dirt' : id === ID.ore ? 'stone' : NAME[id], lt = (P[nm] || P.dirt)[2], gr = this.gt[(tx * 7 + ty * 13) & 63];
    if (!tD) { px(g, X, Y + 15, o, T, 1); px(g, X, Y + 14, P[nm][1], T, 1); } if (!tL) { px(g, X, Y, o, 1, T); px(g, X + 1, Y, mix(lt, P.dirt[0], .3), 1, T - 1); } if (!tR) { px(g, X + 15, Y, o, 1, T); px(g, X + 14, Y, P[nm][1], 1, T); }
    if (!tU) { if (id === ID.grass) { const G = P.grass; px(g, X, Y, G[0], T, 5); px(g, X, Y, G[2], T, 1); for (let i = 0; i < T; i += 2) { const q = this.gt[(tx * 16 + i * 5 + ty) & 63], h = 1 + (q[0] * 4 | 0); px(g, X + i, Y + 5, G[0], 2, h); px(g, X + i, Y + 5 + h, G[1], 2, 1); if (q[1] < .25) px(g, X + i, Y + 1, G[2], 1, 2); } if (!tL) px(g, X, Y, G[1], 1, 7); if (!tR) px(g, X + 15, Y, G[1], 1, 7); } else { px(g, X, Y, o, T, 1); px(g, X, Y + 1, lt, T, 1); } }
    // 凸角削圆
    const cut = (x, y) => g.clearRect(X + x, Y + y, 1, 1); if (!tU && !tL) { cut(0, 0); if (id <= 3) { cut(1, 0); cut(0, 1); } } if (!tU && !tR) { cut(15, 0); if (id <= 3) { cut(14, 0); cut(15, 1); } } if (!tD && !tL) cut(0, 15); if (!tD && !tR) cut(15, 15); if (gr[3] < 0) cut(0, 0);
  }
  wall(g, id, tx, ty, X, Y) { const b = this.b[id], u = ((tx + 1) % 4 + 4) % 4 * T, v = ((ty + 2) % 4 + 4) % 4 * T; g.drawImage(b, u, v, T, T, X, Y, T, T); g.fillStyle = this.kind === 'v2' ? 'rgba(20,14,30,.52)' : 'rgba(38,24,58,.44)'; g.fillRect(X, Y, T, T); }
}
// 远景：一层层的山和树林的剪影，可以横着接起来
export function ridge(mk, w, h, seed, { hi = .55, rough = 1, trees = 0, col = '#8fa', top = null, kind = 'hill' }) {
  const c = mk(w, h), g = c.getContext('2d'), r = rng(seed), K = Array.from({ length: 5 }, (_, i) => [(1 + i * (kind === 'mount' ? 2 : 1)) * 1, r() * 6.283, (1 / (1 + i * 1.1)) * (kind === 'mount' ? 1 : .8)]), Y = []; let m = 0; const PK = Array.from({ length: 11 }, (_, i) => [(i + r() * .8) * w / 11, .55 + r() * .75, .42 + r() * .34, .55 + r() * .4]); for (let x = 0; x < w; x++) { let v = 0; if (kind === 'mount') { v = -1; for (const [X, H0, s1, s2] of PK) for (const o of [-w, 0, w]) { const d = x - X - o; v = Math.max(v, H0 - Math.abs(d) * (d < 0 ? s1 : s2) / (h * .30)); } v += Math.sin(x * .9) * .012 + Math.sin(x * .31 + 2) * .03 + Math.sin(x * .113) * .04; } else for (const [f, p, a] of K) v += a * Math.sin(x / w * 6.283 * f * 2 + p); Y.push(v); m = Math.max(m, Math.abs(v)); }
  for (let x = 0; x < w; x++) { let y = Math.round(h * (1 - hi) - Y[x] / m * h * .3 * rough); if (kind === 'mount') y += ((x * 7919) % 5 < 2 ? 1 : 0); px(g, x, y, col, 1, h - y); if (top) px(g, x, y, top, 1, 2); Y[x] = y; }
  if (trees) for (let i = 0; i < trees; i++) { const x = r() * w | 0, s = 9 + r() * 16, y = Y[x] + 4, pine = r() < .55; for (const ox of [0, -w, w]) { g.fillStyle = col; if (pine) for (let k = 0; k < s; k++) { const hw = Math.max(1, (k % 5) * .55 + k * .3); g.fillRect(Math.round(x + ox - hw), Math.round(y - s + k), Math.round(hw * 2), 1); } else { for (let k = 0; k < 5; k++) { const a = k * 1.256, q = s * .32; g.beginPath(); g.arc(x + ox + Math.cos(a) * q * .8, y - s * .72 + Math.sin(a) * q * .6, q * .8, 0, 7); g.fill(); } g.fillRect(x + ox - 1, y - s * .6, 2, s * .7); } if (top) { g.fillStyle = top; g.fillRect(Math.round(x + ox), Math.round(y - s), 1, 2); } } }
  return c;
}
