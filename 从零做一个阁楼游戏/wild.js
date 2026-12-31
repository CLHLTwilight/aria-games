// 阁楼里 · 特别关：← → ← → A B A B，掀桌。只在 G.wild 打开时起作用，关掉就是第一版，数字和手感一点不变。
// 因为茶桌也是「丢出去、收回来」的东西，所以二十四件道具全都照样有效；它只是大了一点、重了一点。
(function (R) {
  const { TUNE } = R.data, T = TUNE.tile, CO = TUNE.cols, RO = TUNE.rows, W = CO * T, H = RO * T, hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const D = R.data.WILD = {
    code: ['←', '→', '←', '→', 'A', 'B', 'A', 'B'], codeT: 4, // 要按的一串，几秒内按完才算
    other: ['↑', '↑', '↓', '↓', '←', '→', '←', '→', 'B', 'A'], otherT: 6, // 另一串很有名的，按了只掉一块饼干
    deaths: 3, consoleAt: [10, 5], // 死过几次以后，开局的房间里多一台旧游戏机；摆在哪一格
    dropT: 0.8, dropR: 150, dropDmg: 60, // 茶桌从天花板落下来要多久，落地时震到多远、多疼
    first: 0.86, carry: 56, // 第一次：桌子落稳后，扣住桌沿笑多久再掀（和音乐的第二小节对上）；推着走时桌子离她多远
    table: { r: 46, half: 0, mass: 9, hand: 1, v: 620, life: 1.6, dmg: 260, behind: 0, retV: 820, retDmg: 400, over: 1, wind: 0.2, gap: 0.5 }, // 她丢的东西换成整张茶桌：半径、重量、一共一张、飞多快、多疼。over = 从行李箱上面飞过去，木箱一路撞碎
    scareV: 300, peek: 1.3, // 小怪逃去躲起来的速度；桌子躺在地上多久以后敢探头出来
    padHp: 0.72, padOut: 0.9, padKey: 0.42, padV: 285, padAgain: 9, padStun: 2.6, // 首领：血剩多少开始想按；掏出手柄要多久；每个键隔多久；一边按一边躲，跑多快；被打断后多久再试；被打断晕多久
    bigTell: 1.05, bigV: 760, bigR: 74, bigHurt: 2, // 他掀的大餐桌：落下来到飞出去多久、飞多快、多宽、打中掉几滴血
    calm: 4.2, // 两张桌子都掀了以后，她多久不动手就算和好
  };
  const WD = R.Wild = {
    init(G) { G.desk = null; G.flipped = 0; G.bossFlipped = 0; G.code = 0; G.codeAt = -99; G.pad = null; G.big = null; G.treat = null; G.line = null; G.idleT = 0; G.peace = false; G.console = null; },
    // 起点：死过三次，角落里多一台游戏机
    house(G) { if (G.cell.type === 'start' && G.floorN === 1 && G.deaths >= D.deaths) G.console = { x: (D.consoleAt[0] + 0.5) * T, y: (D.consoleAt[1] + 0.5) * T }; else G.console = null; },
    room(G) { G.pad = null; G.big = null; G.treat = null; G.idleT = 0; if (G.desk) { G.desk.away = 0; if (G.desk.st === 'drop') { G.desk.st = 'on'; G.desk.t = 0; G.thing = { ...D.table }; } G.p.hand = G.thing.hand; } WD.house(G); },
    // 听键：按对一个往前走一格，头顶就冒一个；按错从头来
    keys(G, inp) {
      if (inp.keys) for (const k of inp.keys) { const n = G.code; if (k === D.code[n] && (n === 0 || G.clock - G.codeAt <= D.codeT)) { if (!n) G.codeAt = G.clock; G.code++; if (G.code > 2) G.snd('key', G.p.x, { n: G.code }); } else { G.code = k === D.code[0] ? 1 : 0; G.codeAt = G.clock; } G.codeT = G.clock; if (G.code >= D.code.length) { G.code = 0; WD.desk(G); } if (!G.treated && G.typed(D.other, D.otherT)) { G.treated = 1; const x = clamp(G.p.x + 60, 40, W - 40); G.treat = { x, y: G.p.y, t: 0 }; G.line = { s: '那是别人家的。', t: 2.6, who: 0 }; } }
      if (G.code && G.clock - G.codeAt > D.codeT) G.code = 0;
    },
    // 茶桌落下来
    desk(G) { if (G.desk || G.over) return; const p = G.p, x = clamp(p.x + (p.x < W / 2 ? 74 : -74), 60, W - 60), y = clamp(p.y, 40, H - 40); G.desk = { st: 'drop', t: 0, x, y, n: 0 }; p.dx = Math.sign(x - p.x); p.dy = 0; p.hand = 0; p.inv = Math.max(p.inv, D.dropT + D.first + 0.5); p.wind = 0; G.shots = []; G.links = {}; G.flipped++; G.snd('desk_drop', x); },
    get(G) { return G.desk && G.desk.st === 'on'; },
    step(G, dt) {
      const p = G.p, d = G.desk; if (G.line && (G.line.t -= dt) <= 0) G.line = null;
      if (G.treat) { const q = G.treat; q.t += dt; if (q.t > 0.6 && hyp(p.x - q.x, p.y - q.y) < 40) { p.hp = Math.min(p.max, p.hp + 1); G.treat = null; G.snd('heart', p.x); G.fx('take', p.x, p.y, 24, 0.25); } }
      if (d) {
        d.t += dt; if (d.st === 'drop' && d.t >= D.dropT) { d.st = 'on'; d.t = 0; d.auto = 1; d.face = [Math.sign(d.x - p.x) || 1, 0]; G.thing = { ...D.table }; p.hand = 1; p.cd = 0; p.dx = Math.sign(d.x - p.x) || 1; p.dy = 0; G.bad = []; G.shake(10); G.stopT = Math.max(G.stopT, 0.08); G.fx('desk', d.x, d.y, 60, 0.45); G.snd('desk_land', d.x); for (const f of G.foes) if (f.hp > 0 && !f.boss) { const x = f.x - d.x, y = f.y - d.y, l = hyp(x, y) || 1; if (l < D.dropR + f.r) { G.stun(f, 1.2, 1); f.kx = x / l * 330; f.ky = y / l * 330; G.hurtFoe(f, D.dropDmg, 0, 2); } } }
        if (d.auto) { p.vx = p.vy = 0; [p.dx, p.dy] = d.face; if (p.wind > 0 || !p.hand) d.auto = 0; else if (d.t >= D.first) { let bx = p.dx || 1, by = p.dx ? 0 : p.dy, bs = -1; for (const [x, y] of R.DIRS) { let s = 0; for (const f of G.foes) { const a = f.x - p.x, b = f.y - p.y; if (a * x + b * y > 0 && Math.abs(a * y - b * x) < D.table.r + 22) s += f.boss ? 9 : 1; } s += (x === p.dx && y === p.dy ? 0.5 : 0) + (x ? (x > 0 ? W - p.x : p.x) : (y > 0 ? H - p.y : p.y)) / 4000; if (s > bs) { bs = s; bx = x; by = y; } } p.bufX = bx; p.bufY = by; p.buf = TUNE.buffer; d.auto = 0; G.snd('desk_go', p.x); } }
        // 在手上：她推着走，桌子在身前
        if (d.st === 'on' && p.hand) { const tx = clamp(p.x + p.dx * D.carry, 34, W - 34), ty = clamp(p.y + p.dy * D.carry * 0.8, 24, H - 14), k = 1 - Math.exp(-dt * 18); d.x += (tx - d.x) * k; d.y += (ty - d.y) * k; d.away = 0; } else if (d.st === 'on') d.away = (d.away || 0) + (G.shots.some((c) => c.real && c.st === 'lie') ? dt : 0);
      }
      WD.boss(G, dt);
    },
    // 小怪看见桌子：躲到箱子后面只露眼睛；没有箱子就缩到最远的墙角。桌子躺久了才敢出来
    scare(G, f, dt) {
      const d = G.desk; if (!d || f.boss || f.st === 'hide' || f.st === 'open' || f.iceT > 0) { f.cow = null; f.cower = 0; return false; } if (d.st === 'on' && d.away > D.peek) { if (f.cow) { f.cow = null; f.cower = 0; f.gap = 0.35 + G.r() * 0.5; } return false; } if (f.st !== 'walk') { f.st = 'walk'; f.mk = []; f.z = 0; f.beam = 0; f.st2 = ''; }
      f.t += dt; if (f.kx || f.ky) { G.shift(f, f.kx * dt, f.ky * dt, f.fly); f.kx *= Math.exp(-dt * 11); f.ky *= Math.exp(-dt * 11); } if (f.kind === 'post') { f.cower = 1; f.cow = f.cow || { x: f.x, y: f.y, i: -1 }; return true; } if (f.kind === 'ink') { f.cower = 1; f.cow = f.cow || { x: f.x, y: f.y, i: -1 }; return true; }
      if (!f.cow || (f.cow.i >= 0 && !G.tiles[f.cow.i])) { let best = null, bs = -1e9; const used = (i) => G.foes.some((g) => g !== f && g.cow && g.cow.i === i); for (let i = CO; i < CO * RO; i++) { if (!G.tiles[i] || G.tiles[i - CO] || used(i)) continue; const x = R.cx(i), y = R.cy(i) - T * 0.62, s = hyp(x - G.p.x, y - G.p.y) * 0.6 - hyp(x - f.x, y - f.y); if (s > bs) { bs = s; best = { x, y, i }; } } if (!best) for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) { const n = G.foes.filter((g) => g !== f && g.cow && g.cow.cx === x && g.cow.cy === y).length, s = hyp(x - G.p.x, y - G.p.y) - n * 60 - hyp(x - f.x, y - f.y) * 0.3; if (s > bs) { bs = s; best = { x: x + (x < W / 2 ? 1 : -1) * (n % 3) * 34, y: y + (y < H / 2 ? 1 : -1) * (n / 3 | 0) * 30, i: -1, cx: x, cy: y }; } } f.cow = best; }
      const x = f.cow.x - f.x, y = f.cow.y - f.y, l = hyp(x, y); if (l > 5) { f.cower = 0; const v = Math.min(l, D.scareV * dt); f.x += x / l * v; f.y += y / l * v; } else f.cower = 1; f.z = 0; f.gap = Math.max(f.gap, 0.5); return true;
    },
    // —— 最后的首领也会按 ——
    boss(G, dt) {
      const f = G.foes.find((q) => q.kind === 'robe' && q.hp > 0), p = G.p, d = G.desk; if (!f || !G.flipped || !d || d.st !== 'on') { if (!f) { G.pad = null; if (G.big && G.big.st !== 'lie') G.big = null; } return; } f.padCd = Math.max(0, (f.padCd ?? 0) - dt);
      const w = G.pad; if (!w && !G.bossFlipped && f.st === 'walk' && f.hp < f.max * D.padHp && f.padCd <= 0) { f.st = 'pad'; f.t = 0; f.mk = []; f.fx = 0; f.fy = 1; G.pad = { t: 0, n: 0, hp: f.hp }; G.snd('pad_out', f.x); }
      if (w) {
        if (f.st !== 'pad') { G.pad = null; f.padCd = D.padAgain; } else if (f.hp < w.hp - 1) { G.pad = null; f.padCd = D.padAgain; G.stun(f, D.padStun, 9); G.shake(6); G.snd('pad_drop', f.x); G.line = { s: '差一点……', t: 1.6, who: 1 }; }
        else { if (!w.n) w.hp = f.hp; w.t += dt; if (w.t > D.padOut * 0.6) { // 专挑不和她在一条线上的地方挪
            const x = f.x - p.x, y = f.y - p.y, sx = x < 0 ? -1 : 1, sy = y < 0 ? -1 : 1, ex = 118 - Math.abs(x), ey = 118 - Math.abs(y); let vx = 0, vy = 0; if (ey > 0 && (f.y + sy * 40 > 60 && f.y + sy * 40 < H - 40)) vy = sy; else if (ey > 0) vy = -sy * (Math.abs(y) < 30 ? 1 : 0); if (ex > 0 && (f.x + sx * 40 > 50 && f.x + sx * 40 < W - 50)) vx = sx; else if (ex > 0) vx = -sx * (Math.abs(x) < 30 ? 1 : 0); const l = hyp(vx, vy) || 1; f.x = clamp(f.x + vx / l * D.padV * dt, 44, W - 44); f.y = clamp(f.y + vy / l * D.padV * dt, 50, H - 24); } const n = clamp(Math.floor((w.t - D.padOut) / D.padKey) + 1, 0, D.code.length); if (n > w.n) { w.n = n; w.at = w.t; G.snd('key', f.x, { n, boss: 1 }); } if (w.t > D.padOut + D.padKey * D.code.length + 0.35) { G.pad = null; G.bossFlipped = 1; const x = clamp(f.x, 90, W - 90), y = clamp(f.y + 40, 60, H - 50); G.big = { st: 'drop', t: 0, x, y, dx: 0, dy: 0 }; f.st = 'flip'; f.t = 0; G.snd('desk_drop', x, { big: 1 }); } }
      }
      const b = G.big; if (b) {
        b.t += dt; if (b.st === 'drop' && b.t >= 0.6) { b.st = 'aim'; b.t = 0; G.shake(9); G.fx('desk', b.x, b.y, 90, 0.45); G.snd('desk_land', b.x); }
        if (b.st === 'aim') { if (b.t < D.bigTell * 0.72) { const x = p.x - b.x, y = p.y - b.y, l = hyp(x, y) || 1; b.dx = x / l; b.dy = y / l; } const L = G.reach(b.x, b.y, b.dx, b.dy, 6, 1300, 1)[0] || 900, e = Math.max(L, 700); G.amber.push({ k: 'line', x: b.x, y: b.y, x2: b.x + b.dx * e, y2: b.y + b.dy * e, w: D.bigR }); if (b.t >= D.bigTell) { b.st = 'fly'; b.t = 0; b.hit = 0; G.snd('desk_go', b.x); G.shake(6); } }
        else if (b.st === 'fly') { b.x += b.dx * D.bigV * dt; b.y += b.dy * D.bigV * dt; for (const c of G.crates.slice()) if (hyp(R.cx(c.i) - b.x, R.cy(c.i) - b.y) < D.bigR) G.crack(c.i, 9); if (!b.hit && hyp(p.x - b.x, p.y - b.y) < D.bigR + TUNE.herR - 6) { b.hit = 1; const h = p.hp; G.hitHer({ kind: 'big' }); if (p.hp < h) { p.hp = Math.max(0, p.hp - (D.bigHurt - 1)); if (p.hp <= 0 && !G.over) { G.over = '输'; G.overT = 0; } } } if (b.x < 90 || b.x > W - 90 || b.y < 60 || b.y > H - 50) { b.x = clamp(b.x, 90, W - 90); b.y = clamp(b.y, 60, H - 50); b.st = 'lie'; b.t = 0; G.shake(9); G.fx('desk', b.x, b.y, 90, 0.45); G.snd('desk_land', b.x); f.st = 'puzzle'; f.t = 0; f.hp0 = f.hp; G.idleT = 0; } }
      }
      // 两张桌子都掀了，没地方喝茶。她要是放下不打，就坐在地上一起喝
      if (f.st === 'puzzle') { const quiet = f.hp >= f.hp0 - 1 && !(p.wind > 0) && !(p.retW > 0) && !G.shots.some((c) => c.st !== 'lie'); G.idleT = quiet ? G.idleT + dt : 0; if (!quiet && f.t > 0.4) { f.st = 'walk'; f.gap = 0.6; } if (G.idleT >= D.calm) { G.peace = true; G.over = '赢'; G.overT = 0; f.st = 'sit'; G.snd('tea_tin', f.x); } }
    },
    // 首领按手柄、掀桌、发愣时不走平常那套。返回 true 表示这一步已经管了
    think(G, f, dt) { if (f.st === 'pad' || f.st === 'flip' || f.st === 'puzzle' || f.st === 'sit') { f.t += dt; f.mk = []; f.beam = 0; f.kx = f.ky = 0; if (f.st === 'flip' && G.big && G.big.st === 'fly' && f.t > 3) f.st = 'puzzle'; return true; } return WD.scare(G, f, dt); },
  };
})(globalThis.Rooms = globalThis.Rooms || {});
