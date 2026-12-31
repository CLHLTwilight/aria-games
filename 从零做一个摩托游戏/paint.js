// 第一版画面：真像素。先画在大约 720×405 格的小画布上（vc），再取其中一块放大到整屏，数字和图标另画一层（hc），不跟着推近。只读 G，不改它。
// 地面和海是一行一行算出来的；人、车、路边的东西是图，按最近邻连续缩放。艾莉娅永远按原大小画：快慢只改视野，不改她。
(() => {
'use strict';
const { TUNE, camera, follow, frameBox, visible, clamp, lerp, sm } = globalThis.MOTO, { A, light, bake, flat, glow, word, mk, ctx, hex, BAYER } = globalThis.PX, TAU = 6.2831853;
const PXM = 67, M = 14;                                                     // 近处 1 米几格；过弯时画面要斜，世界上下各多画 M 格
const hs = (n) => { n |= 0; n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d); n = Math.imul(n ^ n >>> 12, 0x297a2d39); return ((n ^ n >>> 15) >>> 0) / 4294967296; }, R0 = Math.round, sgn = (v) => v < 0 ? -1 : 1;
const AMBER = '#ffab1f', CREAM = '#fff3c4';

// ── 颜色 ── ramp：路面从最暗到最亮的反光，一共十档。L：给人和车罩的光
const LOOK = {
  sea: { ramp: ['#4a2560', '#5a2f70', '#6b3a7e', '#7b4488', '#8b4e8f', '#9d5595', '#b9609a', '#e0788d', '#fba98f', '#fee0ac'], far: 4.9, near: 1.7, line: '#fcc3a7', line2: '#d98aa0', wet: 1, L: { id: 'sea', mul: '#f3d3e2', rim: '#ffd9ac', rimA: .5 }, dark: '#3f1649', fog: '#d9709f', spray: 1 },
  hill: { ramp: ['#1c1a40', '#232149', '#2b2953', '#33325e', '#3d3d6b', '#494a79', '#585b8a', '#7276a0', '#a5a4bd', '#f3e6c8'], far: 4.6, near: 2.0, line: '#c9c6dc', line2: '#8a8ab0', wet: 0, L: { id: 'hill', mul: '#aeb0ea', rim: '#e9c4f2', rimA: .45 }, dark: '#17153a', fog: '#5f6fc4', spray: 0 },
  city: { ramp: ['#130e2e', '#1a143b', '#221a48', '#2d2156', '#3b2a66', '#4d3577', '#6d4588', '#a5609a', '#eaa7a6', '#fff0c8'], far: 4.4, near: 1.5, line: '#b9a6cf', line2: '#6f5f97', wet: 1, L: { id: 'city', mul: '#a79be0', rim: '#ffc4d2', rimA: .45 }, dark: '#0e0a26', fog: '#4a2f7c', spray: 1 },
  bridge: { ramp: ['#0c1636', '#111e45', '#182954', '#213666', '#2f487c', '#446292', '#6484a8', '#9db5c0', '#e3dfc4', '#fffbe2'], far: 4.5, near: 1.7, line: '#cddcee', line2: '#7f97bd', wet: 1, L: { id: 'bridge', mul: '#aabfea', rim: '#fff1cc', rimA: .5 }, dark: '#0a1230', fog: '#5b86b4', spray: 1 },
};
for (const k in LOOK) { const o = LOOK[k]; o.R = Uint32Array.from(o.ramp.map(hex)); o.ln = hex(o.line); o.l2 = hex(o.line2); o.dk = hex(o.dark); }
// 两张噪声：T2 横着一截一截（水面、湿路面的碎光），T3 竖着一条一条（路面顺着走的纹）
const T2 = new Uint8Array(65536), T3 = new Uint8Array(65536);
for (let y = 0; y < 256; y++) { for (let x = 0; x < 256;) { const l = 2 + hs(y * 911 + x * 7) * 9 | 0, v = hs(y * 577 + x * 13 + 5) * 256 | 0; for (let i = 0; i < l && x < 256; i++) T2[y << 8 | x++] = v; } for (let v = 0; v < 256;) { const l = 2 + hs(y * 313 + v * 11 + 3) * 7 | 0, q = hs(y * 797 + v * 17 + 9) * 256 | 0; for (let i = 0; i < l && v < 256; i++) T3[v++ << 8 | y] = q; } }

let G, W, H, HH, cam, K, C, wc, vc, hc, ic, g, V, ui, t, now, hy, D, B, gc, acc, zR, sR, xR, bins, sunX;   // 这一帧用到的：K 这条路的颜色，C 主画布，wc 世界画布，V 只给画面用的小状态，zR/sR/xR 每一行对着路上哪里

// ── 每一行画面对着路上哪里 ── 近的盖住远的
function rows() {
  zR.fill(0); const P = cam.pts; if (!V.clip || V.clip.length < P.length) V.clip = new Float32Array(P.length + 8); let top = 1e9, low = HH;
  for (let i = 0; i < P.length; i++) { V.clip[i] = top; if (P[i].y < top) top = P[i].y; }                                             // clip[i]：第 i 个路点上的东西，低于这一行就被近处的坡挡住
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], y1 = Math.min(low, Math.ceil(a.y)), y0 = Math.max(0, Math.ceil(b.y)); if (y0 >= y1) continue; const n = a.y - b.y; for (let y = y0; y < y1; y++) { const u = clamp((a.y - y - .5) / n, 0, 1), s = lerp(a.s, b.s, u); sR[y] = s; zR[y] = cam.cz + cam.f / s; xR[y] = lerp(a.x, b.x, u); } low = y0; if (low <= 0) break; }
  V.top = low;
}
// ── 海 ── 一行一行的碎光，太阳底下是金色的一道
const MSEA = ['#081230', '#0c1b40', '#122850', '#1b3965', '#284f7f', '#3c6a98', '#5f8caa', '#9ab8b8', '#e2dfc2', '#fffadf'].map(hex);
const SEA0 = ['#3a1552', '#4c2067', '#5f2c77', '#753a85', '#8c4793', '#a453a1', '#bd66a8', '#d9869c', '#f7a487', '#fee0ac'].map(hex);
function sea(y, x0, x1) { const SEA = G.R.id === 'bridge' ? MSEA : SEA0, o = y * W, d = y - hy, k = clamp(d / (H * .3), 0, 1), base = lerp(6.6, 1.7, k ** .5), key = (y * 37 + (t * lerp(5, 2.2, k) + hs(y) * 9 | 0) * 53) & 255, sh = (t * (3 + d * .22) * (y & 1 ? 1 : -1) + hs(y + 9) * 256) & 255, w = 24 + d * 1.1, am = lerp(5.6, 2.4, k); for (let x = x0; x < x1; x++) { const e = Math.abs(x - sunX) / w; let v = base + T2[key << 8 | (x + sh & 255)] / 100 - 1.2; if (e < 1) v += am * (1 - e); B[o + x] = SEA[v < 0 ? 0 : v > 9 ? 9 : v | 0]; } }

// ── 路面和两边的地 ──
const SOIL = { deck: ['#16234c', '#1e2e5c', '#29406f', '#3c5686', '#6a86ac'].map(hex), sea: ['#2f1a3a', '#3a2145', '#47294f', '#5a3459', '#6d4263'].map(hex), pave: ['#66386c', '#784478', '#8c5082', '#a5618c', '#d08898'].map(hex), hill: ['#161a35', '#1b2340', '#22304a', '#2c4155', '#3a5560'].map(hex), rail: ['#1a1238', '#241a48', '#30235a', '#3f2f6e', '#574388'].map(hex) };
const GOAL = hex('#fffaf0');
function ground() {
  const { R } = K, wet = K.wet, id = G.R.id, ocean = id === 'sea' || id === 'bridge', y0 = Math.min(V.top, ocean ? hy : V.top) | 0; B.fill(0);
  for (let y = Math.max(0, y0); y < HH; y++) {
    const o = y * W, z = zR[y], s = sR[y]; if (!z) { if (ocean && y >= hy) sea(y, 0, W); continue; }
    const d = z - cam.cz, ge = G.geo(z), xc = xR[y], zn = G.zone(z), px = (X) => clamp(R0(xc + X * s), 0, W), rl = px(-ge.half - .25), rr = px(ge.half + .25), wl = px(-ge.out - .35), wr = px(ge.out + .35);
    // 花纹贴在路上：离得越远，一格花纹越大，画面上总是一两个像素
    const lod = Math.max(0, Math.ceil(Math.log2(d * d / (cam.f * 2.9) * 12))), cell = .12 * 2 ** lod, key = (z / cell | 0) + lod * 97 & 255, cx = 2 ** Math.ceil(Math.log2(1 / s)), zk = (z / 1.6 | 0) & 255;
    const soil = (x0, x1, T, dk = 0) => { for (let x = x0; x < x1; x++) { const v = 1.2 - dk + T2[key << 8 | (((x - xc) / s / cx) & 255)] / 90; B[o + x] = T[v < 0 ? 0 : v > 4 ? 4 : v | 0]; } };
    if (id === 'sea') { if (y > hy) sea(y, 0, wl); soil(wl, rl, SOIL.pave, .8); if (zn.name === '崖下') soil(rr, W, SOIL.sea); else if (zn.name === '港口') soil(rr, W, SOIL.pave); else { soil(rr, wr, SOIL.pave, .8); if (y > hy) sea(y, wr, W); } }
    else if (id === 'bridge') { if (y > hy) { sea(y, 0, wl); sea(y, wr, W); } soil(wl, rl, SOIL.deck, .8); soil(rr, wr, SOIL.deck, .8); }
    else if (id === 'hill') { soil(0, rl, SOIL.hill); soil(rr, px(ge.out + 1.1), SOIL.hill); }
    else { soil(wl, rl, SOIL.rail); soil(rr, wr, SOIL.rail); }
    // 反光先攒在这一行里：太阳一大道，路灯和车灯一小道一小道
    acc.fill(0); const q = clamp((y - hy) / (HH - M - hy), 0, 1);
    if (ocean) { const w = lerp(30, 128, q), am = lerp(6.2, 2.3, q ** .5), a = Math.max(rl, sunX - w | 0), b = Math.min(rr, sunX + w | 0); for (let x = a; x < b; x++) acc[x] = am * (1 - Math.abs(x - sunX) / w); }
    if (wet) for (const e of V.em) { if (y < e.y || y > e.y + e.l) continue; const k = 1 - (y - e.y) / e.l, a = Math.max(rl, e.x - e.w | 0), b = Math.min(rr, e.x + e.w + 1 | 0); for (let x = a; x < b; x++) acc[x] += e.a * k * (1 - Math.abs(x - e.x) / (e.w + 1)); }
    const base = lerp(K.far, K.near, q ** .6), am = clamp(s / 26, .12, 1) * 1.7;
    for (let x = rl; x < rr; x++) { const X = (x - xc) / s, n = T2[key << 8 | ((X / cx) & 255)] / 256, st = T3[zk << 8 | ((X * 7.3) & 255)] / 256 - .5, v = base + st * am * 1.35 + acc[x] * (.3 + n * 1.15) + n * .5 + .25; B[o + x] = R[v < 0 ? 0 : v > 9 ? 9 : v | 0]; }
    // 标线，磨掉了几处
    const run = (X, w, c) => { const a = R0(xc + (X - w / 2) * s), b = Math.max(a + 1, R0(xc + (X + w / 2) * s)); for (let x = Math.max(0, a); x < Math.min(W, b); x++) B[o + x] = T2[key << 8 | (((x - xc) / s / cx) & 255)] > 240 ? K.l2 : c; };
    run(-ge.half, .17, K.ln); run(ge.half, .17, K.ln); for (const e of [-.14, .14]) run(ge.mid + e, .1, s > 5 ? K.ln : K.l2);
    if (z % 12 < 4.6) { const L = [...ge.same, ...ge.opp].sort((a, b) => a - b); for (let i = 0; i < L.length - 1; i++) { const X = (L[i] + L[i + 1]) / 2; if (L[i + 1] - L[i] > 1 && Math.abs(X - ge.mid) > .4) run(X, .2, K.ln); } }
    if (Math.abs(z - G.R.len) < 1.2) for (let x = rl; x < rr; x++) B[o + x] = (Math.floor((x - xc) / s * 1.4) + Math.floor(z * 1.4)) & 1 ? GOAL : K.dk;                     // 终点的黑白格
  }
  tunnel(); gc.getContext('2d').putImageData(D, 0, 0); g.drawImage(gc, 0, 0);
}

