// 画面里多出来的东西。前一半：总比你先到的黄鸭子、打分的猫、指示牌。后一半：第四条路从后面看的样子（借来的车、后座那位、共享单车、车里的小画面）。
(() => {
'use strict';
const { WILD, clamp, lerp, spots } = globalThis.MOTO, { A, light, glow, word, mk } = globalThis.PX, X = globalThis.PAINT.api, { R0, blit, add, thing, put, line, SIDE } = X;
const spr = (n, f, x, y, k = 1, fl = 0) => { const s = A[n]; if (!s) return; blit(light(n, ((f % s.n) + s.n) % s.n, X.K.L), 0, 0, s.w, s.h, x - (fl ? s.w - s.ax : s.ax) * k, y - s.ay * k, s.w * k, s.h * k, 1e9, fl); };

// ── 路边 ── 鸭子每条路后半段只出现一次，终点它已经在了；都不提示
// 固定机位时，她冲过去带起一阵风：1 = 最大，来回晃几下就停。z = 吹到哪里
const gust = (z) => { const G = X.G; if (!G.lens) return 0; const T = (G.p.z - z) / Math.max(20, G.p.v); return T < 0 || T > 1.3 ? 0 : Math.exp(-T / .34) * Math.cos(T * 19); }, bent = new Map();
// 越高的地方被风带得越歪，a = 顶上歪几格
function bend(n, f, a) { const id = n + f + X.K.L.id + a; let c = bent.get(id); if (c) return c; const s = A[n], im = light(n, f, X.K.L), z = (c = mk(s.w + 24, s.h)).getContext('2d'); for (let y = 0; y < s.h; y++) z.drawImage(im, 0, y, s.w, 1, 12 + Math.round(a * Math.max(0, 1 - y / s.ay) ** 1.7), y, s.w, 1); bent.set(id, c); return c; }
// 一根小绒毛的四个样子
const FEATHER = [[[0, 1], [1, 0], [2, 0]], [[0, 0], [1, 1], [2, 1]], [[1, 0], [1, 1], [0, 2]], [[0, 0], [0, 1], [1, 2]]];
// 鸭子：坐着忙自己的事。她冲过去，伞歪一下、掉几根毛，它连头都不抬
function duck(D, n) {
  put(D.z, D.x, (q) => {
    const s = A[n], t = X.t, f = (t * 2 | 0) % s.n, fl = D.x < 0, w = gust(D.z), a = R0(w * (n === 'duck_city' ? 9 : 4)) * (fl ? -1 : 1), k = q.s / 67, lamp = () => { if (n !== 'duck_hill' || q.y - 12 * k > X.V.clip[q.i]) return; const y = 19 - f; blit(s.img, f * s.w + 28, y, 9, 8, q.x + (28 - s.ax) * k, q.y + (y - s.ay) * k, 9 * k, 8 * k); add(glow(clamp(R0(17 * k), 3, 60), '#ffd58a'), q.x + 12 * k, q.y - 11 * k, .75); };      // 山路那只提着一盏小灯，夜里亮着
    if (!X.G.lens) { thing(n, q, { f, flip: fl }); lamp(); return; }
    blit(bend(n, f, -a), 0, 0, s.w + 24, s.h, q.x - (fl ? s.w - s.ax + 12 : s.ax + 12) * k, q.y - s.ay * k, (s.w + 24) * k, s.h * k, X.V.clip[q.i], fl); lamp();
    const T = (X.G.p.z - D.z) / Math.max(20, X.G.p.v), g = X.g, dir = fl ? 1 : -1; if (T > 0 && T < 1.5) for (let i = 0; i < 6; i++) { const u = T / (.8 + X.hs(i + 3) * .6); if (u > 1) continue; const e = 1 - (1 - u) ** 2, x = q.x + dir * (4 + e * (26 + X.hs(i) * 40)) * k + Math.sin(T * 9 + i) * 3 * k, y = q.y - (16 + X.hs(i + 7) * 14 + Math.sin(u * Math.PI) * 16 - u * u * 12) * k, p = Math.max(1, R0(k * .7)), F = FEATHER[(i + (T * 8 | 0)) & 3]; g.globalAlpha = Math.min(1, 2 - 2 * u); for (const [c, o] of [['#2a1838', 1], [i & 1 ? '#fff6d0' : '#f7e08a', 0]]) { g.fillStyle = c; for (const [a, b2] of F) g.fillRect(R0(x) + a * p - o, R0(y) + b2 * p - o, p + o * 2, p + o * 2); } } g.globalAlpha = 1;
  }, D.y);
}
function roadside() {
  const G = X.G, R = G.R, V = X.V, t = X.t, at = (z, x, y, n, o = {}) => { const d = z - G.eye.z; if (d > -8 && d < 190 && A[n]) put(z, x, (q) => thing(n, q, { f: (t * (o.fps || 2) | 0) % A[n].n, flip: x < 0 && !o.keep, k: o.k }), y); }, P = spots(G), D = P.duck, dz = D ? D.z - G.eye.z : 1e9;
  if (dz > -8 && dz < 190 && A['duck_' + R.id]) duck(D, 'duck_' + R.id); { const g = G.geo(R.len); at(R.len - 1.5, g.half + .75, 0, 'duck_goal', { k: 1.25 }); }
  if (!R.wild) return; const g = G.geo(G.p.z), side = g.half + .72; at(130, side, 0, 'sign_fight', { k: 1.25 }); at(R.zones[0].to * R.len + 30, side, 0, 'sign_fight', { k: 1.25 }); at(R.zones[1].to * R.len + 40, side, 0, 'sign_duck', { k: 1.25 }); at(.93 * R.len, side, 0, 'sign_tea', { k: 1.25 });
  // 猫：她做了件漂亮的事，下一桌就举高分；自己摔了举低分
  if (V.catSeen === undefined || V.catG !== G.W) { V.catSeen = 0; V.catG = G.W; V.cat = null; }
  for (const f of G.fx) if (f.id > V.catSeen) { V.catSeen = f.id; if (f.k === 'steal' || f.k === 'flew' || f.k === 'flung' || f.k === 'down' && f.why === 'env') V.cat = { n: 'cats_high', t }; if (f.k === 'crash') V.cat = { n: 'cats_low', t }; }
  if (G.p.st === 'ride' && G.p.v > 40) for (const c of G.cars) if (c.dir < 0 && Math.abs(c.z - G.p.z) < 1.2 && Math.abs(c.x - G.p.x) < 1.75) V.cat = { n: 'cats_high', t };
  if (V.cat && t - V.cat.t > 12) V.cat = null; const T = V.cat ? t - V.cat.t : -1, up = T > .4; for (const z of P.cats) { at(z, side + .25, up && T < .56 ? .1 * Math.sin((T - .4) / .16 * Math.PI) : 0, up ? V.cat.n : 'cats_wait', { fps: up ? 5 : 2, keep: 1 });                    // 先愣半秒，再一起举起来
    if (V.cat && !G.lens && z < G.p.z && z > G.p.z - 6 && t - V.cat.t > .4) V.cat.t = Math.min(V.cat.t, t - 11.5); }
}
for (const k in SIDE) { const f0 = SIDE[k]; SIDE[k] = () => { f0(); roadside(); }; }

// ── 她不在自己车上的时候 ── 返回 true = 已经画了
const ownBike = (v, x, y, k) => { if (v.owner === 'bicycle') { spr('bicycle_back', 0, x, y, k); return; } spr(v.owner === 'aria' ? 'bike_aria' : `bike_${v.owner}_1`, v.owner === 'aria' ? 2 : 0, x, y, k); spr('load_aria', 2, x, y, k); };
function hero(me) {
  const G = X.G, W = G.W, p = G.p, cam = X.cam, M = X.M, g = X.g, t = X.t; if (!W) return false; const at = (z, x, y = 0) => { const q = cam.at(z, x, y); return q && { x: R0(q.x), y: R0(q.y) - M, k: q.s / 67, s: q.s, d: q.d }; };
  if (W.drive && p.st === 'ride') {
    const v = p.veh, P = cam.frame(v.z, v.x); if (!P) return true; X.V.hx = me.x; X.V.hy = me.y - M; g.save(); g.translate(0, -M); X.car(v, P); g.restore(); const q = at(v.z - v.K.hl, v.x);
    if (q && v.kind === 'sprinkler') for (const s of [-1, 1]) { const S = A.fx_sprinkle; if (S) blit(S.img, ((t * 12 | 0) % 4) * S.w, 0, S.w, S.h, q.x + s * 55 * q.k - (s < 0 ? S.w - S.ax : S.ax) * q.k, q.y + 10 * q.k - S.ay * q.k, S.w * q.k, S.h * q.k, 1e9, s < 0); }
    const o = W.own, b = o && at(o.z, o.x); if (b && b.d > 1.2) { if (q) rope(q.x, q.y - 34 * q.k, b.x, b.y - 58 * b.k); ownBike(o, b.x, b.y, b.k); } return true;                              // 自己的摩托用缎带拖在后面
  }
  if (p.st === 'climb') { const c = W.hop && W.hop.car, a = at(p.z, p.x), b = c && at(c.z - c.K.hl * .4, c.x, c.K.h); if (!a) return true; ownBike(p.veh, a.x, a.y, a.k); if (b) fly(a, b, p.stT / WILD.climb, 74); return true; }
  if (p.st === 'hopoff') { const a = at(p.z, p.x); if (!a) return true; const u = clamp(p.stT / .35, 0, 1); ownBike(p.veh, a.x, a.y, a.k); fly({ x: a.x, y: a.y - 90, k: a.k }, { x: a.x, y: a.y - 26, k: a.k }, u, 40); return true; }
  if (p.st === 'scan' || p.st === 'run' && W.broken) {                                                     // 自己的车坏了：扫码骑共享单车
    const a = at(p.z, p.x), s = p.x > 0 ? 1 : -1; if (!a) return true; spr('bike_aria_slide', 2, a.x - s * 74 * a.k, a.y - 4 * a.k, a.k, s < 0); for (let i = 0; i < 5; i++) { const u = (t * .7 + i / 5) % 1; g.globalAlpha = .5 * (1 - u); g.fillStyle = '#c9d2ea'; const r = (4 + u * 12) * a.k; g.fillRect(R0(a.x - (s * 74 - Math.sin(t * 2 + i * 2) * 8) * a.k - r / 2), R0(a.y - (34 + u * 60) * a.k), Math.max(1, R0(r)), Math.max(1, R0(r))); } g.globalAlpha = 1;
    spr('bicycle_lean', 0, a.x + 14 * a.k, a.y, a.k); if (p.st === 'scan') { spr('aria_scan', (t * 3 | 0) % 2, a.x - 22 * a.k, a.y, a.k); if (X.ui.bare) return true; const u = clamp(p.stT / WILD.scan, 0, 1), e = Math.max(.5, a.k), y = a.y - 128 * a.k; g.fillStyle = '#2a1838'; g.fillRect(R0(a.x - 30 * e), R0(y), R0(60 * e), Math.max(4, R0(8 * e))); g.fillStyle = '#a8e6cf'; g.fillRect(R0(a.x - 28 * e), R0(y + 2 * e), R0(56 * e * u), Math.max(2, R0(4 * e))); return true; } return false;
  }
  return false;
}
// 画完她以后：后座那位
function after() {
  const G = X.G, W = G.W, P = W && W.pas; if (!P || G.p.st !== 'ride' && G.p.st !== 'mount') return; const n = `${P.f.k}_back_${P.polite ? 'polite' : 'grab'}`, f = P.polite ? (X.t % 2.8 > 2.3 ? 1 : 0) : (X.t * 8 | 0) & 1; spr(n, f, X.V.hx, X.V.hy + (P.polite ? 0 : R0(Math.sin(X.t * 17) * 1.5)));
}
function fly(a, b, u, hi) { u = clamp(u, 0, 1); const S = A.aria_tumble ? 'aria_tumble' : 'old_tumble', s = A[S]; if (!s) return; const x = lerp(a.x, b.x, u), y = lerp(a.y - 30, b.y, u) - Math.sin(u * Math.PI) * hi, k = lerp(a.k, b.k || a.k, u); spr(S, (X.t * 16 | 0) % s.n, x, y, k); }
function rope(x0, y0, x1, y1) { for (let i = 0, px = x0, py = y0; i <= 8; i++) { const u = i / 8, x = lerp(x0, x1, u), y = lerp(y0, y1, u) + Math.sin(u * Math.PI) * 7; if (i) { line(px, py, x, y, '#2a1838', 3); line(px, py, x, y, '#b58ae6', 1); } px = x; py = y; } }

// ── 湿路面和掉下来的包裹 ── 画在路上，从后面看
function road(bins) {
  const G = X.G, W = G.W, cam = X.cam; if (!W) return; for (const L of W.wet) for (let z = Math.max(L.a, cam.cz + 1); z < Math.min(L.b, G.p.z + 120); z += 2.2) { const q = cam.at(z, L.x + Math.sin(z) * .5); if (q) bins[q.i].push([q.d + .4, () => { const s = A.fx_wet; if (!s) return; const k = q.s / 67; blit(s.img, (((X.t * 6 | 0) + (z * 3 | 0)) % s.n) * s.w, 0, s.w, s.h, q.x - s.ax * k, q.y - s.ay * k, s.w * k, s.h * k, X.V.clip[q.i]); }]); }
  for (const b of W.parcels) { const q = cam.at(b.z, b.x, .25 + Math.abs(Math.sin(b.t * 9)) * Math.max(0, .9 - b.t)), n = ['parcel_box', 'parcel_tube', 'parcel_gift'][b.k % 3]; if (q) bins[q.i].push([q.d, () => thing(n, q, { f: b.v > 4 ? (X.t * 8 | 0) & 1 : 0 })]); }
}

// ── 车里 ── 右上角的小画面：她坐得笔直开车，车主人在旁边喝茶。底下一条是还有多远到站
function cab() {
  const G = X.G, W = G.W, d = W && W.drive, g = X.g, V = X.V; if (d) V.cabT = Math.min(1, (V.cabT || 0) + .12); else V.cabT = Math.max(0, (V.cabT || 0) - .12); if (d) V.cabK = d.kind; if (!V.cabT) return; const n = 'cab_' + V.cabK, s = A[n]; if (!s) return; const x = X.W - 132, y = R0(lerp(-90, 48, V.cabT)); g.fillStyle = '#1d1436'; g.fillRect(x - 3, y - 3, 126, 74); g.drawImage(s.img, ((X.t * 3 | 0) % 2) * s.w, 0, s.w, s.h, x, y, s.w, s.h);
  if (d) { const u = clamp(d.left / WILD.ride[1], 0, 1); g.fillStyle = '#1d1436'; g.fillRect(x - 3, y + 72, 126, 9); g.fillStyle = '#4a5f98'; g.fillRect(x, y + 74, 120, 4); g.fillStyle = d.left < 70 && X.t * 6 & 1 ? '#ff8ab8' : '#fff6ee'; g.fillRect(x, y + 74, R0(120 * u), 4); const h = word('K 下车', 12, '#fff6ee'); g.drawImage(h, x + 121 - h.width, y + 80); }
}
globalThis.EXTRA = { hero, after, road, cab, gust };
})();
