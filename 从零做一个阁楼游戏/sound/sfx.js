// 音效播放。登记在 audio/sfx.json，每条自带音量、变体、最多同时几个、最短间隔，这里照着放
//   const S = new Sfx('./sound/audio/', () => M.audio());   // 和 music.js 共用一个声音出口；第一次点击或按键以后才会响
//   await S.load('td');
//   S.play('hit');                                   // 变体自己挑；order=climb 的连着放会一级一级升；停 reset 秒从头来（不写 = 1.2。注意要比这个动作的冷却长，不然永远升不上去）
//   S.play('woo', { rate: 1.1, pan: -.3, v: .8, wait: .05 });   // 变调、左右（-1 到 1）、相对音量、晚几秒响
//   S.play('enter', { n: 1 });                       // order=step 的用 n 指定第几个（从 0 数）
//   const h = S.play('star'); h.stop(.1);            // 会循环的那种，自己停；S.stop('bossTell') 把这个名字正在响的全停掉
//   S.volume(.8);
export class Sfx {
  constructor(base = './sound/audio/', ctx = null) { this.base = base; this.getCtx = ctx; this.vol = 1; this.T = {}; this.B = {}; this.live = {}; this.last = {}; this.seq = {}; this.pick = {}; }
  ctx() { if (!this.c) { this.c = this.getCtx ? this.getCtx() : new (window.AudioContext || window.webkitAudioContext)(); this.out = this.c.createGain(); this.out.gain.value = this.vol; this.out.connect(this.c.destination); } return this.c; }
  async load(game) {
    const J = await (await fetch(this.base + 'sfx.json')).json(), T = J[game]; if (!T) throw new Error('没有这一套音效：' + game); this.game = game; this.T = T; const dec = new OfflineAudioContext(1, 1, 44100), L = [...new Set(Object.values(T).flatMap((x) => x.files))];
    await Promise.all(L.map(async (f) => { try { this.B[f] = await dec.decodeAudioData(await (await fetch(`${this.base}sfx/${game}/${f}`)).arrayBuffer()); } catch { console.warn('音效没读出来', f); } })); return this;
  }
  play(name, o = {}) {
    const d = this.T[name], none = { stop() {} }; if (!d) return none; const c = this.ctx(); if (c.state !== 'running') return none; const t = c.currentTime, live = (this.live[name] ||= []);
    if (d.gap && t - (this.last[name] ?? -9) < d.gap) return none;
    let i = 0; const n = d.files.length; if (o.n != null) i = Math.min(n - 1, o.n); else if (d.order === 'climb') { this.seq[name] = t - (this.last[name] ?? -9) < (d.reset ?? 1.2) ? Math.min(n - 1, this.seq[name] + 1) : 0; i = this.seq[name]; } else if (n > 1) { do i = Math.floor(Math.random() * n); while (i === this.pick[name]); this.pick[name] = i; }
    this.last[name] = t; const b = this.B[d.files[i]]; if (!b) return none; while (live.length >= (d.poly || 3)) live[0].stop(.03);
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = !!d.loop; s.playbackRate.value = o.rate || 1; g.gain.value = d.vol * (o.v ?? 1); s.connect(g); let e = g; if (o.pan && c.createStereoPanner) { e = c.createStereoPanner(); e.pan.value = o.pan; g.connect(e); } e.connect(this.out); s.start(t + (o.wait || 0));
    const h = { stop: (k = .06) => { const j = live.indexOf(h); if (j < 0) return; live.splice(j, 1); g.gain.setTargetAtTime(0, c.currentTime, k / 3); try { s.stop(c.currentTime + k); } catch {} }, gain: (v) => g.gain.setTargetAtTime(d.vol * v, c.currentTime, .05), rate: (r) => s.playbackRate.setTargetAtTime(r, c.currentTime, .05) }; live.push(h); s.onended = () => { const j = live.indexOf(h); if (j >= 0) live.splice(j, 1); }; return h;
  }
  stop(name, k = .06) { [...(this.live[name] || [])].forEach((h) => h.stop(k)); }
  volume(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(v, this.c.currentTime, .03); }
}
