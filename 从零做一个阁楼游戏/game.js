// 阁楼里 · 逻辑。不碰画面。G.step(dt, input)：固定 1/60 秒，同一种子结果相同。
// input = { mx, my 走路方向, fx, fy 丢的方向（按住）, back 收回（空格）, act 主动道具（E）, keys 这一步新按下的键 }
// 新的一局可以带：{ seed, items, thing 换掉她丢的东西, wild 特别关开关, deaths 之前死过几次 }
(function (R) {
  const { TUNE, ITEMS, ROOMS, BOSSROOM, PLAIN, START, LETTER } = R.data, T = TUNE.tile, CO = TUNE.cols, RO = TUNE.rows, W = CO * T, H = RO * T, hyp = Math.hypot, PI2 = Math.PI * 2;
  const B = {}; for (const it of ITEMS) B[it.id] = it.bit;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]], DOOR = [[6, 0], [12, 3], [6, 6], [0, 3]], DOORI = DOOR.map((d) => d[1] * CO + d[0]);
  const CRATE = 1, MZ = 5, MN = 6, ROCK = 9; // 格子里是什么：木箱、「/」镜子、「\」镜子、推不动的大件
  const cx = (i) => (i % CO + 0.5) * T, cy = (i) => ((i / CO | 0) + 0.5) * T;
  const down = (v, dt) => (v > dt ? v - dt : 0);
  const segDist = (px, py, x, y, x2, y2) => { const dx = x2 - x, dy = y2 - y, L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / L)) : 0; return hyp(px - x - dx * u, py - y - dy * u); };
  class Game {
    constructor(o = {}) {
      this.seed = o.seed || 1; this.rs = (this.seed * 2654435761) >>> 0; this.W = W; this.H = H; this.ids = 0; this.t = 0; this.clock = 0; this.has = 0; this.items = []; this.coins = 0; this.over = ''; this.hushT = 0; this.floorN = 0; this.stopT = 0; this.stopLast = -9; this.shk = 0; this.charge = 0; this.watchT = 0; this.box = o.box || null; this.fade = 0; this.said = null;
      this.wild = !!o.wild && !!R.Wild; this.deaths = o.deaths || 0; if (this.wild) R.Wild.init(this); this.keys = []; this.ev = []; this.twin = null; // 特别关留的位置：开关、死过几次、最近按过的键
      const th = this.thing = { ...TUNE.thing, ...(o.thing || {}) };
      this.p = { x: W / 2, y: H / 2, vx: 0, vy: 0, dx: 0, dy: 1, r: 15, hp: TUNE.hp, max: TUNE.hp, inv: 0, hand: th.hand, wind: 0, cd: 0, bufX: 0, bufY: 0, buf: 0, retBuf: 0, retW: 0, retCd: 0, actBuf: 0, shell: 0, shoe: 0, plateA: 0, openT: 0, openLeg: 2, base: 0, anim: 0, push: 0, pushing: 0, walk: 0, retT: 0, getT: 0, actT: 0, hurtT: 0, lastT: 0, empty: -9, gotT: -9 };
      this.trail = []; this.pet = { x: W / 2, y: H / 2 };
      this.S = { n: [{}, {}, {}], mix: null, dmgGo: 0, dmgRet: 0, dmgOther: 0, thrown: 0, recalls: 0, hurt: 0, early: 0, maxShot: 0, maxFoeShot: 0, kills: 0, rooms: [], floors: [], by: {}, dryT: 0, crash: 0, kicks: 0, carHits: 0, trainHits: 0, rides: 0, mirror: 0, mirrorHits: 0, themed: 0, pushes: 0, plugs: 0, rams: 0, takes: [] }; if (o.mix) this.S.mix = {};
      this.pool = this.shuffle(ITEMS.map((i) => i.id)); this.clearRoom(); for (const id of o.items || []) this.gain(id, true);
      if (this.box) { // 试验间：只有一间，不会死
        const q = this.boxQ = this.box.q || (this.box.boss !== undefined ? BOSSROOM[this.box.boss] : ROOMS[this.box.room]); this.floorN = this.box.boss !== undefined ? this.box.boss + 1 : q.floor || 1; const c = this.makeCell({ x: 0, y: 0, d: 0, type: 'box', tpl: this.box.room, flip: !!this.box.flip }, q); c.doors = [null, null, null, null]; this.floor = { cells: [c] }; this.enter(c, this.box.at ?? 2);
      } else this.newFloor();
    }
    r() { this.rs = (this.rs + 0x6D2B79F5) | 0; let t = Math.imul(this.rs ^ (this.rs >>> 15), 1 | this.rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = this.r() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }
    on(id) { return (this.has & B[id]) !== 0; }
    gain(id, quiet) { if (this.on(id)) return; this.has |= B[id]; this.items.push(id); if (!quiet) { this.said = { id, t: 2.8 }; this.p.getT = 0.9; } if (id === 'watch' || id === 'splash') this.charge = TUNE.chargeHits; }
    shake(v) { this.shk = Math.max(this.shk, v); }
    stop(v) { if (this.t - this.stopLast < TUNE.stopGap && v < TUNE.stopHurt) return; this.stopT = Math.max(this.stopT, v); this.stopLast = this.t; }
    fx(k, x, y, r, d, o) { if (this.fxs.length > 90) this.fxs.shift(); this.fxs.push({ k, x, y, r, d, t: 0, n: ++this.ids, ...o }); this.snd('fx:' + k, x, o); }
    snd(k, x = this.p.x, o) { if (this.ev.length > 90) this.ev.shift(); this.ev.push({ k, x, ...o }); } // 给声音听的事。不影响逻辑
    typed(seq, within) { const K = this.keys, n = seq.length; if (K.length < n) return false; for (let i = 0; i < n; i++) if (K[K.length - n + i].k !== seq[i]) return false; return this.clock - K[K.length - n].t <= within; } // 最近几下是不是这串键（下一轮用）
    // —— 地图 ——
    newFloor() {
      this.floorN++; const n = this.floorN, shop = n === 2 || (n === 3 && this.r() < TUNE.shopAgain);
      for (; ;) {
        const cells = [{ x: 0, y: 0, d: 0, type: 'start' }], at = (x, y) => cells.find((c) => c.x === x && c.y === y), deg = (x, y) => DIRS.filter((d) => at(x + d[0], y + d[1])).length;
        for (let k = 0; k < 160 && cells.length < 5; k++) { const line = n === 1 ? 5 : 3, c = cells.length < line ? cells[cells.length - 1] : cells[2 + this.r() * (cells.length - 2) | 0], /* 第一层四间排成一条线，后两层前两间排成一条线：先教新的，再放难的 */ d = DIRS[this.r() * 4 | 0], x = c.x + d[0], y = c.y + d[1]; if (at(x, y) || Math.abs(x) > 2 || Math.abs(y) > 2 || deg(x, y) > 1) continue; cells.push({ x, y, d: c.d + 1, type: 'fight' }); }
        if (cells.length < 5) continue;
        const ends = []; for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) if (!at(x, y) && deg(x, y) === 1) { const nb = cells.find((c) => Math.abs(c.x - x) + Math.abs(c.y - y) === 1); if (nb.type !== 'start') ends.push({ x, y, d: nb.d + 1 }); }
        const far = this.shuffle(ends).sort((a, b) => b.d - a.d), pick = [], need = shop ? 3 : 2; for (const e of far) if (pick.length < need && !pick.some((q) => Math.abs(q.x - e.x) + Math.abs(q.y - e.y) < 2)) pick.push(e);
        if (pick.length < need || pick[0].d < 3) continue;
        pick[0].type = 'boss'; pick[1].type = 'item'; if (shop) pick[2].type = 'shop'; cells.push(...pick);
        // 每层八张抽四张：先抽两张教的，再抽一张换用法的、一张混在一起的，按离起点的远近放
        const L = ROOMS.filter((q) => q.floor === n), lv = (v) => this.shuffle(L.filter((q) => q.lv === v)), tp = [...lv(1).slice(0, 2), ...lv(2).slice(0, 1), ...lv(3).slice(0, 1)];
        cells.filter((c) => c.type === 'fight').sort((a, b) => a.d - b.d).forEach((c, i) => { c.tpl = tp[i].i; c.flip = this.r() < 0.5; });
        for (const c of cells) { this.makeCell(c, c.type === 'fight' ? ROOMS[c.tpl] : c.type === 'boss' ? BOSSROOM[n - 1] : c.type === 'start' && n === 1 ? START : PLAIN); c.doors = DIRS.map((d) => at(c.x + d[0], c.y + d[1]) || null); }
        pick[1].loot.push({ k: 'item', id: this.draw(), x: T * 4.2, y: H / 2, pick: 1 }, { k: 'item', id: this.draw(), x: T * 8.8, y: H / 2, pick: 1 });
        if (shop) pick[2].loot.push({ k: 'item', id: this.draw(), x: T * 4.5, y: H / 2, price: TUNE.price }, { k: 'item', id: this.draw(), x: T * 6.5, y: H / 2 - T, price: TUNE.price }, { k: 'heart', x: T * 8.5, y: H / 2, price: TUNE.priceHeart });
        this.floor = { cells }; this.S.floors.push(this.t); this.enter(cells[0], -1); if (n === 1) this.spill(); return;
      }
    }
    // 一开局，点心在她身边撒了一圈，手上是空的：按一下空格，全绕着弯飞回来。不用说明，第一下就看懂这个游戏
    spill() { const n = this.thing.hand, p = this.p; for (let i = 0; i < n; i++) { const a = i / n * PI2 - 0.4, c = this.toss(p, a, 1, 0, true, 0, p.x + Math.cos(a) * 196, p.y + Math.sin(a) * 122); if (c) { c.st = 'lie'; c.vx = c.vy = c.life = c.orb = 0; } } p.hand = 0; }
    draw(act) { if (act) { const i = this.pool.findIndex((q) => q === 'watch' || q === 'splash'); if (i >= 0) return this.pool.splice(i, 1)[0]; } return this.pool.length ? this.pool.shift() : null; }
    makeCell(c, q) { // 把一张模板摆成一间房
      const f = c.flip, m = q.map, X = (x) => (f ? CO - 1 - x : x); c.name = q.name; c.todo = q.todo; c.hint = q.hint ? q.hint.split(' / ').map((s) => s.split(' ').map((v) => { const [a, b] = v.split(',').map(Number); return [(X(a) + 0.5) * T, (b + 0.5) * T]; })) : null; c.lv = q.lv; c.far = !!q.far; c.twin = !!q.twin; c.loot = []; c.crates = []; c.cars = []; c.holes = []; c.foes = []; c.seen = false; c.done = c.type === 'start' || c.type === 'item' || c.type === 'shop'; c.tiles = Array(CO * RO).fill(0);
      for (let y = 0; y < RO; y++) for (let x = 0; x < CO; x++) { const k = m[y][X(x)], i = y * CO + x; if (k === '#') c.tiles[i] = ROCK; else if (k === 'o') { c.tiles[i] = CRATE; c.crates.push({ i, hp: TUNE.crateHp, ox: 0, oy: 0, n: i }); } else if (k === 'Z' || k === 'N') c.tiles[i] = (k === 'Z') !== !!f ? MZ : MN; else if (k === 'c') c.cars.push({ x: cx(i), y: cy(i), home: [cx(i), cy(i)], dx: X(x) < 6 ? 1 : -1, dy: 0, run: 0, cd: 0, n: i }); else if (k === 'h') c.holes.push({ i, x: cx(i), y: cy(i), left: TUNE.holeN, t: TUNE.holeGap - 0.7 - c.holes.length * 0.7 }); else if (LETTER[k]) c.foes.push([LETTER[k], cx(i), cy(i)]); }
      c.waves = (q.next || []).map((w) => w.split(' ').map((s) => { const [x, y] = s.slice(1).split(',').map(Number); return [LETTER[s[0]], (X(x) + 0.5) * T, (y + 0.5) * T]; }));
      if (q.rail) { const P = q.rail.split(' ').map((s) => { const [x, y] = s.split(',').map(Number); return [(X(x) + 0.5) * T, (y + 0.5) * T]; }); if (f) P.reverse(); const seg = []; let L = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = hyp(b[0] - a[0], b[1] - a[1]); seg.push([a[0], a[1], b[0], b[1], L, l]); L += l; }); c.rail = { P, seg, L, s: TUNE.trainLen * 2.4, v: 0, at: [] }; }
      return c;
    }
    clearRoom() { this.foes = []; this.shots = []; this.bad = []; this.pud = []; this.whirls = []; this.fxs = []; this.loot = []; this.marks = []; this.falls = []; this.amber = []; this.enterT = 0; this.waveT = 0; this.tempo = 1; this.links = {}; this.p.hand = this.thing.hand; this.p.retW = 0; this.booms = 0; this.trail = []; }
    enter(c, from) {
      this.clearRoom(); this.cell = c; if (this.wild) R.Wild.room(this); c.seen = true; this.tiles = c.tiles; this.loot = c.loot; this.crates = c.crates; this.cars = c.cars; this.holes = c.holes; this.rail = c.rail || null; const p = this.p;
      if (from >= 0) { const d = DOOR[from]; p.x = (d[0] + 0.5) * T; p.y = (d[1] + 0.5) * T; this.fade = TUNE.doorT; } else { p.x = W / 2; p.y = H / 2; }
      this.twin = c.twin ? { x: W - p.x, y: p.y, r: 15 } : null; if (!c.done) this.snd(c.type === 'boss' ? 'boss_in' : 'door_shut'); this.fadeDir = from; p.vx = p.vy = 0; p.push = 0; this.pet.x = p.x; this.pet.y = p.y; this.flow(true); this.tempo = TUNE.floorGap[this.floorN - 1] * (this.floorN === 1 && c.type === 'fight' ? TUNE.easyGap[c.lv - 1] : 1); if (!c.done) for (const f of c.foes) this.addFoe(...f); if (this.rail) { this.rail.left = 0; this.rail.v = 0; this.rail.at = [0, 1, 2].map((k) => this.railAt(this.rail.s - k * TUNE.trainLen)); } this.roomT = this.t;
    }
    addFoe(k, x, y) { const f = R.make(this, k, x, y); this.foes.push(f); return f; }
    mark(kind, x, y) { // 冒一团灰，过一会儿怪从里面出来。离她太近就换到对称的位置
      if (this.cell.far && (x - W / 2) * (this.p.x - W / 2) > 0) x = W - x; // 这一间的怪总是从她对面那边来
      if (hyp(x - this.p.x, y - this.p.y) < 150) { let best = [x, y], bd = -999; for (const [a, b] of [[W - x, y], [x, H - y], [W - x, H - y], ...(kind === 'post' ? [] : [[0.5 * T, 0.5 * T], [12.5 * T, 0.5 * T], [0.5 * T, 6.5 * T], [12.5 * T, 6.5 * T]])]) { const [X, Y] = this.freeSpot(a, b, 16, 1), d = hyp(X - this.p.x, Y - this.p.y) - ([...this.marks, ...this.foes].some((q) => hyp(q.x - X, q.y - Y) < 40) ? 400 : 0); if (d > bd + (bd >= 170 ? 9999 : 0)) { bd = d; best = [X, Y]; } } [x, y] = best; } this.marks.push({ kind, x, y, t: 0 });
    }
    // —— 地形 ——
    tileAt(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? -1 : this.tiles[(y / T | 0) * CO + (x / T | 0)]; }
    solid(x, y) { return this.tileAt(x, y) !== 0; }
    blocked(x, y, r) { return this.solid(x - r, y - r) || this.solid(x + r, y - r) || this.solid(x - r, y + r) || this.solid(x + r, y + r) || (r > 32 && (this.solid(x, y - r) || this.solid(x, y + r) || this.solid(x - r, y) || this.solid(x + r, y))); }
    shift(o, dx, dy, fly) { const r = o.r * 0.75; if (fly) { o.x = Math.max(r, Math.min(W - r, o.x + dx)); o.y = Math.max(r, Math.min(H - r, o.y + dy)); return; } if (!this.blocked(o.x + dx, o.y, r)) o.x += dx; else if (dx && Math.abs(dy) < Math.abs(dx) * 0.2) this.nudge(o, 'y', dx, 0, r); if (!this.blocked(o.x, o.y + dy, r)) o.y += dy; else if (dy && Math.abs(dx) < Math.abs(dy) * 0.2) this.nudge(o, 'x', 0, dy, r); }
    nudge(o, ax, dx, dy, r) { for (const s of [-1, 1]) for (const q of [8, 18]) { const x = o.x + (ax === 'x' ? s * q : dx), y = o.y + (ax === 'y' ? s * q : dy); if (!this.blocked(x, y, r)) { const m = s * Math.min(Math.abs(dx + dy), q); if (ax === 'x') { if (!this.blocked(o.x + m, o.y, r)) o.x += m; } else if (!this.blocked(o.x, o.y + m, r)) o.y += m; return; } } } // 蹭到边角时顺势滑过去
    ray(x, y, dx, dy, r) { let d = 0; const q = r * 0.7; for (; d < 1100; d += 8) if (this.blocked(x + dx * (d + 8), y + dy * (d + 8), q)) break; return d; }
    reach(x, y, dx, dy, r, max, dive) { // 一路冲能冲多远、撞上什么
      const q = r * 0.7; let d = 0, free = !dive || !this.blocked(x, y, q); for (; d < max; d += 6) { const X = x + dx * (d + 6), Y = y + dy * (d + 6); if (X < q || Y < q || X > W - q || Y > H - q) return [d, -1]; const b = this.blocked(X, Y, q); if (!b) free = true; else if (free) { for (const [a, e] of [[dx, dy], [dx * 0.7 - dy * 0.7, dy * 0.7 + dx * 0.7], [dx * 0.7 + dy * 0.7, dy * 0.7 - dx * 0.7]]) { const t = this.tileAt(X + a * q * 1.2, Y + e * q * 1.2); if (t > 0) return [d, t]; } return [d, ROCK]; } } return [Math.min(d, max), 0];
    }
    ahead(f, gap) { const S = new Set(), q = f.r + gap; for (const s of [-0.6, 0, 0.6]) { const x = f.x + f.dx * q - f.dy * s * f.r, y = f.y + f.dy * q + f.dx * s * f.r; if (x >= 0 && y >= 0 && x < W && y < H) S.add((y / T | 0) * CO + (x / T | 0)); } return [...S]; }
    front(f, gap) { for (const i of this.ahead(f, gap)) if (this.tiles[i]) return this.tiles[i]; return 0; }
    bump(f, n) { let k = 0; for (const i of this.ahead(f, 16)) if (this.tiles[i] === CRATE) { this.crack(i, n); k++; } if (k || f.hitT > 0) { this.S.crash++; f.th = this.t; } return k; }
    cross(t, x0, y0, x1, y1) { const X = (Math.floor(x1 / T) + 0.5) * T, Y = (Math.floor(y1 / T) + 0.5) * T, a = t === MZ ? x0 - X + (y0 - Y) : x0 - X - (y0 - Y), b = t === MZ ? x1 - X + (y1 - Y) : x1 - X - (y1 - Y); if (Math.abs(a) < 1e-6 || a * b > 0) return null; const u = a / (a - b); return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]; } // 有没有碰到斜镜面
    flip(t, x, y) { return t === MZ ? [-y, -x] : [y, x]; }
    trace(x, y, dx, dy, max, stop) { // 一条会被镜子拐弯的线。返回经过的点
      const L = [[x, y]]; let n = TUNE.mirrorN, d = 0; while (d < max) { const X = x + dx * 6, Y = y + dy * 6, t = this.tileAt(X, Y); if (t === MZ || t === MN) { const q = this.cross(t, x, y, X, Y); if (q) { if (n-- <= 0) break;[dx, dy] = this.flip(t, dx, dy); x = q[0] + dx * 0.4; y = q[1] + dy * 0.4; L.push(q); d += 6; if (stop) max = Math.max(max, d + stop); continue; } } else if (t !== 0) break; x = X; y = Y; d += 6; } L.push([x, y]); return L;
    }
    see(f) { const dx = this.p.x - f.x, dy = this.p.y - f.y, d = hyp(dx, dy); return d < 10 || this.ray(f.x, f.y, dx / d, dy / d, 6) >= d - 16; }
    aimAt(f) { // 往哪个方向能打到她：直接看得见，或者从镜子里看得见
      if (this.see(f)) return Math.atan2(this.p.y - f.y, this.p.x - f.x); if (!this.tiles.includes(MZ) && !this.tiles.includes(MN)) return null;
      for (const [dx, dy] of DIRS) { const L = this.trace(f.x, f.y, dx, dy, 1000); for (let i = 2; i < L.length; i++) if (segDist(this.p.x, this.p.y, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]) < 26) return Math.atan2(dy, dx); } return null;
    }
    mirrorSpot(f) { const L = []; this.tiles.forEach((t, i) => { if ((t === MZ || t === MN) && hyp(cx(i) - this.p.x, cy(i) - this.p.y) > 130 && hyp(cx(i) - f.x, cy(i) - f.y) > 90) L.push(i); }); if (L.length) { const i = L[this.r() * L.length | 0], dx = this.p.x - cx(i), dy = this.p.y - cy(i), s = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx) * 52, 0] : [0, Math.sign(dy) * 52]; return [Math.max(20, Math.min(W - 20, cx(i) + s[0])), Math.max(20, Math.min(H - 20, cy(i) + s[1])), i]; } for (let k = 0; k < 12; k++) { const x = (1 + this.r() * (CO - 2)) * T, y = (1 + this.r() * (RO - 2)) * T; if (hyp(x - this.p.x, y - this.p.y) > 190) return [...this.freeSpot(x, y, f.r), -1]; } return [f.x, f.y, -1]; }
    freeSpot(x, y, r, near) { // near：只挑她走得到的格子
      x = Math.max(r, Math.min(W - r, x)); y = Math.max(r, Math.min(H - r, y)); if (!this.blocked(x, y, r * 0.75) && !(near && this.dist[(y / T | 0) * CO + (x / T | 0)] > 900)) return [x, y]; let best = [x, y], bd = 1e9; for (let i = 0; i < this.tiles.length; i++) if (!this.tiles[i] && !(near && this.dist[i] > 900)) { const X = cx(i), Y = cy(i), d = hyp(X - x, Y - y); if (d < bd && !this.blocked(X, Y, Math.min(31, r * 0.75))) { bd = d; best = [X, Y]; } } return best; }
    flow(force) { const k = Math.min(RO - 1, this.p.y / T | 0) * CO + Math.min(CO - 1, this.p.x / T | 0); if (!force && k === this.flowK) return; this.flowK = k; this.dist = this.bfs(k); }
    bfs(k) { const D = new Int16Array(this.tiles.length).fill(999), Q = [k]; D[k] = 0; for (let i = 0; i < Q.length; i++) { const c = Q[i], x = c % CO, y = c / CO | 0; for (const d of DIRS) { const X = x + d[0], Y = y + d[1], n = Y * CO + X; if (X < 0 || Y < 0 || X >= CO || Y >= RO || this.tiles[n] || D[n] < 999) continue; D[n] = D[c] + 1; Q.push(n); } } return D; }
    way(f, D = this.dist, gx = this.p.x, gy = this.p.y) { // 往目标走的方向：看得见就直走，看不见就一格一格绕
      const dx = gx - f.x, dy = gy - f.y, d = hyp(dx, dy) || 1, r = Math.min(40, f.r || 14); if (d < 20 || this.ray(f.x, f.y, dx / d, dy / d, r) >= d - 20) return [dx / d, dy / d];
      const x = Math.max(0, Math.min(CO - 1, f.x / T | 0)), y = Math.max(0, Math.min(RO - 1, f.y / T | 0)); let best = D[y * CO + x], b = null; for (const q of DIRS) { const X = x + q[0], Y = y + q[1]; if (X < 0 || Y < 0 || X >= CO || Y >= RO) continue; const v = D[Y * CO + X]; if (v < best) { best = v; b = [X, Y]; } }
      if (!b) return [dx / d, dy / d]; let ex = (b[0] + 0.5) * T - f.x, ey = (b[1] + 0.5) * T - f.y; const off = b[0] === x ? f.x - (x + 0.5) * T : f.y - (y + 0.5) * T; if (Math.abs(off) > 4 && this.ray(f.x, f.y, b[0] - x, b[1] - y, r) < 40) { if (b[0] === x) ey = 0; else ex = 0; } else if (b[0] === x) ex = 0; else ey = 0; const e = hyp(ex, ey) || 1; return [ex / e, ey / e];
    }
    segDist(...a) { return segDist(...a); }
    near(f, r) { return hyp(f.x - this.p.x, f.y - this.p.y) < r + TUNE.herR; }
    // —— 木箱 ——
    crack(i, n = 1) { const c = this.crates.find((q) => q.i === i); if (!c) return; c.hp -= n; c.hitT = this.t; if (c.hp > 0) { this.snd('crate_hit', cx(i)); return; } this.tiles[i] = 0; this.crates.splice(this.crates.indexOf(c), 1); this.fx('crate', cx(i), cy(i), 40, 0.4); this.flow(true); if (!this.box && this.r() < TUNE.crateDrop) this.loot.push({ k: 'coin', x: cx(i), y: cy(i) }); }
    pushing(dt, mx, my) { // 顶着箱子走一小会儿，它就往前滑一格
      const p = this.p; p.pushing = 0; for (const c of this.crates) if (c.ox || c.oy) { const s = T / TUNE.slideT * dt; c.ox = Math.abs(c.ox) <= s ? 0 : c.ox - Math.sign(c.ox) * s; c.oy = Math.abs(c.oy) <= s ? 0 : c.oy - Math.sign(c.oy) * s; }
      const dx = Math.abs(mx) > 0.6 && Math.abs(my) < 0.5 ? Math.sign(mx) : 0, dy = !dx && Math.abs(my) > 0.6 && Math.abs(mx) < 0.5 ? Math.sign(my) : 0; if (!dx && !dy) { p.push = 0; return; }
      const X = p.x + dx * (p.r * 0.75 + 7), Y = p.y + dy * (p.r * 0.75 + 7); if (this.tileAt(X, Y) !== CRATE) { p.push = 0; return; } const x = X / T | 0, y = Y / T | 0, i = y * CO + x; if (Math.abs(dx ? p.y - cy(i) : p.x - cx(i)) > 26) { p.push = 0; return; }
      p.pushing = 1; p.push += dt; if (p.push < TUNE.pushT) return; const a = x + dx, b = y + dy, j = b * CO + a; if (a < 0 || b < 0 || a >= CO || b >= RO || this.tiles[j] || DOORI.includes(j)) return;
      const c = this.crates.find((q) => q.i === i), hit = this.foes.filter((f) => f.hp > 0 && f.st !== 'hide' && !f.fly && f.z < 10 && Math.abs(f.x - cx(j)) < 32 + f.r * 0.6 && Math.abs(f.y - cy(j)) < 32 + f.r * 0.6);
      if (hit.length) { p.push = -TUNE.ramGap; c.ox = dx * 13; c.oy = dy * 13; for (const f of hit) this.ram(f, dx, dy); return; } if (this.falls.some((q) => q.i === j)) return;
      c.i = j; c.ox = -dx * T; c.oy = -dy * T; this.tiles[i] = 0; this.tiles[j] = CRATE; p.push = 0; this.S.pushes++; this.snd('push'); this.fx('puff', cx(i), cy(i) + 20, 22, 0.3); this.flow(true);
      for (const h of this.holes) if (h.i === j && h.left >= 0) { if (h.left > 0) this.S.plugs++; h.left = 0; h.shut = true; this.shake(2); }
    }
    sliding(f, dt) { // 冻成冰块的怪被打一下，就滑出去，撞到谁谁也冻住，撞到墙就碎
      const q = f.slide, s = TUNE.slideV * dt, nx = f.x + q.x * s, ny = f.y + q.y * s, r = f.r * 0.7; if (f.fly ? nx < r || ny < r || nx > W - r || ny > H - r : this.blocked(nx, ny, r)) { f.slide = null; f.iceT = 0; f.iceSafe = TUNE.iceSafe; this.fx('ice', f.x, f.y, f.r + 22, 0.35); this.shake(3); this.crackAt(f.x + q.x * (f.r + 20), f.y + q.y * (f.r + 20)); this.hurtFoe(f, TUNE.iceCrash, q.m, q.leg, 0, 0, true); return; }
      f.x = nx; f.y = ny; for (const g of this.foes) if (g !== f && g.hp > 0 && !this.out(g) && !q.hit.includes(g.id) && hyp(g.x - f.x, g.y - f.y) < g.r + f.r) { q.hit.push(g.id); this.hurtFoe(g, TUNE.iceCrash, q.m, q.leg, q.x, q.y); if (g.hp > 0 && g.iceT <= 0) { g.iceT = TUNE.iceT; this.fx('ice', g.x, g.y, g.r + 10, 0.3); } this.snd('crash', g.x); }
    }
    round(f, c) { // 闻香：正面有盾的，自己绕到背后去
      if (f.st === 'open' || !(this.tinny(f) || f.kind === 'robe')) return [f.x, f.y]; const x = c.x - f.x, y = c.y - f.y, s = x * -f.fy + y * f.fx, k = f.r + 26; if (x * f.fx + y * f.fy < 6) return [f.x, f.y]; const g = Math.sign(s) || 1; return [f.x - f.fy * g * k - f.fx * 14, f.y + f.fx * g * k - f.fy * 14];
    }
    lure(f) { // 闻香：落在地上的茶点会把怪引过去
      if (!this.on('home') || f.boss || f.sniffSafe > this.t) return null; let b = null, bd = TUNE.lureR; for (const c of this.shots) if (c.st === 'lie') { const d = hyp(c.x - f.x, c.y - f.y); if (d < bd) { bd = d; b = c; } } return b;
    }
    tinny(f) { return f.kind === 'tin' || f.kind === 'post'; } // 铁皮兵头重脚轻，被大东西撞上直接翻倒
    ram(f, dx, dy) { // 箱子顶到怪身上：撞晕、撞退，背后没路就压扁
      this.S.rams++; f.th = this.t; const wall = this.blocked(f.x + dx * 40, f.y + dy * 40, f.r * 0.7), dmg = this.tinny(f) ? f.hp : TUNE.ramDmg + (wall ? TUNE.ramWall : 0); this.shake(5); this.stop(0.03); this.fx('puff', f.x - dx * f.r, f.y - dy * f.r, 30, 0.3); this.snd('crash', f.x); this.hurtFoe(f, dmg, 0, 2, 0, 0, true); if (f.hp <= 0) return;
      if (f.boss) { if (f.st !== 'open' && !(f.safe > this.t)) { this.stun(f, TUNE.bossCrash, CRATE); f.safe = this.t + TUNE.bossCrash + TUNE.bossSafe; } return; } this.stun(f, TUNE.crashT, CRATE); if (!wall) { f.kx = dx * TUNE.ramV; f.ky = dy * TUNE.ramV; }
    }
    dropCrate() { // 架子上掉下一只箱子（先看得见影子）
      if (this.crates.length + this.falls.length >= 6) return; for (let k = 0; k < 20; k++) { const i = this.r() * this.tiles.length | 0, x = cx(i), y = cy(i); if (this.tiles[i] || DOORI.includes(i) || hyp(x - this.p.x, y - this.p.y) < 100 || this.foes.some((f) => hyp(x - f.x, y - f.y) < f.r + 60)) continue; this.falls.push({ i, t: 0 }); return; }
    }
    // —— 发条车和小火车 ——
    kick(a, dx, dy, m, leg, mul) { if (a.run || a.cd > 0) return false; if (Math.abs(dx) >= Math.abs(dy)) { a.dx = Math.sign(dx) || 1; a.dy = 0; } else { a.dx = 0; a.dy = Math.sign(dy); } a.run = 0.001; a.ran = 0; a.back = 0; a.idle = 0; a.foe = 0; a.m = m; a.leg = leg; a.mul = mul; a.hit = []; this.S.kicks++; this.snd('car_go', a.x); this.fx('puff', a.x, a.y, 18, 0.25); return true; }
    halt(a) { a.run = 0; a.idle = 0; a.foe = 0; a.cd = TUNE.carGap; this.fx('puff', a.x + a.dx * 18, a.y + a.dy * 18, 20, 0.25); }
    spitCar(f) { if (this.cars.length >= 4) { const i = this.cars.findIndex((a) => !a.run); if (i >= 0) { this.fx('puff', this.cars[i].x, this.cars[i].y, 24, 0.3); this.cars.splice(i, 1); } } this.snd('box_spit', f.x); this.cars.push({ x: f.x, y: f.y, dx: f.dx, dy: f.dy, run: 0.001, ran: 0, back: 0, foe: 1, cd: 0, hit: [], m: 0, leg: 2, mul: 1, n: ++this.ids }); this.shake(2); }
    runCars(dt) {
      const p = this.p; for (const a of this.cars) {
        if (a.cd > 0) a.cd -= dt; if (!a.run) { if (a.home && !this.cell.done && (a.idle = (a.idle || 0) + dt) > TUNE.carHome) { const x = a.home[0] - a.x, y = a.home[1] - a.y, s = Math.min(TUNE.carHomeV * dt, hyp(x, y)); if (Math.abs(x) <= 3 && Math.abs(y) <= 3) { a.x = a.home[0]; a.y = a.home[1]; } else if (s > 0.2) { const h = Math.abs(x) > 3 && !this.blocked(a.x + Math.sign(x) * s, a.y, TUNE.carR * 0.6); if (h) { a.x += Math.sign(x) * Math.min(s, Math.abs(x)); a.dx = Math.sign(x); a.dy = 0; } else if (!this.blocked(a.x, a.y + Math.sign(y) * s, TUNE.carR * 0.6)) { a.y += Math.sign(y) * Math.min(s, Math.abs(y)); a.dx = 0; a.dy = Math.sign(y) || 1; } } } continue; } // 停一会儿，慢慢开回原来的地方
        a.run += dt; if (a.back > 0) { a.back -= dt; const v = TUNE.carV * 0.55 * dt; if (a.back <= 0 || this.blocked(a.x - a.dx * v, a.y - a.dy * v, TUNE.carR * 0.6)) { this.halt(a); continue; } a.x -= a.dx * v; a.y -= a.dy * v; continue; } const s = TUNE.carV * dt * (a.foe && this.watchT > 0 ? TUNE.watchSlow : 1), nx = a.x + a.dx * s, ny = a.y + a.dy * s, inside = this.blocked(a.x, a.y, TUNE.carR * 0.6);
        if (nx < 14 || ny < 14 || nx > W - 14 || ny > H - 14 || (!inside && this.blocked(nx, ny, TUNE.carR * 0.6))) { this.crackAt(a.x + a.dx * 34, a.y + a.dy * 34); this.shake(2); this.snd('car_hit', a.x); this.fx('puff', a.x + a.dx * 18, a.y + a.dy * 18, 20, 0.25); a.foe = 0; if (a.ran > 60) a.back = TUNE.carBack; else this.halt(a); continue; }
        a.x = nx; a.y = ny; a.ran += s; const d = hyp(p.x - a.x, p.y - a.y); if (a.foe) { this.amber.push({ k: 'line', x: a.x, y: a.y, x2: a.x + a.dx * this.reach(a.x, a.y, a.dx, a.dy, TUNE.carR, 1200, 1)[0], y2: a.y + a.dy * this.reach(a.x, a.y, a.dx, a.dy, TUNE.carR, 1200, 1)[0], w: TUNE.carR }); if (d < TUNE.carR + TUNE.herR) this.hitHer({ kind: 'car' }); } else if (d < 36 && (p.x - a.x) * a.dx + (p.y - a.y) * a.dy > 0) { this.halt(a); continue; } // 自己打的车不会撞她，到脚边就停
        if (this.rail && this.rail.at.some((q) => hyp(q[0] - a.x, q[1] - a.y) < 40)) { this.halt(a); continue; }
        const b = this.cars.find((q) => q !== a && !q.run && q.cd <= 0 && hyp(q.x - a.x, q.y - a.y) < TUNE.carR * 1.9 && (q.x - a.x) * a.dx + (q.y - a.y) * a.dy > 0); if (b) { const fo = a.foe; this.kick(b, a.dx, a.dy, a.m, a.leg, a.mul); b.hit = a.hit || []; if (fo) b.foe = 1; this.halt(a); continue; }
        if (!a.foe) for (const f of this.foes) if (f.hp > 0 && !this.out(f) && f.z < 30 && !a.hit.includes(f.id) && hyp(f.x - a.x, f.y - a.y) < TUNE.carR + f.r) {
          a.hit.push(f.id); if (a.ran < TUNE.carRun) { a.back = 0.2; this.fx('tick', a.x, a.y, 16, 0.15); break; } this.S.carHits++; f.th = this.t; this.snd('car_hit', a.x); const dmg = this.tinny(f) ? f.hp : (f.boss ? TUNE.bossCar : TUNE.carDmg) * Math.min(2, a.mul); this.touch(f, dmg, a.m, a.leg); this.hurtFoe(f, dmg, a.m, a.leg, a.dx * 2.4, a.dy * 2.4); if (this.on('boom')) this.blast(f.x, f.y, TUNE.boomR + 10, dmg * TUNE.boomDmg, a.m | B.boom, a.leg, f); this.shake(3);
          if (f.hp > 0 && !(f.boss && (f.st === 'open' || f.safe > this.t))) { this.stun(f, f.boss ? TUNE.bossCrash : TUNE.carStun, 1); if (f.boss) f.safe = this.t + TUNE.bossCrash + TUNE.bossSafe; } if (f.boss) { a.back = 0.4; break; }
        }
      }
    }
    crackAt(x, y) { if (this.tileAt(x, y) === CRATE) this.crack((y / T | 0) * CO + (x / T | 0)); }
    stun(f, t, why) { f.st = 'open'; f.t = 0; f.openD = t; f.openT = 0; f.mk = []; f.st2 = ''; f.beam = 0; f.z = 0; f.wait = 0; f.k = 0; f.crash = why || 0; }
    railAt(s) { const r = this.rail; s = ((s % r.L) + r.L) % r.L; for (const q of r.seg) if (s < q[4] + q[5]) { const u = (s - q[4]) / q[5]; return [q[0] + (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * u, Math.sign(q[2] - q[0]), Math.sign(q[3] - q[1])]; } return [r.P[0][0], r.P[0][1], 1, 0]; }
    runTrain(dt) {
      const r = this.rail, p = this.p; if (!r) return; const go = r.left > 0 ? TUNE.trainV * (this.watchT > 0 ? TUNE.watchSlow : 1) * Math.min(1, 0.25 + r.left / 90) : 0; r.v += (go - r.v) * Math.min(1, dt * 6); if (r.left > 0) { r.left -= r.v * dt; if (r.left <= 0) { r.left = 0; r.v = 0; this.snd('car_hit', r.at[0][0]); } } r.s = (r.s + r.v * dt) % r.L; r.at = [0, 1, 2].map((k) => this.railAt(r.s - k * TUNE.trainLen)); const [lx, ly, dx, dy] = r.at[0];
      if (go) { let s = r.s + 16, left = Math.min(r.left, TUNE.trainV * TUNE.trainSee); while (left > 1) { const a = this.railAt(s), q = r.seg.find((e) => ((s % r.L) + r.L) % r.L < e[4] + e[5]), l = Math.max(1, Math.min(left, q[4] + q[5] - ((s % r.L) + r.L) % r.L)); this.amber.push({ k: 'line', x: a[0], y: a[1], x2: a[0] + a[2] * l, y2: a[1] + a[3] * l, w: 20 }); s += l + 0.01; left -= l; } }
      if (!this.cell.done) r.at.forEach((q, k) => { const x = p.x - q[0], y = p.y - q[1], d = hyp(x, y) || 1; if (d < 24 + TUNE.herR) { if (!k && r.v > 60 && x * dx + y * dy > d * 0.25) this.hitHer({ kind: 'train' }); this.shift(p, x / d * (24 + TUNE.herR - d), y / d * (24 + TUNE.herR - d)); } }); // 车头撞人，车厢只是挡路
      if (r.v > 60) for (const f of this.foes) if (f.hp > 0 && f.st !== 'hide' && !f.fly && f.z < 20 && !(f.trT > this.t) && hyp(f.x - lx, f.y - ly) < 22 + f.r) { f.trT = this.t + 1; f.th = this.t; this.S.trainHits++; const sx = (f.x - lx) * -dy + (f.y - ly) * dx > 0 ? 1 : -1; this.hurtFoe(f, this.tinny(f) ? f.hp : TUNE.trainDmg, r.m || 0, 2, dx * 1.5 - dy * sx * 2.4, dy * 1.5 + dx * sx * 2.4); this.snd('car_hit', lx); if (f.hp > 0) this.stun(f, TUNE.carStun, 1); this.shake(2); }
      for (const c of this.shots) if (c.st === 'lie') { if (c.ride) { const q = r.at[c.ride]; c.x = q[0] + c.rx; c.y = q[1] + c.ry; } else if (hyp(c.x - lx, c.y - ly) < 26) this.board(c); }
    }
    wind(m, leg) { const r = this.rail; if (!r || r.left > 0) return false; r.left = r.L; r.m = m; r.leg = leg; this.S.kicks++; this.snd('car_go', r.at[0][0]); this.shake(2); return true; } // 给小火车上发条
    board(c) { c.ride = 1 + c.id % 2; c.rx = (c.id * 7 % 5 - 2) * 5; c.ry = (c.id * 3 % 5 - 2) * 4; this.S.rides++; }
    // —— 她挨打 ——
    hitHer(f) {
      if (this.over) return; if (this.enterT < 0.5) this.S.early++; const p = this.p; if (p.inv > 0 || this.enterT < 0.5) return;
      if (this.on('shell') && p.shell <= 0) { p.shell = TUNE.shellCd; p.inv = 0.7; this.count(B.shell, 2); this.fx('shell', p.x, p.y, 60, 0.35); this.shake(3); for (let i = 0; i < TUNE.shellN; i++) this.toss(p, i / TUNE.shellN * PI2, 0.6, B.shell, false, 0); return; }
      p.inv = TUNE.hurtInv; const k = f && f.kind || 'shot'; this.S.hurt++; this.S.by[k] = (this.S.by[k] || 0) + 1; this.stop(TUNE.stopHurt); this.shake(8); this.fx('hurt', p.x, p.y, 40, 0.3); p.hurtT = 0.3; if (!this.box) p.hp--; if (p.hp <= 0) { this.over = '输'; this.overT = 0; }
    }
    foeShot(x, y, vx, vy) { if (this.bad.length >= TUNE.maxFoeShot) this.bad.shift(); const k = TUNE.floorShot[this.floorN - 1]; this.bad.push({ x, y, vx: vx * k, vy: vy * k, r: 7, t: 0, n: 0, id: ++this.ids }); if (this.bad.length > this.S.maxFoeShot) this.S.maxFoeShot = this.bad.length; }
    // —— 丢 ——
    volley(own, dx, dy, mul, bits, real) {
      const a = Math.atan2(dy, dx), L = [[a, mul, bits, real]]; if (this.on('three')) for (const s of [-1, 1]) L.push([a + s * TUNE.threeA, mul * TUNE.threeDmg, bits | B.three, false]);
      if (this.on('four')) for (const e of L.slice()) for (const q of [1, 2, 3]) L.push([e[0] + q * Math.PI / 2, e[1] * TUNE.fourDmg, e[2] | B.four, false]);
      let prev = null; const key = own === this.p ? 'p' : own === this.pet ? 'q' : 't'; for (const [an, m, b, re] of L) { const c = this.toss(own, an, m, b, re, 0); if (!c) continue; if (this.on('thread')) c.link = prev || (this.thing.hand === 1 ? own : this.links[key]); if (!prev) this.links[key + '0'] = c; prev = c; } this.links[key] = this.links[key + '0'];
    }
    toss(own, a, mul, bits, real, gen, x, y) {
      const S = this.shots, th = this.thing; if (S.length >= TUNE.maxShot) { let i = S.findIndex((c) => !c.real && c.st === 'lie'); if (i < 0) i = S.findIndex((c) => !c.real); if (i < 0 || (!real && gen)) return null; S[i].dead = true; S.splice(i, 1); }
      const big = this.on('big'), sm = gen ? 0.7 : 1, v = th.v * (big ? TUNE.bigV : 1), ln = this.on('long') ? TUNE.longHalf * th.r / 9 : 0;
      const c = { id: ++this.ids, own: own === this.pet ? 1 : own === this.twin ? 2 : 0, real, gen, bits, dm: 0, x: x ?? own.x, y: y ?? own.y, a, v, vx: Math.cos(a) * v, vy: Math.sin(a) * v, br: th.r * sm, r: th.r * sm * (big ? TUNE.bigR : 1), half: Math.max(th.half, ln * (big ? 1.5 : 1)) * (gen ? 0.6 : 1), mul: mul * (big ? TUNE.bigDmg : 1), st: 'go', age: 0, life: gen ? TUNE.splitLife : th.life, hit: [], left: 1, bn: this.on('bounce') ? TUNE.bounceN : 0, mir: TUNE.mirrorN, wf: 1, again: false, cut: false, sug: false, orb: 0, link: null, lie: 0, nh: 0, ride: 0, look: 0, bite: 0, biteT: 0, more: false, twin: 0, a0: 0, chase: 0 };
      if (real) { this.look = ((this.look ?? -1) + 1) % 8; c.look = this.look; } else c.look = c.id * 5 % 8;
      if (!gen) { c.vx += this.p.vx * TUNE.carry; c.vy += this.p.vy * TUNE.carry; } if (this.on('orbit') && !gen) { c.orb = 6.2832; c.rad = 18; c.a0 = a; } S.push(c); if (S.length > this.S.maxShot) this.S.maxShot = S.length; return c;
    }
    recall() {
      const L = [], th = this.thing; this.calls = (this.calls || 0) + 1; for (const c of this.shots) if (c.st === 'lie') { c.own = this.nearer(c); c.st = 'ret'; c.ride = 0; this.leg(c); c.age = 0; c.spd = 60; c.call = this.calls; c.left = this.on('pierce') || th.mass >= 5 ? 99 : 1; c.bn = this.on('bounce') ? TUNE.bounceN : 0; const P = this.retLine(c, 20); L.push([c, (P.length - 2) * 20 + hyp(P[P.length - 1][0] - P[P.length - 2][0], P[P.length - 1][1] - P[P.length - 2][1])]); }
      // 排好谁先到：近的先到、隔得开，远的飞得更快、一个接一个越来越密，最后一块干脆地到手
      const n = L.length; L.sort((a, b) => a[1] - b[1]); for (const q of L) q[0].many = n; if (n) { const far = L[n - 1][1], T1 = Math.min(TUNE.retMost, 0.2 + far / (th.retV * 1.6) + n * 0.003), T0 = Math.min(T1, 0.14 + L[0][1] / (th.retV * 1.4)), ac = TUNE.retAcc; L.forEach(([c, l], i) => { const t = n > 1 ? T0 + (T1 - T0) * (1 - (1 - i / (n - 1)) ** 1.7) : T1, q = t * t - 2 * l / ac; c.vr = Math.max(180, Math.min(1500, ac * (t - (q > 0 ? Math.sqrt(q) : 0)))); }); }
      this.S.recalls++; this.p.openT = TUNE.plateOutT; this.p.openLeg = 1; this.p.retT = 0.5; this.fx('call', this.p.x, this.p.y, 46, 0.3); return n;
    }
    leg(c) { c.hit.length = 0; c.dm = 0; c.again = false; c.cut = false; c.sug = false; c.nh = 0; c.spent = false; c.aim = 0; c.over = 0; c.orbed = false; c.via = 0; c.bite = 0; c.biteT = 0; }
    swirl(x, y, o) { const dx = o.x - x, dy = o.y - y, d = hyp(dx, dy) || 1, q = TUNE.retA * Math.max(0, Math.min(1, (d - TUNE.retIn) / (TUNE.retFar - TUNE.retIn))), cs = Math.cos(q), sn = Math.sin(q), a = dx / d, b = dy / d; return [a * cs + b * sn, b * cs - a * sn, d]; } // 收回的弯路：离得越远越往旁边偏，永远顺时针
    retLine(c, step = 26) { const o = this.nearer(c) === 2 ? this.twin : this.who(c), L = [[c.x, c.y]]; let x = c.x, y = c.y; for (let i = 0; i < 48; i++) { const [a, b, d] = this.swirl(x, y, o); if (d < step) break; x += a * step; y += b * step; L.push([x, y]); } L.push([o.x, o.y]); return L; } // 现在收的话会走哪条路
    // —— 命中 ——
    count(m, leg) { const n = this.S.n[leg]; for (const it of ITEMS) if (m & it.bit) n[it.id] = (n[it.id] || 0) + 1; const M = this.S.mix; if (M && (m & (m - 1))) for (let i = 0; i < 24; i++) if (m >> i & 1) for (let j = i + 1; j < 24; j++) if (m >> j & 1) { const k = i * 24 + j; M[k] = (M[k] || 0) + 1; } }
    hurtFoe(f, dmg, m, leg, dx = 0, dy = 0, light) {
      if (f.hp <= 0) return; if (this.watchT > 0) m |= B.watch; if (m & B.home && f.sniff > 0) dmg *= TUNE.sniffMul; if (f.st === 'open') dmg *= f.crash && !f.boss ? TUNE.crashMul : TUNE.openMul; f.hp -= dmg; f.fl = 1; this.count(m, leg); const S = this.S; if (leg === 0) S.dmgGo += dmg; else if (leg === 1) S.dmgRet += dmg; else S.dmgOther += dmg;
      if (!light) { if (this.charge < TUNE.chargeHits && !(m & B.splash) && this.watchT <= 0 && ++this.charge === TUNE.chargeHits && this.has & (B.watch | B.splash)) this.snd('charged'); const k = f.boss ? 14 : f.sp || f.kind === 'bunny' ? 95 : 0; f.kx += dx * k; f.ky += dy * k; this.stop(TUNE.stopHit); this.fx(leg === 1 ? 'back' : 'hit', f.x, f.y, f.r, 0.16, { a: Math.atan2(dy, dx), m }); }
      if (f.hp <= 0) this.kill(f, m, leg);
    }
    touch(f, dmg, m, leg) { // 所有从她来的伤害都带着冰和辣：茶点、糖丝、糖浆、爆炸、碟子、小车都一样
      if (this.on('ice') && f.iceSafe <= 0 && f.iceT <= 0 && ++f.ice >= TUNE.iceN) { f.ice = 0; f.iceT = TUNE.iceT; this.count(m | B.ice, leg); this.fx('ice', f.x, f.y, f.r + 8, 0.3); }
      if (this.on('hot')) { f.hotD = Math.max(f.hotT > 0 ? f.hotD : 0, dmg * TUNE.hotDmg); f.hotT = TUNE.hotT; f.hotM = m | B.hot; f.hotL = leg; }
    }
    kill(f, m, leg) {
      f.hp = 0; this.S.kills++; if (this.t - (f.th ?? -9) < 3) this.S.themed++; /* 三秒内撞晕过、被车撞过、被镜子拐来的茶点打过 */ this.stop(TUNE.stopKill); this.shake(f.boss ? 10 : 2.5); this.fx('kill', f.x, f.y, f.r * 2, 0.4, { kind: f.kind }); const k = R.K[f.kind]; if (k.die) k.die(this, f);
      if (f.hotT > 0) for (const g of this.foes) if (g.hp > 0 && hyp(g.x - f.x, g.y - f.y) < TUNE.hotR + g.r) { g.hotT = TUNE.hotT; g.hotD = Math.max(g.hotD, f.hotD); g.hotM = f.hotM; g.hotL = f.hotL; }
      if (f.boss) { this.marks = []; this.bad = []; for (const a of this.cars) if (a.foe) a.foe = 0; for (const g of this.foes) if (!g.boss && g.hp > 0) { g.hp = 0; this.fx('kill', g.x, g.y, g.r * 2, 0.4, { kind: g.kind }); } }
    }
    blast(x, y, r, dmg, m, leg, skip) {
      if (++this.booms > TUNE.maxBoom) return; this.fx('boom', x, y, r, 0.25); for (const f of this.foes) if (f !== skip && f.hp > 0 && !this.out(f) && hyp(f.x - x, f.y - y) < r + f.r) { const d = hyp(f.x - x, f.y - y) || 1; this.touch(f, dmg, m, leg); this.hurtFoe(f, dmg, m, leg, (f.x - x) / d * 0.5, (f.y - y) / d * 0.5, true); }
      for (const c of this.crates.slice()) if (hyp(cx(c.i) - x, cy(c.i) - y) < r + 26) this.crack(c.i); for (const a of this.cars) if (!a.run && hyp(a.x - x, a.y - y) < r + TUNE.carR) this.kick(a, a.x - x, a.y - y, m, leg, 1); if (this.rail && this.rail.at.some((q) => hyp(q[0] - x, q[1] - y) < r + 20)) this.wind(m, leg);
    }
    puddle(x, y, r, dmg, m, leg, shoe) { if (this.pud.length >= TUNE.maxPuddle) this.pud.shift(); this.pud.push({ x, y, r, dmg, m, leg, t: 0, shoe, n: ++this.ids }); this.snd(shoe ? 'sugar' : 'syrup', x); }
    bits(c) { return c.bits | c.dm | (c.sug ? B.shoes : 0); }
    guard(f, ux, uy) { return f.st !== 'open' && f.st !== 'pad' && f.iceT <= 0 && (((f.kind === 'tin' || f.kind === 'post') && ux * f.fx + uy * f.fy < -0.6) || (f.kind === 'robe' && ux * f.fx + uy * f.fy < -0.5)); } // 正面打不动的：铁皮兵和旧衣柜
    strike(c, f, d0) {
      const back = c.st === 'ret', leg = back ? 1 : 0, th = this.thing, heavy = th.mass >= 5, froze = f.iceT > 0 && !f.boss; c.hit.push(f.id); c.nh++; let m = c.bits | c.dm;
      if (this.on('big') && d0 > c.br + f.r) m |= B.big; if (this.on('long') && d0 > c.r + f.r) m |= B.long; if (c.nh > 1 && this.on('pierce')) m |= B.pierce; if (c.sug) m |= B.shoes;
      const V = hyp(c.vx, c.vy) || 1, ux = c.vx / V, uy = c.vy / V, dmg = (back ? th.retDmg : th.dmg) * c.mul * (c.sug ? TUNE.shoeDmg : 1) * (!back && this.tinny(f) && f.st !== 'open' ? TUNE.backMul : 1); if (c.via) { this.S.mirrorHits++; f.th = this.t; }
      if (!heavy && this.guard(f, ux, uy)) { this.fx('block', f.x + f.fx * f.r, f.y + f.fy * f.r, 16, 0.18); f.block = 0.15; if (this.on('boom') && dmg > 0) this.blast(c.x, c.y, TUNE.boomR + c.r, dmg * TUNE.boomDmg, m | B.boom, leg, f); if (!back) { c.vx *= -0.55; c.vy *= -0.55; c.orb = 0; c.life = 0.16; c.spent = true; } else c.left--; return; }
      if (dmg > 0) {
        if (this.on('boom')) m |= B.boom; this.touch(f, dmg, m, leg); this.hurtFoe(f, dmg, m, leg, ux * Math.min(3, Math.sqrt(th.mass)), uy * Math.min(3, Math.sqrt(th.mass))); if (this.on('boom')) this.blast(f.x, f.y, TUNE.boomR + c.r, dmg * TUNE.boomDmg, m | B.boom, leg, f);
        if (froze && f.hp > 0 && !f.slide) { f.slide = { x: ux, y: uy, hit: [f.id], m: m | B.ice, leg }; f.iceT = Math.max(f.iceT, 1.2); f.kx = f.ky = 0; this.count(m | B.ice, leg); this.snd('block', f.x); }
        if (this.on('syrup')) this.puddle(c.x, c.y, TUNE.syrupR + c.r, dmg, m | B.syrup, leg);
        if (this.on('whirl') && this.whirls.length < TUNE.maxWhirl && !this.whirls.some((w) => hyp(w.x - c.x, w.y - c.y) < 110)) { this.whirls.push({ x: c.x, y: c.y, t: 0, m: m | B.whirl, leg, got: [] }); }
        if (this.on('split') && !c.gen && !c.cut) { c.cut = true; this.snd('split', c.x); const a = Math.atan2(uy, ux); for (let i = 0; i < TUNE.splitN; i++) { const q = this.toss(this.who(c), a + Math.PI / 4 + i / TUNE.splitN * PI2, c.mul * TUNE.splitDmg / (this.on('big') ? TUNE.bigDmg : 1), (m & ~B.boom) | B.split, false, 1, c.x, c.y); if (q) { q.hit.push(f.id); q.link = this.on('thread') ? c : null; } } }
      }
      if (c.more) return; c.left--; if (this.on('wave') && !c.bite) { c.bite = 1; c.biteT = TUNE.biteT; c.left = Math.max(1, c.left); return; } if (c.bn > 0) { const g = this.closest(c, TUNE.bounceR); if (g) { c.bn--; this.snd('bounce', c.x); c.dm |= B.bounce; c.orb = 0; c.left = Math.max(1, c.left); const x = g.x - c.x, y = g.y - c.y, d = hyp(x, y) || 1; if (back) { c.aim = g.id; c.aimT = 0.5; } else { c.vx = x / d * c.v; c.vy = y / d * c.v; c.life = Math.max(c.life, TUNE.bounceLife); } return; } }
      if (!back && c.orb > 0) { c.left = 1; return; }
      if (!back && !this.on('pierce') && !heavy) { c.spent = true; c.orb = 0; c.vx = ux * c.v; c.vy = uy * c.v; c.life = th.behind; }
    }
    closest(c, R0) { let b = null, bd = R0; for (const f of this.foes) if (f.hp > 0 && !this.out(f) && !c.hit.includes(f.id)) { const d = hyp(f.x - c.x, f.y - c.y); if (d < bd) { bd = d; b = f; } } return b; }
    land(c) {
      if (this.on('back') && !c.again) { c.again = true; c.spent = false; c.left = 1; c.hit.length = 0; c.dm |= B.back; this.snd('turn', c.x); const o = this.who(c), x = o.x - c.x, y = o.y - c.y, d = hyp(x, y) || 1; c.vx = x / d * c.v; c.vy = y / d * c.v; c.life = Math.min(TUNE.backT, d / c.v * 0.8); c.orb = 0; if (c.life > 0.03) return; }
      c.st = 'lie'; c.lie = 0; c.x = Math.max(8, Math.min(W - 8, c.x)); c.y = Math.max(8, Math.min(H - 8, c.y)); const desk = this.thing.over; this.fx(desk ? 'desk' : 'crumb', c.x, c.y, desk ? 40 : 10, desk ? 0.35 : 0.2); if (desk) { this.shake(3); this.snd('desk_land', c.x); } if (this.on('syrup')) this.puddle(c.x, c.y, TUNE.syrupR + c.r, this.thing.dmg * c.mul, this.bits(c) | B.syrup, 0);
    }
    moveShot(c, dt) {
      const o = this.who(c), th = this.thing; c.age += dt; if (c.biteT > 0 && (c.biteT -= dt) <= 0) c.hit.length = 0;
      if (c.st === 'lie') { c.lie += dt; if (c.lie > 0.15 && hyp(this.p.x - c.x, this.p.y - c.y) < TUNE.pickR + c.r - th.r) return this.take(c); if (!c.real && c.lie > TUNE.lieT) c.dead = true; return; }
      if (c.st === 'go') {
        if (c.orb > 0) {
          c.orb -= TUNE.orbitW * dt; c.rad = Math.min(TUNE.orbitR, c.rad + 300 * dt); c.a += TUNE.orbitW * dt; c.dm |= B.orbit; const rr = c.rad + (this.on('wave') ? Math.sin(c.age * TUNE.waveW) * 26 : 0), nx = o.x + Math.cos(c.a) * rr, ny = o.y + Math.sin(c.a) * rr; if (this.on('wave')) c.dm |= B.wave; c.vx = (nx - c.x) / dt; c.vy = (ny - c.y) / dt; const V = hyp(c.vx, c.vy); if (V > 700) { c.vx *= 700 / V; c.vy *= 700 / V; } c.x += c.vx * dt; c.y += c.vy * dt;
          if (this.on('bounce') && c.bn > 0 && (c.x < 6 || c.y < 6 || c.x > W - 6 || c.y > H - 6)) { c.orb = 0; c.bn--; c.dm |= B.bounce; const a = Math.atan2(o.y - c.y, o.x - c.x) + 0.5; c.vx = Math.cos(a) * c.v; c.vy = Math.sin(a) * c.v; c.life = TUNE.bounceLife; } c.x = Math.max(3, Math.min(W - 3, c.x)); c.y = Math.max(3, Math.min(H - 3, c.y));
          if (this.on('home') && c.rad > 60) { const f = this.closest(c, 150); if (f) { c.orb = 0; const [X, Y] = this.round(f, c), a = Math.atan2(Y - c.y, X - c.x); c.vx = Math.cos(a) * c.v; c.vy = Math.sin(a) * c.v; c.life = 0.4; c.dm |= B.home; } } if (c.orb <= 0 && c.life === th.life) { c.vx = Math.cos(c.a0) * c.v; c.vy = Math.sin(c.a0) * c.v; c.hit.length = 0; } return;
        }
        c.life -= dt; if (this.on('home') && !c.spent) { const f = this.closest(c, TUNE.homeR); if (f) { const [x, y] = this.round(f, c); this.turn(c, x, y, TUNE.homeTurn * dt, B.home); c.life = Math.max(c.life, 0.05); if (!c.chase) { c.chase = 1; c.life += 0.3; } } }
        let vx = c.vx, vy = c.vy; if (this.on('wave') && !c.spent) { const q = c.wf * TUNE.waveA * Math.cos(c.age * TUNE.waveW), cs = Math.cos(q), sn = Math.sin(q); vx = c.vx * cs - c.vy * sn; vy = c.vx * sn + c.vy * cs; if (c.age > 0.07) c.dm |= B.wave; }
        let nx = c.x + vx * dt, ny = c.y + vy * dt, t = this.tileAt(nx, ny); if (th.over && t === -1) { if (Math.abs(c.vx) < Math.abs(c.vy) * 0.5) nx = Math.max(6, Math.min(W - 6, nx)); else if (Math.abs(c.vy) < Math.abs(c.vx) * 0.5) ny = Math.max(6, Math.min(H - 6, ny)); t = this.tileAt(nx, ny); } if (th.over && t > 0 && t !== MZ && t !== MN) { if (t === CRATE) this.crack((ny / T | 0) * CO + (nx / T | 0), 9); t = 0; } // 茶桌从行李箱上面飞过去，木箱一路撞碎
        if (t === MZ || t === MN) { const q = this.cross(t, c.x, c.y, nx, ny); if (q) { if (c.mir-- <= 0) { this.land(c); return; } [c.vx, c.vy] = this.flip(t, c.vx, c.vy);[vx, vy] = this.flip(t, vx, vy); c.wf *= -1; nx = q[0] + vx * 0.002; ny = q[1] + vy * 0.002; if (!c.spent) { c.life = Math.max(c.life, TUNE.mirrorLife); c.hit.length = 0; } if (!c.via && !c.spent && !c.gen && c.twin !== 1) { const w = this.toss(this.who(c), 0, c.mul * TUNE.twinDmg / (this.on('big') ? TUNE.bigDmg : 1), c.bits, false, 0, q[0] - c.vx * 0.004, q[1] - c.vy * 0.004); if (w) { const [ax, ay] = this.flip(t, c.vx, c.vy); w.vx = ax; w.vy = ay; w.orb = 0; w.twin = 1; w.via = 1; w.life = TUNE.mirrorLife * 0.7; w.dm = c.dm; w.hit = c.hit.slice(); w.x = q[0] + ax * 0.006; w.y = q[1] + ay * 0.006; } } c.via = 1; this.S.mirror++; this.fx('glint', q[0], q[1], 26, 0.25); } }
        else if (t !== 0) {
          const hx = this.solid(nx, c.y), hy = this.solid(c.x, ny); if (t === CRATE && !c.spent) { this.crack((ny / T | 0) * CO + (nx / T | 0), th.mass >= 5 ? 9 : 1); if (this.on('boom')) this.blast(c.x, c.y, TUNE.boomR + c.r, th.dmg * c.mul * TUNE.boomDmg, this.bits(c) | B.boom, 0); }
          if (c.bn > 0 && !c.spent) { c.bn--; this.snd('bounce', c.x); c.dm |= B.bounce; c.hit.length = 0; if (hx || !hy) c.vx *= -1; if (hy || !hx) c.vy *= -1; c.life = Math.max(c.life, TUNE.bounceLife); } else this.land(c); return;
        }
        c.x = nx; c.y = ny; if (this.rail && !c.spent) for (const q of this.rail.at) if (hyp(q[0] - c.x, q[1] - c.y) < (th.over ? c.r : 26)) { this.wind(this.bits(c), 0); if (th.over) continue; this.land(c); if (c.st === 'lie') this.board(c); return; } if (c.life <= 0) this.land(c); return;
      }
      // 回来
      c.spd = Math.min(c.vr * (this.on('quick') ? TUNE.quickRet : 1), c.spd + TUNE.retAcc * dt); if (this.on('quick')) c.dm |= B.quick; let [ax, ay, d] = this.swirl(c.x, c.y, o);
      if (c.orbed) { c.orb -= dt; c.rad += (TUNE.orbitR * 0.8 - c.rad) * Math.min(1, dt * 10); c.a += TUNE.orbitW * 1.9 * dt; const rr = c.rad + (this.on('wave') ? Math.sin(c.age * TUNE.waveW) * 22 : 0), nx = o.x + Math.cos(c.a) * rr, ny = o.y + Math.sin(c.a) * rr; c.vx = (nx - c.x) / dt; c.vy = (ny - c.y) / dt; c.x = nx; c.y = ny; if (c.orb <= 0) this.take(c); return; }
      if (c.over > 0) { c.over -= dt; c.x += c.vx * dt; c.y += c.vy * dt; if (c.over <= 0) { c.hit.length = 0; c.left = this.on('pierce') ? 99 : 1; } return; }
      if (c.age < 2.4) {
        if (c.aim) { const f = this.foes.find((q) => q.id === c.aim && q.hp > 0); c.aimT -= dt; if (!f || c.aimT <= 0 || c.hit.includes(c.aim)) c.aim = 0; else { const e = hyp(f.x - c.x, f.y - c.y) || 1; ax = (f.x - c.x) / e; ay = (f.y - c.y) / e; } }
        else if (this.on('home') && c.left > 0 && c.age < 1.2) { const f = this.closest(c, TUNE.homeR); if (f) { const [X, Y] = this.round(f, c), e = hyp(X - c.x, Y - c.y) || 1; ax = ax * 0.35 + (X - c.x) / e * 0.9; ay = ay * 0.35 + (Y - c.y) / e * 0.9; const q = hyp(ax, ay) || 1; ax /= q; ay /= q; c.dm |= B.home; } }
        if (this.on('wave') && d > 60) { const q = TUNE.waveA * Math.cos(c.age * TUNE.waveW + 0.6), cs = Math.cos(q), sn = Math.sin(q);[ax, ay] = [ax * cs - ay * sn, ax * sn + ay * cs]; if (c.age > 0.07) c.dm |= B.wave; }
      } else { ax = (o.x - c.x) / d; ay = (o.y - c.y) / d; }
      c.vx = ax * c.spd; c.vy = ay * c.spd; c.x += c.vx * dt; c.y += c.vy * dt;
      if (d < Math.max(16, c.spd * dt * 1.1) + (this.on('orbit') && !c.orbed ? 40 : 0) && !c.aim) {
        if (this.on('back') && !c.again) { c.again = true; c.dm |= B.back; c.over = TUNE.backT; this.snd('turn', c.x); c.hit.length = 0; c.left = this.on('pierce') ? 99 : 1; return; }
        if (this.on('orbit') && !c.orbed) { c.orbed = true; c.orb = TUNE.orbitBack; c.rad = d; c.a = Math.atan2(c.y - o.y, c.x - o.x); c.dm |= B.orbit; c.hit.length = 0; c.left = Math.max(1, c.left); return; }
        this.take(c);
      }
    }
    who(c) { return c.own === 1 ? this.pet : c.own === 2 && this.twin ? this.twin : this.p; }
    nearer(c) { return this.twin && c.own !== 1 && hyp(this.twin.x - c.x, this.twin.y - c.y) < hyp(this.p.x - c.x, this.p.y - c.y) ? 2 : c.own === 1 ? 1 : 0; } // 有镜子里的她时，茶点飞向近的那一个
    out(f) { return f.st === 'hide' || (f.kind === 'plane' && (f.st === 'walk' || f.st === 'tell') && this.thing.mass < 5 && !f.slide); } // 打不到：钻进镜子里的，飞在高处的
    turn(c, x, y, k, bit) { const a = Math.atan2(c.vy, c.vx), b = Math.atan2(y - c.y, x - c.x); let e = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (Math.abs(e) > 0.04) c.dm |= bit; e = Math.max(-k, Math.min(k, e)); const V = hyp(c.vx, c.vy); c.vx = Math.cos(a + e) * V; c.vy = Math.sin(a + e) * V; }
    take(c) { c.dead = true; if (c.real) this.p.hand = Math.min(this.thing.hand, this.p.hand + 1); const o = this.who(c); this.p.gotT = this.t; const last = c.st === 'ret' && !this.shots.some((q) => q !== c && !q.dead && q.st === 'ret' && q.call === c.call); if (c.st === 'ret') { this.S.takes.push([this.t, c.call]); if (this.S.takes.length > 400) this.S.takes.shift(); } this.fx('take', o.x, o.y, 14, 0.14, { own: c.own }); if (last && c.own !== 1) { const n = c.many || 1; this.fx('last', o.x, o.y, 30, 0.3, { count: n }); this.stopT = Math.max(this.stopT, TUNE.stopLast * Math.min(1, 0.3 + n / 9)); this.stopLast = this.t; if (n >= TUNE.hushMin) this.hushT = TUNE.hush; this.shake(1.6 + Math.min(3, n * 0.16)); this.p.lastT = 0.16; } }
    // —— 一步 ——
    step(dt, inp = {}) {
      this.clock += dt; if (inp.keys) for (const k of inp.keys) { this.keys.push({ k, t: this.clock }); if (this.keys.length > 16) this.keys.shift(); } if (this.wild && !this.over) R.Wild.keys(this, inp);
      if (this.over) { this.t += dt; this.overT = (this.overT || 0) + dt; for (const e of this.fxs) e.t += dt; return; } const p = this.p;
      if (inp.fx || inp.fy) { p.bufX = inp.fx; p.bufY = inp.fy; p.buf = TUNE.buffer; } if (inp.back && !p.backWas) p.retBuf = TUNE.buffer; p.backWas = inp.back; if (inp.act && !p.actWas) p.actBuf = TUNE.buffer; p.actWas = inp.act;
      this.shk *= Math.exp(-dt * 12); if (this.stopT > 0) { this.stopT -= dt; return; } this.t += dt; if (this.hushT > 0) this.hushT -= dt; if (this.said && (this.said.t -= dt) <= 0) this.said = null; if (this.fade > 0) { this.fade -= dt; return; }
      this.enterT += dt; this.booms = 0; this.amber.length = 0; for (const e of this.fxs) e.t += dt; if (this.fxs.some((e) => e.t > e.d)) this.fxs = this.fxs.filter((e) => e.t <= e.d);
      // 她
      let mx = inp.mx || 0, my = inp.my || 0; const L = hyp(mx, my); if (L > 1) { mx /= L; my /= L; } const k = 1 - Math.exp(-dt * TUNE.accel); p.vx += (mx * TUNE.speed - p.vx) * k; p.vy += (my * TUNE.speed - p.vy) * k; const ox = p.x, oy = p.y; this.shift(p, p.vx * dt, p.vy * dt); p.walk += hyp(p.x - ox, p.y - oy); this.pushing(dt, mx, my); this.flow(); if (L > 0.2 && !p.buf && p.anim <= 0) { p.dx = Math.abs(mx) >= Math.abs(my) ? Math.sign(mx) : 0; p.dy = p.dx ? 0 : Math.sign(my); }
      if (p.inv > 0) p.inv = down(p.inv, dt); if (p.cd > 0) p.cd = down(p.cd, dt); if (p.buf > 0) p.buf = down(p.buf, dt); if (p.retBuf > 0) p.retBuf = down(p.retBuf, dt); if (p.retCd > 0) p.retCd = down(p.retCd, dt); if (p.actBuf > 0) p.actBuf = down(p.actBuf, dt); if (p.openT > 0) p.openT = down(p.openT, dt); if (p.anim > 0) p.anim = down(p.anim, dt); if (p.retT > 0) p.retT = down(p.retT, dt); if (p.getT > 0) p.getT = down(p.getT, dt); if (p.actT > 0) p.actT = down(p.actT, dt); if (p.hurtT > 0) p.hurtT = down(p.hurtT, dt); if (p.lastT > 0) p.lastT = down(p.lastT, dt); if (p.shell > 0) p.shell -= dt; this.watchT = Math.max(0, this.watchT - dt); p.base += dt;
      if (this.twin) { this.twin.x = W - p.x; this.twin.y = p.y; } this.trail.push(p.x, p.y); if (this.trail.length > 44) this.trail.splice(0, 2); this.pet.x += (this.trail[0] - this.pet.x) * 0.3; this.pet.y += (this.trail[1] - this.pet.y) * 0.3;
      if (p.wind > 0) { p.wind -= dt; if (p.wind <= 0 && p.hand > 0) { p.hand--; this.S.thrown++; let bits = 0; if (this.on('quick') && (p.base < TUNE.fireGap || this.thing.wind)) bits |= B.quick; p.base = 0; this.volley(p, p.dx, p.dy, 1, bits, true); this.snd('throw'); if (this.on('pet')) { this.volley(this.pet, p.dx, p.dy, TUNE.petDmg, bits | B.pet, false); this.snd('pet', this.pet.x); } if (this.twin) this.volley(this.twin, -p.dx, p.dy, 1, bits, false); p.anim = 0.14; p.openT = TUNE.plateOutT; p.openLeg = 0; } }
      else if (p.buf > 0 && p.cd <= 0) { p.dx = p.bufX; p.dy = p.dx ? 0 : p.bufY; if (p.hand > 0) { p.wind = this.thing.wind ? this.thing.wind * (this.on('quick') ? 0.5 : 1) : TUNE.wind; p.cd = (this.thing.gap || TUNE.fireGap) / (this.on('quick') ? TUNE.quickRate : 1); } else { p.cd = 0.2; p.empty = this.t; this.snd('empty'); } }
      if (!p.hand) this.S.dryT += dt; if (p.retW > 0) { p.retW -= dt; if (p.retW <= 0) this.recall(); } else if (p.retBuf > 0 && p.retCd <= 0) { p.retBuf = 0; p.retW = TUNE.retWind; p.retCd = TUNE.retGap; this.snd('call'); }
      if (p.actBuf > 0 && this.charge >= TUNE.chargeHits && this.foes.length && (this.has & (B.watch | B.splash))) { p.actBuf = 0; p.actT = 0.4; this.charge = 0; if (this.on('watch')) { this.watchT = TUNE.watchT; this.fx('clock', p.x, p.y, 200, 0.5); } if (this.on('splash')) { let q = null; this.fx('splash', p.x, p.y, 120, 0.4); for (let i = 0; i < TUNE.splashN; i++) { const c = this.toss(p, i / TUNE.splashN * PI2, 1, B.splash, false, 0); if (c && this.on('thread')) c.link = q; q = c; } } }
      if (this.on('shoes') && hyp(p.vx, p.vy) > 60 && (p.shoe -= dt) <= 0) { p.shoe = TUNE.shoeGap; this.puddle(p.x, p.y + 10, TUNE.syrupR + 2, this.thing.dmg, B.shoes, 2, true); }
      this.runTrain(dt); this.runCars(dt); if (this.wild) R.Wild.step(this, dt);
      // 茶点
      const N = this.shots.length; for (let i = 0; i < N; i++) { const c = this.shots[i]; if (!c || c.dead) continue; for (const w of this.whirls) if (c.st === 'go' && c.orb <= 0 && !c.spent) { const x = w.x - c.x, y = w.y - c.y, d = hyp(x, y); if (d < TUNE.whirlR && d > 10) { c.vx += x / d * 900 * dt; c.vy += y / d * 900 * dt; } } this.moveShot(c, dt); if (c.dead || c.st === 'lie' || c.spent) continue; if (this.on('shoes') && !c.sug) for (const q of this.pud) if (q.shoe && hyp(q.x - c.x, q.y - c.y) < q.r + c.r) { c.sug = true; break; } if (c.left > 0 || c.st === 'go') this.hits(c); if (!c.dead && !c.spent && this.rail && !this.rail.left && c.st === 'ret' && this.rail.at.some((q) => hyp(q[0] - c.x, q[1] - c.y) < 26 + c.r)) this.wind(this.bits(c), 1); if (!c.dead && !c.spent) for (const a of this.cars) if (!a.run && a.cd <= 0 && hyp(a.x - c.x, a.y - c.y) < TUNE.carR + c.r + c.half * 0.6) { this.kick(a, c.vx, c.vy, this.bits(c), c.st === 'ret' ? 1 : 0, c.mul); if (c.st === 'go' && c.orb <= 0 && !this.on('pierce') && this.thing.mass < 5) this.land(c); break; } }
      this.net(); if (this.shots.some((c) => c.dead)) this.shots = this.shots.filter((c) => !c.dead); this.plates(dt);
      // 漩涡、糖浆
      for (const w of this.whirls) { w.t += dt; const end = w.t >= TUNE.whirlT, near = []; for (const f of this.foes) { const x = w.x - f.x, y = w.y - f.y, d = hyp(x, y); if (f.hp <= 0 || this.out(f) || d > TUNE.whirlR + f.r) continue; if (d > 6) { const s = TUNE.whirlV * (f.boss ? 0.2 : 1) * dt; this.shift(f, x / d * Math.min(s, d), y / d * Math.min(s, d), f.fly); } if (!f.boss && !(f.spinSafe > this.t)) f.spin = 0.1; if (d < 74) near.push(f); if (!w.got.includes(f.id)) { w.got.push(f.id); this.count(w.m, w.leg); } }
        if (end && near.length) { this.fx('clash', w.x, w.y, 40 + near.length * 6, 0.3); this.shake(1.5 + near.length); for (const f of near) { f.spin = 0; f.spinSafe = this.t + TUNE.whirlSafe; this.touch(f, TUNE.whirlHit, w.m, w.leg); this.hurtFoe(f, TUNE.whirlHit * Math.min(5, near.length), w.m, w.leg, 0, 0, true); if (f.hp > 0 && !f.boss) this.stun(f, 0.6); } } } this.whirls = this.whirls.filter((w) => w.t < TUNE.whirlT);
      for (const f of this.foes) f.slow = 0; for (const q of this.pud) { q.t += dt; for (const f of this.foes) if (f.hp > 0 && !this.out(f) && !f.fly && f.z < 20 && hyp(f.x - q.x, f.y - q.y) < q.r + f.r * 0.6) { f.slow = 1; if (!(f.sT > this.t)) { f.sT = this.t + TUNE.syrupTick; const dm = q.dmg * TUNE.syrupDmg; this.touch(f, dm, q.m, q.leg); this.hurtFoe(f, dm, q.m, q.leg, 0, 0, true); } } } this.pud = this.pud.filter((q) => q.t < TUNE.syrupT);
      // 怪
      if (this.enterT > TUNE.grace) for (let i = 0; i < this.foes.length; i++) {
        const f = this.foes[i]; if (f.hp <= 0) continue; if (f.fl > 0) f.fl = Math.max(0, f.fl - dt * 9); if (f.block > 0) f.block -= dt; if (f.iceSafe > 0) f.iceSafe -= dt;
        if (f.hotT > 0) { f.hotT -= dt; f.hotN = (f.hotN || 0) - dt; if (f.hotN <= 0) { f.hotN = TUNE.hotTick; this.snd('burn', f.x); this.hurtFoe(f, f.hotD, f.hotM, f.hotL, 0, 0, true); if (f.hp <= 0) continue; } }
        if (f.slide) { this.sliding(f, dt); continue; } let s = 1; if (f.iceT > 0) { f.iceT -= dt; if (f.iceT <= 0) f.iceSafe = TUNE.iceSafe; s = f.boss ? 0.5 : 0; } if (f.slow && f.st === 'walk') s *= f.boss ? 0.8 : TUNE.syrupSlow; if (this.watchT > 0) s *= TUNE.watchSlow; if (s > 0) R.think(this, f, dt * s);
        for (let j = i + 1; j < this.foes.length; j++) { const g = this.foes[j], x = g.x - f.x, y = g.y - f.y, d = hyp(x, y), q = f.r + g.r; if (d < q && d > 0.1 && f.st === 'walk' && g.st === 'walk') { const e = (q - d) * 0.15; this.shift(f, -x / d * e, -y / d * e, f.fly); this.shift(g, x / d * e, y / d * e, g.fly); } }
      }
      if (this.foes.some((f) => f.hp <= 0)) this.foes = this.foes.filter((f) => f.hp > 0);
      const bs = this.watchT > 0 ? TUNE.watchSlow : 1; for (const b of this.bad) {
        const nx = b.x + b.vx * dt * bs, ny = b.y + b.vy * dt * bs, t = this.tileAt(nx, ny); b.t += dt; b.x = nx; b.y = ny; if (t === MZ || t === MN) { const q = this.cross(t, nx - b.vx * dt * bs, ny - b.vy * dt * bs, nx, ny); if (q) { if (b.n++ >= 3) b.gone = true;[b.vx, b.vy] = this.flip(t, b.vx, b.vy); b.x = q[0] + b.vx * 0.003; b.y = q[1] + b.vy * 0.003; } } else if (t !== 0) { b.gone = true; if (t === CRATE) { const c = this.crates.find((z) => z.i === (ny / T | 0) * CO + (nx / T | 0)); if (c) c.ink = Math.min(4, (c.ink || 0) + 1); } }
        if (b.t > 7 || (this.rail && this.rail.at.some((q) => hyp(q[0] - b.x, q[1] - b.y) < 22))) b.gone = true; else if (!b.gone && hyp(b.x - p.x, b.y - p.y) < b.r + TUNE.herR - 2) { b.gone = true; this.hitHer(null); } if (b.gone) this.fx('ink', b.x, b.y, 12, 0.2);
      } if (this.bad.some((b) => b.gone)) this.bad = this.bad.filter((b) => !b.gone);
      this.arrive(dt); this.house(dt);
    }
    hits(c) { let sweep = null; const V = hyp(c.vx, c.vy) || 1, nx = -c.vy / V, ny = c.vx / V, h = c.half; for (const f of this.foes) { if (f.hp <= 0 || this.out(f) || c.hit.includes(f.id) || f.z > 30) continue; const x = f.x - c.x, y = f.y - c.y, d0 = hyp(x, y); if (d0 > c.r + f.r + h) continue; const d = h ? segDist(f.x, f.y, c.x - nx * h, c.y - ny * h, c.x + nx * h, c.y + ny * h) : d0; if (d >= c.r + f.r) continue; if (h) { (sweep = sweep || []).push([f, d0]); continue; } this.strike(c, f, d0); if (c.spent || c.dead || (c.left <= 0 && c.st === 'ret')) return; } if (sweep) { c.left = Math.max(c.left, sweep.length); sweep.forEach(([f, d0], i) => { c.more = i < sweep.length - 1; if (f.hp > 0) this.strike(c, f, d0); }); c.more = false; } } // 横着的一下扫到几只算几只
    net() { if (!this.on('thread')) return; for (const c of this.shots) { const o = c.link; if (!o || c.dead || o.dead || (c.st === 'lie' && o.st !== 'go' && o.st !== 'ret')) continue; if (hyp(c.x - o.x, c.y - o.y) > TUNE.threadLen * (this.thing.hand === 1 ? 3 : 1)) continue; const leg = c.st === 'ret' || o.st === 'ret' ? 1 : 0, base = leg ? this.thing.retDmg : this.thing.dmg; if (!base) continue; for (const f of this.foes) if (f.hp > 0 && !this.out(f) && !(f.thT > this.t) && segDist(f.x, f.y, c.x, c.y, o.x, o.y) < f.r + 3) { f.thT = this.t + TUNE.threadTick; this.snd('thread', f.x); const d = base * c.mul * TUNE.threadDmg, m = this.bits(c) | B.thread; this.touch(f, d, m, leg); this.hurtFoe(f, d, m, leg, 0, 0, true); if (this.on('boom')) this.blast(f.x, f.y, TUNE.boomR * 0.7, d * TUNE.boomDmg, m | B.boom, leg, f); } } }
    plateAt() { const p = this.p, n = this.on('three') ? 4 : 2, out = p.openT > 0 ? Math.sin(p.openT / TUNE.plateOutT * Math.PI) * TUNE.plateOut : 0, L = []; for (let i = 0; i < n; i++) L.push([p.x + Math.cos(p.plateA + i / n * PI2) * (TUNE.plateR + out), p.y + Math.sin(p.plateA + i / n * PI2) * (TUNE.plateR + out)]); return L; }
    plates(dt) { if (!this.on('plate')) return; const p = this.p, r = this.on('big') ? 17 : 11, leg = p.openT > 0 ? p.openLeg : 2, base = leg === 1 ? this.thing.retDmg : this.thing.dmg; p.plateA += TUNE.plateW * dt * (this.on('quick') ? 1.5 : 1); for (const [x, y] of this.plateAt()) { for (const b of this.bad) if (!b.gone && hyp(b.x - x, b.y - y) < b.r + r) { b.gone = true; this.snd('plate', x); this.count(B.plate, leg); this.fx('tick', x, y, 10, 0.12); } if (base) for (const f of this.foes) if (f.hp > 0 && !this.out(f) && !(f.plateT > this.t) && hyp(f.x - x, f.y - y) < f.r + r) { f.plateT = this.t + TUNE.plateTick; this.snd('plate', x); const d = base * TUNE.plateDmg, q = hyp(f.x - p.x, f.y - p.y) || 1; let m = B.plate; if (this.on('three')) m |= B.three; if (this.on('big') && hyp(f.x - x, f.y - y) > f.r + 11) m |= B.big; this.touch(f, d, m, leg); this.hurtFoe(f, d, m, leg, (f.x - p.x) / q, (f.y - p.y) / q); if (this.on('boom')) this.blast(f.x, f.y, TUNE.boomR, d * TUNE.boomDmg, m | B.boom, leg, f); if (this.on('syrup')) this.puddle(f.x, f.y, TUNE.syrupR + 6, d, m | B.syrup, leg); } } }
    // —— 新的一批、破洞、掉下来的箱子 ——
    arrive(dt) {
      const c = this.cell; for (const q of this.falls) { q.t += dt; if (q.t > 0.75) { q.gone = true; const x = cx(q.i), y = cy(q.i); this.shake(3); this.fx('puff', x, y, 34, 0.35); if (!this.tiles[q.i] && hyp(x - this.p.x, y - this.p.y) > 44 && !this.foes.some((f) => f.boss && hyp(x - f.x, y - f.y) < f.r + 40)) { this.tiles[q.i] = CRATE; this.crates.push({ i: q.i, hp: TUNE.crateHp, ox: 0, oy: 0, n: ++this.ids }); this.flow(true); } } } if (this.falls.some((q) => q.gone)) this.falls = this.falls.filter((q) => !q.gone);
      for (const m of this.marks) { m.t += dt; if (m.t >= TUNE.waveT) { m.gone = true; const [x, y] = this.freeSpot(m.x, m.y, 16, 1), f = this.addFoe(m.kind, x, y); this.snd('pop_out', x); f.gap = Math.max(f.gap, 0.45); this.fx('puff', x, y, 30, 0.3); } } if (this.marks.some((m) => m.gone)) this.marks = this.marks.filter((m) => !m.gone);
      if (c.done) return; for (const h of this.holes) if (h.left > 0) { h.t += dt; if (h.t >= TUNE.holeGap && this.foes.length < 5) { h.t = 0; h.left--; const f = this.addFoe('dust', h.x, h.y); this.snd('pop_out', h.x); f.gap = 0.5; this.fx('puff', h.x, h.y, 28, 0.3); } }
      if (this.holes.length) { const need = this.holes.filter((h) => h.left > 0).length; this.short = need > this.crates.length + this.falls.length ? (this.short || 0) + dt : 0; if (this.short > 2.5) { this.short = 0; this.dropCrate(); } } this.waveT += dt; if (this.enterT > TUNE.grace && !this.marks.length && c.waves.length && (!this.foes.length || (this.foes.length === 1 && this.waveT > 8))) { this.waveT = 0; for (const w of c.waves.shift()) this.mark(...w); }
    }
    // —— 清房、门、捡东西 ——
    house(dt) {
      const p = this.p, c = this.cell; if (!c.done && this.enterT > TUNE.grace && !this.foes.length && !this.marks.length && !c.waves.length && !this.holes.some((h) => h.left > 0)) {
        this.S.rooms.push([this.floorN, this.t - this.roomT, c.type, c.tpl]);
        if (this.box) { if (this.box.again) { const q = this.boxQ, n = this.makeCell({ x: 0, y: 0, d: 0, type: 'box', tpl: this.box.room, flip: !!this.box.flip }, q); for (const f of n.foes) this.mark(...f); c.waves = n.waves; this.waveT = 0; this.crates = c.crates = n.crates.filter((k) => hyp(cx(k.i) - p.x, cy(k.i) - p.y) > 50); this.tiles = c.tiles = n.tiles; n.tiles.forEach((t, i) => { if (t === CRATE && !this.crates.some((k) => k.i === i)) n.tiles[i] = 0; }); this.cars = c.cars = n.cars; for (const h of this.holes) { h.left = h.shut ? 0 : TUNE.holeN; } this.flow(true); return; } c.done = true; return; }
        c.done = true; this.bad = []; this.amber.length = 0; this.fx('clear', W / 2, H / 2, 60, 0.6);
        if (c.type === 'boss') { this.S.floors.push(this.t); if (this.floorN === 3) this.loot.push({ k: 'tea', x: T * 6.5, y: T * 3.5 }); else { const act = this.floorN === 1 && !(this.has & (B.watch | B.splash)); const at = (x, y) => this.freeSpot(x * T, y * T, 14); let q = at(4.5, 3.5); this.loot.push({ k: 'item', id: this.draw(act), x: q[0], y: q[1] }); q = at(6.5, 5.5); this.loot.push({ k: 'heart', x: q[0], y: q[1] }); q = at(8.5, 3.5); this.loot.push({ k: 'down', x: q[0], y: q[1] }); } }
        else { const n = 2 + (this.r() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) { const [x, y] = this.freeSpot(W / 2 + (i - 1) * 30, H / 2, 8); this.loot.push({ k: 'coin', x, y }); } const sure = this.floorN === 1 && c.lv === 1 && p.hp < p.max; if (this.r() < (sure ? 1 : p.hp * 2 <= p.max ? TUNE.dropHeartLow : TUNE.dropHeart)) { const [x, y] = this.freeSpot(W / 2, H / 2 + 40, 8); this.loot.push({ k: 'heart', x, y }); } }
      }
      for (const l of this.loot) {
        const x = p.x - l.x, y = p.y - l.y, d = hyp(x, y) || 1; if (l.k === 'coin' && c.done) { const s = Math.min(d, 420 * dt); l.x += x / d * s; l.y += y / d * s; } if (d >= (l.k === 'down' ? 20 : 26)) continue; if (l.k === 'heart' && p.hp >= p.max) continue; if (l.price) { if (this.coins < l.price) continue; this.coins -= l.price; this.fx('pay', l.x, l.y, 24, 0.5); }
        l.gone = true; if (l.pick) for (const o of this.loot) if (o.pick && o !== l && !o.gone) { o.gone = true; this.pool.push(o.id); this.fx('puff', o.x, o.y - 10, 26, 0.4); } if (l.k === 'coin') { this.coins++; this.snd('coin'); } else if (l.k === 'heart') { p.hp++; this.snd('heart'); } else if (l.k === 'item' && l.id) { this.gain(l.id); this.snd('item'); } else if (l.k === 'down') { this.newFloor(); this.snd('next_floor'); return; } else if (l.k === 'tea') { this.over = '赢'; this.overT = 0; this.snd('tea_tin'); return; } this.fx('take', l.x, l.y, 24, 0.25);
      }
      if (this.loot.some((l) => l.gone)) c.loot = this.loot = this.loot.filter((l) => !l.gone);
      if (c.done) for (let i = 0; i < 4; i++) if (c.doors[i]) { const d = DOOR[i], q = DIRS[i], x = (d[0] + 0.5) * T, y = (d[1] + 0.5) * T; if (Math.abs(p.x - x) < 24 * (q[0] ? 9 : 1) && Math.abs(p.y - y) < 24 * (q[1] ? 9 : 1) && (q[0] ? (q[0] > 0 ? p.x > W - 19 : p.x < 19) : (q[1] > 0 ? p.y > H - 19 : p.y < 19)) && p.vx * q[0] + p.vy * q[1] > 40) { this.enter(c.doors[i], (i + 2) % 4); return; } }
    }
  }
  Object.assign(R, { Game, B, DOOR, DIRS, CRATE, MZ, MN, ROCK, cx, cy });
})(globalThis.Rooms = globalThis.Rooms || {});