// ── 隧道 ── 沿视线打到拱壁上：石缝跟着往后跑，灯旁边亮一块。准的距离每 8 格算一次，中间按「1 除以距离」直线内插，平墙上正好是准的
const TUN = ['#0f0c26', '#17132f', '#201a3d', '#2c234d', '#3a2d5e', '#4c3a70', '#645083', '#8a6f96', '#c9a6a4', '#ffe9c0'].map(hex), GG = 8; let iD = new Float32Array(0);
function tunnel() {
  if (G.R.id !== 'hill') return; const zi = G.R.zones.findIndex((q) => q.tunnel), z0 = G.R.zones[zi - 1].to * G.R.len, z1 = G.R.zones[zi].to * G.R.len, cz = cam.cz; if (cz > z1 || z0 - cz > 240) return;
  const w = G.geo((z0 + z1) / 2).out + .55, top = 6.4, sp = 2.6, ar = top - sp, up = TUNE.camUp, f = cam.f, inside = cz > z0, P = cam.pts, p0 = inside ? null : cam.at(z0, 0); if (!inside && !p0) return;
  const own = !!A.hill_tunnel, fw = own ? w : w + 3.6, ft = own ? top : 9.3, xL = inside ? 0 : Math.max(0, R0(p0.x - fw * p0.s)), xE = inside ? W : Math.min(W, R0(p0.x + fw * p0.s)), yT = inside ? 0 : Math.max(0, R0(p0.y - ft * p0.s)); if (xE <= xL) return;
  const last = clamp((z1 - cz) / 4 | 0, 1, Math.min(55, P.length - 2)), near1 = (x, y) => {                  // 隧道会拐弯，所以沿着视线一段一段往前走，走到拱形外面了，就在那一段里再对半找几次
    const sl = (x - cam.X0) / f, up1 = (hy - y) / f, isIn = (z, o) => { const r = cam.cx + sl * z - o, Y = up + up1 * z; return Y <= sp ? r < w && r > -w : (r / w) ** 2 + ((Y - sp) / ar) ** 2 < 1; }; let a0 = 0, o0 = P[0].off;
    for (let i = 1; i <= last; i++) { const a1 = P[i].z - cz, o1 = P[i].off; if (!isIn(a1, o1)) { let lo = a0, hi = a1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (isIn(m, lerp(o0, o1, (m - a0) / (a1 - a0)))) lo = m; else hi = m; } return 1 / Math.max(.5, (lo + hi) / 2); } a0 = a1; o0 = o1; }
    return 1e-5;
  };
  const gx = Math.floor(xL / GG), gy = Math.floor(yT / GG), nx = Math.ceil(xE / GG) - gx + 2, ny = Math.ceil(HH / GG) - gy + 2; if (iD.length < nx * ny) iD = new Float32Array(nx * ny * 2 | 0); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) iD[j * nx + i] = near1((gx + i) * GG, (gy + j) * GG);
  const far = 1 / 230, zm = z1 - cz;
  for (let y = yT; y < HH; y++) {
    const o = y * W, b = hy - y, by = (y & 3) << 2, j = (y / GG | 0) - gy, fv = y / GG - gy - j, J = j * nx, hit = zR[y] && zR[y] < z1, ra = hit ? xR[y] - w * sR[y] + .5 : 1e9, rb = hit ? xR[y] + w * sR[y] - .5 : -1e9, Yf = inside ? 0 : (p0.y - y) / p0.s; let ci = -1, L = 0, dl = 0;
    for (let x = xL; x < xE; x++) {
      if (x > ra && x < rb) { x = Math.min(xE, Math.ceil(rb)) - 1; continue; }
      if (!inside) {
        const X = Math.abs(x - p0.x) / p0.s, r2 = Yf > sp ? (X / w) ** 2 + ((Yf - sp) / ar) ** 2 : (X / w) ** 2;
        if (r2 > 1) { const cap = ft - X * .1 - Yf; if (!own && cap >= 0 && Yf > -.2) B[o + x] = face(x < p0.x ? -X : X, Yf, r2, cap, 1 / p0.s, w, sp, by | x & 3); continue; }                                                  // 洞口外面那圈石头，和上面压顶的一道
      }
      const c = (x >> 3) - gx; if (c !== ci) { ci = c; const l = iD[J + c], r = iD[J + c + 1]; L = l + (iD[J + nx + c] - l) * fv; dl = (r + (iD[J + nx + c + 1] - r) * fv - L) / GG; }
      const id = L + dl * (x - (c + gx) * GG); if (id < far) { if (zm > 230) B[o + x] = TUN[0]; continue; } const d = 1 / id; if (d > zm) continue; const z = cz + d, s = f * id, Y = up + b / s, yr = Y * 1.818, row = Math.floor(yr), bk = z * .909 + (row & 1) * .5, bi = Math.floor(bk), q = (z + 1.5) / 11, lz = 5.5 - Math.abs((q - Math.floor(q)) * 11 - 5.5), ly = (Y - 3.1) * 1.1, l2 = lz * lz + ly * ly;
      let v = 1.25 + T2[(row * 37 + bi * 91) & 65535] * .0045 + BAYER[by | x & 3] * .9; if (l2 < 17.6) { const m = 1 - Math.sqrt(l2) / 4.2; v += m * m * 6; }
      if (s > 5) { if (s > 9 && ((yr - row) * s < 1.45 || (bk - bi) * s < .73)) v -= 1.4; const e = z / 8; if (Math.abs(e - Math.floor(e) - .5) < .0275) v += 1.2; } if (zm - d < 20) { const m = 1 - (zm - d) / 20; v += 4.6 * m * m; } if (!inside && z - z0 < 3) v += 1.5; B[o + x] = TUN[v < 0 ? 0 : v > 9 ? 9 : v | 0];
    }
  }
}
function face(X, Y, r2, cap, px, w, sp, bi) {
  const ring = r2 < 1.3225, th = Y > sp ? Math.atan2(Y - sp, X) * 6.4 : Y / .62 + (X > 0 ? 40 : 60), row = Math.floor(Y / .62), bk = X / 1.25 + (row & 1) * .5, e = 1.15 - px / w, seam = ring ? th - Math.floor(th) < px * 1.2 || r2 > e * e : Y / .62 - row < px * 1.6 || bk - Math.floor(bk) < px * .8, key = (ring ? Math.floor(th) * 53 + 7 : row * 71 + Math.floor(bk) * 29 + 900) & 65535, lx = Math.abs(X) - w - .9, l2 = lx * lx + (Y - 3.6) ** 2;
  const v = (cap < .16 ? 7 : cap < .6 ? 5.2 : cap < .75 ? 1.2 : ring ? 5 : 3.1) + T2[key] / 190 - (seam && cap > .75 ? 1.7 : 0) - (r2 < 1.061 ? 1.4 : 0) + (l2 < 6.76 ? (1 - Math.sqrt(l2) / 2.6) * 2.4 : 0) - clamp(1.4 - Y, 0, 1.4) * .9 + BAYER[bi] * .8; return TUN[v < 0 ? 0 : v > 9 ? 9 : v | 0];
}

