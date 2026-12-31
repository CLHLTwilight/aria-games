// 一层一层 · 声音。逻辑每一步把发生的事记在 G.ev 里，这里照着放；在第几层、打没打完，决定音乐开到第几层乐器。
// 播放器用 ./sound/ 里的 music.js 和 sfx.js。双击打开（file://）时浏览器不让载入声音，就安静地玩。M 键静音
(function (root) {
'use strict';
const LAYERS = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 5, 7: 6 };                                   // 每上一两层，多一样乐器；塔顶换首领曲
const TELLS = [[.4, 'tell_40'], [.55, 'tell_55'], [.6, 'tell_60'], [.7, 'tell_70'], [.75, 'tell_75']]; // 预兆的声音本来多长；实际长短不一样就变速，放完正好出手
const DIE = { ball: 'ball_die', ringer: 'ringer_die', dial: 'dial_die', cask: 'cask_die', long: 'long_die', keeper: 'keeper_end' };
const none = { stop() {} }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
class Sound {
  constructor(base = './sound/') { this.base = base; this.woke = false; this.mute = false; this.ready = false; this.tells = new Map(); this.reset(); }
  reset() { this.G = null; this.scene = ''; this.star = null; this.look = ''; this.swing = -1; this.beat = 0; this.end = 0; this.lv = 1; this.boss = 0; this.away = false; this.dk = 0; }
  // 录像：换成别人给的 Music 和 Sfx（只记账不出声），马上算已经打开
  async use({ Music, Sfx }) {
    this.hush(); if (this.M) this.M.stop(0); if (this.B) this.B.stop(0); const d = this.base + 'audio/'; this.film = true; this.M = new Music(d); this.B = new Music(d); this.S = new Sfx(d, () => this.M.audio && this.M.audio()); this.M.vol = this.B.vol = .5;
    if (this.S.load) await this.S.load('tower'); if (this.M.load) await this.M.load('tower'); if (this.B.load) await this.B.load('tower_boss'); this.bossOk = this.ready = this.woke = true; this.mute = false; this.forget(); return this;
  }
  // 换到新的一局：上一局在响的都停掉，从头听起
  forget() { this.hush(); if (this.ready) { this.M.stop(0); this.B.stop(0); } this.reset(); }
  async load() {
    if (location.protocol === 'file:') return;
    try {
      const [m, s] = await Promise.all([import(this.base + 'music.js'), import(this.base + 'sfx.js')]); this.M = new m.Music(this.base + 'audio/'); this.B = new m.Music(this.base + 'audio/'); this.S = new s.Sfx(this.base + 'audio/', () => this.M.audio()); this.M.vol = this.B.vol = .5;
      this.S.load('tower').catch((e) => console.warn('音效没有载入', e.message)); await this.M.load('tower'); this.ready = true; if (this.woke) this.wake();
    } catch (e) { console.warn('声音没有载入', e.message); }
  }
  // 浏览器要等第一次按键或点击才让出声
  wake() { this.woke = true; if (this.M) { this.M.audio(); this.B.ctx = this.M.ctx; } }
  get on() { return this.film ? this.ready : this.ready && this.woke && !this.mute && this.M.ctx && this.M.ctx.state === 'running'; }
  toggle() { this.mute = !this.mute; if (!this.ready) return; if (this.mute) { this.hush(); this.M.stop(.2); this.B.stop(.2); } else this.scene = ''; }
  hush() { if (this.star) this.star.stop(.1); this.star = null; for (const q of this.tells.values()) q.h.stop(.05); this.tells.clear(); }
  loadBoss() { return this.bossP ||= this.B.load('tower_boss').then(() => { this.bossOk = true; }).catch(() => {}); }
  sfx(n, o) { return this.on ? this.S.play(n, o) : none; }
  get cur() { return this.boss ? this.B : this.M; }

  // 每走一步喂一次
  feed(G) {
    if (G !== this.G) { this.hush && this.hush(); if (this.ready && this.B.on) this.B.stop(.2); this.reset(); this.G = G; const b = G.foes.find((f) => f.d.boss); if (b && b.face && G.frame > 5) this.look = b.face.look; } if (!this.on) return; if (this.dk && !--this.dk) this.cur.duck(1, .17);
    for (const e of G.ev) {
      const pan = e.x === undefined ? 0 : clamp((e.x - 320) / 480, -.65, .65), o = { pan };
      switch (e.n) {
        case undefined: break;
        case 'steal': { this.sfx('steal', { pan, n: e.k }); this.sfx('steal_ready', { wait: .42 }); this.cur.duck(.15, .006); this.dk = 11; break; } // 停 10 帧，「叮」落在重新动起来那一刻，音乐再回来。按步数数，不看钟
        case 'tell': { const [t, n] = TELLS.reduce((a, b) => Math.abs(Math.log(b[0] / e.t)) < Math.abs(Math.log(a[0] / e.t)) ? b : a), q = this.tells.get(e.f); if (q) q.h.stop(.02); this.tells.set(e.f, { h: this.sfx(n, { pan, rate: t / e.t }), no: e.f.no, i: e.f.i }); if (e.id === '飞扑' || e.id === '震地') this.sfx('wind_up', { pan, v: .6 }); break; }
        case 'long_lash': this.sfx('long_lash', { pan, n: e.k || 0 }); break;
        case 'die': this.sfx(DIE[e.who], o); if (e.who === 'keeper') { this.B.stop(.25); this.end = 1; } break;                     // 他一倒，音乐先断；等指针走到三点再收尾
        case 'keeper_strike': this.sfx('keeper_strike', o); if (G.mode === '电梯') this.M.stop(.03); break;                                                                                    // 一头撞在大钟上，电梯音乐戛然而止
        case 'lose': this.M.stop(.4); this.B.stop(.4); this.hush(); this.sfx('lose', { wait: .3 }); break;
        case 'heal': if (G.mode === '打') this.sfx('heal', o); break;
        case 'land': this.sfx('land', { pan, v: e.v }); break;
        default: this.sfx(e.n, e.rate ? { pan, rate: e.rate } : o);
      }
    }
    this.watch(G);
  }
  // 一直在响、或者要提前响的
  watch(G) {
    for (const [f, q] of this.tells) if (f.st !== '亮' || f.no !== q.no || f.i !== q.i || f.hp <= 0) { if (f.st !== '打' || f.no !== q.no) q.h.stop(.04); this.tells.delete(f); }                     // 被打断就停
    const open = G.mode === '打' && G.foes.some((f) => f.hp > 0 && (f.st === '破绽' || f.st === '晕')); if (open && !this.star) this.star = this.sfx('star'); if (!open && this.star) { this.star.stop(.1); this.star = null; }
    const b = G.foes.find((f) => f.d.boss); if (b && b.face && b.face.look !== this.look) { const l = this.look = b.face.look; this.sfx(l === '得意' ? 'hands_up' : 'hands'); if (l === '乱转') this.sfx('hands_down', { wait: .95 }); }
    if (G.lamp && G.mode === '打') { const h = G.lamp.T / 2, k = Math.floor(G.sceneT / h); if (h - G.sceneT % h < .3 && this.swing !== k) { this.swing = k; this.sfx('chain'); } }                       // 链子的声音在荡过中间时最响，提前 0.3 秒放
    const away = !!(b && b.sub === '下楼'); if (away !== !!this.away) { this.away = away; this.cur.duck(away ? .25 : 1, .4); }                                                                             // 他下楼拿牌去了，剩她一个人，听得见钟在走
    if (away || G.mode === '茶室' || G.mode === '烧牌') { const k = Math.floor(G.t * 2); if (k !== this.beat) { this.beat = k; this.sfx(k % 2 ? 'tock' : 'tick'); } }
    const s = G.mode === '打' ? '打' + G.floor + (b && b.ph === 2 ? '二' : b && b.st !== '来' ? '一' : '') : G.mode; if (s !== this.scene) { this.scene = s; this.change(G, b); }
    if (G.mode === '登顶' && !this.end && G.sceneT < .7) this.end = 1;                                                                                                                                   // 直接从登顶那一刻开始的
    if (G.mode === '登顶' && this.end === 1 && G.sceneT > .71) { this.end = 2; this.boss = 1; this.B.start(3, 59.97); this.B.finish(); }                                                                     // 首领曲的收尾：当、当、当
  }
  // 换了场面，音乐跟着换
  change(G, b) {
    const M = this.M; if (G.mode === '倒下' || G.mode === '登顶') { this.hush(); return; } if (G.mode === '茶室') { M.stop(.7); return; } if (G.mode === '烧牌' || G.mode === '修电梯') return;
    if (G.mode === '猜拳') { this.hush(); this.cur.duck(.35, .25); return; } if (G.mode === '电梯') { this.loadBoss(); M.start(1); M.duck(.75, .3); return; }                                              // 猜拳压低；坐电梯只剩一样乐器，就是电梯音乐 if (G.floor >= 6) this.loadBoss();
    if (G.mode === '楼梯') { this.hush(); if (!M.on) M.start(this.lv); M.level(Math.max(1, LAYERS[G.floor] - 2)); M.duck(.75, .3); return; }
    if (G.floor < 8) { this.lv = LAYERS[G.floor]; if (!M.on) M.start(this.lv); else M.level(this.lv); M.duck(1, .2); return; }
    if (this.end) return; M.stop(.6); if (!this.bossOk) { this.loadBoss().then(() => { if (this.scene.startsWith('打8') && !this.B.on && !this.end) { this.boss = 1; this.B.start(b && b.ph === 2 ? 3 : 2); } }); return; }                // 塔顶：他回头以前只有低音，动手加铜管，半血全上
    this.boss = 1; const n = !b || b.st === '来' ? 1 : b.ph === 2 ? 3 : 2; if (!this.B.on) this.B.start(n); else this.B.level(n); this.B.duck(this.away ? .3 : 1, .3);
  }
}
root.TowerSound = Sound;
})(globalThis);
