// 晚安庭院 · 舞台：格子落在画面哪里、按钮放哪里、光从哪里来。
// 画布一律按 640×360 来想（下面叫「点」），再整体放大到屏幕上。
(function (root) {
'use strict';
const { TUNE, ITEMS, clamp } = root.TD;
const S = {
  W: 640, H: 360, cw: 56, ch: 48, x0: 84, y0: 68,             // 一格宽 56 高 48，院子左上角 (84, 68)
  foot: .3,                                                   // 脚踩在一格的八成高：格子中心再往下 .3 格
  X: (x) => 84 + x * 56, Y: (y) => 68 + y * 48,               // 规则里的格 → 点
  door: [47, 140], seats: [[30, 134], [47, 138], [64, 134]],  // 门口、火炉边的三个位置（脚底）
};
// 摆位。电脑：整张 640×360 都看得见，摆件栏在下面。触屏：摆件栏在右边、拇指够得着，画面裁掉下面那条和左边一点屋檐
S.layout = (W, H, touch, inset = 0) => {
  const B = [];
  if (!touch) {
    const k = Math.min(W / S.W, H / S.H), ox = (W - S.W * k) / 2, oy = (H - S.H * k) / 2, put = (x, w) => ({ x: ox + x * k, y: oy + 315 * k, w: w * k, h: 38 * k });
    for (let n = 1; n <= 5; n++) B.push({ k: 'place', n, ...put(134 + (n - 1) * 53, 48) }); B.push({ k: 'swing', ...put(409, 48) }); B.push({ k: 'take', ...put(462, 48) });
    return { k, ox, oy, W, H, touch: 0, buttons: B };
  }
  const right = 146, k = Math.min(H / 314, (W - right - inset * 2) / 586), ox = W - right - inset - 604 * k, oy = (H - 314 * k) / 2;
  const h = Math.min(64, (H - 16) / 5 - 6), y0 = (H - (h + 6) * 5 + 6) / 2, x = W - inset - 70; for (let n = 1; n <= 5; n++) B.push({ k: 'place', n, x, y: y0 + (n - 1) * (h + 6), w: 62, h });
  B.push({ k: 'swing', round: 1, x: x - 88, y: H - 98, w: 82, h: 82 }); B.push({ k: 'take', x: x - 76, y: H - 156, w: 56, h: 46 });
  return { k, ox, oy, W, H, touch: 1, buttons: B };
};
S.hit = (V, x, y) => V.buttons.find((q) => x > q.x - 4 && x < q.x + q.w + 4 && y > q.y - 3 && y < q.y + q.h + 3);

// ── 光。每一盏：x y 是照在地上的圆心，rx ry 是半径（点），p 是多亮（0–1）。画面按它决定哪里亮、影子亮哪条边
S.lights = (G) => {
  const L = [{ k: 'door', x: 74, y: 152, rx: 74, ry: 54, p: .7 }];
  for (const i of G.items) { const x = S.X(i.c + .5), y = S.Y(i.r + .5 + S.foot);
    if (i.k === 'lamp') { const up = clamp(i.t * 5), kick = i.cd > ITEMS[1].every - .12 ? 1.1 : 1; L.push({ k: 'lamp', x: x + 7, y: y - 4, rx: 70 * up * kick, ry: 48 * up * kick, p: 1 }); }
    if (i.k === 'stove') L.push({ k: 'stove', x, y: y - 4, rx: 36, ry: 25, p: .65 });
    if (i.k === 'candle') { const u = i.t / ITEMS[4].fuse; L.push({ k: 'candle', x, y: y - 6, rx: 34 + 40 * u, ry: 24 + 22 * u, p: .7 + .3 * u }); }
  }
  for (const s of G.shots) L.push({ k: 'orb', x: S.X(s.x), y: S.Y(s.r + .8), rx: 24, ry: 15, p: .6 });
  return L;
};
// 某一点有多亮；最亮的那盏在哪个方向（dx dy 是朝光的单位向量）。影子的亮边、人身上的受光都问它
S.lit = (L, x, y) => { let k = 0, best = 0, dx = 0, dy = 0; for (const l of L) { const a = (x - l.x) / l.rx, b = (y - l.y) / l.ry, d = a * a + b * b; if (d >= 1) continue; const v = (1 - d) * l.p; k += v; if (v > best) { best = v; const q = Math.hypot(l.x - x, l.y - 20 - y) || 1; dx = (l.x - x) / q; dy = (l.y - 20 - y) / q; } } return { k: Math.min(1, k * 1.4), dx, dy }; };
root.STAGE = S;
})(globalThis);