// ── 天和远处 ──
const look0 = () => G.heading(G.eye.z) - cam.yaw, bearing = (b) => cam.X0 + Math.tan(clamp(b - look0(), -1.3, 1.3)) * cam.f;
function tile(k, y, par, drift = 0) { const s = A[k]; if (!s) return 0; const o = ((-look0() * cam.f * par - drift) % s.w + s.w) % s.w | 0; for (let x = o - s.w; x < W; x += s.w) g.drawImage(s.img, x, R0(y) - s.ay); return s; }
function sky(k) { const s = A[k]; g.fillStyle = K.fog; g.fillRect(0, 0, W, hy + 2); if (!s) return; const y = hy + 1 - s.h, o = ((-look0() * cam.f * .5 - t * .7) % s.w + s.w) % s.w | 0; if (y > 0) g.drawImage(s.img, 0, 0, 1, 1, 0, 0, W, y); for (let x = o - s.w; x < W; x += s.w) g.drawImage(s.img, x, y); }
const add = (img, x, y, a = 1) => { g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(img, R0(x - img.width / 2), R0(y - img.height / 2)); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
function tower(n, x, y) { const s = A['lighthouse_' + n]; if (!s) return; g.drawImage(s.img, R0(x) - s.ax, R0(y) - s.ay); const b = Math.max(0, Math.sin(t * 1.1)) ** 6; add(glow(9 + n * 2, '#fff0c0'), x, y - s.h + 5, .35 + .65 * b); if (b > .2) for (const d of [-1, 1]) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { g.globalAlpha = .13 * b * (1 - i / 26); g.fillStyle = CREAM; g.fillRect(R0(x + d * (4 + i * 3)), R0(y - s.h + 5 - i * .14 - (i >> 3)), 3, 1 + (i >> 2)); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
// 山路的天：原图里的小月牙抹掉，换一个大的，低低挂在山上，出隧道那一刻正好对着它
function hillSky() {
  if (!A.hill_sky2 && A.hill_sky) { const s = A.hill_sky, c = mk(s.w, s.h), z = ctx(c); z.drawImage(s.img, 0, 0); z.drawImage(s.img, 216, 34, 46, 40, 170, 34, 46, 40); A.hill_sky2 = { ...s, img: c }; }
  sky('hill_sky2'); const z1 = G.R.zones[G.R.zones.findIndex((q) => q.tunnel)].to * G.R.len, x = R0(bearing(G.heading(z1 + 12))), y = hy - 74, r = 31; if (x < -90 || x > W + 90) return; add(glow(118, '#8f9cff'), x, y, .55); add(glow(60, '#ffe9c8'), x, y, .5);
  let m = A['~moon']; if (!m) { const n = r * 2 + 3, c = mk(n, n), g2 = ctx(c), I = g2.createImageData(n, n), J = new Uint32Array(I.data.buffer), P = ['#fffbe6', '#ffefc4', '#ffdca0'].map(hex); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const X = a - r - 1, Y = b - r - 1, d = Math.hypot(X, Y); if (d > r + .3) continue; const k = Math.hypot(X - r * .46, Y + r * .3) - r * .86 + (BAYER[(b & 3) << 2 | (a & 3)] - .5) * 2.2; J[b * n + a] = k > 0 ? P[d > r - 2 ? 1 : hs((a >> 1) * 7 + (b >> 1) * 31) > .86 ? 2 : d > r * .8 ? 0 : 1] : 0x46ffd0b8; } g2.putImageData(I, 0, 0); m = A['~moon'] = c; } g.drawImage(m, x - r - 1, y - r - 1);
}
const BACK = {
  sea() { sky('sea_sky'); const s = A.sea_sun, x = R0(sunX); if (s) { add(glow(150, '#ff7a4a'), x, hy - 34, .5); add(glow(84, '#ffb070'), x, hy - 36, .5); g.drawImage(s.img, x - s.ax, hy - s.h + 1 + 4); } g.fillStyle = '#ffd9a0'; g.fillRect(0, hy - 1, W, 1); const c = A.sea_cape; if (c) { const X = R0(bearing(.17)); g.drawImage(c.img, X, hy - c.ay + 2); for (let x2 = X + 219, n = 1; x2 < W; x2 += 159, n ^= 1) blit(c.img, 60, 0, 159, c.h, x2, hy - c.ay + 2, 159, c.h, 1e9, n); tower(1, X + c.top[0], hy - c.ay + 2 + c.top[1]); } },
  hill() { hillSky(); tile('hill_far_1', hy + 2, 1); tower(2, bearing(.42), hy - 16); tile('hill_far_2', hy + 6, 1); const q = g.createLinearGradient(0, hy, 0, HH); q.addColorStop(0, '#3f4f9c'); q.addColorStop(.4, '#2b3272'); q.addColorStop(1, '#1a1a4a'); g.fillStyle = q; g.fillRect(0, hy + 5, W, HH); for (let i = 0; i < 4; i++) tile('hill_mist', hy + 22 + i * i * 13 + i * 12, 1.1 + i * .35, t * (3 + i * 3) + i * 300); },
  city() { sky('city_sky'); tower(3, bearing(-.34), hy + 2); tile('city_far', hy + 3, 1); g.fillStyle = '#150f36'; g.fillRect(0, hy + 2, W, HH); for (let i = 0; i < 70; i++) { const d = hs(i + 700), x = ((hs(i + 740) * 1.4 - look0() * (1 + d * 2)) % 1.4 + 1.4) % 1.4 * W - .2 * W, y = hy + 6 + d * d * 150; g.fillStyle = i % 5 ? '#ffe9b0' : '#ff9ec4'; g.globalAlpha = .35 + .5 * hs(i + (t * 2 | 0)); g.fillRect(R0(x), R0(y), 1 + (d * 2 | 0), 1 + (d * 2.6 | 0)); } g.globalAlpha = 1; },
};

// ── 贴图 ── clip：画面上低于这一行的被坡挡住
function blit(img, sx, sy, sw, sh, x, y, w, h, clip = 1e9, flip = 0) { x = R0(x); y = R0(y); w = Math.max(1, R0(w)); h = Math.max(1, R0(h)); if (y >= clip || x > W || x + w < 0 || y > HH) return; if (y + h > clip) { const c = Math.floor(clip - y); if (c <= 0) return; sh *= c / h; h = c; } if (flip) { g.save(); g.translate(2 * x + w, 0); g.scale(-1, 1); g.drawImage(img, sx, sy, sw, sh, x, y, w, h); g.restore(); } else g.drawImage(img, sx, sy, sw, sh, x, y, w, h); }
const NIGHT = { id: 'night', mul: '#7480d8', rim: '#c9b9f5', rimA: .3 };
const mist = (d) => clamp((d - 70) / 300, 0, .5);
// 路边的一样东西。q = 它站的那一点，o.k 放大，o.f 第几帧，o.y 离地几米
function thing(name, q, o = {}) { const s = A[name]; if (!s) return; const f = o.f || 0, k = q.s / (s.m || 45) * (o.k || 1), L = o.L || K.L, img = o.raw ? s.img : light(name, f, L), x0 = q.x - (o.flip ? s.w - s.ax : s.ax) * k, y0 = q.y - s.ay * k, clip = V.clip[q.i]; blit(img, o.raw ? f * s.w : 0, 0, s.w, s.h, x0, y0, s.w * k, s.h * k, clip, o.flip); const a = mist(q.d); if (a > .04) { g.globalAlpha = a; blit(flat(name + f + L.id, light(name, f, L), K.fog), 0, 0, s.w, s.h, x0, y0, s.w * k, s.h * k, clip, o.flip); g.globalAlpha = 1; } }
const put = (z, X, fn, y = 0) => { const q = cam.at(z, X, y); if (q && q.d > .8) bins[q.i].push([q.d, () => fn(q)]); };
// 路外面、比路低的东西：只被近处的路面挡住，不被一整行切掉。X = 那一侧路面的边在哪
function beside(q, X, fn) {
  const P = cam.pts, s = sgn(X), far = s < 0 ? -9 : W + 9, back = W - far; let yb = Math.min(P[q.i].y, V.clip[q.i]); g.save(); g.beginPath(); g.moveTo(back, -9); g.lineTo(back, yb); for (let i = q.i - 1; i >= 0; i--) { const e = P[i], x = e.x + X * e.s; if (i === q.i - 1) g.lineTo(x, yb); if (e.y > yb) { yb = e.y; g.lineTo(x, yb); } if (e.y > HH) break; }
  g.lineTo(far, HH + 9); g.lineTo(far, -9); g.closePath(); g.clip(); fn({ ...q, i: 0 }); g.restore();
}
// 沿路连续的墙和栏杆：一列一列从贴图里取，远近才对
function wall(name, X, hm, fr = () => 0) {
  const s = A[name]; if (!s) return; const len = s.w / s.m, P = cam.pts, top = Math.max(0, s.h - hm * s.m);
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], Xa = X(a.z), Xb = X(b.z); if (Xa === null || Xb === null || b.d < 1) continue; bins[i].push([b.d + .02, () => {
    const p = cam.pt(i - 1, Xa), q = cam.pt(i, Xb), x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x); if (Xa < 0 ? q.x < p.x : q.x > p.x) return; const n = Math.ceil(x1), clip = V.clip[i], dx = q.x - p.x || 1, fog = mist(b.d), img = s.img;
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.max(n, Math.floor(x0) + 1)); x++) { const u = clamp((x + .5 - p.x) / dx, 0, 1), sc = lerp(p.s, q.s, u), y = lerp(p.y, q.y, u), z = cam.cz + cam.f / sc, c = Math.floor(((z / len) % 1 + 1) % 1 * s.w), h = hm * sc, yy = R0(y - h), e = Math.min(R0(y) + 1, Math.ceil(clip)) - yy; if (e < 1) continue; const f = fr(z); g.drawImage(img, f * s.w + c, top, 1, (s.h - top) * e / (h + 1), x, yy, 1, e); if (fog > .06) { g.globalAlpha = fog; g.fillStyle = K.fog; g.fillRect(x, yy, 1, e); g.globalAlpha = 1; } }
  }]); }
}
const each = (step, off, fn) => { for (let n = Math.ceil((cam.cz - off) / step); n * step + off < G.eye.z + TUNE.draw - 6; n++) { const z = n * step + off; if (z > -30) fn(z, n, G.zone(z), G.geo(z)); } };
// 灯的光晕，加上它在湿路面上的一道倒影
function lampLight(q, x, y, r, base, a = 1, col = '#ffd9a0') { if (r > 1.5) add(glow(Math.min(70, R0(r)), col), x, y, .8 * a); if (K.wet) V.em.push({ x, y: base, l: Math.max(4, (base - y) * 1.25), w: Math.max(1, r * .16), a: 4.6 * a }); }

