// 对话就是一张表：什么时候（when）、说什么（text）、多要紧（pr）。每次开口，从对得上的里面挑 pr 最大的。
// c = { hour, night, chopped 砍过几棵, planted 种过几棵, ore 有没有矿, copper, iron, sword 有没有铁剑, boss 0 没见 1 在打 2 打完, met 聊过几次, seen 说过的 id }
export const LINES = [
  { id: 'after', pr: 100, cond: '守林人睡着了', when: (c) => c.boss === 2, text: ['它又睡着了。', '那棵小苗，你记得浇水。'] },
  { id: 'chop20', pr: 90, cond: '砍树 ≥ 20', once: 1, when: (c) => c.chopped >= 20, text: ['你今天，砍了二十棵树哦。', '种子在你包里吧，种回去几棵。'] },
  { id: 'before', pr: 80, cond: '有铁剑，还没打首领', when: (c) => c.boss < 2 && c.sword, text: ['空地那边的老树桩，最近好像……不太高兴。', '它抬手的时候，别往前冲。'] },
  { id: 'first', pr: 60, cond: '第一次见面', when: (c) => c.met === 0, text: ['你醒啦。', '东边是树林，树林底下有矿。', '空地上那根老树桩……先别去碰它。'] },
  { id: 'ore', pr: 50, cond: '包里有矿', when: (c) => c.ore, text: ['挖到矿啦？', '六块铁，两块木头，能打一把剑。'] },
  { id: 'night', pr: 30, cond: '天黑', when: (c) => c.night, text: ['天黑啦，快点回家吧。', '灯蛾停住发亮的时候，往旁边让一步。'] },
  { id: 'dusk', pr: 25, cond: '黄昏', when: (c) => c.hour >= 17 && c.hour < 19.4, text: ['每天就这一会儿最好看。', '坐下来喝口茶吧。'] },
  { id: 'morning', pr: 20, cond: '早上', when: (c) => c.hour >= 5 && c.hour < 11, text: ['早上好呀！今天也要小心哦。'] },
  { id: 'day', pr: 10, cond: '什么条件都没有', when: () => true, text: ['今天风很小。', '适合砍树，也适合什么都不干。'] },
];
export const ctx = (G) => ({ hour: G.hour, night: G.night > .5, chopped: G.count.chop, planted: G.count.plant, ore: G.bag.has('iron') || G.bag.has('copper'), copper: G.bag.count('copper'), iron: G.bag.count('iron'), sword: G.bag.has('sword_iron'), boss: G.boss ? (G.boss.down ? 2 : G.boss.awake ? 1 : 0) : G.bossDone ? 2 : 0, met: G.count.talk, seen: G.said });
// 返回 { line, why: 所有对得上的（按优先级排好） }，why 给讲解画面用
export function pick(G, c = ctx(G)) { const why = LINES.filter((l) => (!l.once || !c.seen || !c.seen[l.id]) && l.when(c)).sort((a, b) => b.pr - a.pr); return { line: why[0], why, c }; }
// 对话框：G.talk = { npc, line, i 第几句, t 这句过了几秒 }
export function openTalk(G, npc) { const r = pick(G); G.talk = { npc, line: r.line, why: r.why, i: 0, t: 0 }; G.said[r.line.id] = (G.said[r.line.id] || 0) + 1; G.count.talk++; npc.dir = G.p.x < npc.x ? -1 : 1; G.p.dir = -npc.dir; G.snd('page', .4); }
export const CPS = 14; // 一秒出几个字
export function nextTalk(G) { const k = G.talk; if (!k) return; const s = k.line.text[k.i]; if (k.t < s.length / CPS) { k.t = 9; return; } k.i++; k.t = 0; if (k.i >= k.line.text.length) { G.talk = null; G.snd('tick', .4); } else G.snd('tick', .35, 1.2); }
export function stepTalk(G, dt) { const k = G.talk; if (!k) return; const s = k.line.text[k.i], a = Math.floor(k.t * CPS); k.t += dt; if (Math.floor(k.t * CPS) !== a && a < s.length && a % 2 === 0) G.snd('tick', .12, 1.5 + (a % 3) * .1); }
