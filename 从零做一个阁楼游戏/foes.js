// 阁楼里 · 怪和首领。每一招都是 亮琥珀色（tell）→ 出手（act）→ 头顶转星（open）。
// f.mk = 琥珀色的范围，画面照着它画，机器人也只看它；会打到哪里就亮哪里。
// 共同的规矩：冲过头撞上硬东西（箱子、石头、镜子、墙）就会晕很久。
(function (R) {
  const { TUNE } = R.data, F = TUNE.foe, PI2 = Math.PI * 2, hyp = Math.hypot, W = TUNE.cols * TUNE.tile, H = TUNE.rows * TUNE.tile;
  const line = (x, y, x2, y2, w) => ({ k: 'line', x, y, x2, y2, w }), circ = (x, y, r) => ({ k: 'circ', x, y, r });
  const toHer = (G, f) => { const dx = G.p.x - f.x, dy = G.p.y - f.y, d = hyp(dx, dy) || 1; return [dx / d, dy / d, d]; };
  const ring = (G, f, n, v, a0 = 0, gap = null) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * PI2; if (gap !== null && Math.abs(Math.atan2(Math.sin(a - gap), Math.cos(a - gap))) < 0.5) continue; G.foeShot(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v); } };

  // 直线冲。late = 起手到几成时锁定方向；wall = 一直冲到撞上东西；dive = 飞着扎下来，先越过脚下的东西
  const dash = (v, t, late, o = {}) => ({
    aim(G, f, u) {
      if (u < late) { const [x, y] = toHer(G, f); f.dx = x; f.dy = y; } const max = o.wall ? 1200 : v * t, [L, hit] = G.reach(f.x, f.y, f.dx, f.dy, f.r, max, o.dive);
      f.len = L; f.hitT = hit; f.gone = 0; f.mk = [line(f.x, f.y, f.x + f.dx * L, f.y + f.dy * L, f.r)];
    },
    act(G, f, dt) {
      const s = Math.min(v * dt, f.len - f.gone), nx = f.x + f.dx * s, ny = f.y + f.dy * s; if (!o.dive && f.gone > 0 && G.blocked(nx, ny, f.r * 0.7)) { f.len = f.gone; f.hitT = G.front(f, 14) || 9; } else { f.x = nx; f.y = ny; } f.gone += v * dt;
      f.mk = [line(f.x, f.y, f.x + f.dx * Math.max(0, f.len - f.gone), f.y + f.dy * Math.max(0, f.len - f.gone), f.r)]; if (G.near(f, f.r + 2)) G.hitHer(f);
      if (f.gone >= f.len) { f.mk = []; if (f.hitT) { G.fx('puff', f.x + f.dx * f.r, f.y + f.dy * f.r, f.r * 1.5, 0.3); G.shake(f.boss ? 5 : 2); G.snd('crash', f.x); if (!f.boss) { f.openT = TUNE.crashT; f.crash = f.hitT; G.bump(f, 1); } } if (o.end) o.end(G, f); return true; }
    },
  });
  // 跳：落点先亮一个圈
  const hop = (t, R0, o = {}) => ({
    aim(G, f, u) { if (u < 0.6) { const c = G.lure(f), m = o.reach || 9999, [x, y, d] = c ? [(c.x - f.x) / (hyp(c.x - f.x, c.y - f.y) || 1), (c.y - f.y) / (hyp(c.x - f.x, c.y - f.y) || 1), hyp(c.x - f.x, c.y - f.y)] : toHer(G, f), s = Math.min(m, d); f.bait = !!c;[f.tx, f.ty] = G.freeSpot(Math.max(f.r, Math.min(W - f.r, f.x + x * s)), Math.max(f.r, Math.min(H - f.r, f.y + y * s)), f.r); } f.sx = f.x; f.sy = f.y; f.mk = [circ(f.tx, f.ty, R0)]; },
    act(G, f) { const u = Math.min(1, f.t / t); f.x = f.sx + (f.tx - f.sx) * u; f.y = f.sy + (f.ty - f.sy) * u; f.z = Math.sin(u * Math.PI) * (o.high || 46); if (u >= 1) { f.z = 0; f.mk = []; if (hyp(G.p.x - f.x, G.p.y - f.y) < R0 + TUNE.herR) G.hitHer(f); G.fx('slam', f.x, f.y, R0, 0.25); G.snd('land', f.x, { kind: f.kind }); G.shake(o.shake || 2); if (o.end) o.end(G, f); if (f.bait) { f.bait = false; f.sniff = TUNE.sniffT; } return true; } },
  });
  // 一道光：碰到镜子会拐弯，亮出来的折线就是它要走的路
  const beam = (dirs, T, late) => ({
    aim(G, f, u) { if (u < late) { const a = G.aimAt(f); f.ba = a === null ? Math.atan2(G.p.y - f.y, G.p.x - f.x) : a; } f.mk = []; for (const a of dirs(f)) { const L = G.trace(f.x, f.y, Math.cos(a), Math.sin(a), 1300); for (let i = 1; i < L.length; i++) f.mk.push(line(L[i - 1][0], L[i - 1][1], L[i][0], L[i][1], 10)); } },
    act(G, f) { f.beam = 1; for (const m of f.mk) if (G.segDist(G.p.x, G.p.y, m.x, m.y, m.x2, m.y2) < m.w + TUNE.herR) { G.hitHer(f); break; } if (f.t >= T) { f.beam = 0; return true; } },
  });
  // 一招连做几次：每次之间再亮一次琥珀色
  const again = (mv, n, wait, late, stop) => ({
    aim: mv.aim, act(G, f, dt) {
      if (f.wait > 0) { if (f.st2 !== 'tell') G.snd('tell', f.x, { kind: f.kind, t: f.wait }); f.wait -= dt; f.st2 = 'tell'; f.beam = 0; if (f.wait <= 0) G.snd('act', f.x, { kind: f.kind, move: f.move }); mv.aim(G, f, f.wait > late ? 0 : 1); f.t = 0; return; } f.st2 = '';
      if (mv.act(G, f, dt)) { f.k = (f.k || 0) + 1; if (f.k >= n(f) || (stop && stop(G, f))) { f.k = 0; return true; } f.wait = wait; }
    },
  });
  function slam(r) { return { aim(G, f) { f.mk = [circ(f.x, f.y, r)]; }, act(G, f) { if (hyp(G.p.x - f.x, G.p.y - f.y) < r + TUNE.herR) G.hitHer(f); G.fx('slam', f.x, f.y, r, 0.25); G.shake(2); return true; } }; }

  // 走路。地上有香味的茶点时，会先凑过去闻
  const sniff = (G, f) => { const c = G.lure(f); if (!c) return null; const x = c.x - f.x, y = c.y - f.y, d = hyp(x, y) || 1; if (d < 26) { f.sniff = TUNE.sniffT; return [0, 0]; } return f.fly || G.ray(f.x, f.y, x / d, y / d, f.r) >= d - 20 ? [x / d, y / d] : null; };
  const chase = (G, f, dt) => { const [x, y] = sniff(G, f) || G.way(f); G.shift(f, x * f.sp * dt, y * f.sp * dt); f.wx = x; };
  const hover = (far) => (G, f, dt) => { const q = sniff(G, f); if (q) { G.shift(f, q[0] * f.sp * 1.2 * dt, q[1] * f.sp * 1.2 * dt, true); return; } const [x, y, d] = toHer(G, f), s = d > far ? 1 : -0.8, k = f.side; G.shift(f, (x * s * 0.6 - y * k * 0.8) * f.sp * dt, (y * s * 0.6 + x * k * 0.8) * f.sp * dt, true); if (f.x < 30 || f.y < 30 || f.x > W - 30 || f.y > H - 30) if (G.r() < dt * 3) f.side *= -1; };
  const still = () => { };
  const face = (G, f) => { const [x, y] = toHer(G, f); if (Math.abs(x) > Math.abs(y)) { f.fx = Math.sign(x); f.fy = 0; } else { f.fx = 0; f.fy = Math.sign(y); } };
  const helpers = (kind, off) => ({ aim() { }, act(G, f) { if (G.foes.length < 4) for (const s of [-1, 1]) { const [x, y] = G.freeSpot(f.x + s * off, f.y, 17); G.mark(typeof kind === 'function' ? kind(f) : kind, x, y); } return true; } });

  const K = {
    // 毛团：靠近了扑一下
    dust: { walk: chase, want: (G, f) => toHer(G, f)[2] < 150 && G.see(f) && '扑', moves: { 扑: dash(440, 0.42, 0.75) } },
    // 纸飞机：绕着飞，俯冲，扎进箱子就拔不出来
    plane: { fly: 1, walk: hover(190), want: () => '俯冲', moves: { 俯冲: dash(500, 0.62, 0.7, { dive: 1 }) } },
    // 墨水瓶：不会走，喷三滴。墨滴碰到镜子会拐弯，它也会朝镜子喷
    ink: { walk: still, want: (G, f) => { const a = G.aimAt(f); if (a === null) return null; f.ba = a; return '喷'; }, moves: { 喷: { aim(G, f, u) { if (u < 0.8) { const a = G.aimAt(f); if (a !== null) f.ba = a; } }, act(G, f) { for (const s of [-0.28, 0, 0.28]) G.foeShot(f.x, f.y, Math.cos(f.ba + s) * 215, Math.sin(f.ba + s) * 215); return true; } } } },
    // 发条兔：跳到你脚边，落地溅四颗；石头挡不住它
    bunny: { walk: still, want: () => '跳', moves: { 跳: hop(0.42, 38, { reach: 210, end(G, f) { f.n = (f.n || 0) + 1; ring(G, f, 4, 200, f.n % 2 ? 0 : Math.PI / 4); } }) } },
    // 铁皮兵：正面打不动；和你对齐就一路冲到底
    tin: {
      walk(G, f, dt) { chase(G, f, dt); face(G, f); }, want: (G, f) => { const dx = G.p.x - f.x, dy = G.p.y - f.y; return Math.min(Math.abs(dx), Math.abs(dy)) < 22 && G.see(f) && '冲'; },
      moves: { 冲: (() => { const d = dash(540, 9, 0, { wall: 1 }); return { aim(G, f) { if (!f.lock) { f.lock = 1; face(G, f); } f.dx = f.fx; f.dy = f.fy; d.aim(G, f, 1); }, act: d.act }; })() },
    },
    // 站岗的铁皮兵：不走，盾一直对着她；靠近了就往前顶一下
    post: { walk(G, f, dt) { if ((f.turn = (f.turn || 0) - dt) <= 0) { f.turn = 0.16; face(G, f); } }, want: (G, f) => toHer(G, f)[2] < 88 && '顶', moves: { 顶: { aim(G, f) { f.mk = [circ(f.x + f.fx * 30, f.y + f.fy * 30, 58)]; }, act(G, f) { const x = f.x + f.fx * 30, y = f.y + f.fy * 30; if (hyp(G.p.x - x, G.p.y - y) < 58 + TUNE.herR) G.hitHer(f); G.fx('slam', x, y, 58, 0.25); G.shake(2); return true; } } } },
    // 套娃：砸一圈；倒下变两只小的
    doll: { walk: chase, want: (G, f) => toHer(G, f)[2] < 84 && '砸', moves: { 砸: slam(86) }, die(G, f) { for (const s of [-1, 1]) { const [x, y] = G.freeSpot(f.x + s * 22, f.y, 12), m = G.addFoe('mini', x, y); m.gap = 0.55; m.kx = s * 160; } } },
    mini: { walk: chase, want: (G, f) => toHer(G, f)[2] < 56 && '砸', moves: { 砸: slam(58) } },
    // 镜影：放一圈，然后钻进一面镜子，从另一面出来
    ghost: { fly: 1, walk: hover(210), want: () => '放影', moves: { 放影: { aim() { }, act(G, f) { ring(G, f, 10, 175, G.r() * PI2); return true; } } }, after(G, f) { f.st = 'hide'; f.t = 0; G.snd('ghost_in', f.x); G.fx('puff', f.x, f.y, 26, 0.3); f.to = G.mirrorSpot(f); } },
    // 灯笼：一道光，照到镜子会拐
    lamp: { fly: 1, walk: hover(230), want: () => '照', moves: { 照: beam((f) => [f.ba], 0.3, 0.55) } },

    // —— 首领：一招接一招，半血后每招多一段 ——
    // 毛球王：一路撞到底。撞碎木箱会晕很久；撞墙不会
    king: {
      walk: chase, seq: ['扑三下', '抖灰', '扑三下', '喊帮手'], moves: {
        扑三下: again(dash(560, 9, 0.7, { wall: 1, end(G, f) { const far = f.len > 90, n = G.bump(f, 9); if (n && far) { f.openT = TUNE.bossCrash; f.crash = 1; G.fx('puff', f.x, f.y, 90, 0.5); G.shake(9); } else if (f.ph === 2) ring(G, f, 8, 180, G.r()); } }), () => 3, 0.42, 0.12, (G, f) => f.openT > 0),
        抖灰: { aim() { }, act(G, f) { f.k = f.k || 0; const n = f.ph === 2 ? 3 : 2; if (f.k < n && f.t >= f.k * 0.42) { ring(G, f, f.ph === 2 ? 16 : 13, 190, f.k * 0.24); f.k++; if (f.k === 1) G.dropCrate(); } if (f.k >= n && f.t > n * 0.42) { f.k = 0; return true; } } },
        喊帮手: helpers('dust', 80),
      },
    },
    // 玩具箱：吐出来的小车停下以后，可以打回去撞它
    box: {
      walk: still, seq: ['吐小车', '跳砸', '开盖', '吐小车', '跳砸', '放玩具'], moves: {
        跳砸: again(hop(0.5, 96, { shake: 6, high: 90, end(G, f) { ring(G, f, f.ph === 2 ? 12 : 8, 195, G.r()); } }), (f) => (f.ph === 2 ? 3 : 2), 0.5, 0.25),
        开盖: { aim() { }, act(G, f) { f.k = f.k || 0; while (f.t >= f.k * 0.13) { const a = f.k * 0.36, n = f.ph === 2 ? 3 : 2; for (let i = 0; i < n; i++) G.foeShot(f.x, f.y, Math.cos(a + i / n * PI2) * 175, Math.sin(a + i / n * PI2) * 175); f.k++; } if (f.t >= 2.2) { f.k = 0; return true; } } },
        吐小车: again({ aim(G, f, u) { if (u < 0.7) { const [x, y] = toHer(G, f); f.dx = x; f.dy = y; } const L = G.reach(f.x, f.y, f.dx, f.dy, TUNE.carR, 1200, 1)[0]; f.mk = [line(f.x, f.y, f.x + f.dx * L, f.y + f.dy * L, TUNE.carR)]; }, act(G, f) { G.spitCar(f); f.mk = []; return true; } }, (f) => (f.ph === 2 ? 3 : 2), 0.45, 0.15),
        放玩具: helpers((f) => (f.ph === 2 ? 'bunny' : 'mini'), 90),
      },
    },
    // 旧衣柜：门上是镜子，正面会把茶点弹回去。每招之后门会开
    robe: {
      fly: 1, walk(G, f, dt) { hover(190)(G, f, dt); if ((f.turn = (f.turn || 0) - dt) <= 0) { f.turn = 0.45; face(G, f); } }, seq: ['照', '放影子', '横冲', '放影子'], moves: {
        照: again(beam((f) => (f.ph === 2 ? [f.ba, f.ba - 0.55, f.ba + 0.55] : [f.ba]), 0.32, 0.5), (f) => (f.ph === 2 ? 3 : 2), 0.62, 0.3),
        放影子: { aim() { }, act(G, f) { f.k = f.k || 0; const n = f.ph === 2 ? 4 : 3; if (f.k < n && f.t >= f.k * 0.62) { if (!f.k) f.gp = G.r() * PI2; ring(G, f, 22, 165, 0, f.gp); f.gp += f.ph === 2 ? 1.15 : 0.8; f.k++; } if (f.k >= n && f.t > n * 0.62) { f.k = 0; return true; } } },
        横冲: again(dash(620, 9, 0.7, { wall: 1, dive: 1, end(G, f) { if (f.hitT === 5 || f.hitT === 6) { f.openT = TUNE.bossCrash; f.crash = f.hitT; } } }), (f) => (f.ph === 2 ? 3 : 2), 0.45, 0.14, (G, f) => f.openT > 0),
      },
    },
  };
  R.make = (G, kind, x, y) => { const d = F[kind]; return { id: ++G.ids, kind, x, y, hp: d.hp, max: d.hp, r: d.r, sp: d.sp, boss: !!K[kind].seq, fly: !!K[kind].fly, st: 'walk', st2: '', t: 0, gap: K[kind].seq ? 0.9 : TUNE.firstGap + G.r() * d.gap, side: G.r() < 0.5 ? -1 : 1, fx: 0, fy: 1, ph: 1, q: 0, mk: [], fl: 0, z: 0, ice: 0, iceT: 0, iceSafe: 0, hotT: 0, hotM: 0, hotD: 0, slow: 0, wait: 0, kx: 0, ky: 0, plateT: 0, openT: 0, crash: 0, ba: 0 }; };
  // 一只怪走一步
  R.think = (G, f, dt) => {
    if (G.wild && R.Wild.think(G, f, dt)) return;
    const d = F[f.kind], k = K[f.kind]; if (f.spin > 0 && f.st !== 'act') { f.spin -= dt; if (f.st === 'tell') { f.st = 'walk'; f.mk = []; f.gap = 0.4; } return; } f.t += dt;
    if (f.kx || f.ky) { G.shift(f, f.kx * dt, f.ky * dt, f.fly); const m = Math.exp(-dt * 11); f.kx *= m; f.ky *= m; if (Math.abs(f.kx) + Math.abs(f.ky) < 4) f.kx = f.ky = 0; }
    if (f.boss && f.ph === 1 && f.hp < f.max / 2) { f.ph = 2; G.shake(6); G.fx('puff', f.x, f.y, 90, 0.5); }
    if (f.st === 'walk' && f.sniff > 0) { if ((f.sniff -= dt) <= 0) f.sniffSafe = G.t + TUNE.sniffSafe; } else if (f.st === 'walk') { const q = G.hushT > 0 && !f.boss ? 0.25 : 1; k.walk(G, f, dt * q); if (q === 1) f.gap -= dt; if (f.gap <= 0) { const m = k.seq ? k.seq[f.q++ % k.seq.length] : k.want(G, f); if (m) { f.move = m; f.st = 'tell'; G.snd('tell', f.x, { kind: f.kind }); f.t = 0; f.lock = 0; f.k = 0; f.wait = 0; k.moves[m].aim(G, f, 0); } } }
    else if (f.st === 'tell') { const u = f.t / d.tell; if (u >= 1) { f.st = 'act'; G.snd('act', f.x, { kind: f.kind, move: f.move }); f.t = 0; f.wait = 0; f.k = 0; } else k.moves[f.move].aim(G, f, u); }
    else if (f.st === 'act') { if (k.moves[f.move].act(G, f, dt)) { f.st = 'open'; f.t = 0; f.mk = []; f.st2 = ''; f.beam = 0; f.z = 0; f.openD = f.openT || d.open; f.openT = 0; } }
    else if (f.st === 'hide') { if (f.t >= TUNE.hideT) { [f.x, f.y] = f.to; f.st = 'walk'; G.snd('ghost_out', f.x); f.t = 0; f.gap = 0.5; f.kx = f.ky = 0; G.fx('puff', f.x, f.y, 26, 0.3); } }
    else if (f.t >= f.openD) { f.st = 'walk'; f.t = 0; f.crash = 0; f.gap = d.gap * G.tempo * (0.7 + G.r() * 0.6); if (k.after) k.after(G, f); }
  };
  R.K = K;
})(globalThis.Rooms = globalThis.Rooms || {});