const SIDE = {
  sea() {
    const L = (z) => -G.geo(z).out - .35, Rr = (z) => G.zone(z).name === '海堤' ? G.geo(z).out + .35 : null, fr = (z) => (z / 2.4 | 0) & 1; wall('sea_wall', L, 1.0, fr); wall('sea_wall', Rr, 1.0, fr);
    each(18, 6, (z, n, Z, ge) => { for (const s of Z.name === '海堤' ? [-1, 1] : [-1]) { const X = s * (ge.out + .35), q = cam.at(z, X); if (!q || q.d < .9) continue; const m = A.sea_lamp ? q.s / A.sea_lamp.m : 0; bins[q.i].push([q.d, () => { thing('sea_lamp', q, { raw: 1 }); if (q.y - 127 * m < V.clip[q.i]) add(glow(clamp(R0(q.s * .55), 2, 60), '#ffcf8a'), q.x, q.y - 127 * m, .75); }]); if (q.s > 1.6) V.em.push({ x: q.x, y: q.y, l: q.s * 4.6, w: Math.max(1.5, q.s * .26), a: 6.5 }); } });
    each(5, 1, (z, n, Z, ge) => { if (Z.name !== '崖下') return; const r = hs(n * 7 + 1); put(z, ge.out + 3.5 + r * .5, (q) => thing('sea_rock', q, { raw: 1, f: n % 3, k: 1 + r * .25 })); if (n % 2) put(z + 1, ge.out + 8.2 + r, (q) => thing('sea_rock', q, { raw: 1, f: (n + 1) % 3, k: 1.25 }), 2.6); });
    each(15, 9, (z, n, Z, ge) => { const r = hs(n * 5 + 3); if (Z.name === '崖下') put(z, ge.out + 4.2 + r * 1.6, (q) => thing('sea_pine', q, { raw: 1, f: n & 1, k: 1.1 + r * .3 }), r > .5 ? 2.4 : 0); });
    each(6, 4, (z, n, Z, ge) => { const r = hs(n * 5 + 2); if (Z.name === '崖下' ? r > .25 : Z.name === '港口' && r > .72) put(z, ge.out + .9 + r * .5, (q) => thing('sea_bloom', q, { raw: 1, f: n & 1, k: .8 + r * .4 })); });
    each(8.5, 5, (z, n, Z, ge) => { const r = hs(n * 3 + 3); if (Z.name !== '港口') return; put(z, ge.out + 11.5 + r * 2, (q) => thing('sea_house', q, { raw: 1, f: (n + 1) % 3, k: 1.45 })); if (n % 4 === 3) put(z, ge.out + 3.4, (q) => thing('sea_net', q, { raw: 1 })); else put(z, ge.out + 4.4 + r * .6, (q) => { thing('sea_house', q, { raw: 1, f: n % 3, k: 1.15 }); add(glow(clamp(R0(q.s * 1.3), 3, 80), '#ffb870'), q.x, q.y - q.s * 1.6, .35); }); });
    each(19, 11, (z, n, Z, ge) => { const r = hs(n * 9 + 4); if (Z.name !== '港口') return; put(z, -ge.out - 3.6 - r * 3, (q) => thing('sea_boat', { ...q, y: q.y + Math.sin(t * 1.4 + n) * q.s * .06 }, { raw: 1, f: n & 1, k: 1.3 }), -.2); });
    each(23, 13, (z, n, Z, ge) => { const r = hs(n * 3 + 8), s = A.sea_gull; if (r < .4 || !s) return; const dz = z - G.eye.z, up = clamp((38 - dz) / 26, 0, 1); put(z, -ge.out - .4 - up * (2 + r * 5), (q) => { const k = clamp(q.s / 45, .3, 1.4), f = up > 0 ? 1 + ((t * 9 + n) % 4 | 0) : 0; blit(s.img, f * s.w, 0, s.w, s.h, q.x - s.ax * k, q.y - s.ay * k, s.w * k, s.h * k, V.clip[q.i], n & 1); }, 1.05 + up * (2 + r * 4)); });
  },
  hill() {
    wall('hill_post', (z) => G.zone(z).tunnel ? null : G.geo(z).out + .3, .95, (z) => hs(z / 2.2 / 4 | 0) > .93 ? 1 : 0);
    each(5, 1, (z, n, Z, ge) => { if (Z.tunnel) return; const r = hs(n * 7 + 1), nm = A.hill_rock ? 'hill_rock' : 'sea_rock'; if (Z.name === '茶田' && A.hill_tea) put(z, -ge.out - 3.2, (q) => thing('hill_tea', q, { f: n & 1 })); else { put(z, -ge.out - 3.5 - r * .5, (q) => thing(nm, q, { f: n % 3, k: 1.1 + r * .3, flip: !A.hill_rock, L: A.hill_rock ? 0 : NIGHT })); if (n % 2) put(z + 1, -ge.out - 8 - r, (q) => thing(nm, q, { f: (n + 1) % 3, k: 1.4, flip: !A.hill_rock, L: A.hill_rock ? 0 : NIGHT }), 3); } });
    each(13, 5, (z, n, Z, ge) => { if (Z.tunnel) return; const r = hs(n * 7 + 1), nm = A.hill_cedar ? 'hill_cedar' : 'sea_pine'; put(z, -ge.out - 5 - r * 3, (q) => thing(nm, q, { f: n & 1, k: 1.1, flip: 1, L: A.hill_cedar ? 0 : NIGHT }), 2.6); put(z + 4, ge.out + 5 + r * 7, (q) => beside(q, ge.out + 1.1, (q) => thing(nm, q, { f: n & 1, k: 1.2, L: A.hill_cedar ? 0 : NIGHT })), -7 - r * 2); });
    if (A.hill_bush) each(6, 3, (z, n, Z, ge) => { if (Z.tunnel) return; const r = hs(n * 11 + 5); if (r > .3) put(z, -ge.out - .9 - r * .8, (q) => thing('hill_bush', q, { f: n % A.hill_bush.n, k: .8 + r * .4 })); if (r > .62) put(z + 2, ge.out + .9, (q) => thing('hill_bush', q, { f: (n + 1) % A.hill_bush.n, k: .8 })); });
    each(9, 2, (z, n, Z, ge) => { const c = G.curve(z); if (!Z.tunnel && Math.abs(c) > .0045) put(z, -sgn(c) * (ge.out + .45), (q) => thing('hill_arrow', q, { flip: c < 0 })); });
    { const i = G.R.zones.findIndex((q) => q.tunnel), z0 = G.R.zones[i - 1].to * G.R.len, w = G.geo(z0 + 50).out + .55; if (A.hill_tunnel) put(z0 - .1, 0, (q) => { const T = A.hill_tunnel, k = 2 * w / 7.2, e = q.s / T.m * k; thing('hill_tunnel', q, { k }); for (const [a, b] of T.lamp || []) { const x = q.x + (a - T.ax) * e, y = q.y + (b - T.ay) * e; lampLight(q, x, y, 1.5 * q.s, q.y); add(glow(clamp(R0(q.s * .5), 2, 40), '#fff1c4'), x, y, .9); } }); if (!A.hill_tunnel) { for (const [X, y, k, f] of [[-w - 7, 0, 1.9, 0], [w + 7.4, -2.6, 2, 1]]) put(z0 + .5, X, (q) => thing('sea_rock', q, { f, k, L: NIGHT }), y); for (const [X, y, k, f] of [[-8.4, 7.9, .8, 0], [-1.6, 8.6, .95, 1], [6.2, 8.2, .85, 0]]) put(z0 + .6, X, (q) => thing('sea_pine', q, { f, k, L: NIGHT }), y); for (const [X, y, f] of [[-6.2, 8.4, 0], [-4, 8.7, 1], [1.6, 8.9, 0], [3.6, 8.7, 1], [8.3, 8.1, 0]]) put(z0 + .3, X, (q) => thing('sea_bloom', q, { f, k: 1, L: NIGHT }), y); for (const s of [-1, 1]) put(z0 - .2, s * (w + .9), (q) => { lampLight(q, q.x, q.y - 3.7 * q.s, 1.5 * q.s, q.y); g.fillStyle = '#fff1c4'; g.fillRect(R0(q.x - .13 * q.s), R0(q.y - 3.9 * q.s), Math.max(1, R0(.26 * q.s)), Math.max(1, R0(.36 * q.s))); }); } }
    each(70, 40, (z, n, Z, ge) => { if (!Z.tunnel) { const on = G.cars.some((c) => c.dir < 0 && c.z > z - 20 && c.z < z + 130); put(z, (hs(n) > .5 ? 1 : -1) * (ge.out + .5), (q) => { thing('hill_mirror', q, { f: on && (t * 6 & 1) ? 1 : 0 }); if (on && (t * 6 & 1)) add(glow(clamp(R0(q.s * .5), 2, 40), '#cfe0ff'), q.x, q.y - q.s * 2.2, .9); }); } });
    each(30, 8, (z, n, Z, ge) => { if (!Z.tunnel) put(z, -ge.out - .1, (q) => { const T = A.hill_lamp, [a, b] = T && T.lamp ? T.lamp[0] : [0, 0], e = T ? q.s / T.m : 0; if (T) thing('hill_lamp', q); add(glow(clamp(R0(q.s * .8), 2, 60), '#ffdca0'), T ? q.x + (a - T.ax) * e : q.x, T ? q.y + (b - T.ay) * e : q.y - q.s * 1.0, .8); }); });
    each(11, 4, (z, n, Z, ge) => { if (Z.tunnel) for (const s of [-1, 1]) put(z, s * (ge.out + .4), (q) => { thing('hill_bulb', q, { raw: 1 }); add(glow(clamp(R0(q.s * .9), 2, 60), '#ffdca0'), q.x, q.y, .7); }, 3.1); });
  },
  city() {
    wall('city_rail', (z) => -G.geo(z).out - .2, 1.18); wall('city_rail', (z) => G.geo(z).out + .2, 1.18);
    each(24, 10, (z, n, Z, ge) => { for (const s of [-1, 1]) { const q = cam.at(z + (s > 0 ? 12 : 0), s * (ge.out + .35)); if (!q || q.d < .9) continue; const k = A.city_lamp ? q.s / 45 : 0; bins[q.i].push([q.d, () => { thing('city_lamp', q); for (const d of [-44, 44]) if (q.y - 178 * k < V.clip[q.i]) add(glow(clamp(R0(q.s * .6), 2, 60), '#ffe2a8'), q.x + d * k, q.y - 178 * k, .7); }]); if (q.s > 1.6) V.em.push({ x: q.x - s * 22 * k, y: q.y, l: q.s * 4, w: Math.max(1, q.s * .3), a: 4.4 }); } });
    each(48, 20, (z, n, Z, ge) => { if (Z.name === '跨江' || n % 2 === 0) put(z, 0, (q) => thing('city_arch', q, { k: (2 * ge.out + 2.4) / (702 / 45) })); });
    each(13, 3, (z, n, Z, ge) => { if (Z.name === '跨江') return; for (const s of [-1, 1]) { const r = hs(n * 7 + s * 3 + 9); if (r > .12) put(z + (s > 0 ? 6 : 0), s * (ge.out + 7 + r * 11), (q) => beside(q, s * (ge.out + .35), (q) => roof(q, n * 2 + (s > 0), r)), -2.5); } });
    each(120, 60, (z, n, Z, ge) => { if (Z.name === '跨江') return; const nm = ['city_sign_tea', 'city_sign_cake', 'city_sign_clock'][((n % 3) + 3) % 3], s = n & 1 ? 1 : -1; put(z, s * (ge.out + 6), (q) => { thing(nm, q, { raw: 1, k: 1.3 }); add(glow(clamp(R0(q.s * 1.8), 3, 90), nm.endsWith('cake') ? '#7ff0d0' : '#ff7ab0'), q.x, q.y - q.s * 2.2, .45); }, 4.2); const q = cam.at(z, s * (ge.out + .3)); if (q && q.s > 1.6) V.em.push({ x: q.x, y: q.y, l: q.s * 5, w: q.s * .5, a: 3 }); });
    each(8, 3, (z, n, Z, ge) => { if (Z.name === '施工') put(z, -ge.out + .2, (q) => { thing('city_barrier', q); if (n % 2 === 0) thing('city_blink', { ...q, y: q.y - q.s * .9 }, { raw: 1, f: (t * 2 + n) & 1 }); }); });
  },
};
// 高架两边的屋顶：图没到的时候，用代码搭的房子，楼身往下一直伸进夜色里，不悬空
function roof(q, n, r) {
  if (A.city_roof) return thing('city_roof', q, { raw: 1, f: ((n % A.city_roof.n) + A.city_roof.n) % A.city_roof.n, k: 1.1 }); const v = ((n % 5) + 5) % 5, id = '~roof' + v; let s = A[id];
  if (!s) { const w = 190, h = 250, lo = 330, c = mk(w, h + lo), z = ctx(c), P = [['#3b2f6e', '#2c2358', '#574a96'], ['#4a2f66', '#362152', '#6d4a8c'], ['#2e3570', '#20275a', '#4b55a0'], ['#44386f', '#30275a', '#665a9c'], ['#3a2a5c', '#281c48', '#58448a']][v], hh = 90 + v * 26; z.fillStyle = P[0]; z.fillRect(10, h - hh, w - 20, hh + lo); z.fillStyle = P[1]; z.fillRect(w - 50, h - hh, 40, hh + lo); for (let i = 0; i < 16; i++) { const y = h - hh - i * 2; z.fillStyle = i % 3 ? P[1] : P[2]; z.fillRect(4 + i * (v % 2 ? 5 : 1), y - 2, w - 8 - i * (v % 2 ? 10 : 2), 2); } z.fillStyle = P[2]; z.fillRect(10, h - hh, w - 20, 2); for (let y = h - hh + 14; y < h + lo - 20; y += 26) for (let x = 24; x < w - 30; x += 26) { const on = hs(v * 97 + x * 3 + y * 7) > .45; z.fillStyle = '#1a1238'; z.fillRect(x - 1, y - 1, 14, 17); z.fillStyle = on ? (hs(x + y) > .7 ? '#ffd2a8' : '#ffefc0') : '#2a2150'; z.fillRect(x, y, 12, 15); z.fillStyle = '#1a1238'; z.fillRect(x + 5, y, 1, 15); z.fillRect(x, y + 7, 12, 1); } z.fillStyle = P[1]; z.fillRect(w - 60, h - hh - 46, 14, 30); z.fillStyle = '#150f36'; for (let y = h - 90; y < h + lo; y++) for (let x = 10; x < w - 10; x++) if (((y - h + 90) / (lo + 40)) ** .7 > BAYER[(y >> 1 & 3) << 2 | (x >> 1 & 3)]) z.fillRect(x, y, 1, 1); globalThis.PX.add(id, c, { m: 22, ax: w / 2, ay: h }); s = A[id]; }
  thing(id, q, { raw: 1 }); void r;
}

// ── 影子 ──
function shade(q, w, a = .42) { const n = Math.max(3, R0(w * q.s)), h = Math.max(1, R0(w * q.s * .13)), x = R0(q.x), y = R0(q.y); if (y > V.clip[q.i]) return; g.fillStyle = '#160a2a'; g.globalAlpha = a; for (let i = -h; i <= h; i++) { const e = Math.sqrt(1 - (i / (h + .5)) ** 2) * n / 2; g.fillRect(R0(x - e), y + i, R0(e * 2), 1); } g.globalAlpha = 1; }

