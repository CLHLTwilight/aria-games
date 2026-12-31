// 晚安庭院 · 声音。规则里的事件 → 音效；场上的情形 → 音乐开到第几层。播放器用 ./sound/ 里的 music.js 和 sfx.js。
// 直接双击打开（file://）时浏览器不让载入声音，就安静地玩。
(function (root) {
'use strict';
const { ITEMS } = root.TD, STEP = { lawn: 'step_grass', path: 'step_stone', bridge: 'step_wood', gravel: 'step_gravel', rubble: 'step_stone' }, WOO = { walk: 1, run: 1.16, umb: .87, jump: 1.07 };
class Sound {
  constructor(base = './sound/') { this.base = base; this.X = {}; this.bath = 0; this.on = false; this.want = 0; this.woke = false; this.boss = 0; this.starring = null; this.quiet = 0; }
  async load(G) {
    if (location.protocol === 'file:') return; try { const [m, s] = await Promise.all([import(this.base + 'music.js'), import(this.base + 'sfx.js')]); this.M = new m.Music(this.base + 'audio/'); this.S = new s.Sfx(this.base + 'audio/', () => this.M.audio()); this.B = new m.Music(this.base + 'audio/'); this.on = true; this.S.load('td').catch((e) => console.warn('音效没有载入', e.message)); await this.M.load('td'); this.ready = true; this.need(G); if (this.woke) this.play(); } catch (e) { console.warn('声音没有载入', e.message); }
  }
  // 这一关要用的曲子先备好：首领、第二夜的进行曲、泡温泉的圆舞曲、哨子
  need(G) { if (!this.on || !G) return; if (G.L.waves.some((w) => w[1] === 'boss')) this.loadBoss(); if (!G.n2) return; this.M.ready(['whistle_go', 'whistle_down']).catch(() => {}); for (const [k, f] of [['march', 'td_march'], ...(G.L.teach.trench ? [['onsen', 'td_onsen']] : [])]) if (!this.X[k]) { const q = this.X[k] = new this.M.constructor(this.base + 'audio/'); q.load(f).then(() => { q.ok = 1; }).catch((e) => console.warn('曲子没有载入', e.message)); } }
  loadBoss() { if (!this.on || this.bossP) return; this.bossP = this.B.load('td_boss').then(() => { this.bossOk = true; }).catch(() => {}); }
  // 浏览器要等第一次点击或按键才让出声
  wake() { if (this.woke) return; this.woke = true; if (this.on) { this.M.audio(); if (this.ready) this.play(); } }
  // 平时的曲子：第一夜是夜巡，第二夜是影子军团的进行曲
  get main() { return this.night && this.X.march?.ok ? this.X.march : this.M; }
  play(from) { const q = this.main; if (this.wait || q.on || (this.night && q === this.M)) return; q.start(1, from ?? 0); }
  // 开一局：音乐从最平静的一层起
  begin(level, G, wait) {
    this.over = 0; this.boss = 0; this.bath = 0; this.night = G && G.n2; this.wait = wait ? 1 : 0; this.starStop(); if (!this.on) return; if (this.B.on) this.B.stop(.4); this.need(G); for (const q of [this.M, ...Object.values(this.X)]) if (q.on && q !== this.main) q.stop(.4); if (this.night && this.X.march?.on) this.X.march.stop(.2);
    if (this.woke && this.ready) { const q = this.main; if (q.on) q.level(1, { now: 1 }); else this.play(); if (q.dk) q.duck(1, .1); }
  }
  sfx(n, o) { return this.on && this.woke && this.S ? this.S.play(n, o) : { stop() {} }; }
  starStop() { if (this.starring) { this.starring.stop(.1); this.starring = null; } }
  feed(ev, G) {
    if (!this.on) return; const M = this.boss ? this.B : this.bath ? this.X.onsen : this.main;
    for (const e of ev) { const pan = e.x === undefined ? 0 : Math.max(-.7, Math.min(.7, (e.x - 4.5) / 6)), o = { pan }, k = e.k;
      if (k === 'hit') { if (e.boss) { this.S.stop('bossTell'); this.S.stop('bossTell2'); this.sfx(ev.some((q) => q.k === 'coat') ? 'hit' : 'hit_boss', o); } else { this.sfx('hit', o); this.sfx('woo', { pan, rate: WOO[e.kind] || 1 }); } }
      else if (k === 'place') this.sfx('place_' + ITEMS[e.n].k, o);
      else if (k === 'broken') { this.sfx('broken_' + ITEMS[e.n].k, o); if (e.n === 1) { M.duck(.45, .04); clearTimeout(this.dk); this.dk = setTimeout(() => M.duck(1, .4), 350); } }
      else if (k === 'kill') { if (e.boss) { this.S.stop('bossTell'); this.S.stop('bossTell2'); this.sfx('kill_boss', o); if (this.boss === 1) { const q = this.B.cue, at = q.marks?.beaten ?? (q.loop ? q.loop[1] - .03 : 0); this.B.start(3, at); this.B.finish(); this.boss = 2; this.back = performance.now() + (q.len - at) * 1000; }   // 直接跳到收尾那一段；收尾多长，就等多久再切回平时的曲子
        } else this.sfx('kill', o); }
      else if (k === 'spawn') { if (e.boss) { this.sfx('spawn_boss', { pan: .4 }); if (this.bossOk) { this.hush(.5); this.boss = 1; this.B.start(1); } } else this.sfx('spawn', { pan: .6 }); }
      else if (k === 'bossTell') this.sfx(e.half ? 'bossTell2' : 'bossTell', o);
      else if (k === 'hurt') { if (e.src === 'lamp') this.sfx('hurt', o); }
      else if (k === 'enter') { if (e.n <= 2) this.sfx('enter', { n: e.n - 1, pan: -.6 }); }
      else if (k === 'win' || k === 'lose') { this.over = 1; this.starStop(); for (const n of ['bossTell', 'bossTell2', 'tell']) this.S.stop(n); this.hush(.4); if (this.boss !== 2) this.B.stop(.4); this.sfx(k, { wait: .4 }); }
      else if (this.night && this.wild(k, e, pan)) continue;
      else if (['swing', 'clang', 'umbOff', 'pick', 'brew', 'take', 'no', 'shoot', 'block', 'wallhit', 'splash', 'ashore', 'tell', 'bite', 'jump', 'boom', 'slam', 'wall', 'unlock'].includes(k)) this.sfx(k, o);
    }
  }
  hush(k) { this.bath = 0; for (const q of [this.M, ...Object.values(this.X)]) if (q.on) q.stop(k); }
  once(n, v = 1) { if (this.on && this.woke) this.M.once(n, v); }
  // 第二夜的事件。挖沟、倒茶、面粉、大衣有专门的（dig pour puff coat），其余用现成的声音变个调
  wild(k, e, pan) {
    const L = { blow: 0, gotWhistle: [['unlock']], drop: [['place_chime', { v: .7 }]], panic: [['woo', { rate: 1.25 }], ['jump']], bump: [['hurt', { v: 1.5 }], ['woo', { rate: .85, v: .7 }]], huh: [['no', { v: .8 }]], dug: [['place_stone', { v: .55 }]], hide: [['jump', { rate: .8, v: .6 }]], rush: [['spawn', { v: 1.8 }], ['jump']], pour: [['pour']], cold: [['ashore', { v: .8 }]], climb: [['ashore', { rate: .85 }]],
      soak: [['splash', { rate: 1.3, v: .4 }], ['enter', { n: 0, v: .8 }]], fire: [['boom']], fizz: [['ashore', { rate: 1.3 }]], arm: [['tell', { rate: .66 }]], throw: [['swing', { rate: 1.25, v: .5 }]], puff: [['puff']], fan: [['umbOff', { rate: 1.3, v: .7 }]], lost: [['woo', { rate: .92 }]], coat: [['coat']], fall: [['place_stone', { v: .7 }], ['woo', { rate: .8, v: 1.3 }]], try: [['bossTell2', { rate: .7 }]], sit: [['place_stone', { v: .8 }], ['no', { wait: .25 }]] }[k];
    if (k === 'whistle') { this.once(e.n > 1 ? 'whistle_down' : 'whistle_go', .85); return 1; } if (k === 'blow') { this.once('whistle_go', 1.5); return 1; } if (!L) return 0; if (k === 'coat') for (const n of ['bossTell', 'bossTell2']) this.S.stop(n); if (k === 'sit') this.S.stop('bossTell2'); if (k === 'puff' && e.own) this.S.stop('tell'); for (const [n, o] of L) this.sfx(n, { pan, ...o }); return 1;
  }
  // 画面那边才知道的声音：脚步、过场
  cue(n, v, x, G) { const pan = Math.max(-.7, Math.min(.7, ((x ?? 4.5) - 4.5) / 6)); if (n === 'dig') this.sfx('dig', { pan }); else if (n === 'dip') this.sfx('pick', { pan, v: .8, rate: .8 }); else if (/^(tap|watch)/.test(n)) this.sfx('select', { v: n[0] === 't' ? 1.2 : .7 }); else if (n === 'meet_go') { this.wait = 0; if (this.woke && this.ready) this.play(); } else if (n === 'off_go') { this.once('whistle_go', .7); const q = this.X.march; if (q?.ok && this.woke) { q.start(1, q.cue.marks.march); q.duck(.45, .01); } } else if (n === 'bow') { const q = this.X.march; if (q?.on) q.stop(1.6); } else if (n === 'step') { const [c, r] = G.cell(); this.sfx(STEP[G.g(c, r).k] || 'step_grass', { pan }); } else if (n === 'step_boss') this.sfx(n, { pan }); else if (n === 'eyes') this.sfx('spawn', { v: 1.6, pan: .5 }); else if (n === 'stand') this.sfx('step_stone', { pan: -.6 }); else if (n === 'select') this.sfx('select'); }
  // 每帧看一眼场上，决定音乐开到第几层
  frame(G) {
    if (!this.on || !this.woke || !this.ready) return; const star = !G.over && G.foes.some((f) => f.star > 0); if (star && !this.starring) this.starring = this.sfx('star'); else if (!star) this.starStop(); if (this.over || G.over) return;
    if (this.wait) return; if (this.boss === 2 && performance.now() > this.back) { this.boss = 0; this.play(this.night ? this.main.cue.marks.march : 0); } if (this.boss) { const B = G.foes.find((f) => f.boss); if (B) this.B.level(B.hp < B.max / 2 ? 3 : B.x < 8.7 ? 2 : 1); return; }
    // 三只以上在泡，场上又清闲：进行曲慢下来，变成懒洋洋的圆舞曲。新的一拨压上来，或者泡着的不到两只，就换回去；换过一次至少放九秒
    const O = this.X.onsen; if (this.night && O?.ok) { const n = G.foes.filter((f) => f.soak && !(f.climb > 0)).length; const up = G.foes.filter((f) => !f.soak && f.x < 9), hot = up.length >= 7 || up.some((f) => f.x < 2.4), now = performance.now(), ok = now - (this.swapT || 0) > 9000; if (!this.bath && n >= 3 && ok && up.length < 5 && !hot) { this.bath = 1; this.swapT = now; this.main.stop(.6); O.start(1); } else if (this.bath && (n < 2 || (hot && ok))) { this.swapT = now; this.bath = 0; O.stop(.8); this.play(this.main.cue.marks.march); } } if (this.bath) return;
    if (!this.main.on) this.play(); if (!this.night && this.M.on) this.M.level(G.guests.length >= 2 ? 3 : G.foes.length ? 2 : 1);
  }
  sleep(yes) { for (const q of [this.M, this.B, ...Object.values(this.X)]) { const c = q && q.ctx; if (c) yes ? c.suspend() : c.resume(); } }
}
root.Sound = Sound;
})(globalThis);
