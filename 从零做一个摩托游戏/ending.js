// 第四条路的结尾：点茶的客人，就是那只总比你先到的黄鸭子。桌布铺好了，它系着餐巾坐在灯塔底下等。按还剩几分茶打星，说一句很短的话。
(() => {
'use strict';
const { clamp, lerp, sm } = globalThis.MOTO, { A, light, glow, word, mk, ctx } = globalThis.PX, X = globalThis.PAINT.api, B = globalThis.BRIDGE, { hs, R0, line, blit, add } = X, L = { id: 'end', mul: '#eceafb', rim: '#fff1cc', rimA: .5 }, T0 = 2.3;
// 几分茶 → 几颗星、说什么
const SAY = [[9, 5, '茶很满。路上辛苦了。'], [6, 4, '洒了一点。态度很好。'], [3, 3, '我以为你点的是半杯。'], [1, 2, '……这是茶，还是杯子？'], [0, 1, '杯子很干净。']], rate = (tea) => SAY.find((q) => tea >= q[0]), PAY = '听说你还兼职。';
const on = (G) => !!(G.over && G.R.id === 'bridge' && G.overT > T0), at = (G) => { const pay = G.over.pay ? 2.6 : 0, T = G.overT - T0; return { T, pay, t: T - pay, n: rate(G.over.tea)[1] }; };
// 到第几秒才出按钮
const done = (G) => T0 + (G.over && G.over.pay ? 2.6 + 1.6 : 0) + 7.4;
const spr = (n, f, x, y, o = {}) => { const s = A[n]; if (!s) return; const k = o.k || 1; blit(o.raw ? s.img : light(n, ((f % s.n) + s.n) % s.n, L), o.raw ? (((f % s.n) + s.n) % s.n) * s.w : 0, 0, s.w, s.h, x - (o.flip ? s.w - s.ax : s.ax) * k, y - s.ay * k, s.w * k, s.h * k, 1e9, o.flip); };
const rect = (x, y, w, h, c) => { X.g.fillStyle = c; X.g.fillRect(R0(x), R0(y), R0(w), R0(h)); };

function draw() {
  const G = X.G, W = X.W, H = X.H, V = X.V, g = X.view(); X.g = g; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const q = at(G), t = X.t, cx = R0(W / 2), hy = R0(H * .5), gy = R0(H * .71), tx = cx + 34;
  // 天、月亮、海
  const S = B.sky(), M = B.moon(62), mx = cx - 88; g.fillStyle = '#060b26'; g.fillRect(0, 0, W, hy); for (let x = -((t * 1.5) % S.w); x < W; x += S.w) g.drawImage(S.img, R0(x), hy + 1 - S.h); add(glow(190, '#7fb0ff'), mx, hy - 60, .45); add(glow(110, '#ffeec4'), mx, hy - 60, .55); g.drawImage(M.img, mx - M.ax, hy - 60 - M.ay); X.sideGround({ hy, far: gy, near: gy, z: 0, mx, X: () => 0, S: () => 1 }, 1);
  // 灯塔脚下：右边一大截塔身，开着的门透出光
  const lx = cx + 170, w0 = 150; for (let y = 0; y < gy - 8; y++) { const w = w0 * (.86 + .14 * y / gy), x = lx - w / 2, red = (y > H * .1 && y < H * .26); const C = red ? ['#5c3558', '#86486a', '#ab6480'] : ['#4d5a90', '#7683b8', '#a3aedb']; rect(x - 2, y, 2, 1, '#1d1436'); rect(x, y, w * .3, 1, C[2]); rect(x + w * .3, y, w * .38, 1, C[1]); rect(x + w * .68, y, w * .32, 1, C[0]); rect(x + w, y, 2, 1, '#1d1436'); if (y % 23 === 0) { rect(x, y, w, 1, C[0]); } }
  rect(lx - 27, gy - 88, 54, 82, '#1d1436'); rect(lx - 23, gy - 84, 46, 78, '#f2c98a'); rect(lx - 23, gy - 84, 46, 10, '#ffe7b8'); rect(lx - 2, gy - 84, 3, 78, '#c08f58'); add(glow(70, '#c98a4a'), lx, gy - 44, .4); rect(lx - 14, R0(H * .3), 28, 34, '#1d1436'); rect(lx - 11, R0(H * .3) + 3, 22, 28, '#ffe7b0');
  // 平台：石板地和栏杆
  B.rail(); const R = A.bridge_rail; for (let x = -40; x < lx - 70; x += R.w) g.drawImage(R.img, x, gy - 62); rect(0, gy - 8, W, H, '#1a2650'); for (let r = 0; r < 9; r++) { const y = gy - 8 + r * r * 1.5 + r * 6, h = 6 + r * 3; rect(0, y, W, h, r % 2 ? '#2c3c6c' : '#334678'); rect(0, y, W, 1, '#5d74a8'); for (let i = 0; i < 14; i++) { const x = cx + (i - 7 + (r & 1) * .5) * (58 + r * 9); rect(x, y, 2, h, '#1f2c58'); } } g.globalAlpha = .16; g.fillStyle = '#fff1cc'; for (let i = 0; i < 26; i++) g.fillRect(R0(lx - 60 - i * 5), gy - 6 + i * 4, 120 + i * 3, 4); g.globalAlpha = 1;
  // 一串小灯
  let p0 = null; for (let i = 0; i <= 18; i++) { const u = i / 18, x = lerp(cx - 250, lx - 66, u), y = H * .24 + Math.sin(u * Math.PI) * 34 + Math.sin(t * .9 + i) * .8; if (p0) line(p0[0], p0[1], x, y, '#1d1436', 1); if (i % 2) { rect(x - 2, y + 1, 5, 6, '#fff1cc'); add(glow(13, '#ffe2a8'), x, y + 4, .8); } p0 = [x, y]; } rect(cx - 252, H * .24, 4, gy - H * .24 - 4, '#1d1436'); rect(cx - 251, H * .24, 2, gy - H * .24 - 4, '#7c90be');
  const ty = gy + 34; aria(q, tx, ty, t, G); guest(q, tx, ty, t, G); if (q.pay && q.t < .6) payer(q, tx, ty);
  g.restore(); const z = clamp(H / 246, 1, 3); X.show({ z, w: W / z, h: H / z, x: clamp(cx + 14 - W / z / 2, 0, W - W / z), y: clamp(gy + 94 - H / z, 0, H - H / z) });
}
// 鸭子：系着餐巾坐着等，隔一会儿看一眼手表；茶倒上了，端起来喝，再举牌子。茶一滴不剩就没得喝，直接举牌
function guest(q, tx, ty, t, G) {
  const x = tx + 46, seq = [0, 0, 0, 0, 1, 1], tea = G.over.tea; X.g.globalAlpha = .4; for (let i = -5; i <= 5; i++) { const e = Math.sqrt(1 - (i / 5.6) ** 2) * 56; rect(x - 18 - e, ty - 4 + i, e * 2, 1, '#0a1230'); } X.g.globalAlpha = 1;
  if (q.t > 5) { const n = 'duck_star_' + q.n, s = A[n], f = (t * 3 | 0) % 2; if (!s) return; const hop = q.t < 5.25 ? -Math.sin((q.t - 5) / .25 * Math.PI) * 9 : 0; spr(n, f, x, ty + hop); const w = word(['没有', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'][tea] + (tea ? '分茶' : '茶'), 12, '#7a4a6a', 'none'); X.g.drawImage(w, R0(x - s.ax + s.text[0] + (s.text[2] - w.width) / 2), R0(ty + hop - s.ay + s.text[1] - (f ? 1 : 0) - 1)); return; }
  if (q.t > 2.3 && tea) spr('duck_sip', q.t < 2.95 ? 0 : q.t < 3.9 ? 1 : 2, x, ty, { flip: 1 }); else spr('duck_wait', seq[(t * 1 | 0) % 6], x, ty, { flip: 1 });
}
// 艾莉娅：走过来，倒茶，站好等着
function aria(q, tx, ty, t, G) {
  const go = tx - 46, u = clamp(q.t / .9, 0, 1), y = ty + 4, x = lerp(go - (q.pay ? 60 : 150), go, u), walk = u < 1 && q.t > 0, pour = q.t > 1.05 && q.t < 2.2, cx = tx + 28, cy = ty - 54, talk = q.t > 5.8 && (t * .7 % 3) < .6; g2(x, y);
  if (walk) spr('old_run', (t * 11 | 0), x, y); else if (q.t < 2.35 && q.t >= .9) spr('old_point', 0, x, y); else spr(talk ? 'old_talk' : 'old_stand', talk ? (t * 8 | 0) & 1 : [0, 0, 1, 1, 2, 1][(t * 3 | 0) % 6], x, y);
  const C = A.load_aria; if (!C || q.t < -1) return; const hx = walk || q.t < 0 ? x + 15 : q.t < 2.35 ? cx - 25 : x + 17, hy = walk || q.t < 0 ? y - 33 : pour ? cy - 17 : q.t < 2.35 ? cy - 10 : y - 31, im = light('load_aria', 2, L); X.g.save(); X.g.translate(R0(hx), R0(hy)); if (pour) X.g.rotate(.45); X.g.drawImage(im, 0, 0, C.w, 15, -R0(C.ax), -8, C.w, 15); X.g.restore();
  if (pour && G.over.tea) for (let i = 0; i < 17; i++) rect(cx - 3 + Math.sin(t * 30 + i) * .6 + (i < 4 ? -2 + i * .5 : 0), cy - 14 + i, 2, 1, i & 1 ? '#e0935c' : '#c97a48');
}
const g2 = (x, y) => { X.g.globalAlpha = .4; for (let i = -3; i <= 3; i++) { const e = Math.sqrt(1 - (i / 3.6) ** 2) * 19; rect(x - e, y + i, e * 2, 1, '#0a1230'); } X.g.globalAlpha = 1; };
// 搭车的那位：到站了，先掏钱
function payer(q, tx, ty) { const G = X.G, n = G.over.pay + '_back_pay', s = A[n]; if (!s) return; const T = q.T, x = tx - 44 + clamp((T - 2.1) * 90, 0, 400), y = ty + 4; g2(x, y); spr(n, T > .8 ? 1 : 0, x, y); if (T > 1.1) for (let i = 0; i < 3; i++) { const u = clamp((T - 1.1 - i * .22) / .5, 0, 1); if (u > 0 && u < 1 && A.coin) spr('coin', (X.t * 10 | 0) + i, lerp(x - 34, tx - 104, u), y - 58 - Math.sin(u * Math.PI) * 34, { raw: 1 }); } }

// 底下那句话
function text() {
  const G = X.G, g = X.g, W = X.W, H = X.H, q = at(G); if (q.t < 5.6) return; const say = '「' + rate(G.over.tea)[2] + '」', L2 = [say.slice(0, Math.max(1, (q.t - 5.6) * 22 | 0))]; if (G.over.pay && q.t > 7) L2.push(('「' + PAY + '」').slice(0, Math.max(1, (q.t - 7) * 22 | 0)));
  const full = word(say, 24, '#5a2560', 'none').width, w = Math.max(full, 200) + 36, h = 18 + L2.length * 28, x = R0((W - w) / 2), y = R0(H * .055); g.fillStyle = '#2a1838'; g.fillRect(x - 3, y - 3, w + 6, h + 6); g.fillStyle = '#fff6ee'; g.fillRect(x, y, w, h); L2.forEach((s, i) => { const k = word(s, 24, '#5a2560', 'none'); g.drawImage(k, x + 18, y + 5 + i * 28); });
}
globalThis.ENDING = { on, draw, text, done, rate, SAY, T0 };
})();
