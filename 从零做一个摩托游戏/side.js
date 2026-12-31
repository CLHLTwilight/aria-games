// 第四条路的侧面画面：两个人并排骑车对打、跳上车、抢车把。往前就是往右。规则在 wild.js，这里只画。
(() => {
'use strict';
const { TUNE, WILD, clamp, lerp, sm } = globalThis.MOTO, { A, light, glow, word, mk, ctx, hex } = globalThis.PX, X = globalThis.PAINT.api, B = globalThis.BRIDGE, { hs, R0, sgn, line, blit, add, outline, flat, whiten, stars, ring, AMBER } = X, TAU = 6.2831853, PXM = 67;
let G, g, W, H, V, K, t, now, cz, hy, far, near, mx, sparks = [], lastT = 0;

let cur = null; function bind(V1) { if (cur === V1) return; if (cur) cur.sv = { sparks, lastT }; cur = V1; ({ sparks, lastT } = V1.sv || { sparks: [], lastT: 0 }); }            // 火花跟着窗口走
// ── 什么时候用侧面 ── 对打、跳、抢车把的时候；他被打飞以后再多看一眼才转回去
function on(G0, V0) {
  const w = G0.W, p = G0.p; if (!w || G0.lens || G0.phase !== 'race') return false; if (V0.sideFor !== w) { V0.sideFor = w; V0.sideTo = -9; V0.sideSeen = 0; }
  for (const f of G0.fx) if (f.id > V0.sideSeen) { V0.sideSeen = f.id; if (f.k === 'duelend') V0.sideTo = G0.t + (f.why === 'down' ? .75 : f.why === 'steal' ? .8 : f.why === 'thrown' ? .55 : 0); if (f.k === 'flew' && f.foe && !w.pas) V0.sideTo = G0.t + .8; }
  return !!w.duel || ['leap', 'tug', 'thrown'].includes(p.st) || G0.t < V0.sideTo && p.st === 'ride' && !w.drive;
}

// ── 哪里画到哪里 ── X 横向几米（右为正 = 靠近镜头），z 沿路几米
const S = (x) => x >= 0 ? 1 : lerp(.76, 1, clamp((x + 8.6) / 8.6, 0, 1)), Y = (x, y = 0) => far + (near - far) * clamp((x + 8.6) / 17.2, 0, 1.1) ** 1.1 - y * PXM * S(x), PX_ = (z, x) => W / 2 + (z - cz) * PXM * S(x), invX = (y) => clamp((y - far) / (near - far), 0, 1) ** (1 / 1.1) * 17.2 - 8.6;
const spr = (n, f, x, y, o = {}) => { const s = A[n]; if (!s) return; const k = o.k || 1, im = o.raw ? s.img : light(n, ((f % s.n) + s.n) % s.n, K.L); blit(im, o.raw ? (((f % s.n) + s.n) % s.n) * s.w : 0, 0, s.w, s.h, x - (o.flip ? s.w - s.ax : s.ax) * k, y - s.ay * k, s.w * k, s.h * k, 1e9, o.flip); };

function draw() {
  G = X.G; V = X.V; K = X.K; t = G.t; now = X.now; g = X.view(); X.g = g; W = X.W; H = X.H; const w = G.W, p = G.p, f = w.duel ? w.duel.f : w.hop && w.hop.f ? w.hop.f : w.tug ? w.tug.f : V.sideF; if (f) V.sideF = f; const dt = clamp(t - lastT, 0, .1); lastT = t;
  // 镜头：两个人都在画面里，被打飞的时候跟着他偏一点
  const fz = f && f.st !== 'down' ? f.z : p.z, want = p.z + clamp((fz - p.z) / 2, -2.4, 2.4) + .55 + (V.fly ? .9 : 0); V.scz = V.scz === undefined || Math.abs(V.scz) > 9 || !V.mode ? want - p.z : V.scz + (want - p.z - V.scz) * (1 - Math.exp(-dt * 5)); cz = p.z + V.scz; const sh = G.shake > 0 ? G.shake * G.shake * 5 : 0, sx = R0(Math.sin(t * 83) * sh), sy = R0(Math.cos(t * 71) * sh);
  hy = R0(H * .385); far = R0(H * .56); near = H - 30; mx = R0(W * .3); g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  back(); X.sideGround({ hy, far, near, z: cz, mx, X: invX, S }); farSide();
  // 东西从远到近排
  const L = []; for (const c of G.cars) if (Math.abs(c.z - cz) < 13) L.push([c.x, () => car(c)]); for (const o of G.foes) if (Math.abs(o.z - cz) < 12 && !o.seat && o.st !== 'down') L.push([o.x + (o === f ? .001 : 0), () => foe(o)]); if (w.own && w.tug) L.push([w.own.x, () => bike(w.own, null)]); L.push([p.x, hero]);
  for (const o of G.foes) if (o.st === 'down' && o.stT < 1.3) L.push([(o.x0 ?? o.x), () => fallen(o)]); for (const j of globalThis.STAGE.junk) if (Math.abs(j.z - cz) < 9) L.push([j.x, () => junk(j)]); for (const L2 of w.wet) L.push([-9, () => wet(L2)]);
  warn(); L.sort((a, b) => a[0] - b[0]); for (const q of L) q[1](); events(dt); fore(); g.restore();
  // 推近：两个人占画面四成高
  const z = clamp(H / 292, 1, 1.6), bw = W / z, bh = H / z; X.show({ z, w: bw, h: bh, x: clamp(W / 2 - bw / 2 + sx - (X.ui.touch ? W * .075 : 0), 0, W - bw), y: clamp(H - 12 - bh + sy, 0, H - bh) });
}

// ── 远处 ──
function back() {
  const Sk = B.sky(), o = ((-cz * .35) % Sk.w + Sk.w) % Sk.w | 0, y = hy + 1 - Sk.h; g.fillStyle = '#060b26'; g.fillRect(0, 0, W, hy + 2); for (let x = o - Sk.w; x < W; x += Sk.w) g.drawImage(Sk.img, x, y); const M = B.moon(62); add(glow(190, '#7fb0ff'), mx, hy - 48, .45); add(glow(110, '#ffeec4'), mx, hy - 48, .5); g.drawImage(M.img, mx - M.ax, hy - 48 - M.ay);
  const lx = R0(W * .9), c = A.sea_cape, u = clamp(G.p.z / G.R.len, 0, 1), n = u < .4 ? 1 : u < .78 ? 2 : 3, T = A['lighthouse_' + n]; if (c && T) { const im = light('sea_cape', 0, { id: 'bcape', mul: '#4a66a8', rim: '#dfe6ff', rimA: .5 }); g.drawImage(im, lx - c.top[0], hy - c.ay + 2); g.drawImage(light('lighthouse_' + n, 0, { id: 'btower', mul: '#c3d0f2', rim: '#ffffff', rimA: .4 }), lx - T.ax, hy - c.ay + 2 + c.top[1] - T.ay); X.g = g; B.beam(lx, hy - c.ay + 2 + c.top[1] - T.h + 6, .8); }
}
// 桥的那一边：远处的缆绳慢，栏杆快得只剩影子
function farSide() {
  const x0 = -9.3, s = S(x0) * PXM, yb = Y(-8.7), C = ['#22315f', '#7f97c2', '#c9d6ee']; B.rail(); B.tower();
  // 桥塔
  for (let n = Math.floor((cz - 20 - B.T0) / B.SP); n * B.SP + B.T0 < cz + 20; n++) { const z = n * B.SP + B.T0, x = PX_(z, x0), w = 2.3 * s; if (x < -w || x > W + w) continue; g.fillStyle = '#16214c'; g.fillRect(R0(x - w / 2 - 2), 0, R0(w + 4), R0(yb)); g.fillStyle = '#4a5f98'; g.fillRect(R0(x - w / 2), 0, R0(w), R0(yb)); g.fillStyle = '#a8b9de'; g.fillRect(R0(x - w / 2), 0, R0(w * .28), R0(yb)); g.fillStyle = '#eef3ff'; g.fillRect(R0(x - w / 2), 0, 3, R0(yb)); g.fillStyle = '#2b3b70'; g.fillRect(R0(x + w * .32), 0, R0(w * .18), R0(yb)); for (let y = yb - 40; y > 0; y -= 52) { g.fillRect(R0(x - w / 2), R0(y), R0(w), 3); } }
  // 主缆和吊索
  let p0 = null; for (let z = Math.floor((cz - 9) / 2) * 2; z < cz + 9; z += 2) { const q = [PX_(z, x0), yb - (B.cableY(z) - 1) * s]; if (p0) { line(p0[0], p0[1], q[0], q[1], C[0], 7); line(p0[0], p0[1] - 1, q[0], q[1] - 1, C[1], 4); line(p0[0], p0[1] - 2, q[0], q[1] - 2, C[2], 1); } p0 = q; }
  for (let n = Math.floor((cz - 9) / 8); n * 8 < cz + 9; n++) { const x = PX_(n * 8, x0), y = yb - (B.cableY(n * 8) - 1) * s; for (const [d, a] of [[0, .8], [22, .3], [-22, .3]]) { g.globalAlpha = a; g.fillStyle = C[1]; g.fillRect(R0(x + d), R0(y), 3, R0(yb - y)); } } g.globalAlpha = 1;
  // 栏杆：几份错开叠在一起，看着就是飞快掠过
  const R = A.bridge_rail, k = S(-8.7), rw = R.w * k, o = ((-cz * PXM * k) % rw + rw) % rw; for (const [d, a] of [[0, .55], [rw * .33, .35], [rw * .66, .3]]) { g.globalAlpha = a; for (let x = o + d - rw * 2; x < W; x += rw) g.drawImage(R.img, 0, 0, R.w, R.h, R0(x), R0(yb - R.h * k), Math.ceil(rw), R0(R.h * k)); } g.globalAlpha = 1; g.fillStyle = '#eef3ff'; g.fillRect(0, R0(yb - R.h * k), W, 2);
  for (let n = Math.floor((cz - 12) / 32); n * 32 < cz + 12; n++) { const x = PX_(n * 32, -8.4), kk = PXM * S(-8.4) / 45; if (A.city_lamp) { spr('city_lamp', 0, x, Y(-8.4), { k: kk }); for (const d of [-44, 44]) add(glow(46, '#fff0c8'), x + d * kk, Y(-8.4) - 178 * kk, .8); } }
}
// 近处这边：吊索一根根闪过去，最底下一条扶手
function fore() {
  for (let n = Math.floor((cz - 9) / 8); n * 8 < cz + 9; n++) { const x = W / 2 + (n * 8 + 3 - cz) * PXM * 1.35; for (const [d, a] of [[0, .34], [30, .2], [-30, .2], [60, .1]]) { g.globalAlpha = a; g.fillStyle = '#0c1436'; g.fillRect(R0(x + d), 0, 9, H); g.fillStyle = '#8ba0ca'; g.fillRect(R0(x + d), 0, 2, H); } } g.globalAlpha = 1;
  g.fillStyle = '#16214c'; g.fillRect(0, H - 17, W, 17); g.fillStyle = '#eef3ff'; g.fillRect(0, H - 17, W, 2); g.fillStyle = '#8ba0ca'; g.fillRect(0, H - 15, W, 4);
  // 横着的速度线
  const q = clamp((G.p.v - 26) / 26, 0, 1); for (let i = 0; i < 26 * q; i++) { const u = (hs(i * 5) + t * (2.2 + hs(i * 5 + 1) * 2.4)) % 1, y = H * (.12 + .84 * hs(i * 5 + 2 + (t * (2.2 + hs(i * 5 + 1) * 2.4) + hs(i * 5) | 0) * 57)), l = 40 + hs(i * 5 + 3) * 110; g.globalAlpha = .16 + .3 * hs(i * 5 + 4); g.fillStyle = i % 3 ? '#cfe0ff' : '#ffffff'; g.fillRect(R0(W * 1.15 - u * W * 1.4), R0(y), R0(l), 1); } g.globalAlpha = 1;
}
// 要从身边过去的车：1.2 秒前，那条道的尽头先亮起灯
function warn() {
  for (const c of G.cars) { const rel = G.p.v - c.v, d = c.z - c.K.hl - cz - W / 2 / PXM; if (rel < 4 || d < 0) continue; const tt = d / rel; if (tt > 1.2) continue; const u = 1 - tt / 1.2, y = Y(c.x) - 40 * S(c.x), come = c.dir < 0, col = come ? '#fff3c8' : '#ff8a96', edge = (W + W / clamp(H / 292, 1, 1.6)) / 2 - 4; g.fillStyle = col; const l = (come ? 340 : 130) * (.25 + .75 * u), h = 17 * S(c.x); for (const [m, al] of [[1, .13], [.62, .15], [.34, .2]]) { g.globalAlpha = al * (.4 + .6 * u); for (let r = -h; r <= h; r++) { const q = l * m * (1 - (Math.abs(r) / (h + 1)) ** 1.6); g.fillRect(R0(edge - q), R0(y + 26 + r * .8), R0(q + W), 1); } } g.globalAlpha = 1; for (const e of [-7, 7]) add(glow(R0(12 + 26 * u), col), edge, y + e * .6, .5 + .5 * u); }
}
function wet(L) { const S0 = A.fx_wet_side; if (!S0) return; for (let z = Math.max(L.a, cz - 8); z < Math.min(L.b, cz + 8); z += S0.w / PXM) spr('fx_wet_side', (t * 6 | 0), PX_(z, L.x), Y(L.x) - 8, { raw: 1 }); }
const shadow = (x, y, w) => { g.globalAlpha = .4; g.fillStyle = '#060a20'; for (let i = -4; i <= 4; i++) { const e = Math.sqrt(1 - (i / 4.6) ** 2) * w / 2; g.fillRect(R0(x - e), y + i, R0(e * 2), 1); } g.globalAlpha = 1; };

// ── 车 ── 有侧面图的用图；小汽车、面包车、小货车没有，用代码搭一辆
const SHAPE = { sedan: ['#6f86b4', '#4d6394', '#a9bbdc'], van: ['#8fb0a4', '#658a80', '#c6ddd2'], pickup: ['#b4606a', '#87414f', '#e09a98'] };
function carSide(kind) {
  const id = kind + '_side'; if (A[id]) return id; const C = SHAPE[kind] || SHAPE.sedan, w = 292, h = kind === 'van' ? 152 : 122, gy = h - 8, c = mk(w, h), z = ctx(c), blob = (x, y, a, b, r, f) => { z.fillStyle = f; for (let j = 0; j < b; j++) { const d = Math.min(j, b - 1 - j), e = d < r ? r - Math.sqrt(r * r - (r - d) ** 2) : 0; z.fillRect(R0(x + e), R0(y + j), R0(a - 2 * e), 1); } };
  if (kind === 'van') { blob(14, 8, 262, 112, 22, C[0]); blob(18, 11, 254, 8, 4, C[2]); blob(14, 92, 262, 28, 8, C[1]); blob(206, 24, 56, 38, 8, '#26345f'); blob(210, 27, 30, 10, 3, '#8fb0d8'); blob(146, 26, 48, 34, 6, '#26345f'); blob(24, 34, 108, 44, 4, C[1]); blob(28, 38, 100, 36, 3, C[0]); }
  else if (kind === 'pickup') { blob(8, 58, 146, 50, 6, C[1]); for (let i = 0; i < 4; i++) blob(12, 62 + i * 10, 138, 7, 2, '#c89a72'); blob(134, 12, 92, 96, 24, C[0]); blob(214, 52, 68, 56, 20, C[0]); blob(140, 15, 78, 7, 3, C[2]); blob(156, 24, 54, 34, 9, '#26345f'); blob(160, 27, 26, 9, 3, '#8fb0d8'); blob(134, 92, 148, 16, 6, C[1]); }
  else { blob(52, 10, 150, 80, 34, C[0]); blob(8, 48, 276, 58, 24, C[0]); blob(66, 13, 118, 7, 3, C[2]); blob(70, 24, 52, 32, 10, '#26345f'); blob(130, 24, 54, 32, 10, '#26345f'); blob(74, 27, 24, 9, 3, '#8fb0d8'); blob(134, 27, 24, 9, 3, '#8fb0d8'); blob(12, 88, 268, 18, 7, C[1]); blob(206, 52, 66, 7, 3, C[2]); }
  for (const x of [62, 230]) { blob(x - 34, gy - 58, 68, 44, 26, C[0]); blob(x - 28, gy - 56, 56, 6, 3, C[2]); blob(x - 25, gy - 50, 50, 50, 25, '#1a1838'); blob(x - 13, gy - 38, 26, 26, 13, '#8d99bd'); blob(x - 6, gy - 31, 12, 12, 6, '#e6ecfa'); } blob(274, gy - 56, 12, 14, 6, '#fff6d4'); blob(6, gy - 50, 6, 10, 2, '#ff6a7a');
  const o = mk(w + 4, h + 4), q = ctx(o), f = mk(w, h), e = ctx(f); e.drawImage(c, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = '#1d1436'; e.fillRect(0, 0, w, h); for (const [a, b] of [[0, 2], [4, 2], [2, 0], [2, 4], [1, 1], [3, 1], [1, 3], [3, 3]]) q.drawImage(f, a, b); q.drawImage(c, 2, 2); A[id] = { img: o, w: w + 4, h: h + 4, n: 1, ax: 64, ay: gy + 2, m: 67 }; return id;
}
function car(c) {
  const id = carSide(c.kind), a = A[id], s = S(c.x), x = PX_(c.z, c.x), y = R0(Y(c.x)), back = c.kind === 'truck' ? 137 : c.kind === 'sprinkler' ? 104 : c.kind === 'trike' ? 58 : 84, come = c.dir < 0, fr = a.n >= 4 ? (Math.abs(c.z) * 3 | 0) % 4 : 0, v = Math.abs(G.p.v - c.v); shadow(x, y, c.K.hl * 2 * PXM * s);
  if (v > 40) { g.globalAlpha = .3; spr(id, fr, x + (come ? back : -back) * s + 26, y, { k: s, flip: come }); g.globalAlpha = .75; } spr(id, fr, x + (come ? back : -back) * s, y, { k: s, flip: come }); g.globalAlpha = 1;
  if (c.kind === 'sprinkler' && A.fx_sprinkle_side) spr('fx_sprinkle_side', (t * 12 | 0), x - (back + 84) * s, y - 27 * s, { raw: 1, k: s }); if (come) for (const e of [0, 8]) add(glow(30, '#fff3c8'), x - c.K.hl * PXM * s + 6, y - 46 * s + e, .9);
}

// ── 人和车 ── 叠法：影子、水花、车、货、人、琥珀光。锚点都在后轮
const RW = 43, base = (v) => [R0(PX_(v.z, v.x) - RW), R0(Y(v.x) + (v.v > 8 ? Math.sin(t * 23 + v.id) * .7 : 0))];
function bike(v, rider, o = {}) {
  const [x, y] = base(v), n = v.owner === 'bicycle' ? 'bicycle' : 'bike_' + (v.owner || 'aria'), fr = (v.z * 2.6 | 0) % 4; shadow(x + RW, y, 130); if (v.owner === 'bicycle') { spr('bicycle_side', fr, x, y); return [x, y]; }
  const S0 = A.fx_dust, q = clamp(v.v / 50, 0, 1); for (const [dx, sd] of [[-6, 0], [80, 5]]) for (let i = 0; i < 7 * q; i++) { const u = (t * 5 + hs(i + sd)) % 1; g.globalAlpha = .75 * (1 - u); g.fillStyle = i % 2 ? '#e8f0ff' : '#9fb6e0'; g.fillRect(R0(x + dx - u * 62), R0(y - 1 - Math.sin(u * 2.6) * (6 + 13 * hs(i * 3 + sd))), 2 + (1 - u) * 9 | 0, 2); } g.globalAlpha = 1; void S0;
  spr(n + '_side', fr, x, y); spr('load_' + (o.load || v.owner || 'aria') + '_side', 0, x, y - (o.hop || 0)); return [x, y];
}
function ghost(n, f, x, y, u) { const s = A[n]; if (!s || u <= 0) return; const e = A[n + '_em'], pu = .5 + .5 * Math.sin(t * lerp(18, 44, u)), im = light(n, f, K.L), id = n + '|' + f + '|' + K.L.id; add(glow(R0(66 + 20 * u), '#ff9a1c'), x + 20, y - 70, .35 + .5 * u * pu); X.g = g; const d = u > .5 && pu > .6 ? '#fff0b0' : AMBER; const F = flat(id, im, d); for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) g.drawImage(F, x - s.ax + a, y - s.ay + b); g.drawImage(im, x - s.ax, y - s.ay); if (e) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6 + .4 * pu; g.drawImage(e.img, f * e.w, 0, e.w, e.h, x - e.ax, y - e.ay, e.w, e.h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
function foe(f) {
  const w = G.W, k = f.k, tug = w.tug && w.tug.f === f, n = (a) => `${k}_side_${a}`;
  if (f.st === 'hop') {                                                                                    // 正跳过来
    bike(f.veh, null); const p = G.p, u = clamp(f.stT / WILD.hop, 0, 1), [x0, y0] = base(f.veh), [x1, y1] = base(p.veh), x = lerp(x0 + 15, x1 - 6 + 40 * u * (p.last.down ? 1 : 0), u), y = lerp(y0 - 55, y1 - 62, u) - Math.sin(u * Math.PI) * 58; spr(n('leap'), u < .5 ? 0 : 1, x, y); return;
  }
  const [x, y] = bike(f.veh, k), since = t - (f.swing ?? -9), white = now - (V.white.get(f) ?? -9) < .05, L = Math.abs(f.s) > .5 ? R0(sgn(f.s)) : 0; let a = 'ride', fr = (t * 7 + f.id | 0) % 2, em = 0;
  if (f.st === 'wind') { const u = f.stT / f.D.up; a = 'raise'; fr = u < .16 ? 0 : u < .36 ? 1 : 2; em = u; } else if (f.st === 'crouch') { const u = f.stT / WILD.crouch; a = 'crouch'; fr = u < .2 ? 0 : 1; em = u; } else if (since >= 0 && since < .24) { a = 'strike'; fr = since < .12 ? 0 : 1; } else if (f.st === 'open' || tug) { a = 'dizzy'; fr = [0, 1, 2, 1][(t * 7 | 0) % 4]; } else if (f.kicked > 0 || f.fl > 0) { a = 'hit'; fr = 0; }
  const s = A[n(a)]; if (em) ghost(n(a), fr, x, y + L, em); else spr(n(a), fr, x, y + L); if (white && s) { g.globalAlpha = .82; g.drawImage(whiten(n(a) + fr + K.L.id, light(n(a), fr, K.L)), x - s.ax, y + L - s.ay); g.globalAlpha = 1; }
  if (f.st === 'open') stars(x + 34, y - 138, 62, f.id); if (f.st === 'wind' || f.st === 'crouch') ring(x + RW, y - 66, 96 - 26 * em, AMBER, em);
}
function hero() {
  const w = G.W, p = G.p, a = p.atk, ouch = now - (V.ouch ?? -9), F = w.tug && w.tug.f;
  if (p.st === 'leap') {                                                                                   // 钩住他，把自己拉过去
    const f = w.hop.f, u = clamp(p.stT / WILD.leapT, 0, 1), [x0, y0] = bike(p.veh, null), [x1, y1] = base(f.veh), x = lerp(x0 + 15, x1 - 2, sm(u)), y = lerp(y0 - 55, y1 - 66, u) - Math.sin(u * Math.PI) * 52; rope(x + 26, y - 14, x1 + 30, y1 - 58); spr('aria_side_leap', Math.min(3, u * 4 | 0), x, y); return;
  }
  if (p.st === 'tug') {                                                                                    // 站在他车后面抢车把；每按一下踢一脚
    const [x, y] = base(F.veh), kick = t - w.tug.kick < .14; spr(kick ? 'aria_side_kick' : 'aria_side_tug', kick ? 1 : (t * 10 | 0) % 3, x - 20, y - 12 + (kick ? 0 : R0(Math.sin(t * 24)))); pips(x + 26, y - 168, w.tug.n, p.stT / WILD.tugT); return;
  }
  if (p.st === 'thrown') { const u = clamp(p.stT / .5, 0, 1), [x, y] = bike(p.veh, null); if (u < .92) spr('aria_side_thrown', Math.min(2, u * 3 | 0), lerp(x + 70, x + 15, u), lerp(y - 90, y - 55, u) - Math.sin(u * Math.PI) * 60); else spr('aria_side_ride', 0, x, y); return; }
  const v = p.veh, [x, y] = bike(v, 'aria', { load: 'aria' }); let n = 'aria_side_ride', f = (t * 9 | 0) % 3;                                                                                                // 抢来的车：他的货扔下去，茶箱搬过来
  const st = V.sideTo > t && G.fx.some((q) => q.k === 'steal' && q.t < .4); if (v.owner === 'bicycle') { n = 'aria_bicycle_side'; f = (t * 16 | 0) % 4; } else if (st) { n = 'aria_side_kick'; f = 1; } else if (a && a.k === 'j') { n = 'aria_side_hit'; f = a.ph === 0 ? 0 : a.ph === 1 ? 1 : a.t < .28 ? 2 : 3; } else if (a) { n = 'aria_side_hook'; f = a.ph === 0 ? 0 : a.ph === 1 ? 1 : 2; } else if (p.wob > 0) { n = 'aria_side_lean'; f = 2; } else if (p.last.down) { n = 'aria_side_lean'; f = Math.min(2, (V.leanT = (V.leanT || 0) + .25) | 0); } if (!p.last.down) V.leanT = 0;
  const s = A[n]; if (!s) return; const im = light(n, f % s.n, K.L); if (ouch < .3 || p.safe > .35 && (t * 12 & 1)) { const F2 = flat(n + f + K.L.id, im, '#ff4f8b'), e = ouch < .3 ? 2 : 1; g.globalAlpha = ouch < .3 ? 1 : .6; for (const [q, r] of [[-e, 0], [e, 0], [0, -e], [0, e]]) g.drawImage(F2, x - s.ax + q, y - s.ay + r); g.globalAlpha = 1; } g.drawImage(im, x - s.ax, y - s.ay);
  if (a && a.k === 'j' && a.ph === 1) for (let i = 0; i < 16; i++) { const e = -1.25 + i * .15 + a.t * 3, r = 88; g.globalAlpha = .25 + i * .045; g.fillStyle = i > 11 ? '#ffffff' : '#d9c0ff'; g.fillRect(R0(x + 40 + Math.cos(e) * r), R0(y - 62 + Math.sin(e) * r * .72), 5, 5); } g.globalAlpha = 1;
}
// 缎带：从她手里拉到他车上
function rope(x0, y0, x1, y1) { for (let i = 0, px = x0, py = y0; i <= 12; i++) { const u = i / 12, x = lerp(x0, x1, u), y = lerp(y0, y1, u) + Math.sin(u * Math.PI) * 9; if (i) { line(px, py, x, y, '#2a1838', 4); line(px, py, x, y, '#b58ae6', 2); } px = x; py = y; } const S0 = A.fx_hook; if (S0) spr('fx_hook', 1, x1, y1, { raw: 1 }); }
// 抢车把：按三下 J
function pips(x, y, n, u) { if (X.ui.bare) return; const k = word('J', 24, '#5a2560', 'none'), a = t * 9 & 1; g.fillStyle = '#2a1838'; g.fillRect(x - 16, y - 3 + a, 32, 32); g.fillStyle = '#fff6ee'; g.fillRect(x - 14, y - 1 + a, 28, 24); g.fillStyle = '#cdb3d6'; g.fillRect(x - 14, y + 23 + a, 28, 4); if (X.ui.touch && A.icon_btn) { const q = A.icon_btn; g.drawImage(flat('btn3', light('icon_btn', 3, { id: 'raw' }), '#5a2560'), 0, 0, q.w, q.h, x - 13, y - 2 + a, 26, 26); } else g.drawImage(k, x - (k.width >> 1), y - 5 + a); for (let i = 0; i < WILD.tugN; i++) { g.fillStyle = '#2a1838'; g.fillRect(x - 19 + i * 13, y + 33, 12, 12); g.fillStyle = i < n ? '#ff8ab8' : '#5a3f70'; g.fillRect(x - 17 + i * 13, y + 35, 8, 8); } g.fillStyle = '#2a1838'; g.fillRect(x - 21, y + 48, 42, 5); g.fillStyle = '#fff6ee'; g.fillRect(x - 20, y + 49, R0(40 * clamp(1 - u, 0, 1)), 3); }

// ── 被打飞的人 ── 从车上翻出去，往前飞一段再落到后面。货还留在车上
function fallen(f) {
  const a = f.air && f.air.n === f.fallN ? f.air : { z: f.z, x: f.x0, v: 40, s: 1 }, T = f.stT, air = .8, u = clamp(T / air, 0, 1), z = a.z + a.v * Math.min(T, air) - 20 * Math.min(T, air) ** 2, x = clamp(lerp(a.x, a.x + a.s * 3.2, u), -10, 8.2), b = f.veh, y = Math.sin(u * Math.PI) * 2.3 + .75 * (1 - u);
  if (b.seats[0] === f) { const [bx, by] = base(b), n = 'bike_' + (b.owner || f.k) + '_side'; shadow(bx + RW, by, 130); g.save(); g.translate(bx + RW, by - 26); g.rotate(clamp(T * 3.4, 0, 1.25)); g.imageSmoothingEnabled = false; const s = A[n]; if (s) g.drawImage(light(n, 0, K.L), -s.ax + -RW, 26 - s.ay); g.restore(); if (T < .7) for (let i = 0; i < 6; i++) { g.fillStyle = i & 1 ? '#ffe9b0' : '#ffffff'; g.fillRect(R0(bx + 10 - hs(i + (t * 40 | 0)) * 70), R0(by - 3 - hs(i * 3 + (t * 40 | 0)) * 22), 4, 2); } }
  const slow = TUNE.slowT * TUNE.slowK, fr = Math.min(T, slow) * 26 + Math.max(0, T - slow) * 11, X0 = PX_(z, x) - 6, Y0 = Y(x, y) - 20; if (u < 1) { const n = `${f.k}_side_fly`, s = A[n], F = A[`${f.k}_fall_1`]; if (fr < 3 && s) spr(n, fr | 0, X0, Y0); else if (F) spr(`${f.k}_fall_1`, (fr | 0) % 4, X0, Y0 + 40); } else if (Math.abs(x) < 8.4) spr(`${f.k}_sit_1`, 0, X0, Y(x));
}
function junk(j) { const s = A[j.spr]; if (!s) return; const k = S(j.x) * j.k, f = j.y < .08 && Math.abs(j.vz) < 4 ? j.sp % s.n : (j.t * (j.fl ? 7 : 11) + j.sp | 0) % s.n; spr(j.spr, f, PX_(j.z, j.x), Y(clamp(j.x, -9, 8.6), j.y), { k, flip: j.sp & 1 }); }

// ── 打中的火花 ── 这里的坐标和从后面看不一样，自己算
function events(dt) {
  for (const f of G.fx) if (f.id > (V.sfx || 0)) { V.sfx = f.id; if (['hit', 'clang', 'hurt', 'yank', 'steal', 'aboard', 'tug'].includes(f.k)) { const x = PX_(f.z, f.x) + (f.k === 'tug' ? 20 : 0), y = Y(f.x, 1.15), n = f.k === 'clang' || f.k === 'tug' ? 8 : 18; sparks.push({ big: 1, x, y, t: 0, k: f.k === 'hurt' || f.k === 'steal' ? 1.7 : 1.3, rose: f.k === 'hurt' }); for (let i = 0; i < n; i++) { const a = hs(f.id * 31 + i) * TAU, v = 90 + hs(f.id * 17 + i) * 260; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: .25 + hs(i + f.id) * .3, c: ['#ffffff', '#ffe3f0', '#d9b3ee'][i % 3] }); } } }
  sparks = sparks.filter((s) => { s.t += dt; if (s.big) { const F = A.fx_hit, n = s.t * 30 | 0; if (!F || n >= F.n) return false; if (s.rose) g.drawImage(flat('fx_hit#' + n, light('fx_hit', n, { id: 'raw' }), '#ff9ab8'), R0(s.x - F.ax * s.k - 2), R0(s.y - F.ay * s.k - 2), R0(F.w * s.k + 4), R0(F.h * s.k + 4)); g.drawImage(F.img, n * F.w, 0, F.w, F.h, R0(s.x - F.ax * s.k), R0(s.y - F.ay * s.k), R0(F.w * s.k), R0(F.h * s.k)); if (n < 2) add(glow(40, '#ffd9ec'), s.x, s.y, .8); return true; } if (s.t > s.life) return false; s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; line(s.x, s.y, s.x - s.vx * .035, s.y - s.vy * .035, s.c, 1); return true; });
}
globalThis.SIDEVIEW = { bind, on, draw, carSide, reset() { sparks = []; } };
})();