// ── 路上的车 ── 角度看镜头和车头差多少，大小按离得多远连续变
const LAMPS = { sedan: { 0: [[-34, -55], [33, -55]], 15: [[-36, -54], [28, -51]], 35: [[-24, -54], [26, -48]] }, van: { 0: [[-40, -38], [40, -38]], 15: [[-39, -44], [34, -39]], 35: [[-30, -46], [22, -42]] }, pickup: { 0: [[-33, -57], [32, -57]], 15: [[-31, -56], [32, -55]], 35: [[-29, -58], [26, -53]] }, truck: { 0: [[-46, -77], [45, -77]], 15: [[-38, -78], [45, -75]], 35: [[-38, -78], [45, -75]] } };
function carSprite(c, come, ang, s) { const nm = c.kind === 'sedan' ? ['sedan', 'sedan2', 'sedan3'][c.look % 3] : c.kind, d = come ? '_front' : '_back', lv = s >= 24 ? [1, 3] : s >= 9.5 || !come ? [3, 1] : s >= 7 ? [5, 3] : [6, 5, 3]; for (const a of ang === 35 ? [35, 15, 0] : ang === 15 ? [15, 0] : [0]) for (const l of lv) { const k = nm + d + a + '_' + l; if (A[k]) return [k, a, l]; } return null; }
function car(c, P) {
  const come = c.dir < 0, q = cam.at(c.z - c.K.hl, c.x); if (!q) return; const s = q.s, lat = Math.atan2(q.x - cam.X0, cam.f) - P.th + (come ? Math.PI : 0), dg = Math.abs(((lat + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 57.3, h = c.ang || 0, ang = dg < 7 + (h ? -2 : 2) ? 0 : dg < 24 + (h === 35 ? -2 : 2) ? 15 : 35, r = carSprite(c, come, ang, s); c.ang = ang; if (!r) return;
  const [k, a, l] = r, S = A[k], z = s / S.m, side = Math.sin(lat) > 0, flip = a ? (come ? side : !side) : 0, hop = s > 18 ? Math.sin(t * 19 + c.id) * .5 : 0, clip = V.clip[q.i], x0 = q.x - (flip ? S.w - S.ax : S.ax) * z, y0 = q.y - S.ay * z - hop, im = light(k, S.n > 1 ? (t * (S.fps || 6) + c.id | 0) % S.n : 0, K.L);
  if (s > 6) { if (K.wet) { g.globalAlpha = .2; g.save(); g.translate(0, 2 * R0(q.y)); g.scale(1, -1); blit(im, 0, 0, S.w, S.h, x0, y0, S.w * z, S.h * z, 1e9, flip); g.restore(); g.globalAlpha = 1; } shade(q, c.K.hw * 2.3); }
  blit(im, 0, 0, S.w, S.h, x0, y0, S.w * z, S.h * z, clip, flip);
  if (S.roof && G.R.id === 'city' && c.id % 5 < 2) { const T = A['sedan_taxi_' + (l === 1 ? 1 : 3)], e = T && s / T.m, X = x0 + (flip ? S.w - S.roof[0] : S.roof[0]) * z, Y = y0 + S.roof[1] * z; if (T && Y < clip) { blit(T.img, 0, 0, T.w, T.h, X - T.ax * e, Y - T.ay * e, T.w * e, T.h * e, clip); if (s > 5) add(glow(clamp(R0(s * .3), 2, 20), '#fff0c0'), X, Y - 5 * e, .5); } }                         // 雨夜里有几辆是出租车
  if (c.kind === 'pickup' && !come) { const n = 'pickup_' + (G.R.id === 'hill' ? 'tea' : 'fish') + '_back' + a + '_' + l, Q = A[n]; if (Q) blit(light(n, 0, K.L), 0, 0, Q.w, Q.h, q.x - (flip ? Q.w - Q.ax : Q.ax) * z, q.y - Q.ay * z - hop, Q.w * z, Q.h * z, clip, flip); }
  if (K.spray && s > 9 && A.fx_spray) for (const e of [-1, 1]) spray(q.x + e * c.K.hw * .8 * s, q.y, s * .8, c.id + e, Math.abs(c.v) * 1.6, clip);
  if (come) carLamps(c, q, s, a, flip); else if (s < 14) { g.fillStyle = '#ff5a6a'; for (const e of [-.72, .72]) g.fillRect(R0(q.x + e * s), R0(q.y - .7 * s), Math.max(1, s * .1 | 0), Math.max(1, s * .1 | 0)); }
}
// 来车的两盏灯：远处也至少两格宽，外面一圈光。最后还会再补一遍，盖在对手和大车上面
function carLamps(c, q, s, a = 0, flip = 0, again = 0) { const L = (LAMPS[c.kind] || LAMPS.sedan)[a] || LAMPS.sedan[0], z = s / 67; for (const [lx, ly] of L) { const x = q.x + (flip ? -lx : lx) * z, y = q.y + ly * z, r = clamp(R0(s * .42), 3, 44), w = Math.max(1, R0(s * .1)); if (y > V.clip[q.i]) continue; add(glow(r, '#ffe6b0'), x, y, again ? .5 : .85); if (s < 11) { g.fillStyle = '#fffbe8'; g.fillRect(R0(x - w / 2), R0(y - w / 2), w + 1, w + 1); } if (K.wet && !again && s > 2) V.em2.push({ x, y: q.y, l: Math.max(5, s * 1.5), w: Math.max(1, s * .12), a: 5 }); } }
function spray(x, y, s, id, v, clip) { const S = A.fx_spray, k = s / 67, f = (t * 14 + id * 1.7 & 1023) % 4 | 0; if (v < 16) return; g.globalAlpha = clamp((v - 14) / 16, .3, .95); blit(S.img, f * S.w, 0, S.w, S.h, x - S.ax * k, y - S.ay * k + 1, S.w * k, S.h * k, clip); g.globalAlpha = 1; }

// ── 人和摩托 ── 一层一层叠好存起来：车 → 人 → 背着的伞 → 货。锚点 = 后轮着地
const CW = 300, CH = 236, CX = 150, CY = 214;
function stack(id, L) { return bake(id + '|' + K.L.id, CW, CH, (q) => { for (const [n, f, dy = 0] of L) { const s = A[n]; if (s) q.drawImage(s.img, f * s.w, 0, s.w, s.h, CX - s.ax, CY - s.ay + dy, s.w, s.h); } }, K.L); }
// 挨打发白、要打人时发琥珀光：在外面描一圈
// 发白的那一层：比原图小一圈，所以深色描边还在
function whiten(id, im) { const key = id + '|white'; if (A['~w'] === undefined) A['~w'] = new Map(); const L = A['~w']; let c = L.get(key); if (c) return c; const f = flat(id, im, '#ffffff'); c = mk(im.width, im.height); const q = ctx(c); q.drawImage(f, 0, 0); q.globalCompositeOperation = 'destination-in'; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) q.drawImage(f, a, b); L.set(key, c); if (L.size > 60) L.delete(L.keys().next().value); return c; }
// 只剩一圈轮廓
function rim(id, im, col) { const key = id + '|rim|' + col, L = A['~w'] || (A['~w'] = new Map()); let c = L.get(key); if (c) return c; const f = flat(id, im, col); c = mk(im.width, im.height); const q = ctx(c); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.drawImage(f, a, b); q.globalCompositeOperation = 'destination-out'; q.drawImage(im, 0, 0); L.set(key, c); if (L.size > 60) L.delete(L.keys().next().value); return c; }
function outline(im, id, x, y, k, col, o, clip, flip) { const f = flat(id, im, col), e = Math.max(1, R0(k * o)); for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) blit(f, 0, 0, CW, CH, x + dx * e, y + dy * e, CW * k, CH * k, clip, flip); }
// 画一叠。lean = 上身往哪边斜：按行错开，不转图
function figure(im, x, y, k, lean, clip, flip) { const X = x - (flip ? CW - CX : CX) * k, Y = y - CY * k; if (Math.abs(lean) < .02 || k < .3) { blit(im, 0, 0, CW, CH, X, Y, CW * k, CH * k, clip, flip); return X; } const n = 3; for (let r = 0; r < CH; r += n) blit(im, 0, r, CW, n, X + lean * (CY - r) * k, Y + r * k, CW * k, n * k + .6, clip, flip); return X; }
// 停在路边等人的那位：看看表，往前看，回头拍拍货箱，再往前看，假装不是在等
const waiting = (f) => { const w = G.pal === f && f.v < 9 && f.st === 'ride' && !f.kicked && G.phase === 'race' && f.z > G.p.z + 3; if (!w) f.w0 = null; else if (f.w0 == null) f.w0 = t; return w; }, waitU = (f) => (t - f.w0) % 3.7;
function foePose(f) {
  if (waiting(f)) { const u = waitU(f); return u > .3 && u < 1.35 ? ['raise', 0, 0] : u > 1.65 && u < 2.65 ? ['hooked', 0, 0] : null; }
  const w = G.t - f.swing, hk = G.p.hook && G.p.hook.r === f; if (f.fl > 0 && f.st !== 'wind') return ['hit', 0, 0]; if (w >= 0 && w < .24) return ['strike', w < .12 ? 0 : 1, f.swingSide < 0]; if (f.st === 'wind') { const u = f.stT / f.D.up; return ['raise', u < .16 ? 0 : u < .36 ? 1 : 2, f.side > 0]; }
  if (f.st === 'open') return ['dizzy', [0, 1, 2, 1][(t * 7 | 0) % 4], 0]; if (hk) return ['hooked', G.p.hook.t > .7 ? 1 : 0, G.p.hook.side > 0]; if (f.kicked > 0) return ['hit', 0, f.px > 0]; return null;
}
function foe(f, q, close) {
  const s = q.s, lv = s >= 26 || !A[f.k + '_ride_3'] ? 1 : 3, m = lv === 1 ? 67 : 30, k = s / m, clip = V.clip[q.i], P = foePose(f), lat = Math.atan2(q.x - cam.X0, cam.f) * 57.3, far = P ? 0 : Math.abs(lat) > (f.ang ? 9 : 13) ? 1 : 0, flip = P ? P[2] : far && lat < 0, act = P ? P[0] : G.t && f.v > 53 ? 'fast' : 'ride', n = act === 'fast' ? 0 : P ? P[1] : (far ? 2 : 0) + ((t * 7 + f.id) & 1); f.ang = far;
  const view = act === 'ride' ? far : 0, nm = `${f.k}_${act}_${lv}`, id = nm + n + view, pat = waiting(f) && waitU(f) > 1.75 && waitU(f) < 2.6 && Math.sin((waitU(f) - 1.75) * 22) > .1 ? 1 : 0, im = stack(id + (pat ? 'p' : ''), [[`bike_${f.k}_${lv}`, view], [A[nm] ? nm : `${f.k}_ride_${lv}`, A[nm] ? n : 0], [`load_${f.k}_${lv}`, view, pat * (lv === 1 ? 2 : 1)]]), y = q.y + (s > 20 ? Math.sin(t * 21 + f.id * 2) * .6 : 0), lean = clamp(f.s * .2 + V.tiltOf(f), -.5, .5), x = q.x;
  if (close && f.st !== 'wind') { const a = clamp((s / 67 - 1) * 2.2, 0, 1); g.globalAlpha = lerp(.5, .1, a); figure(im, x, y, k, 0, clip, flip); g.globalAlpha = lerp(.75, .4, a); figure(rim(id + K.L.id, im, '#ffe9f4'), x, y, k, 0, clip, flip); g.globalAlpha = 1; return; }     // 从后面超上来的：离镜头越近，越只剩轮廓
  if (K.wet && s > 8) { g.globalAlpha = .2; g.save(); g.translate(0, 2 * R0(q.y)); g.scale(1, -1); figure(im, x, y, k, 0, 1e9, flip); g.restore(); g.globalAlpha = 1; } if (s > 6) shade(q, f.k === 'ice' ? 1.5 : 1.0);
  if (K.spray && s > 6 && A.fx_spray) spray(x, q.y, s * (f.k === 'ice' ? 1.15 : .85), f.id * 3, f.v, clip); if (f.k === 'ice' && s > 14 && A.fx_cold) { const c = A.fx_cold, z = s / 67, fr = (t * 9 + f.id) % 4 | 0; g.globalAlpha = .8; blit(c.img, fr * c.w, 0, c.w, c.h, x + 14 * z, q.y - 52 * z - c.ay * z, c.w * z * .8, c.h * z, clip); g.globalAlpha = 1; }
  const X = x - (flip ? CW - CX : CX) * k, Y = y - CY * k, u = f.st === 'wind' ? clamp(f.stT / f.D.up, 0, 1) : 0, pulse = .5 + .5 * Math.sin(G.t * lerp(18, 44, u)); if (u) { add(glow(clamp(R0(s * 1.9), 8, 130), '#ff9a1c'), x, y - s * 1.0, .45 + .5 * u * pulse); outline(im, id + K.L.id, X, Y, k, '#3a1030', 3.4, clip, flip); outline(im, id + K.L.id, X, Y, k, u > .55 && pulse > .6 ? '#fff0b0' : AMBER, 2.2, clip, flip); }
  figure(im, x, y, k, u ? 0 : lean, clip, flip);
  if (u) { const e = A[nm + '_em']; g.globalAlpha = .05 + .42 * u * pulse; blit(flat(id + K.L.id, im, AMBER), 0, 0, CW, CH, X, Y, CW * k, CH * k, clip, flip); g.globalAlpha = 1; if (e) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6 + .4 * pulse; blit(e.img, n * e.w, 0, e.w, e.h, x - (flip ? e.w - e.ax : e.ax) * k, y - e.ay * k, e.w * k, e.h * k, clip, flip); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } ring(x, y - s * 1.0, s * lerp(1.7, .95, u), AMBER, u); }
  if (now - (V.white.get(f) ?? -9) < .05) { g.globalAlpha = .82; figure(whiten(id + K.L.id, im), x, y, k, u ? 0 : lean, clip, flip); g.globalAlpha = 1; }                                     // 打中：只有他白一下
  if (waiting(f) && s > 14) { const u = waitU(f), e = { ice: [-36, 71], paper: [14, 85], post: [15, 77] }[f.k]; if (u > .5 && u < 1.25) { const w = Math.max(2, R0(3.4 * k)), a = R0(x + e[0] * k * (m / 67)), b = R0(y - e[1] * k * (m / 67)); g.fillStyle = '#2a1838'; g.fillRect(a - w, b - w, w * 2 + 1, w * 2 + 1); g.fillStyle = '#fff6ee'; g.fillRect(a - w + 1, b - w + 1, w * 2 - 1, w * 2 - 1); g.fillStyle = '#7a4a9a'; g.fillRect(a, b - w + 1, 1, w); g.fillRect(a, b, w - 1, 1); if (u > .65 && u < .9) add(glow(R0(7 * k) + 2, '#ffffff'), a, b, .8); } if (pat) { g.fillStyle = '#fff6ee'; for (const d of [-1, 0, 1]) g.fillRect(R0(x + d * 15 * k), R0(y - (f.k === 'ice' ? 82 : 78) * k - (d ? 0 : 3)), Math.max(1, R0(2 * k)), Math.max(2, R0(4 * k))); } }                                                                       // 手表亮一下；拍货箱的时候箱子跟着一沉
  if (f.st === 'open') stars(x, y - s * (f.k === 'ice' ? 2.0 : 2.05), s, f.id);
  if (G.p.hook && G.p.hook.r === f && f.st !== 'wind' && s > 20) { g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const a = -2.3 + i * .5; line(x + Math.cos(a) * 18 - 14 * (flip ? -1 : 1), y - s * 1.75 + Math.sin(a) * 9, x + Math.cos(a) * 26 - 14 * (flip ? -1 : 1), y - s * 1.75 + Math.sin(a) * 15, '#ffffff', 2); } }
}
// 琥珀色的圈越缩越小，缩到身上就打下来了
function ring(x, y, r, col, u) { const n = Math.max(20, R0(r * 3.6)), w = r > 30 ? 3 : r > 12 ? 2 : 1; for (const [d, c, a] of [[1, '#3a1030', .8], [0, col, 1]]) { g.fillStyle = c; g.globalAlpha = a; for (let i = 0; i < n; i++) { if ((i + (t * 26 | 0)) % 9 > 6) continue; const e = i / n * TAU; g.fillRect(R0(x + Math.cos(e) * r) - (w >> 1) - d, R0(y + Math.sin(e) * r) - (w >> 1) - d, w + 2 * d, w + 2 * d); } } g.globalAlpha = 1; void u; }
function stars(x, y, s, id) { const S = A.fx_star; for (let i = 0; i < 3; i++) { const a = t * 5 + i * TAU / 3, k = clamp(s / 60, .35, 1.1), X = x + Math.cos(a) * s * .5, Y = y + Math.sin(a) * s * .1; if (S) blit(S.img, ((t * 10 + i | 0) % 4) * S.w, 0, S.w, S.h, X - S.ax * k, Y - S.ay * k, S.w * k, S.h * k); else { g.fillStyle = '#fff'; g.fillRect(R0(X - 2), R0(Y - 2), 4, 4); } void id; } }
// 一条像素线
function line(x0, y0, x1, y1, col, w = 1) { x0 = R0(x0); y0 = R0(y0); x1 = R0(x1); y1 = R0(y1); g.fillStyle = col; const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, o = w >> 1; let e = dx - dy, n = 0; while (n++ < 900) { g.fillRect(x0 - o, y0 - o, w, w); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 > -dy) { e -= dy; x0 += sx; } if (e2 < dx) { e += dx; y0 += sy; } } }

