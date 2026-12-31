// 敌人、场地、每层来谁。
(function (root) {
'use strict';
const T = root.Tower = root.Tower || {};
const GY = 276; // 地面

// ── 敌人 ── deck 是他自己的牌堆：抽一张，打一张，抽完重洗
//   keep 喜欢离多远；shield 正面挡；big 推不动、打不断；art 是图的名字
const FOES = {
  发条球: { art: 'ball', hp: 78, w: 32, h: 32, v: 66, deck: ['飞扑'] },
  敲钟徒: { art: 'ringer', hp: 60, w: 24, h: 50, v: 56, keep: 200, deck: ['铃铛'] },
  抱钟的: { art: 'dial', hp: 104, w: 42, h: 62, v: 50, shield: 1, deck: ['撞钟'] },
  发条桶: { art: 'cask', hp: 146, w: 56, h: 60, v: 38, deck: ['震地'] },
  长臂: { art: 'long', hp: 1100, w: 44, h: 122, v: 74, big: 1, deck: ['三连', '三连', '摆锤'] },
  报时先生: { art: 'keeper', hp: 2900, w: 48, h: 150, v: 60, big: 1, boss: 1, deck: ['横扫', '横扫', '落钟'], deck2: ['横扫', '落钟', '穿堂', '穿堂', '报时', '报时'] },
};

// ── 场地 ── L R 左右墙；plats 能站上去的台子（从下面能跳穿）；lamp 来回摆的吊灯；boards 齿轮台，站久了会翻；ceil 天花板
const ROOMS = {
  门厅: { art: 'hall', L: 24, R: 616 },
  书库: { art: 'library', L: 24, R: 616, plats: [{ x0: 44, x1: 192, y: 212, k: 'shelf' }, { x0: 448, x1: 596, y: 212, k: 'shelf' }, { x0: 240, x1: 400, y: 154, k: 'plank' }] },
  吊灯厅: { art: 'lamps', L: 24, R: 616, lamp: { x: 320, y: -60, len: 292, amp: .74, T: 3.3 } },
  钟表间: { art: 'clocks', L: 24, R: 616 },
  茶室: { art: 'tea', L: 24, R: 616 },
  窄廊: { art: 'corridor', L: 160, R: 480, ceil: 116 },
  齿轮台: { art: 'gears', L: 24, R: 616, boards: 8 },
  塔顶: { art: 'top', L: 24, R: 616 },
  楼梯间: { art: 'stairs', L: 24, R: 616 },
};

// ── 每层的难度 ── hp 血乘几（跟着牌组一起长，正常凑牌的人觉得一样硬），d 伤害乘几，warn 预兆长几倍，cd 隔多久再出手乘几，atk 同时几个人出手，gap 两个人开始亮至少隔几秒
const PACE = {
  1: { hp: .8, d: .5, warn: 1.35, cd: 1.5, atk: 1, gap: .5 },
  2: { hp: .8, d: .45, warn: 1.2, cd: 1.3, atk: 1, gap: .45 },
  3: { hp: .85, d: .55, warn: 1.12, cd: 1.15, atk: 2, gap: .5 },
  4: { hp: 1, d: 1.2, warn: 1, cd: 1, atk: 2, gap: .42 },
  5: { hp: 1.15, d: 1.2, warn: 1, cd: 1, atk: 2, gap: .42 },
  6: { hp: 1.4, d: 1.4, warn: .95, cd: .8, atk: 3, gap: .34 },
  7: { hp: 1.5, d: 1.45, warn: .92, cd: .75, atk: 3, gap: .32 },
  8: { hp: 1.15, d: 1.6, warn: .9, cd: .7, atk: 1, gap: .3 },
};
// ── 每层来谁 ── 每扇门：foes 门牌上画谁；waves 一波一波；left 场上剩几个就来下一波；every 最多隔几秒，到点了没清完也来；crowd 场上最多几个；most 某一种同时最多几个；prize 打赢给什么（精英的 both = 遗物和牌都有）
// 一波里每个写成「谁@从哪来」：L R 左右门，T 从天上掉，A B C 站到左柜、右柜、吊板上
const E1 = '发条球', E2 = '敲钟徒', E3 = '抱钟的', E4 = '发条桶';
const w = (s) => s.split(' ').map((q) => { const [n, at] = q.split('@'); return { k: { 球: E1, 徒: E2, 盾: E3, 桶: E4 }[n], at }; });
const FLOORS = {
  1: { room: '门厅', doors: [{ foes: [E1], left: 0, waves: ['球@R', '球@L', '球@R 球@L', '球@L 球@R', '球@R 球@T 球@L'], prize: '牌' }] },
  2: { room: '书库', doors: [
    { foes: [E2, E1], left: 1, most: { 敲钟徒: 2 }, every: 6, waves: ['徒@B', '球@R 徒@A', '球@L 徒@C', '徒@B 球@R', '球@L 徒@C 球@R'], prize: '牌' },
    { foes: [E2], left: 1, most: { 敲钟徒: 2 }, every: 6, waves: ['徒@B', '徒@A 徒@B', '徒@C', '徒@A 徒@B', '徒@C 徒@A'], prize: '牌' }] },
  3: { room: '吊灯厅', doors: [
    { foes: [E3, E1], left: 1, every: 4.5, waves: ['盾@R', '球@L 盾@R', '盾@L 球@R', '盾@R 盾@L', '球@T 球@R 盾@L', '盾@R 球@L 球@T', '盾@L 盾@R'], prize: '牌' },
    { foes: [E3, E2], left: 1, every: 4.5, waves: ['盾@R', '盾@L 徒@R', '盾@R 盾@L', '徒@L 盾@R', '盾@L 徒@R', '徒@L 盾@R 盾@L'], prize: '遗物' }] },
  6: { room: '窄廊', doors: [
    { foes: [E4, E1], left: 1, every: 3.4, crowd: 6, waves: ['桶@R 球@L', '球@L 桶@R', '桶@L 球@R', '球@R 球@L 球@R', '桶@L 球@R 球@L', '桶@R 桶@L', '球@L 球@R 桶@R', '球@L 球@R 桶@L'], prize: '牌' },
    { foes: [E4, E3], left: 1, every: 3.6, crowd: 5, waves: ['桶@R 盾@L', '盾@R 盾@L', '桶@L 盾@R', '盾@L 桶@R', '盾@L 盾@R', '桶@L 盾@R 盾@L', '桶@R 盾@L'], prize: '遗物' }] },
  7: { room: '齿轮台', doors: [
    { foes: [E4, E2], left: 1, every: 4.2, crowd: 5, waves: ['桶@T 徒@T', '徒@T 桶@T', '徒@T 徒@T', '桶@T 徒@T', '桶@T 桶@T', '桶@T 徒@T 徒@T', '桶@T 徒@T'], prize: '牌' },
    { foes: [E1, E3, E2], left: 1, every: 4, crowd: 6, waves: ['球@T 徒@T', '盾@T 球@T', '徒@T 盾@T', '球@T 球@T 徒@T', '盾@T 徒@T 球@T', '盾@T 盾@T 球@T', '球@T 徒@T 盾@T'], prize: '牌' }] },
  8: { room: '塔顶', doors: [{ foes: ['报时先生'], waves: [[{ k: '报时先生', at: 470 }]], boss: 1 }] },
};
for (const f of Object.values(FLOORS)) for (const d of f.doors) { d.room = f.room; d.waves = d.waves.map((q) => typeof q === 'string' ? w(q) : q); }
const ELITE = { room: '钟表间', foes: ['长臂', E1], both: 1, left: 9, waves: [[{ k: '长臂', at: 430 }]], prize: '遗物', elite: 1, adds: [[.7, w('球@L')], [.35, w('球@L 球@R')]] };
const REST = { room: '茶室', rest: 1 };
Object.assign(T, { GY, FOES, ROOMS, PACE, FLOORS, ELITE, REST });
})(globalThis);
