// 报时先生的脸：一面空钟盘，两根指针就是他的胡子，也是他的表情。
// f.face = { h 时针, m 分针 }，角度从十二点起、顺时针、单位度。只看状态决定，不影响打斗；画面直接拿来用。
(function (root) {
'use strict';
const T = root.Tower;
// 几点几分 → 两根指针各自的角度（按表情摆，不按真钟的走法）
const LOOK = {
  平常: [282, 78],     // 差不多九点一刻，两边平着
  得意: [302, 58],     // 十点十分，往上翘
  难过: [238, 122],    // 八点二十，往下耷拉
  没劲: [196, 164],    // 快六点半，全垂下来
  发火: [342, 18],     // 差点并到十二点，抖
  睁大: [270, 90],     // 一条直线
};
const near = (a, b) => ((b - a + 540) % 360) - 180; // 从 a 转到 b 最近的方向
T.stepFace = function (f, G, dt) {
  const c = f.face || (f.face = { h: 282, m: 78, vh: 0, vm: 0, spin: 0, look: '平常', since: 0 }); c.since += dt; let look = '平常', k = 90, d = 11;
  if (f.dim > .55 && !c.was) { c.spin = 1; c.vh = -1500; c.vm = 1900; } c.was = f.dim > .55; // 招被偷了：指针乱转
  if (c.spin > 0) { c.spin -= dt; c.vh *= 1 - dt * 1.1; c.vm *= 1 - dt * 1.1; c.h = (c.h + c.vh * dt + 3600) % 360; c.m = (c.m + c.vm * dt + 3600) % 360; c.look = '乱转'; if (c.spin <= 0) c.vh = c.vm = 0; return; }
  if (f.hp <= 0) { look = '没劲'; k = 26; d = 3; }
  else if (G.mode === '倒下') look = '得意';
  else if (f.st === '来') look = f.t > .75 ? '平常' : '睁大';
  else if (f.st === '换') look = '发火';
  else if (f.st === '破绽' || f.st === '晕') { look = '没劲'; k = 34; d = 2.2; }        // 累了，指针松松地晃
  else if (f.st === '歇' && f.got) look = '得意';                                           // 打中她，翘起来
  else if (f.hp < f.max * .2) look = '难过';
  let [h, m] = LOOK[look];
  if (f.st === '亮' && f.t0) { const u = 1 - f.t / f.t0; h = 282 + 78 * u * u; m = 78 - 78 * u * u; look = '到点'; k = 400; d = 34; } // 两根针往十二点并，并上了就出手
  if (f.st === '打') { h = 360; m = 0; look = '到点'; k = 400; d = 34; }
  if (look === '发火') { h += Math.sin(G.t * 70) * 5; m -= Math.sin(G.t * 63) * 5; } if (look === '得意') { const b = Math.sin(G.t * 9) * 7; h += b; m -= b; } if (look === '平常' && Math.floor(G.t * 1) % 4 === 3) { h -= 7; m += 7; }
  c.vh += (near(c.h, h) * k - c.vh * d) * dt; c.vm += (near(c.m, m) * k - c.vm * d) * dt; c.h = (c.h + c.vh * dt + 3600) % 360; c.m = (c.m + c.vm * dt + 3600) % 360; if (c.look !== look) { c.look = look; c.since = 0; }
};
})(globalThis);
