// 能直接拍的开局。每个都返回 { G, D, gen, m }：G 已经推到该开拍的那一刻，导演接着 yield* gen 就行（m = 那只怪）。
// 例：const { G, D, gen } = OPEN.moth(); play(F, G); yield* gen;
import { world1, Moth1, Beetle1, T } from './world1.js'; import { Pilot } from './pilot.js';
const mine = (o, x) => { const G = world1({ stage: 'mine', seed: 7, ui: 'off', ...o }); G.mobs = []; G.p.x = x * T; G.p.y = 62 * T; G.p.dir = 1; G.under = 1; G.props.push({ k: 'torch', x: 105.9 * T, y: 59.4 * T }); G.settle(); for (let i = 0; i < 20; i++) G.step(1 / 60); return { G, D: new Pilot(G) }; };
// 先推到 stop() 成立；生成器不断，接着演
const ff = (G, gen, stop, max = 20) => { for (let i = 0; i < max * 60 && !stop(); i++) { if (gen.next().done) break; G.step(1 / 60); } return gen; };
const stones = (r) => { for (const y of [58, 59, 60, 61]) for (const x of [108, 109]) r.G.set(x, y, 3); r.G.stopT = 0; return r; };
const tail = function* (D, gen, s) { yield* gen; yield* D.wait(s); };
export const OPEN = {
  // 木镐敲铁矿敲不动 → 换石镐三下敲碎
  iron: (o) => { const r = mine(o, 104.6); return { ...r, gen: r.D.tryIron() }; },
  // 木镐六下、石镐两下；compareWood / compareStone 是同一块石头的同一个开局，可以左右分屏
  compare: (o) => { const r = stones(mine(o, 105.6)); return { ...r, gen: r.D.compare() }; }, compareWood: (o) => { const r = stones(mine(o, 105.6)); return { ...r, gen: r.D.compare(108, 60, 'wood') }; }, compareStone: (o) => { const r = stones(mine(o, 105.6)); return { ...r, gen: r.D.compare(108, 60, 'stone') }; },
  // 灯蛾：盘旋 → 停住发光 → 俯冲 → 撞地晕 → 反击
  moth: (o = {}) => { const G = world1({ hour: 22, seed: 7, ui: 'off', ...o }); G.mobs = G.mobs.filter((m) => m.npc); G.spawnOn = 0; G.bag.add('sword_iron'); const D = new Pilot(G), m = new Moth1(G, 73.5 * T, undefined, { side: 1 }); G.mobs.push(m); G.p.x = 69.5 * T; G.p.y = G.ground(G.p.x); G.settle(); const gen = tail(D, D.fightMob(m), .8); ff(G, gen, () => m.st === '看见' && m.stT > .15); return { G, D, m, gen }; },
  // 石背虫：顿足 → 冲 → 跳过去 → 撞墙翻过来 → 反击
  beetle: (o = {}) => { const G = world1({ stage: 'mine', seed: 7, ui: 'off', ...o }); G.mobs = []; G.bag.add('sword_iron'); const D = new Pilot(G), m = new Beetle1(G, 97 * T, 62 * T, { dir: 1 }); G.mobs.push(m); G.p.x = 103.6 * T; G.p.y = 62 * T; G.p.dir = -1; G.under = 1; G.settle(); const gen = tail(D, D.fightMob(m), .8); ff(G, gen, () => m.st === '看见' && m.stT > .1); return { G, D, m, gen }; },
  // 史莱姆：蹲 → 跳 → 滚过去 → 愣住 → 反击
  slime: (o = {}) => { const G = world1({ hour: 17.8, seed: 7, ui: 'off', ...o }); G.mobs = G.mobs.filter((m) => m.npc || m.first); G.bag.add('sword_iron'); const D = new Pilot(G), m = G.mobs.find((q) => q.k === 'slime'); G.p.x = 65.5 * T; G.p.y = G.ground(G.p.x); G.settle(); const gen = tail(D, D.fightMob(m), .8); ff(G, gen, () => m.st === '看见'); return { G, D, m, gen }; },
};
