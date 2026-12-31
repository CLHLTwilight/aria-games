// 招式表。敌人的招和她的牌是同一张表：
//   hero = 她打出来什么样；foe = 敌人打出来什么样。两边都有的，就是偷得到的招。
// 敌人从自己的 deck 里抽招（见 rooms.js 的 FOES），所以以后想让牌少一张、多一包，只动 deck 就行。
(function (root) {
'use strict';
const T = root.Tower = root.Tower || {};
const INF = 9999;
const CARDS = {};
// hero：up 起手帧，ev 判定帧，can 从这帧起能接别的动作，end 收招，r 够得着多远（给机器人和自动转身用），
//       both 两侧都打，dash [从第几帧, 到第几帧, 速度]，inv 前几帧打不到，pose 用哪套动作，pre 一出手就先放的特效，snd 声音（each = 每一下都响）
const add = (id, set, desc, hero, run, foe) => {
  CARDS[id] = { id, set, desc, hero: Object.assign({ up: 6, ev: [7], can: 16, end: 22, r: 70, pose: 'atk3' }, hero, { run }), foe };
};

// ── 开局就有的 ──
add('重挥', '底', '往前重重一挥，伤害 10', { r: 74, snd: 'heavy_swing' },
  (G, p, m) => { G.fxs('heavy', p.x, p.y, p.dir, 78); G.swing(p, 78, 10 * m, { kb: 130, big: 1 }); });
add('前刺', '底', '往前冲一段，路上的都打，伤害 8', { ev: [6], dash: [3, 12, 420], r: 104, can: 15, end: 20, pose: 'thrust', snd: 'thrust' },
  (G, p, m) => { G.fxs('thrust', p.x, p.y, p.dir, 112); G.swing(p, 112, 8 * m, { kb: 40, back: 34 }); });

// ── 火：点着就跑 ── 燃烧留在敌人身上，半秒跳一次，伤害等于层数，然后少一层。她只管躲
add('火星', '火', '远远地点燃前面的敌人，13 层', { r: 140, pose: 'throw', snd: 'spark_card' },
  (G, p, m) => { G.fxs('spark', p.x, p.y, p.dir, 148); G.swing(p, 148, 2 * m, { burn: 13 }); });
add('火路', '火', '往后滑开，原地留一条火，踩到就烧 11 层', { up: 2, ev: [3], dash: [3, 14, -400], inv: 15, can: 16, end: 20, r: 130, pose: 'back', snd: 'fireroll' },
  (G, p, m) => { G.fires.push({ x0: p.x + p.dir * 34 - 58, x1: p.x + p.dir * 34 + 58, y: p.gy, t: 0, life: 6, n: 11 * m }); });
add('添柴', '火', '全场敌人的燃烧翻倍', { r: INF, both: 1, pose: 'raise', snd: 'stoke' },
  (G, p) => { G.fxs('ring', p.x, p.y - 30, 1, 110, { c: '火' }); for (const f of G.foes) if (f.burn) { f.burn = Math.min(G.T.burnMax, f.burn * 2); G.fxs('flare', f.x, f.y - f.h * .5, 1, 34); } });
add('引爆', '火', '烧着的全炸开炸晕，每层伤害 16，波及旁边', { r: INF, both: 1, up: 9, ev: [10], can: 20, end: 26, pose: 'raise', snd: 'ignite' },
  (G, p, m) => { const L = G.foes.filter((f) => f.burn).map((f) => { const n = f.burn; f.burn = 0; G.fxs('boom', f.x, f.y - f.h * .5, 1, 34 + n * 3); return { x: f.x, y: f.y, n }; }); for (const b of L) for (const f of [...G.foes]) if (Math.abs(f.x - b.x) < 70 && Math.abs(f.y - b.y) < 60) G.hurtFoe(f, b.n * 16 * m, { pierce: 1, big: 1, stun: 1.4 }); });

// ── 缠：聚起来，一把砸 ── 缠住七秒：走不开、打不飞、扑不远，出手也慢
add('收拢', '缠', '把所有敌人拉过来缠成一团，走不开，出手慢一半', { r: INF, both: 1, up: 7, ev: [8], pose: 'spin', snd: 'gather' },
  (G, p, m) => { G.fxs('pull', p.x + p.dir * 40, p.y - 26, 1, 250); G.gather(p, 34); for (const f of [...G.foes]) G.hurtFoe(f, 8 * m, { pierce: 1, tie: 7, stun: 1 }); });
add('旋伞', '缠', '绕身转四圈，每圈 11，打中的缠住', { r: 66, both: 1, ev: [6, 12, 18, 24], can: 30, end: 34, pose: 'spin', snd: 'spin' },
  (G, p, m, i) => { if (!i) G.fxs('spin', p.x, p.y - 34, p.dir, 74, { life: .44, stick: 1 }); G.around(p, 74, 11 * m, { tie: 7 }); });
add('落锤', '缠', '缠住的全都挨砸，每个 90，多缠一个加 35', { r: 66, up: 11, ev: [12], can: 24, end: 30, snd: 'hammer', pre: (G, p) => G.fxs('hammer', p.x + p.dir * 44, p.y, p.dir, 80, { life: .44, land: .2 }) },
  (G, p, m) => { // 丝带把他们连在一起：砸中一个缠住的，其余缠住的一起疼
    const q = G.foesIn(G.front(p, 88)), tied = G.foes.filter((f) => f.tie > 0 && f.hp > 0 && f.st !== '来' && f.st !== '掉'), n = q.some((f) => f.tie > 0) ? tied.length : 0; for (const f of q) if (!(f.tie > 0)) G.hurtFoe(f, 14 * m, { big: 1, tie: 7 }); // 没缠住的，先缠上
    if (n) { for (const f of tied) { G.fxs('quake', f.x, f.y, 1, 34 + n * 8, { c: '缠' }); G.hurtFoe(f, (55 + 35 * n) * m, { big: 1, pierce: 1, stun: 1.6 }); } G.shake = 6 + n * 3; if (n > 1) G.stat.multi++; } });

// ── 推：保命，用墙打人 ──
add('弹开', '推', '推开两侧敌人并打断，撞墙再受 28', { r: 90, both: 1, up: 3, ev: [4], pose: 'pop', snd: 'push' },
  (G, p, m) => { G.fxs('ring', p.x, p.y - 30, 1, 100, { c: '推' }); G.around(p, 98, 6 * m, { kb: 560, stun: .4, wall: 28 * m, pierce: 1, away: 1 }); });
add('撑伞', '推', '伞影一直撑到这副牌打完，挨打只疼四成', { r: 999, both: 1, up: 1, ev: [2], can: 8, end: 12, pose: 'pop', snd: 'guard' },
  (G, p, m) => { p.guard = 1; p.guardM = m; });

// ── 连：停不下来 ── 0.8 秒没打中，连击就断
add('快手', '连', '六秒内普攻快一倍，每打中一下补一刀 5', { r: 120, both: 1, up: 2, ev: [3], can: 8, end: 10, pose: 'card', snd: 'quick' },
  (G, p, m) => { p.fast = 6; p.fastM = m; G.fxs('ring', p.x, p.y - 30, 1, 40, { c: '连' }); });
add('连刺', '连', '往前连刺六下，每下 6', { r: 80, up: 4, ev: [5, 9, 13, 17, 21, 25], can: 29, end: 33, pose: 'thrust', snd: 'stab', each: 1 },
  (G, p, m, i) => { G.fxs('stab', p.x + p.dir * 14, p.y - 22 - (i * 13) % 26, p.dir, 74, { life: .12 }); G.swing(p, 88, 6 * m, {}); });
add('尾击', '连', '连击过八下以后，每多一下伤害加 15', { r: 78, up: 8, ev: [9], can: 20, end: 26, pose: 'atk2', snd: 'finisher' },
  (G, p, m) => { const n = Math.min(20, G.combo); G.fxs('cross', p.x + p.dir * 48, p.y - 32, p.dir, 44 + n * 1.8); G.swing(p, 90, Math.max(5, (n - 8) * 15) * m, { big: 1, kb: 60 }); });
add('暖茶', '连', '往前一泼，伤害 10，连击过八下就回 3 血', { r: 76, pose: 'pour', snd: 'tea' },
  (G, p, m) => { G.fxs('tea', p.x, p.y, p.dir, 84); if (G.swing(p, 84, 10 * m, {}) && G.combo > 8) G.heal(3); });

// ── 空：把牌打光，最后那一下放大 ── 压轴沉底，回味浮顶，中间越薄轮得越快
add('压轴', '空', '永远排在最后一张，伤害 68', { r: 112, up: 8, ev: [9], can: 20, end: 26, pose: 'raise', snd: 'pillar' },
  (G, p, m) => { G.fxs('pillar', p.x + p.dir * 48, p.y, p.dir, 66); G.swing(p, 128, 68 * m, { big: 1, kb: 60, up: 200, pierce: 1 }); G.shake = 8; });
add('见底', '空', '伤害 80，这副每剩一张就少 18', { r: 92, up: 7, ev: [8], can: 18, end: 24, pose: 'throw', snd: 'empty_hand' },
  (G, p, m) => { const n = p.left; G.fxs('cards', p.x, p.y - 34, p.dir, 104, { n: Math.max(1, 5 - n) }); G.swing(p, 104, Math.max(5, 80 - 18 * n) * m, { big: n < 3, kb: 40 }); });
add('回味', '空', '永远排在第一张，把上一副最后那招再打一次', { r: 0, pose: 'card', snd: 'echo' }, () => {});

// ── 偷来的 ── 每种敌人的每一招都有一张。foe 里：
//   kind 怎么打，warn 亮琥珀色多久，act 判定多久，tired 打空以后的破绽，rest 打中以后停多久，d 伤害，range 多近才会用，cd 之后隔多久
const foe = (kind, o) => Object.assign({ kind, warn: .55, act: .12, tired: 1.1, rest: .7, d: 9, range: 90, cd: 1.4 }, o);
add('飞扑', '偷', '扑出去，路上的都打，伤害 12', { ev: [5], dash: [2, 13, 520], r: 140, inv: 14, can: 15, end: 19, snd: 'ball_leap', pose: 'thrust' },
  (G, p, m) => { G.ghost('发条球', '飞扑', p.x, p.y, p.dir); G.swing(p, 148, 12 * m, { big: 1, kb: 50, back: 34 }); },
  foe('leap', { warn: .55, range: 165, d: 8, tired: 1.1 }));
add('铃铛', '偷', '铃铛穿过一整排，伤害 11', { r: 420, snd: 'bell_throw', pose: 'throw' },
  (G, p, m) => { G.ghost('敲钟徒', '铃铛', p.x - p.dir * 14, p.y, p.dir); G.shoot(p, { k: 'bell', v: 500, d: 11 * m, w: 10, h: 40, kb: 100, y: p.y - 30 }); },
  foe('lob', { warn: .6, range: 460, v: 300, d: 7, cd: 1.7, tired: .9 }));
add('撞钟', '偷', '顶着敌人撞到墙，伤害 10，撞墙再加 8', { ev: [6], dash: [3, 13, 440], r: 116, inv: 14, can: 16, end: 20, snd: 'dial_charge', pose: 'thrust' },
  (G, p, m) => { G.ghost('抱钟的', '撞钟', p.x + p.dir * 16, p.y, p.dir); G.swing(p, 122, 10 * m, { back: 34, kb: 700, wall: 8 * m, stun: 1, pierce: 1, big: 1 }); },
  foe('charge', { warn: .7, range: 180, v: 560, act: .36, d: 8, tired: 1.5 }));
add('震地', '偷', '两侧地面一起震，伤害 12，震晕', { r: 104, both: 1, up: 8, ev: [9], can: 19, end: 25, snd: 'cask_slam', pose: 'atk3' },
  (G, p, m) => { G.ghost('发条桶', '震地', p.x, p.y, p.dir); G.fxs('quake', p.x, p.y, 1, 116, { c: '偷' }); G.around(p, 116, 12 * m, { stun: 1, big: 1, pierce: 1 }); G.shake = 10; },
  foe('slam', { warn: .75, act: .42, range: 84, len: 104, d: 10, tired: 1.5, cd: 1.6 }));
add('三连', '偷', '连抽三下，每下 6', { r: 88, up: 4, ev: [5, 13, 21], can: 28, end: 33, snd: 'long_lash', pose: 'atk1' },
  (G, p, m, i) => { G.ghost('长臂', '三连', p.x - p.dir * 10, p.y, p.dir, i); G.swing(p, 100, 6 * m, { big: 1, up: 100 }); },
  foe('front', { warn: .55, n: 3, gap: .52, range: 96, len: 118, up: 96, d: 7, tired: 1.6, step: 34, cd: 1 }));
add('摆锤', '偷', '把远处的全钩到面前，伤害 8，晕久一点', { r: INF, both: 1, up: 5, ev: [6], snd: 'long_pull', pose: 'raise' },
  (G, p, m) => { G.ghost('长臂', '摆锤', p.x - p.dir * 10, p.y, p.dir); G.gather(p, 36); for (const f of [...G.foes]) G.hurtFoe(f, 8 * m, { stun: 1.4, pierce: 1, big: 1 }); },
  foe('front', { warn: .75, range: 320, near: 80, len: 330, up: 62, d: 8, tired: 1.3, drag: 1, cd: 1 }));
add('横扫', '偷', '身前扫一大片，伤害 20', { r: 150, up: 6, ev: [7], can: 18, end: 24, snd: 'keeper_sweep', pose: 'atk3' },
  (G, p, m) => { G.ghost('报时先生', '横扫', p.x - p.dir * 12, p.y, p.dir); G.swing(p, 162, 20 * m, { big: 1, kb: 160, pierce: 1, up: 110 }); },
  foe('front', { warn: .6, range: 128, len: 160, up: 100, d: 8, tired: 1.3, cd: .8 }));
add('落钟', '偷', '三口小钟砸向最近的敌人，每口 7', { r: INF, both: 1, ev: [7, 13, 19], can: 22, end: 26, snd: 'bell_fall', pose: 'raise' },
  (G, p, m, i) => { if (!i) G.ghost('报时先生', '落钟', p.x - p.dir * 12, p.y, p.dir); const f = G.near(); if (!f) return; G.fxs('bellfall', f.x, f.y, 1, 34, { c: '偷', life: .34 }); for (const q of [...G.foes]) if (Math.abs(q.x - f.x) < 44) G.hurtFoe(q, 7 * m, { pierce: 1, big: 1 }); },
  foe('bells', { warn: .4, n: 3, gap: .5, fall: .62, w: 32, range: INF, d: 8, tired: 1.3, cd: .9 }));
add('穿堂', '偷', '从这头冲到那头，伤害 20', { up: 2, ev: [3], dash: [3, 16, 1500], r: INF, inv: 20, can: 18, end: 24, snd: 'keeper_dash', pose: 'thrust' },
  (G, p, m) => { G.ghost('报时先生', '穿堂', p.x, p.y, p.dir); G.swing(p, 600, 20 * m, { big: 1, pierce: 1, back: 34 }); },
  foe('charge', { warn: .72, range: INF, v: 1450, act: .42, through: 1, d: 10, tired: 1.4, cd: .7 }));
add('报时', '偷', '当的一声，两道钟声往两边推，伤害 15', { r: 420, both: 1, snd: 'keeper_strike', pose: 'raise' },
  (G, p, m) => { G.ghost('报时先生', '报时', p.x, p.y, p.dir); for (const d of [-1, 1]) G.shoot({ x: p.x, y: p.y, dir: d }, { k: 'wave', v: 380, d: 15 * m, w: 16, h: 44, kb: 130, roll: 1 }); },
  foe('waves', { warn: .6, v: 290, n: 2, gap: .9, range: INF, d: 8, tired: 1.2, cd: .8 }));

const SETS = ['火', '缠', '推', '连', '空'];
const POOL = Object.keys(CARDS).filter((k) => SETS.includes(CARDS[k].set));
const START = ['重挥', '重挥', '撑伞', '前刺', '前刺'];

const RELICS = {
  空茶杯: '洗牌时，身边炸一圈，伤害 16',
  火柴盒: '普攻第三下点燃 5 层',
  旧怀表: '偷来的牌能用两次',
  橡皮筋: '牌组不超过五张时，洗牌不用等',
  小闹钟: '偷到招时，全场敌人晕一秒',
  长围巾: '闪避穿过敌人，伤害 9',
  重墨水: '每副第一张伤害翻倍',
  玻璃珠: '每连击八下，下一张立刻能打',
};
Object.assign(T, { CARDS, RELICS, SETS, POOL, START, INF });
})(globalThis);