// ── 艾莉娅 ── 原大小，不缩放
function heroPose(p) {
  const a = p.atk, h = p.hook, L = p.s < -.62 ? 0 : p.s < -.2 ? 1 : p.s < .2 ? 2 : p.s < .62 ? 3 : 4, wind = (t * 9 | 0) % 3;
  if (G.over && G.overT > .3) {                                                // 冲线以后：第一名撑伞举高，不是第一就叹口气
    const win = G.over.rank === 1, n = win ? 'aria_win' : 'aria_lose', S = A[n], u = G.overT - .3; if (S) return win ? { n, f: Math.min(S.n - 1, u * 6 | 0), b: 2 } : { n, f: (u * 1.6 | 0) % S.n, b: 2, back: 1 };
    if (win && u % 3 < 1.3) return { n: 'aria_hook', f: 0, b: 2 }; if (p.v < 1) return { n: 'aria_ready', f: (t * 1.4 | 0) % 3 === 2 ? 1 : 0, b: 1, back: 1 };
  }
  if (G.phase === 'ready' && !p.v) return { n: 'aria_ready', f: (t * 1.4 | 0) % 3 === 2 ? 1 : 0, b: 1, back: 1 };
  if (p.wob > 0 && A.aria_hurt_l) return { n: p.hurtBy < 0 ? 'aria_hurt_l' : 'aria_hurt_r', f: p.wob > .18 ? 0 : 1, b: 2, back: 1 };
  if (p.yank > 0) return { n: p.side < 0 ? 'aria_yank_l' : 'aria_yank_r', f: p.yank > .16 ? 0 : 1, b: 2 };
  if (h) { const s = h.r ? -h.side : sgn(h.v.x - p.x); return { n: s < 0 ? 'aria_tow_l' : 'aria_tow_r', f: (t * 7 | 0) & 1, b: 2, s }; }
  if (a) { if (a.k === 'j') return { n: p.side < 0 ? 'aria_hit_l' : 'aria_hit_r', f: a.ph === 0 ? 0 : a.ph === 1 ? 1 : a.t < .28 ? 2 : 3, b: 2 }; return { n: 'aria_hook', f: a.ph === 0 ? 0 : a.ph === 1 ? 1 : 2, b: 2 }; }
  if (p.last.down && p.v > 14 && A.aria_brake) return { n: 'aria_brake', f: p.v > 34 ? 1 : 0, b: 2, back: 1 };
  if ((p.boost > 0 || p.fling > 0) && L === 2 && A.aria_dash) return { n: 'aria_dash', f: (t * 14 | 0) % 3, b: 2, back: 0 };
  return { n: 'aria_ride', f: L * 3 + wind, b: L, back: 1 };
}
function hero() {
  const p = G.p, q = cam.at(p.z, p.x); if (!q) return; const x = R0(q.x), y = R0(q.y + (p.v > 8 ? Math.sin(t * 23) * .7 : 0)) - M + V.sy, P = heroPose(p), own = p.veh.owner || 'aria', bc = own === 'bicycle', bf = (t * 14 | 0) % 4, im = stack(P.n + P.f + P.b + (P.back ? 'u' : '') + (own === 'aria' ? '' : own + (bc ? bf : '')), bc ? [['bicycle_back', bf], ['bicycle_back_crank', bf], P.back ? ['aria_bicycle', bf] : [P.n, P.f]] : [own === 'aria' ? ['bike_aria', P.b] : [`bike_${own}_1`, 0], [P.n, P.f], ...(P.back ? [['parasol_back', P.b]] : []), ['load_aria', P.b]]), S = A[P.n], hand = S && S.hand ? S.hand[P.f] : null, hx = hand ? x + hand[0] - S.ax : x, hY = hand ? y + hand[1] - S.ay : y - 80;
  V.hx = x; V.hy = y; const hot = p.boost > 0 || p.fling > 0;
  // 弹射：身后张开一圈伞面形状的气浪
  if (V.dash && G.t - V.dash < .22 && A.fx_dash) { const D1 = A.fx_dash, f = Math.min(3, (G.t - V.dash) * 20 | 0), k = 1 + f * .22; g.drawImage(D1.img, f * D1.w, 0, D1.w, D1.h, R0(x - D1.ax * k), R0(y - 62 - D1.ay * k), R0(D1.w * k), R0(D1.h * k)); }
  if (K.wet) { g.save(); g.globalAlpha = .17; g.translate(0, 2 * y); g.scale(1, -1); g.drawImage(im, x - CX, y - CY); g.restore(); g.globalAlpha = 1; }
  g.fillStyle = '#160a2a'; g.globalAlpha = .45; for (let i = -3; i <= 3; i++) { const e = Math.sqrt(1 - (i / 3.6) ** 2) * 31; g.fillRect(R0(x - e), y + i, R0(e * 2), 1); } g.globalAlpha = 1;
  const c0 = H; if (K.spray && A.fx_spray) { const F = A.fx_spray, f = (t * 16 | 0) % 4, k = clamp(p.v / 46, .3, 1.25) * (hot ? 1.2 : 1); if (p.v > 14) blit(F.img, f * F.w, 0, F.w, F.h, x - F.ax * k, y - F.ay * k + 2, F.w * k, F.h * k, c0); } else if (p.v > 20 && A.fx_dust) { const F = A.fx_dust, f = (t * 13 | 0) % 5; g.globalAlpha = .5; blit(F.img, f * F.w, 0, F.w, F.h, x - F.ax, y - F.ay + 4, F.w, F.h, c0); g.globalAlpha = 1; }
  if (p.hook) parasolTo(p, P, hx, hY, y, 0); else if (p.atk && p.atk.k === 'k' && p.atk.ph > 0) thrown(p, hx, hY);
  steam(x, y, P.b, p); const ouch = now - (V.ouch ?? -9), pale = p.safe > .35 && (t * 12 & 1); if (ouch < .3 || pale) { g.globalAlpha = ouch < .3 ? 1 : .6; outline(im, P.n + P.f + P.b + (P.back ? 'u' : '') + K.L.id, x - CX, y - CY, 1, '#ff4f8b', ouch < .3 ? 2 : 1, 1e9, 0); g.globalAlpha = 1; } g.drawImage(im, x - CX, y - CY);           // 挨打：边上一圈玫红，人不刷白
  // 轮子转、尾灯亮
  if (p.v > 2) { g.fillStyle = '#1b0f30'; g.globalAlpha = .5; const o = [-17, -8, 0, 7, 17][P.b]; for (let i = 0; i < 4; i++) g.fillRect(x - 9 + (o >> 2), y - 3 - ((i * 6 + (p.z * 31 | 0)) % 24), 19, 1); g.globalAlpha = 1; }
  const T = [[-16, -34], [-8, -37], [0, -38], [6, -36], [14, -34]][P.b], br = p.last.down && p.st === 'ride'; add(glow(br ? 26 : 11, '#ff3048'), x + T[0], y + T[1], br ? .95 : .45); if (br) { g.fillStyle = '#ffd0d0'; g.fillRect(x + T[0] - 4, y + T[1] - 1, 9, 3); }
  if (p.hook) parasolTo(p, P, hx, hY, y, 1);
  if (p.yank > 0 && A.parasol_hold) { const u = 1 - p.yank / .3; held(hx, hY, p.side, R0(lerp(0, 2, u)), .9); arc(x + p.side * 20, y - 80, p.side, 84, 1.3, -.35, u); } if (p.atk && p.atk.k === 'j' && p.atk.t > .07) arc(x + p.side * 16, y - 82, p.side, 92, 1.75, -.3, clamp((p.atk.t - .07) / .2, 0, 1));
}
// 茶壶冒热气，洒得越多冒得越少
function steam(x, y, b, p) { const S = A.fx_steam, o = [[-40, -72], [-30, -78], [-24, -80], [-14, -78], [0, -72]][b]; if (!S || G.tea <= 0) return; g.globalAlpha = .35 + .055 * G.tea; blit(S.img, ((t * 6 | 0) % 3) * S.w, 0, S.w, S.h, x + o[0] - S.ax - clamp(p.v * .12, 0, 6), y + o[1] - S.ay, S.w, S.h, 1e9); g.globalAlpha = 1; }
// 手里的伞。sl = 斜度第几档
function held(x, y, s, sl, k = 1) { const S = A.parasol_hold; if (!S) return; const im = light('parasol_hold', sl, K.L); blit(im, 0, 0, S.w, S.h, x - (s < 0 ? S.w - S.ax : S.ax) * k, y - S.ay * k, S.w * k, S.h * k, 1e9, s < 0); }
// 挥出去的一道弧光
function arc(x, y, s, r, a0, a1, u) { const e = lerp(a0, a1, sm(clamp(u / .45, 0, 1))), fade = clamp((1 - u) / .5, 0, 1), st = 1.1 / r; if (fade <= 0) return; for (let a = e; a < a0; a += st) { const v = (a - e) / (a0 - e || 1), th = (1 - v) * 17 * fade, c = Math.cos(a), n = Math.sin(a); for (let d = 0; d < th; d++) { const R = r - d; g.fillStyle = d < 2 ? '#ffffff' : d < 6 ? '#fbe3f4' : d < 11 ? '#dca9e8' : '#a86fce'; if (d > 5 && BAYER[(d & 3) << 2 | ((a * 60 | 0) & 3)] > fade * (1 - v * .6)) continue; g.fillRect(R0(x + s * c * R), R0(y - n * R * .82), 1, 1); } } }
function ribbon(x0, y0, x1, y1, c) { const n = 22, L = Math.hypot(x1 - x0, y1 - y0), a = (1 - Math.min(1, c * 1.7)) * L * .08; let px = x0, py = y0; for (const [w, col] of [[3, '#2a1838'], [1, c >= 1 ? '#ffffff' : '#a05cc0']]) { px = x0; py = y0; for (let i = 1; i <= n; i++) { const u = i / n, e = Math.sin(u * 9 - t * 26) * a * Math.sin(u * 3.14), X = lerp(x0, x1, u) + e * .5, Y = lerp(y0, y1, u) + e; line(px, py, X, Y, col, w); px = X; py = Y; } } }
// 钩着：近了手里直接握着伞，远了中间是一段缎带。pass 0 画在她身后，1 画在她身前
function parasolTo(p, P, hx, hY, y, pass) {
  const h = p.hook, v = h.v, s = P.s, bike = v.kind === 'bike', q = cam.at(v.z - (bike ? .3 : v.K.hl), v.x + (bike ? -s * (v.owner === 'ice' ? .42 : .2) : clamp(p.x - v.x, -v.K.hw * .85, v.K.hw * .85))); if (!q) return; unlens(q); const tx = q.x, ty = q.y - (bike ? .74 : .6) * q.s - M + V.sy, dx = tx - hx, dy = ty - hY, L = Math.hypot(dx, dy); if (pass !== (dy > -10 || L < 90 ? 1 : 0)) return;
  if (L < 96) { const an = Math.atan2(-dy, Math.abs(dx)) * 57.3, sl = an < 10 ? 0 : an < 30 ? 1 : an < 50 ? 2 : 3, S = A.parasol_hold; if (S) { const k = clamp(L / 70, .72, 1.12), H1 = S.hook[sl], ex = (H1[0] - S.ax) * k * s, ey = (H1[1] - S.ay) * k; held(hx, hY, s, sl, k); spark(hx + ex, hY + ey, h.c); } else line(hx, hY, tx, ty, '#fff3e6', 4); }
  else { const F = A.parasol_fly, k = clamp(q.s / 67 * 1.25, .5, 1), ex = tx - s * 6 * k, ey = ty + 40 * k; ribbon(hx, hY, ex, ey, h.c); if (F) blit(light('parasol_fly', (t * 10 | 0) & 1, K.L), 0, 0, F.w, F.h, ex - F.ax * k, ey - F.ay * k, F.w * k, F.h * k); spark(tx, ty, h.c); }
}
function spark(x, y, c) { const full = c >= 1, r = full ? 10 : 3 + c * 5; add(glow(full ? 20 : 8 + R0(c * 6), '#ffe0a0'), x, y, .5 + .5 * c); for (let i = 0; i < (full ? 8 : 4); i++) { const a = i / (full ? 8 : 4) * TAU + (t * 18 | 0) * .7; line(x + Math.cos(a) * r * .4, y + Math.sin(a) * r * .4, x + Math.cos(a) * r, y + Math.sin(a) * r, i & 1 ? '#ffffff' : '#ffd9a8'); } }
// 固定机位里她整个人是缩放着画的，别处的一点要先反过来算
function unlens(q) { const a = V.lz; if (a) { q.x = a.x + (q.x - a.x) / a.k; q.y = a.y + (q.y - a.y) / a.k; q.s /= a.k; } }
function thrown(p, hx, hY) { const a = p.atk, u = a.ph === 1 ? sm(clamp((a.t - TUNE.kUp) / TUNE.kAct, 0, 1)) : 1 - sm(clamp((a.t - TUNE.kUp - TUNE.kAct) / TUNE.kEnd, 0, 1)), q = cam.at(p.z + 1 + u * 8, p.x + .3, 1.0 + Math.sin(u * 3) * .3), F = A.parasol_fly; if (!q || !F) return; unlens(q); const k = clamp(q.s / 67 * 1.3, .45, 1), y = q.y - M + V.sy; ribbon(hx, hY, q.x, y, 0); blit(light('parasol_fly', (t * 12 | 0) & 1, K.L), 0, 0, F.w, F.h, q.x - F.ax * k, y - F.ay * k, F.w * k, F.h * k); }

