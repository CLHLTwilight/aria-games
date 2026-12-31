// 时间系统：整个世界只看一个数 G.hour（0–24）。天色、灯、萤火虫、怪物、向导的作息、音乐，都从这里问。
import { mix } from '../tex.js'; import { clamp, lerp, sm } from '../terra.js';
// 时刻, 天顶, 天边, 照在东西上的光 r g b, 逆光边的颜色, 雾的颜色
const KEY = [
  [0, '#0b0e2a', '#2a2a5e', .20, .23, .44, '#8fa2e8', '#4a4f8e'], [4.6, '#10133a', '#33306a', .22, .24, .45, '#8fa2e8', '#4f5290'],
  [5.6, '#33356e', '#a06f92', .44, .40, .52, '#ffb9a0', '#9a7ba4'], [6.6, '#7c84c4', '#ffc9a6', .86, .73, .68, '#ffd2a0', '#f2c4b4'],
  [8.5, '#7db4e8', '#f4ebe2', 1, .97, .92, '#fff2cc', '#e8e6ea'], [12, '#6fb2ee', '#e4f2fa', 1.03, 1.03, 1.02, '#ffffee', '#dcebf2'], [15.6, '#84b0e4', '#fdeed6', 1.03, .99, .90, '#ffedbe', '#f0e2d6'],
  [17.2, '#8c8ad0', '#ffcf98', 1, .85, .70, '#ffd08a', '#f6c8a8'], [18.2, '#6a549e', '#ffa27e', .86, .64, .58, '#ffb070', '#e29a9a'], [19, '#3f3270', '#c8688a', .60, .46, .56, '#ff9a86', '#a06a98'],
  [20, '#1a1a48', '#4c3f7c', .32, .31, .52, '#a4a0ea', '#645a9c'], [21.4, '#0d102e', '#2d2c62', .21, .24, .45, '#8fa2e8', '#4c5090'], [24, '#0b0e2a', '#2a2a5e', .20, .23, .44, '#8fa2e8', '#4a4f8e']];
export const wrap = (h) => ((h % 24) + 24) % 24;
export function skyAt(h) { h = wrap(h); let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] <= h) i++; const a = KEY[i], b = KEY[i + 1], k = sm(a[0], b[0], h); return { top: mix(a[1], b[1], k), bot: mix(a[2], b[2], k), l: [3, 4, 5].map((c) => lerp(a[c], b[c], k)), rim: mix(a[6], b[6], k), fog: mix(a[7], b[7], k) }; }
// 傍晚起、清晨落的一段：a→b 升，c→d 降（过了零点写成 24 以上）
const span = (h, a, b, c, d) => { h = wrap(h); const q = h < 12 ? h + 24 : h; return sm(a, b, q) * (1 - sm(c, d, q)); };
export const nightK = (h) => span(h, 18.6, 20.4, 28.6, 30.2);          // 0 白天 … 1 深夜
export const lampK = (h) => span(h, 17.3, 18.3, 29.6, 30.6);           // 路灯、窗户
export const flyK = (h) => span(h, 18.0, 19.4, 27.5, 28.8);            // 萤火虫
export const duskK = (h) => { h = wrap(h); return sm(16.2, 17.8, h) * (1 - sm(19, 20.3, h)); };
export const dayK = (h) => { h = wrap(h); return sm(6, 8.2, h) * (1 - sm(16, 17.8, h)); };
// 太阳、月亮：u = 从左到右 0–1，v = 高度 0–1
export const orbs = (h) => { h = wrap(h); const o = []; if (h > 5.4 && h < 19.3) { const a = (h - 5.6) / 13.2; o.push({ moon: 0, u: .86 - .62 * a, v: Math.sin(clamp(a) * Math.PI) }); } const q = h < 12 ? h + 24 : h; if (q > 18.9 && q < 30.4) { const a = (q - 19) / 11.2; o.push({ moon: 1, u: .86 - .66 * a, v: Math.sin(clamp(a) * Math.PI) * .9 }); } return o; };
// 向导一天在哪（格），做什么
export const PLAN = [[6.5, 11, 27, '浇花'], [11, 15, 45, '看路牌'], [15, 17.4, 33, '扫院子'], [17.4, 22, 40.6, '烤火'], [22, 30.5, 19, '睡觉']];
export const planAt = (h) => { const q = wrap(h) < 6.5 ? wrap(h) + 24 : wrap(h); for (const [a, b, x, what] of PLAN) if (q >= a && q < b) return { x, what }; return { x: 19, what: '睡觉' }; };
// 现在该放哪种音乐（名字给导演挑曲子用）
export const musicAt = (G) => G.boss && G.boss.awake && !G.boss.down ? 'boss' : G.under > .5 ? 'mine' : nightK(G.hour) > .5 ? 'night' : duskK(G.hour) > .4 ? 'dusk' : 'day';
export const partName = (h) => { h = wrap(h); return h < 5 ? '深夜' : h < 8 ? '清晨' : h < 11 ? '上午' : h < 14 ? '中午' : h < 17 ? '下午' : h < 19.4 ? '黄昏' : h < 22 ? '入夜' : '深夜'; };
export const clock = (h) => { h = wrap(h); const m = Math.floor((h % 1) * 60 + 1e-6); return String(Math.floor(h + 1e-9)).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
export function stepTime(G, dt) { G.hour = wrap(G.hour + (G.hourRate || 0) * dt); G.time = G.hour / 24; G.night = nightK(G.hour); G.lampK = lampK(G.hour); }
