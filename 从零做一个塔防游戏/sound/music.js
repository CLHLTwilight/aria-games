// 配乐播放。同一首的分轨一起播，只调各自的音量，换层次落在小节线上
//   const M = new Music('./sound/audio/'); await M.load('td'); M.start(1);   // 要在点击或按键之后调用
//   M.level(2);            // 开到第几层（1 = 只有最平静的那条；最大 = 分轨条数）。默认等下一个小节线，M.level(3, { now: 1 }) 马上换
//   M.volume(.6); M.duck(.4, .3);   // 总音量；临时压低（说话、暂停时），M.duck(1) 放回
//   M.stop(.6);            // 淡出后停
//   M.finish();            // 首领倒下：不再循环，播过循环终点自动进收尾
//   M.once('rooms_key1');  // 放一个短音（按键、哨子），不影响正在放的曲子；先 await M.ready(['rooms_key1', …]) 就不会慢半拍
// 有分轨的：td moto tower rooms，以及各自的 _boss。其余（td_march、tea_full……）是单条，同样 load / start
const STEMS = { td: ['calm', 'fight', 'peak'], moto: ['calm', 'fight', 'peak'], rooms: ['calm', 'fight', 'peak'], tower: ['tick', 'pluck', 'wood', 'strings', 'brass', 'top'] };
for (const k of ['td', 'moto', 'tower', 'rooms']) STEMS[k + '_boss'] = ['drive', 'brass', 'top'];
let CUES = null;
export class Music {
  constructor(base = './sound/audio/', ctx = null) { this.base = base; this.ctx = ctx; this.name = ''; this.bufs = []; this.src = []; this.g = []; this.vol = .6; this.n = 1; this.t0 = 0; this.on = false; }
  get max() { return this.bufs.length; }
  audio() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
  async load(name, stems = STEMS[name]) {
    CUES ||= await (await fetch(this.base + 'cues.json')).json(); this.cue = CUES[name]; if (!this.cue) throw new Error('没有这首：' + name);
    // 手机内存小：分轨按 32 kHz 解码，省三分之一
    this.small = matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) <= 4;
    this.stop(0); this.bufs = await Promise.all((stems || ['']).map((s, i) => this.get(s ? `${name}-${i + 1}-${s}` : name))); this.name = name; return this;
  }
  async get(f) { const q = await fetch(this.base + f + '.m4a'); if (!q.ok) throw new Error('没有这个文件：' + f); return new OfflineAudioContext(2, 1, this.small ? 32000 : 44100).decodeAudioData(await q.arrayBuffer()); }
  async ready(L) { this.sm ||= {}; await Promise.all(L.map(async (f) => { this.sm[f] ||= await this.get(f); })); }
  once(f, v = 1, wait = 0) { const b = this.sm?.[f]; if (!b) { this.ready([f]); return; } const c = this.audio(), s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v * this.vol; s.connect(g).connect(c.destination); s.start(c.currentTime + wait); (this.live ||= new Set()).add(s); s.onended = () => this.live.delete(s); }
  hush() { this.live?.forEach((s) => { try { s.stop(); } catch {} }); }   // 把还在响的短音都停掉
  finish() { this.src.forEach((s) => { s.loop = false; }); if (this.on) this.ends = this.t0 + this.cue.len; }
  start(level = 1, at = 0) {
    const c = this.audio(), lp = this.cue.loop, [a, b] = lp || [0, this.cue.len], t = c.currentTime + .06; this.stop(0); this.n = level;
    this.out = c.createGain(); this.out.gain.value = this.vol; this.dk = c.createGain(); this.out.connect(this.dk).connect(c.destination);
    this.bufs.forEach((buf, i) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = !!lp; s.loopStart = a; s.loopEnd = b; g.gain.value = i < level ? 1 : 0; s.connect(g).connect(this.out); s.start(t, at); this.src.push(s); this.g.push(g); });
    this.t0 = t - at; this.on = true; return this;
  }
  get pos() { if (!this.on) return 0; const [a, b] = this.cue.loop || [0, 1e9], p = Math.max(0, this.ctx.currentTime - this.t0); return p < b ? p : a + (p - a) % (b - a); }
  // 离下一个小节线还有几秒
  toBar() { const p = this.pos, [a, b] = this.cue.loop || [0, this.cue.len], q = this.cue.bars.find((x) => x > p + .03 && x < b - .01); return (q ?? b) - p; }
  level(n, o = {}) {
    n = Math.max(1, Math.min(this.max, n)); if (n === this.n) return; const up = n > this.n; this.n = n; if (!this.on) return;
    const t = this.ctx.currentTime + (o.now ? 0 : this.toBar()); this.g.forEach((g, i) => { g.gain.cancelScheduledValues(this.ctx.currentTime); g.gain.setValueAtTime(g.gain.value, this.ctx.currentTime); g.gain.setTargetAtTime(i < n ? 1 : 0, t, up ? .04 : .35); });
  }
  volume(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, .05); }
  duck(v, k = .25) { if (this.dk) this.dk.gain.setTargetAtTime(v, this.ctx.currentTime, k); }
  stop(fade = .4) { if (!this.src.length) return; const c = this.ctx, L = this.src; if (fade) this.out.gain.setTargetAtTime(0, c.currentTime, fade / 3); L.forEach((s) => { try { s.stop(c.currentTime + fade); } catch {} }); this.src = []; this.g = []; this.on = false; }
}
