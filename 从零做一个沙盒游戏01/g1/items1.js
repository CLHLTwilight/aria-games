// 物品只有这一张表。背包、掉落、合成、伤害、镐力、图标，全从这里读：加一行，就多一样东西。
export const ITEMS = {
  wood: { name: '木头', max: 99, use: '合成', col: '#b9855c' }, stone: { name: '石头', max: 99, use: '合成', col: '#8f8cab' }, copper: { name: '铜矿', max: 99, use: '合成', col: '#e08a55' }, iron: { name: '铁矿', max: 99, use: '合成', col: '#c9d2e4' },
  seed: { name: '种子', max: 20, use: '种树', col: '#8fc97e' }, gel: { name: '凝胶', max: 99, use: '合成', col: '#8fe3a2' },
  pick_wood: { name: '木镐', max: 1, use: '挖', pick: 1, dmg: 4, col: '#c99a6a' }, pick_stone: { name: '石镐', max: 1, use: '挖', pick: 2, dmg: 6, col: '#a9a6c4' }, axe: { name: '斧子', max: 1, use: '砍树', axe: 1, dmg: 7, col: '#c9d2e4' },
  sword_wood: { name: '木剑', max: 1, use: '打', sword: 1, dmg: 7, col: '#c99a6a' }, sword_iron: { name: '铁剑', max: 1, use: '打', sword: 1, dmg: 12, col: '#e6ecf8' },
  torch: { name: '火把', max: 99, use: '照亮', col: '#ffb14a' }, tea: { name: '红茶', max: 5, use: '回血 40', heal: 40, col: '#d9705a' },
};
export const RECIPES = [
  { out: 'pick_wood', n: 1, need: { wood: 6 } }, { out: 'torch', n: 4, need: { wood: 1, gel: 1 } }, { out: 'pick_stone', n: 1, need: { wood: 3, stone: 8 } }, { out: 'sword_iron', n: 1, need: { wood: 2, iron: 6 } }];
export class Bag {
  constructor(n = 18, first = []) { this.n = n; this.s = Array.from({ length: n }, () => null); this.sel = 0; this.full = 0; for (const [id, q] of first) this.add(id, q); }
  count(id) { return this.s.reduce((a, q) => a + (q && q.id === id ? q.n : 0), 0); }
  has(id, n = 1) { return this.count(id) >= n; }
  // 先叠到已有的格子，再找空格；返回装不下的数量
  add(id, n = 1) { const m = ITEMS[id].max; for (const q of this.s) if (q && q.id === id && q.n < m) { const k = Math.min(n, m - q.n); q.n += k; q.t = 0; n -= k; if (!n) return 0; } for (let i = 0; i < this.n && n; i++) if (!this.s[i]) { const k = Math.min(n, m); this.s[i] = { id, n: k, t: 0 }; n -= k; } if (n) this.full = 1.4; return n; }
  room(id) { return this.s.some((q) => !q || (q.id === id && q.n < ITEMS[id].max)); }
  take(id, n = 1) { if (!this.has(id, n)) return false; for (let i = this.n - 1; i >= 0 && n; i--) { const q = this.s[i]; if (q && q.id === id) { const k = Math.min(n, q.n); q.n -= k; n -= k; if (!q.n) this.s[i] = null; } } return true; }
  can(r) { return Object.entries(r.need).every(([k, v]) => this.has(k, v)); }
  // 合成：材料够才扣；做出来的东西放得下才算成
  craft(out) { const r = RECIPES.find((q) => q.out === out); if (!r || !this.can(r)) return false; const keep = this.s.map((q) => q && { ...q }); for (const k in r.need) this.take(k, r.need[k]); if (this.add(r.out, r.n)) { this.s = keep; return false; } return true; }
  slot(id) { return this.s.findIndex((q) => q && q.id === id); }
  get cur() { return this.s[this.sel]; }
  swap(a, b) { [this.s[a], this.s[b]] = [this.s[b], this.s[a]]; }
  step(dt) { this.full = Math.max(0, this.full - dt); for (const q of this.s) if (q) q.t = (q.t || 0) + dt; }
}
