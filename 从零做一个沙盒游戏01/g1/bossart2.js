// 守林人的画法（美术交的图）。只读 boss1.js 的状态，不参与玩法。每个状态放哪张图哪一帧照 art1/out/READY.md 的对照表；
// 关键姿势之间不叠化，靠几帧位移、压扁回弹、前后倾来接：举得慢、砸得快、砸到地停一下再弹回来。
import { clamp, lerp, sm } from '../terra.js';
export const BB = { W: 380, H: 270, OX: 190, OY: 246 };
export const hasArt = (P) => !!(P.S.boss_idle && P.S.boss_idle.v1 && P.S.boss_slam_up && P.S.boss_walk && P.S.boss_kneel && P.S.boss_sprout);
const TAU = 6.2831853, key = (u, T) => { let i = 0; while (i < T.length - 1 && u >= T[i + 1]) i++; return i; }, bn = (t, amp, k = 9, w = 21) => (t < 0 ? 0 : amp * Math.exp(-t * k) * Math.cos(t * w)); // 换姿势的那一下：先压，再弹回来
export const EMBER = 1.6; // 半血以后，裂纹像炭火一样明暗一轮几秒
// 现在的姿势：{ n 图, f 帧, sx, sy, sk 前倾（每高 1 像素往前几像素）, dx, dy, tell 预兆亮到几成, box 亮哪一块, fist }
export function poseOf(B) {
  const st = B.st, t = B.stT, D = B.stD || 1, u = clamp(t / D), at = B.at, mv = B.move, o = { n: 'idle', f: 0, sx: 1, sy: 1, sk: 0, dx: 0, dy: 0, tell: 0, box: null, eye: 1 }, br = Math.sin(at * 1.9), sq = (v) => { o.sy *= 1 - v; o.sx *= 1 + v * .55; }, since = (T, i) => (u - T[i]) * D, V = B.vis || { off: 0, ph: 0 };
  o.dx = V.off;
  if (st === '睡着') { o.n = 'sleep'; o.sy = 1 + .010 * Math.sin(at * 1.1); o.eye = 0; }
  else if (st === '站起来') { const T = [0, .28, .50, .70, .86], i = key(u, T); o.n = 'wake'; o.f = i; sq(-bn(since(T, i), i ? -.055 : 0)); o.dx += u < .8 ? Math.sin(at * 47) * (u < .28 ? .8 : .5) : 0; o.sk = i ? bn(since(T, i), .035, 6, 14) : 0; o.eye = sm(.1, .3, u); }
  else if (st === '看着你') { if (V.walk) { const q = ((V.ph / 96) % 1 + 1) % 1 * 6; o.n = 'walk'; o.f = Math.floor(q); const p = (V.ph / 48 % 1 + 1) % 1; sq(.028 * Math.exp(-p * 9)); o.sk = .012 * Math.sin(p * TAU); } else { o.f = [0, 0, 1, 1, 3, 1, 0, 2][Math.floor(at * 2.6) % 8]; o.sy = 1 + .011 * br; o.sk = .006 * br; } sq(bn(t, .030, 8, 18)); }
  else if (st === '预兆') {
    o.tell = sm(.02, .7, u); if (mv === '拍地') { const T = [0, .2, .45], i = key(u, T), s = since(T, i), k = 1 - Math.exp(-s * 9); o.n = 'slam_up'; o.f = i; /* 往后收着劲 */ o.sk = i === 0 ? lerp(.05, .0, k) : i === 1 ? lerp(.05, -.03, k) : lerp(.02, -.055 - .02 * sm(.6, 1, u), k); sq(i === 2 ? -.022 * k : lerp(.05, 0, k)); if (u > .78) o.dx += Math.sin(at * 70) * .7; o.box = [-46, -232, 150, 128]; }
    else if (mv === '树根') { const T = [0, .25, .55], i = key(u, T), s = since(T, i); o.n = 'root_down'; o.f = i; sq(bn(s, i === 2 ? .07 : .035)); o.sk = bn(s, .03, 7, 15); if (i === 2) o.dx += Math.sin(at * 60) * .5; o.box = [-34, -72, 150, 72]; }
    else { const T = [0, .28, .60], i = key(u, T), s = since(T, i); o.n = 'seed_up'; o.f = i; sq(-bn(s, .045)); o.sk = -.02 * u; if (i === 2) { o.sx *= 1 + .018 * Math.sin(at * 34); o.sy *= 1 + .012 * Math.sin(at * 34 + 1.5); } o.box = [-20, -112, 110, 92]; }
  } else if (st === '出手') {
    if (mv === '拍地') { o.n = 'slam_hit'; if (!B.hitDone) { const k = clamp(t / .11); o.f = 0; o.sk = lerp(-.05, .07, k * k); o.dx += lerp(-6, 4, k * k); o.sy = lerp(1.05, .985, k); o.tell = 1; o.box = [-20, -120, 170, 120]; } else { const s = Math.max(0, t - .117); o.f = 1; sq(.105 * Math.exp(-s * 13) - .030 * Math.sin(Math.min(1, s / .22) * Math.PI)); o.tell = 1 - sm(0, .2, s); o.box = [30, -60, 110, 60]; } }
    else if (mv === '树根') { o.n = 'root_down'; o.f = 2; sq(.03 * (1 - sm(0, .3, t)) + .012 * Math.sin(at * 30)); o.tell = 1 - sm(.1, .5, t); o.box = [-34, -72, 150, 72]; }
    else { o.n = 'seed_spit'; o.f = t < .30 ? 0 : 1; const i = Math.min(4, Math.floor((t - .04) / .055)), s = t - .04 - i * .055; o.dx += i >= 0 && t < .36 ? -4 * Math.exp(-Math.max(0, s) * 30) : 0; o.sk = t < .3 ? lerp(-.04, .05, sm(0, .08, t)) : .03; sq(t < .3 ? .02 : bn(t - .3, .04)); o.tell = 1 - sm(.1, .4, t); o.box = [10, -112, 90, 92]; }
  } else if (st === '破绽' || st === '连招') {
    if (mv === '拍地') { if (st === '破绽' && u > .90) { o.n = 'root_down'; o.f = 1; o.dx += 6 * (1 - sm(.90, 1, u)); sq(bn((u - .90) * D, -.03)); } else { const s = Math.max(0, Math.sin(at * 13)) * (st === '连招' || u > .12 ? 1 : 0); o.n = 'slam_stuck'; o.f = s > .55 ? 1 : 0; /* 拔手：身子往后挣一下，拳头不动 */ o.sk = -.050 * s; sq(-.018 * s); } if (st === '连招') { o.tell = sm(0, .25, t) * (1 - sm(.6, 1, u)); o.box = [30, -60, 110, 60]; } }
    else if (mv === '树根') { if (t < .13) { o.n = 'root_down'; o.f = 1; sq(bn(t, -.03)); } else { const h = Math.sin(at * 8); o.n = 'pant'; o.f = h > 0 ? 0 : 1; o.sy = 1 + .020 * h; o.sx = 1 - .008 * h; o.sk = .012 * h; } }
    else if (u > .92) { o.n = 'root_down'; o.f = 0; } else { const h = Math.sin(at * 6.5); o.n = 'bow'; o.f = h > 0 ? 0 : 1; o.sy = 1 + .014 * h; sq(bn(t, .05)); }
  } else if (st === '踉跄') { o.n = 'hurt'; o.dx += -7 * Math.exp(-t * 7); o.sk = -.07 * Math.exp(-t * 6); sq(bn(t, .05)); }
  else if (st === '换阶段') { if (u < .47) { o.n = 'bow'; o.f = Math.floor(at * 5) % 2; o.dx += Math.sin(at * 55) * (.4 + 1.6 * u); sq(.02 + .03 * sm(.2, .47, u)); } else if (u < .86) { const s = (u - .47) * D; o.n = 'crack'; sq(-bn(s, .09, 7, 17)); o.sk = -.04 * Math.exp(-s * 4); o.dx += Math.sin(at * 60) * 1.2 * Math.exp(-s * 3); } else { sq(bn((u - .86) * D, .045)); } }
  else if (st === '跪下') { const T = [0, .30, .56, .80], i = key(u, T), s = since(T, i); o.n = 'kneel'; o.f = i; sq(bn(s, i === 1 ? .08 : i ? .045 : .02, 6, 13)); o.eye = 1 - .85 * sm(.45, 1, u); }
  else if (st === '变回树桩') { o.n = 'sprout'; o.f = 0; sq(bn(t, .03, 5, 11)); o.eye = 0; }
  else if (st === '小苗') { const k = B.sprout; o.n = 'sprout'; o.f = k < .06 ? 0 : k < .36 ? 1 : k < .72 ? 2 : 3; o.eye = 0; }
  if (B.wob) { o.sk += clamp(B.wob, -8, 8) * .006 * B.dir; } return o;
}
// 一张图的发光像素在哪（格内坐标的重心），给柔光用；box 只看那一块
function spot(P, n, f, box) { const k = 'sp2' + n + f + (box ? box.join() : ''); if (P.L[k] !== undefined) return P.L[k]; const s = P.S[n]; if (!s) return (P.L[k] = null); const c = P.mk(s.w, s.h), g = c.getContext('2d'); g.drawImage(s.img, f * s.w, 0, s.w, s.h, 0, 0, s.w, s.h); const D = g.getImageData(0, 0, s.w, s.h).data; let a = 0, x = 0, y = 0; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (D[(j * s.w + i) * 4 + 3] > 100) { const X = i - s.ax, Y = j - s.ay; if (box && (X < box[0] || X > box[0] + box[2] || Y < box[1] || Y > box[1] + box[3])) continue; a++; x += X; y += Y; } return (P.L[k] = a > 3 ? [x / a, y / a] : null); }
export const ember = (B) => .27 + .13 * Math.sin(B.at / EMBER * TAU); // 平时：暗，慢慢呼吸
export function bossArt2(P, G, B) {
  const Q = P.bossBuf2 || (P.bossBuf2 = { c: P.mk(BB.W, BB.H), e: P.mk(BB.W, BB.H) }), S = P.S, o = poseOf(B), c = Q.c.getContext('2d'), e = Q.e.getContext('2d'), half = B.ph === 2 && S['boss2_' + o.n] ? 1 : 0, n = (half ? 'boss2_' : 'boss_') + o.n, s = S[n], f = Math.min(s.n - 1, o.f), d = B.dir;
  for (const g of [c, e]) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; g.clearRect(0, 0, BB.W, BB.H); g.setTransform(d * o.sx, 0, -d * o.sk * o.sy, o.sy, BB.OX + Math.round(d * o.dx), BB.OY + Math.round(o.dy)); }
  const put = (g, im, a = 1) => { if (a <= .003) return; g.globalAlpha = Math.min(1, a); g.drawImage(im, f * s.w, 0, s.w, s.h, -s.ax, -s.ay, s.w, s.h); g.globalAlpha = 1; }, em1 = S['boss_' + o.n + '_em'], em2 = S['boss2_' + o.n + '_em'];
  put(c, s.img); const lv = half ? ember(B) : 0; if (half && em2) put(c, P.tintStill(n + '_em', em2, '#6b2a22'), 1 - lv * .8); /* 画死在图上的亮裂纹先压暗，再按炭火的明暗加回来 */
  if (half && em2) put(e, em2.img, lv); if (em1 && o.n !== 'crack') put(e, em1.img, o.eye * (o.n === 'seed_up' && f === 2 ? .55 + .4 * o.tell : .92)); if (o.n === 'crack' && em1) { const k = clamp((B.stT / B.stD - .47) / .39); put(e, em1.img, lerp(1, .5, k)); }
  if (o.tell > .02 && o.box && em2) { const b = o.box; for (const [g, a] of [[e, o.tell]]) { g.save(); g.beginPath(); g.rect(b[0], b[1], b[2], b[3]); g.clip(); put(g, em2.img, a); g.globalCompositeOperation = 'lighter'; put(g, em2.img, a * (.35 + .15 * Math.sin(B.at * 18))); g.restore(); } }
  if (B.fl > .35) put(c, P.white(n, s), clamp((B.fl - .35) * 1.5) * .30);
  const W = (p) => (p ? [d * (o.dx + p[0] * o.sx - p[1] * o.sk * o.sy), p[1] * o.sy + o.dy] : null); Q.o = o; Q.eye = o.eye > .05 ? W(spot(P, 'boss_' + o.n + (o.n === 'crack' ? '_em' : '_em'), f, o.n === 'seed_up' || o.n === 'crack' || o.n === 'kneel' ? [-10, -152, 100, 60] : null)) : null; Q.tell = o.tell > .02 && o.box ? W(spot(P, 'boss2_' + o.n + '_em', f, o.box)) : null; Q.lv = lv; return Q;
}
// 小苗挡在它身后的暗色上才看得清：从断口往上那一截
export const SPROUT = { x: 4, y: -92 };
