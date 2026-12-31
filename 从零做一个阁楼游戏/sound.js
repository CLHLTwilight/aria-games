// 阁楼里 · 声音。逻辑每一步把发生的事记在 G.ev 里，这里照着放；场上的情形决定音乐开到第几层。
// 播放器用 ./sound/ 里的 music.js 和 sfx.js。直接双击打开（file://）时浏览器不让载入声音，就安静地玩。M 键静音。
(function (R) {
  const { TUNE, ITEMS } = R.data, W = TUNE.cols * TUNE.tile, none = { stop() { }, gain() { }, rate() { } }, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), pan = (x) => clamp((x - W / 2) / W * 1.3, -0.65, 0.65);
  const HIT = { big: 'hit_big', long: 'hit_long', home: 'hit_home', orbit: 'hit_orbit', wave: 'hit_wave', pierce: 'hit_pierce', ice: 'hit_ice', hot: 'hit_hot', whirl: 'hit_whirl', syrup: 'hit_syrup' }; // 打中时按带着的道具换声音
  const TELL = { dust: 'tell_50', plane: 'tell_50', ink: 'tell_55', tin: 'tell_55', post: 'tell_55', doll: 'tell_55', bunny: 'tell_45', mini: 'tell_45', ghost: 'tell_60', king: 'tell_60', lamp: 'tell_70', robe: 'tell_70', box: ['tell_70', 1.08] };
  const ACT = { dust: 'act_dust', plane: 'act_plane', ink: 'act_ink', bunny: 'act_bunny', tin: 'act_tin', post: ['act_tin', 1.3], doll: 'act_doll', mini: ['act_doll', 1.4], ghost: 'act_ghost', lamp: 'act_lamp', 扑三下: 'king_slam', 抖灰: ['act_dust', 0.7], 喊帮手: 'pop_out', 跳砸: ['act_bunny', 0.7], 开盖: 'box_spit', 放玩具: 'pop_out', 照: 'act_lamp', 放影子: 'act_ghost', 横冲: 'robe_sweep' };
  const KILL = { dust: 'kill_dust', plane: 'kill_plane', ink: 'kill_ink', bunny: 'kill_bunny', tin: 'kill_tin', post: 'kill_tin', doll: 'kill_doll', mini: ['kill_doll', 1.4], ghost: 'kill_ghost', lamp: 'kill_lamp', king: 'king_end', box: 'box_end', robe: 'robe_end' };
  const SAME = { 'fx:crumb': 'lie', 'fx:hurt': 'hurt', 'fx:shell': 'shell', 'fx:clock': 'watch', 'fx:splash': 'splash', 'fx:boom': 'hit_boom', 'fx:ice': 'freeze', 'fx:crate': 'crate_break', 'fx:glint': 'mirror', 'fx:clear': 'door_open', 'fx:pay': 'pay', 'fx:block': 'block', 'fx:clash': 'hit_whirl', split: 'hit_split', thread: 'hit_thread', turn: 'hit_back', bounce: 'hit_bounce', syrup: 'hit_syrup' }; // 名字不一样的对一下；一样的直接放
  const WILD = { desk_drop: ['next_floor', 1.25], desk_land: ['king_slam', 1.1], desk_go: ['hit_big', 0.8], pad_out: 'pop_out', pad_drop: 'crash' }; // 特别关借用的声音
  const PLAIN = new Set(['throw', 'empty', 'call', 'sugar', 'plate', 'charged', 'push', 'crate_hit', 'car_go', 'car_hit', 'pop_out', 'door_shut', 'coin', 'heart', 'item', 'next_floor', 'crash', 'boss_in', 'box_spit']);
  R.Sound = class {
    constructor(base = './sound/') { this.base = base; this.woke = false; this.mute = false; this.ready = false; this.reset(); }
    // 换一局：音乐也从头来。时间一律用这一局自己的钟（G.clock），同一局跑两遍，声音一模一样
    reset() { this.loops && this.hush(); const k = this.film ? 0 : 0.2; for (const m of [this.M, this.B, ...Object.values(this.F || {})]) if (m && m.on) { if (this.quiet) m.duck(1, 0.01); m.stop(k); } this.G = null; this.loops = {}; this.now = ''; this.walk = 0; this.spin = 0; this.bossT = 0; this.bossAt = null; this.back = 0; this.over = ''; this.quiet = 0; this.flip = null; this.bolt = -1; }
    async load() {
      if (location.protocol === 'file:') return; try {
        const [m, s] = await Promise.all([import(this.base + 'music.js'), import(this.base + 'sfx.js')]); this.M = new m.Music(this.base + 'audio/'); this.B = new m.Music(this.base + 'audio/'); this.S = new s.Sfx(this.base + 'audio/', () => this.M.audio()); this.S.load('rooms').catch((e) => console.warn('音效没有载入', e.message)); await this.M.load('rooms'); this.ready = true; if (this.woke) this.wake();
      } catch (e) { console.warn('声音没有载入', e.message); }
    }
    // 录像用：换成给的两个类（只记账不出声），曲子先全备好，当作已经打开
    async use({ Music, Sfx }) { const at = this.base + 'audio/', keys = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => ['rooms_key' + n, 'rooms_low' + n]), F = {}; this.M = new Music(at); this.B = new Music(at); this.S = new Sfx(at, () => this.M.audio()); for (const n of ['rooms_flip', 'rooms_flip_low']) F[n] = new Music(at); await Promise.all([this.S.load('rooms'), this.M.load('rooms'), this.B.load('rooms_boss'), this.M.ready(keys), ...Object.keys(F).map((n) => F[n].load(n))]); this.F = F; this.bossP = Promise.resolve(); this.bossOk = true; this.keysOn = 1; this.film = this.ready = this.woke = true; this.mute = false; this.G = null; }
    loadBoss() { return this.bossP ||= this.B.load('rooms_boss').then(() => { this.bossOk = true; }).catch(() => { }); }
    wake() { this.woke = true; if (this.M) { this.M.audio(); this.B.ctx = this.M.ctx; } } // 浏览器要等第一次点击或按键才让出声
    sleep(yes) { const c = this.M && this.M.ctx; if (c) yes ? c.suspend() : c.resume(); }
    toggle() { this.mute = !this.mute; if (!this.ready) return; this.hush(); if (this.mute) { this.M.stop(0.2); this.B.stop(0.2); } this.now = ''; }
    get on() { return this.ready && this.woke && !this.mute && (this.film || this.M.ctx && this.M.ctx.state === 'running'); }
    play(n, o) { if (!this.on || !n) return none; if (Array.isArray(n)) return this.S.play(n[0], { ...o, rate: n[1] * (o && o.rate || 1) }); return this.S.play(n, o); }
    // 按完那一串：全乐队接着这句旋律
    table(name, at) { const F = this.F ||= {}, go = () => { this.M.stop(0.15); this.B.stop(0.15); for (const k in F) F[k].stop(0.2); F[name].start(1, at); this.flip = { F: F[name], name, cell: this.G.cell, t: this.G.clock }; }; if (F[name]) go(); else { F[name] = new this.M.constructor(this.base + 'audio/'); F[name].ctx = this.M.ctx; const t0 = performance.now(); F[name].load(name).then(() => { at += (performance.now() - t0) / 1000; go(); }).catch(() => { delete F[name]; }); } }
    hush() { for (const k in this.loops) if (this.loops[k]) this.loops[k].stop(0.1); this.loops = {}; }
    loop(k, yes, x) { if (yes && !this.loops[k]) this.loops[k] = this.play(k, x === undefined ? {} : { pan: pan(x) }); else if (!yes && this.loops[k]) { this.loops[k].stop(0.05); this.loops[k] = null; } return this.loops[k]; }
    // 每帧喂一次：先放这一帧发生的事，再看一直在响的，最后看音乐
    feed(G) {
      if (G !== this.G) { this.reset(); this.G = G; this.walk = G.p.walk; } const ev = G.ev; G.ev = []; if (!this.on) return; let boom = 0;
      for (const e of ev) {
        const o = { pan: pan(e.x) }, k = e.k;
        if (k === 'fx:hit' || k === 'fx:back') { const L = ITEMS.filter((i) => e.m & i.bit && HIT[i.id]), q = L.length ? HIT[L[this.spin++ % L.length].id] : null, fast = e.m & R.B.quick ? 1.15 : 1; if (k === 'fx:back') { this.play('hit_ret', o); if (q) this.play(q, { ...o, v: 0.7 }); } else this.play(q || 'hit_plain', { ...o, rate: fast }); }
        else if (k === 'fx:take') { if (e.own === 1) this.play('pet', { ...o, rate: 1.3, v: 0.7 }); else this.play('take', o); } // 一块一个音，越来越密
        else if (k === 'fx:last') { const c = e.count || 1, n = c < 4 ? 0 : c < 10 ? 1 : c < 25 ? 2 : 3; this.loop('flock', false); this.play('catch', { ...o, n, v: [0.5, 0.7, 0.88, 1][n], wait: 0.03 }); if (c >= TUNE.hushMin) { this.quiet = G.clock + TUNE.hush; this.M.duck(0.16, 0.03); this.B.duck(0.16, 0.03); } if (G.thing.over) { this.play('plate', o); this.play(['king_slam', 1.3], { ...o, v: 0.6 }); } } // 全部到手，静半秒；茶桌落稳时杯碟响一下
        else if (k === 'fx:kill') this.play(KILL[e.kind], o); else if (k === 'fx:boom') { if (boom++ < 3) this.play('hit_boom', o); }
        else if (k === 'key') { this.M.once((e.boss ? 'rooms_low' : 'rooms_key') + e.n, 1); this.tune = 1; } // 每个键一个音，按完就是一句旋律
        else if (WILD[k]) { this.play(WILD[k], o); if (k === 'desk_land') this.play('plate', o); if (k === 'desk_drop') this.table(e.big ? 'rooms_flip_low' : 'rooms_flip', e.big ? 4.97 : 0); }
        else if (k === 'tell') { const t = TELL[e.kind]; if (e.t) this.play('tell_45', { ...o, rate: clamp(0.45 / e.t, 0.7, 1.4) }); else this.play(t, o); }
        else if (k === 'act') this.play(ACT[e.move] || ACT[e.kind], o); else if (k === 'land') this.play(e.kind === 'bunny' ? 'act_land' : ['king_slam', 1.2], o);
        else if (k === 'ghost_in') this.play('act_ghost', { ...o, rate: 1.3 }); else if (k === 'ghost_out') this.play('act_ghost', { ...o, rate: 0.8 }); else if (k === 'burn') this.play('hit_hot', { ...o, v: 0.4 }); else if (k === 'pet') this.play('pet', o);
        else if (k === 'tea_tin') this.play('tea_tin', o); else if (SAME[k]) this.play(SAME[k], o); else if (PLAIN.has(k)) this.play(k, o);
      }
      if (this.quiet && G.clock > this.quiet) { this.quiet = 0; this.M.duck(1, 0.3); this.B.duck(1, 0.3); }
      // 远雷：窗子发白以后隔一会儿才到，两三道响一次。哪道响、隔多久、哪一种，都从第几道算出来，拍两遍一样
      if (G.floorN === 3 && !G.over && R.boltAt) { const [k, d] = R.boltAt(G.clock), h = R.PX.hash; if (d >= 0 && d < 0.1 && k !== this.bolt) { this.bolt = k; if (h(k, 91) < 0.45) this.play('thunder', { n: Math.floor(h(k, 29) * 3), wait: 0.9 + h(k, 13) * 0.7 }); } }
      // 一直在响的：茶点往回飞、头顶转星、小火车
      const fly = G.over ? 0 : G.shots.reduce((n, c) => n + (c.st === 'ret'), 0), h = this.loop('flock', fly > 0); if (h) { h.gain(Math.sqrt(Math.min(1, fly / 24))); h.rate(Math.min(1.4, 0.9 + fly / 80)); }
      this.loop('star', !G.over && G.foes.some((f) => f.st === 'open')); this.loop('train', !G.over && !!G.rail && G.rail.v > 60, G.rail ? G.rail.at[0][0] : 0); if (G.p.walk - this.walk > 46) { this.walk = G.p.walk; this.play('step', { pan: pan(G.p.x) }); } this.music(G);
    }
    // 没怪 1 层，有怪 2 层，快清完或血少 3 层；首领另有一首，半血以后全上
    music(G) {
      const c = G.cell, M = this.M, B = this.B, t = G.clock + 1; if (G.wild && !this.keysOn && (G.code > 0 || G.console)) { this.keysOn = 1; M.ready([1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => ['rooms_key' + n, 'rooms_low' + n])).catch(() => { }); }
      if (this.flip) { const f = this.flip, age = G.clock - f.t, done = f.name === 'rooms_flip_low' ? age > 6.5 : (c.done && age > 4) || c !== f.cell; if (G.over) { f.F.stop(0.5); this.flip = null; } else if (!done) return; else { if (f.name === 'rooms_flip' && c === f.cell && !f.end) { f.end = t; f.F.start(1, f.F.cue.marks['it lands, not a drop spilled']); f.F.finish(); } if (f.end && t - f.end < 3.6) return; f.F.stop(0.6); this.flip = null; } } if (G.over) { if (this.over !== G.over) { this.over = G.over; this.hush(); M.stop(0.4); if (!this.back) B.stop(0.4); this.play(G.over === '赢' ? 'win' : 'lose', { wait: 0.4 }); } return; } this.over = '';
      if (G.floor.cells.some((q) => q.type === 'boss' && !q.done && (q === c || c.doors.includes(q)))) this.loadBoss();
      const boss = G.foes.find((f) => f.boss); if (boss) { this.loadBoss(); this.bossAt = c; if (!this.bossT) { this.bossT = t; if (this.bossOk) { M.stop(0.5); B.start(1); } } if (this.bossOk && !B.on && !this.back) { M.stop(0.5); B.start(1); } if (B.on) B.level(boss.ph === 2 ? 3 : t - this.bossT > 3.5 ? 2 : 1); else if (M.on) M.level(3); return; }
      if (this.bossT) { this.bossT = 0; if (B.on) { B.start(3, B.cue.marks.beaten); B.finish(); this.back = t + 6; } } if (this.back) { if (t < this.back && c === this.bossAt) return; this.back = 0; B.stop(0.8); } // 首领倒下，直接跳到收尾那一段
      if (!M.on) M.start(1); const left = G.foes.length + G.marks.length + c.waves.reduce((n, w) => n + w.length, 0) + G.holes.reduce((n, h) => n + Math.max(0, h.left), 0); M.level(c.done || !left ? 1 : left <= 2 || G.p.hp <= 2 ? 3 : 2);
    }
  };
})(globalThis.Rooms = globalThis.Rooms || {});