globalThis.PAINT = { LOOK, api: { hs, R0, sgn, line, blit, add, spark, arc, ring, stars, held, glow, thing, figure, stack, sky, tile, CREAM, AMBER, sideGround, show: (b) => show(ui.k || 1, b), view: () => ctx(vc), LOOK, BACK, SIDE, put, each, wall, lampLight, bearing, car, ring, shade, spray, outline, flat, whiten, stack, get bins() { return bins; }, get C() { return C; }, get g() { return g; }, set g(v) { g = v; }, get cam() { return cam; }, get K() { return K; }, get V() { return V; }, get G() { return G; }, get t() { return t; }, get now() { return now; }, get W() { return W; }, get H() { return H; }, get hy() { return hy; }, get ui() { return ui; }, hero, foe, light, M, CX, CY, CW, CH } };

// ── 主画面 ──
function feel() { follow(V, G); V.sx = V.sy = 0; if (G.lens) { const a = Math.max(0, 1 - Math.abs(G.p.z - G.lens.z) / 22) * 3; V.sx = R0(Math.sin(G.t * 83) * a); V.sy = R0(Math.cos(G.t * 71) * a); return; } if (G.shake > 0) { const a = G.shake * G.shake * 5; V.sx = R0(Math.sin(G.t * 83) * a); V.sy = R0(Math.cos(G.t * 71) * a); } }                                                                 // 镜头怎么跟写在 game.js 的 follow 里；这里只管抖
// 从后面看的那一整套
function rear(k0) {
  g = ctx(wc); cam = camera(G, W, H, { zoom: PXM * (V.far || 1) / (H * TUNE.hero), back: V.back * G.cam.back, up: V.up * G.cam.up, dy: M, dx: V.dx }); hy = R0(clamp(cam.hy, 30 + M, H * .7)); sunX = bearing(0);
  const p = G.p, lens = G.lens, me = lens ? cam.at(lens.z, lens.x) : cam.at(p.z, p.x), md = lens ? .2 : me ? me.d : 5; bins = Array.from({ length: cam.pts.length + 1 }, () => []); V.em = V.em2.slice(); V.em2 = []; BACK[G.R.id](); rows(); SIDE[G.R.id](); const near = []; STAGE.litter(bins, near, md); const EX = globalThis.EXTRA; if (EX) EX.road(bins);
  for (const q of G.cars) { const P = cam.frame(q.z, q.x); if (P && P.d - q.K.hl > .9) (P.d - q.K.hl < md - .4 ? near : bins[P.i]).push([P.d - q.K.hl, () => car(q, P), Math.abs(q.x - p.x) < 2 ? .16 : .36]); }
  const it = ui.intro; if (it == null) for (const f of G.foes) { if (f.seat) continue; if (f.st === 'down') { STAGE.fallen(f, bins, near, md); continue; } const q = cam.at(f.st === 'wind' ? Math.max(f.z, p.z - .5) : f.z, f.x); if (q && q.d > .9) (q.d < md - .5 && f.st !== 'wind' ? near : bins[q.i]).push([q.d, (cl) => foe(f, q, cl)]); }                                                             // 在身后抬手的，按就在身边的大小画，免得一大片挡住
  { const q = cam.at(G.R.len, 0), s = A.goal; if (q && s) bins[q.i].push([q.d, () => { const ge = G.geo(G.R.len), k = q.s * (2 * ge.out + 1.6) / 630; blit(light('goal', 0, K.L), 0, 0, s.w, s.h, q.x - s.ax * k, q.y - s.ay * k, s.w * k, s.h * k, V.clip[q.i]); }]); }
  if (it != null) STAGE.rivals(it, (f, z, v) => { const q = cam.at(z, f.x), v0 = f.veh.v, z0 = f.veh.z; if (q && q.d > .9) (q.d < md - .5 ? near : bins[q.i]).push([q.d, () => { f.veh.v = v; f.veh.z = z; foe(f, q); f.veh.v = v0; f.veh.z = z0; }]); });
  V.lz = null; const bike = p.st === 'ride' && !(G.W && G.W.drive); if (lens && !bike) { const q = cam.at(p.z, p.x); if (q && q.d > 1.1) bins[q.i].push([q.d, () => { g.save(); g.translate(0, M); if (!(EX && EX.hero(q))) STAGE.spill(p); g.restore(); }]); }
  if (lens && bike) { const q = cam.at(p.z, p.x); if (q && q.d > 1.1) bins[q.i].push([q.d, () => { const k = q.s / 67; V.lz = { x: q.x, y: q.y, k }; g.save(); g.translate(R0(q.x), R0(q.y)); g.scale(k, k); g.translate(-R0(q.x), -(R0(q.y) - M)); hero(); if (EX) EX.after(); g.restore(); V.lz = null; }]); }
  ground(); let hole = null; if (G.R.id === 'hill') { const i = G.R.zones.findIndex((q) => q.tunnel), z0 = G.R.zones[i - 1].to * G.R.len, z1 = G.R.zones[i].to * G.R.len; if (cam.cz > z0 && cam.cz < z1) { const e = cam.at(z1, 0), w = G.geo(z1 - 40).out + .55; if (e) hole = { z: z1, x: e.x - w * e.s, y: e.y - 6.4 * e.s, w: 2 * w * e.s, h: 6.4 * e.s + 2 }; else hole = { z: z1, x: 0, y: 0, w: 0, h: 0 }; } }
  for (let i = cam.pts.length - 1; i > 0; i--) { const L = bins[i]; if (!L.length) continue; if (L.length > 1) L.sort((a, b) => b[0] - a[0]); const cut = hole && cam.pts[i].z > hole.z; if (cut) { g.save(); g.beginPath(); const hs1 = hole.w / 2, hc1 = hole.x + hs1, hb = hole.y + hole.h, hy1 = hole.y + 3.8 / 6.4 * (hole.h - 2); if (hole.w > 0) { g.moveTo(hole.x, hb); g.lineTo(hole.x, hy1); g.ellipse(hc1, hy1, hs1, hy1 - hole.y, 0, Math.PI, 2 * Math.PI); g.lineTo(hole.x + hole.w, hb); } g.clip(); } for (const q of L) q[1](); if (cut) g.restore(); }       // 在隧道里，外面的东西只从洞口看得见
  // 来车的灯再补一遍，盖在对手和大车上面：任何时候都看得见来车
  for (const q of G.cars) if (q.dir < 0 && q.z - p.z > 9 && visible(G, q, W, H, cam)) { const z = cam.at(q.z - q.K.hl, q.x); if (z) carLamps(q, z, z.s, q.ang || 0, q.ang ? Math.sin(Math.atan2(z.x - cam.X0, cam.f)) > 0 : 0, 1); }
  STAGE.weather(0);
  // 世界贴到小画布上：过弯时一列一列错开，画面就斜了，像素还是整的
  g = ctx(vc); const ta = Math.tan(V.tilt), cx = W / 2; if (V.sx) g.drawImage(wc, 0, V.sy - M);                                    // 镜头一抖，边上空出来的几列先垫一层
  if (Math.abs(ta) < .004) g.drawImage(wc, V.sx, V.sy - M); else { const st = Math.max(2, Math.floor(1 / Math.abs(ta))); for (let x = 0; x < W; x += st) { const o = clamp(R0((x + st / 2 - cx) * ta), -M + 1, M - 1); g.drawImage(wc, x, 0, st, HH, x + V.sx, V.sy - M - o, st, HH); } }
  if (lens) { /* 固定机位：她已经按远近画在路上了 */ } else if (it != null) STAGE.intro(it, me); else if (EX && EX.hero(me)) { /* 她不在自己车上，已经画了 */ } else if (['ride', 'leap', 'tug', 'thrown'].includes(p.st)) { hero(); if (EX) EX.after(); } else STAGE.spill(p);
  if (near.length) { V.clip0 = V.clip; V.clip = V.none || (V.none = new Float32Array(400).fill(1e9)); g.save(); g.translate(0, -M); for (const q of near.sort((a, b) => b[0] - a[0])) if (q[2] && it == null) { const n = ui.nc && ui.nc.width === W && ui.nc.height === HH ? ui.nc : (ui.nc = mk(W, HH)), o = g; g = ctx(n); g.clearRect(0, 0, W, HH); q[1](); g = o; g.globalAlpha = q[2]; g.drawImage(n, 0, 0); g.globalAlpha = 1; } else q[1](1); g.restore(); V.clip = V.clip0; }                          // 比她还靠近镜头的：人只露一圈轮廓，车画得很淡，都不挡住她
  bright(); STAGE.lines(); { const e = G.W && G.W.drive ? cam.at(G.W.own.z, p.x) || me : me; V.box = frameBox(V, W, H, e ? e.x : W / 2, e ? e.y - M : H * .85); const o = lens && lens.look, a = o && cam.at(o.z, o.x, o.y); if (a) { const z = Math.max(1, H / lens.tall), w = W / z, h = H / z; V.box = { z, w, h, x: clamp(a.x - lens.fx * w, 0, W - w), y: clamp(a.y - M - lens.fy * h, 0, H - h) }; } }              // look = 拍谁，fx、fy = 放在画面的哪里，tall = 纵向看得到几格
  show(k0, V.box);
}
// 侧面看：海和路面一行一行算。横着就是往前，所以花纹整片往左跑。o = { hy 地平线, far / near 桥面两边在哪一行, z 画面中间是路上哪里, mx 月亮在哪, X(y) 这一行是横向几米, S(X) 那里 1 米几格 }
function sideGround(o) {
  B.fill(0); const { R } = K, hy0 = hy, sx0 = sunX; hy = o.hy; sunX = o.mx; for (let y = Math.max(0, o.hy | 0); y < Math.min(HH, o.far + 2); y++) sea(y, 0, W); hy = hy0; sunX = sx0;
  if (o.near > o.far) for (let y = Math.max(0, o.far | 0); y < H; y++) {                                  // 近处那条线以下也是人行道，一直铺到画面底
    const X = o.X(Math.min(y, o.near)), s = o.S(X), i0 = y * W, u = (y - o.far) / (o.near - o.far), walk = Math.abs(X) > 7.45, edge = Math.abs(Math.abs(X) - 7.2) < .09, mid = Math.abs(Math.abs(X) - .16) < .06, dash = Math.abs(Math.abs(X) - 3.6) < .1, k1 = (y * 37 + 11) & 255, k2 = (y * 59 + 90) & 255, base = lerp(3.4, 1.9, u);
    for (let x = 0; x < W; x++) { const z = o.z + (x - W / 2) / s, a = T2[k1 << 8 | ((z * 2.1) & 255)] / 256, b = T2[k2 << 8 | ((z * 5.3) & 255)] / 256, m = Math.abs(x - o.mx + (y - o.far) * .2) / (46 + u * 70); let v = base + (a - .5) * 2.1 + b * .5 + (m < 1 ? (3.6 - 1.7 * u) * (1 - m) * (.35 + b) : 0);
      if (edge || mid) { B[i0 + x] = a > .92 ? K.l2 : K.ln; continue; } if (dash) { const f = z / 12 - Math.floor(z / 12); if (f < .4) { B[i0 + x] = a > .92 ? K.l2 : K.ln; continue; } } if (walk) { v = 1.4 + a * 2.2; B[i0 + x] = SOIL.deck[v > 4 ? 4 : v | 0]; continue; } B[i0 + x] = R[v < 0 ? 0 : v > 9 ? 9 : v | 0]; }
  }
  gc.getContext('2d').putImageData(D, 0, 0); g.drawImage(gc, 0, 0);
}
// c = 要画到的画布，u.k = 一格像素占它几个点（不写 = 1），u.now = 真实过了几秒（不写就用 G.t）
function draw(c, G0, u = {}) {
  const k0 = u.k || 1; G = G0; ui = u; C = c; W = Math.ceil(c.width / k0); H = Math.ceil(c.height / k0); HH = H + 2 * M; t = G.t; now = u.now ?? t; K = LOOK[G.R.id]; V = ui.v || (ui.v = { em: [], em2: [], white: new Map(), on: (f) => { if (f.k === 'fling' || f.k === 'boost') V.dash = G.t; if (f.foe && f.k === 'down' || f.k === 'hit' || f.k === 'clang') V.white.set(f.foe || near1(f), now); if (f.k === 'hurt' || f.k === 'crash') V.ouch = now; STAGE.event(f); }, tiltOf: (f) => f.kicked > 0 ? sgn(f.px) * .3 : f.st === 'open' ? Math.sin(G.t * 13) * .12 : 0 });
  // 小画布和零碎的状态都跟着 u 走，所以几个窗口、几局可以轮流画，互不影响
  let q = u.buf; if (!q || q.W !== W || q.H !== H) { q = u.buf = { W, H, wc: mk(W, HH), vc: mk(W, H), hc: mk(W, H), gc: mk(W, HH), acc: new Float32Array(W + 2), zR: new Float64Array(HH), sR: new Float32Array(HH), xR: new Float32Array(HH), ic: null }; q.D = q.gc.getContext('2d').createImageData(W, HH); q.B = new Uint32Array(q.D.data.buffer); }
  ({ wc, vc, hc, gc, acc, zR, sR, xR, D, B, ic } = q); STAGE.bind(V); if (globalThis.SIDEVIEW) SIDEVIEW.bind(V);
  const EN = globalThis.ENDING; if (EN && ui.intro == null && EN.on(G)) { feel(); EN.draw(); g = ctx(hc); g.clearRect(0, 0, W, H); if (!ui.bare) EN.text(); const z = ctx(C), u = clamp((G.overT - EN.T0) / .45, 0, 1); if (u < 1) { z.globalAlpha = 1 - u; z.fillStyle = '#0a1230'; z.fillRect(0, 0, C.width, C.height); z.globalAlpha = 1; } top(k0); return cam; }          // 最后一条路的结尾
  const S = globalThis.SIDEVIEW, sd = !!(S && ui.intro == null && S.on(G, V)); if (V.game !== G.track) { V.game = G.track; V.mode = undefined; V.whip = V.out = V.ouch = -9; V.inTun = false; V.sideF = null; }                                         // 换了一局：上一局的镜头状态都不要
  if (V.mode !== undefined && sd !== V.mode) { V.mode ? S.draw() : rear(k0); const o = V.snap && V.snap.width === C.width && V.snap.height === C.height ? V.snap : (V.snap = mk(C.width, C.height)); ctx(o).drawImage(C, 0, 0); V.whip = now; V.whipTo = sd; } V.mode = sd; feel(); if (sd) S.draw(); else rear(k0);                          // 侧面和后面两种画法，换的时候甩一下镜头
  if (now - (V.whip ?? -9) < .26) whip((now - V.whip) / .26);
  g = ctx(hc); g.clearRect(0, 0, W, H); STAGE.over(); top(k0); return cam;
}
// 甩镜头：旧画面横着滑出去，新画面跟着滑进来，中间一片横着的速度线
function whip(u) {
  const z = ctx(C), w = C.width, h = C.height, d = V.whipTo ? -1 : 1, e = u * u * (3 - 2 * u), n = ui.wc2 && ui.wc2.width === w && ui.wc2.height === h ? ui.wc2 : (ui.wc2 = mk(w, h)), q = ctx(n), k = w * 1.35, st = Math.max(2, h / 90 | 0); q.drawImage(C, 0, 0); z.fillStyle = K.dark; z.fillRect(0, 0, w, h);
  for (let y = 0, i = 0; y < h; y += st, i++) { const o = (hs(i * 7 + (now * 60 | 0)) - .5) * w * .1 * Math.sin(u * Math.PI), a = d * e * k + o, m = K.ramp[4 + (hs(i * 3) * 5 | 0)]; z.fillStyle = m; z.globalAlpha = .8; z.fillRect(0, y, w, Math.max(1, st - 1)); z.globalAlpha = 1; z.drawImage(V.snap, 0, y, w, st, a, y, w, st); z.drawImage(n, 0, y, w, st, a - d * k, y, w, st); }
}
// 数字和图标那一层盖上去。窗口太小、放大的倍数不是整数时，也先放大一倍再缩
function top(k0) { const z = ctx(C); if (Math.abs(k0 - Math.round(k0)) < .01) { z.drawImage(hc, 0, 0, W, H, 0, 0, W * k0, H * k0); return; } const n = Math.ceil(k0), o = ui.buf.hc2 || (ui.buf.hc2 = mk(W * n, H * n)), i = ctx(o); i.clearRect(0, 0, W * n, H * n); i.drawImage(hc, 0, 0, W * n, H * n); z.imageSmoothingEnabled = true; z.drawImage(o, 0, 0, W * k0, H * k0); z.imageSmoothingEnabled = false; }
// 取 vc 的一块放大到整屏。放大的倍数不是整数时，先按整数放大再缩一点点，每格像素看着就一样大
function show(k0, b) {
  const z = ctx(C), kz = k0 * b.z, n = Math.ceil(kz - .02); if (n > 4 || Math.abs(kz - Math.round(kz)) < .015) { z.drawImage(vc, b.x, b.y, b.w, b.h, 0, 0, W * k0, H * k0); return; }
  const many = ui.buf.ic || (ui.buf.ic = {}); ic = many[n] || (many[n] = mk((W + 2) * n, (H + 2) * n));                                       // 每种倍数各用一块，大小固定，缩小时取的颜色才每次一样
  const x = Math.floor(b.x), y = Math.floor(b.y), w = Math.min(W - x, Math.ceil(b.w) + 2), h = Math.min(H - y, Math.ceil(b.h) + 2), i = ctx(ic); i.clearRect(0, 0, w * n + n, h * n + n); i.drawImage(vc, x, y, w, h, 0, 0, w * n, h * n);
  z.imageSmoothingEnabled = true; z.drawImage(ic, (b.x - x) * n, (b.y - y) * n, b.w * n, b.h * n, 0, 0, W * k0, H * k0); z.imageSmoothingEnabled = false;
}
// 隧道：越靠近出口，洞口越亮；冲出去那一下整个画面亮一下，再慢慢看清月亮
function bright() {
  if (G.R.id !== 'hill') return; const i = G.R.zones.findIndex((q) => q.tunnel), z1 = G.R.zones[i].to * G.R.len, z0 = G.R.zones[i - 1].to * G.R.len, d = z1 - cam.cz; if (d < 0 && d > -40 && V.inTun) V.out = now; V.inTun = cam.cz > z0 && d > 0;
  if (V.inTun && d < 130) { const e = cam.at(z1, 0), u = 1 - d / 130; if (e) { add(glow(R0(clamp(e.s * 5.5, 10, 190)), '#c9d4ff'), e.x, e.y - 3.4 * e.s - M, .15 + .45 * u * u); } }
  const o = now - (V.out ?? -9); if (o < .7) { g.globalAlpha = .84 * (1 - o / .7) ** 1.7; g.fillStyle = '#f6f0ff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
const near1 = (e) => G.foes.reduce((a, f) => !a || Math.hypot(f.z - e.z, f.x - e.x) < Math.hypot(a.z - e.z, a.x - e.x) ? f : a, null);
PAINT.draw = draw;
})();
