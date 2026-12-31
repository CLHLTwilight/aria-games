// 像素工具：读图、按最近邻缩放、染成傍晚或雨夜的光、像素字。图都在 art/ 里，每张多大、几格、锚点在哪，登记在 art-list.js。
(() => {
'use strict';
const { clamp, lerp } = globalThis.MOTO, mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }, ctx = (c) => { const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return g; };
const hex = (s) => { const n = parseInt(s.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0; };             // '#rrggbb' → ImageData 里的一个整数
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);

// ── 图 ── A[名字] = { img, w, h, n, ax, ay, m, … }；m = 这张图 1 米几像素
const A = {};
// get：node 里自己读图用，(网址) => 图；给了它就等全部读完
async function load(dir = 'art/', get1) {
  const L = globalThis.ART_LIST;
  // 第四条路才用的图后读：先把前三条路要的读完就能玩，剩下的在后台接着读，PX.wild 是它读完的时刻
  if (get1) { await Promise.all(Object.entries(L).map(async ([k, v]) => { const im = await get1(dir + v.file); if (im) A[k] = { ...v, img: im }; })); globalThis.PX.wild = Promise.resolve(); return A; }
  const get = (E) => Promise.all(E.map(([k, v]) => new Promise((ok) => { const im = new Image(); im.onload = () => { A[k] = { ...v, img: im }; ok(); }; im.onerror = () => ok(); im.src = dir + v.file; }))), late = ([k]) => /_side(_|$)|_back_(grab|polite|pay)|^(cab|sprinkler|trike|parcel|bicycle|aria_bicycle|aria_scan|cats|sign|fx_sprinkle|fx_wet|note|coin)/.test(k), E = Object.entries(L);
  await get(E.filter((e) => !late(e))); globalThis.PX.wild = get(E.filter(late)); return A;
}
const add = (k, img, o) => (A[k] = { img, w: img.width, h: img.height, n: 1, ax: img.width >> 1, ay: img.height, m: 67, ...o });

// ── 染色 ── 只用合成模式，不读像素，这样双击打开也行
// L = { mul 正片叠底的颜色, rim 顶边光的颜色, rimA 多亮, side 侧边光从哪边来（-1 左 1 右） }
const lit = new Map();
function light(k, i, L) {
  const id = k + '|' + i + '|' + L.id; let c = lit.get(id); if (c) return c; const s = A[k]; return bake(id, s.w, s.h, (g) => g.drawImage(s.img, i * s.w, 0, s.w, s.h, 0, 0, s.w, s.h), L);
}
function bake(id, w, h, paint, L) {
  let c = lit.get(id); if (c) return c; c = mk(w, h); const g = ctx(c), o = mk(w, h), q = ctx(o); paint(q); g.drawImage(o, 0, 0);
  if (L.mul) { g.globalCompositeOperation = 'multiply'; g.fillStyle = L.mul; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; g.drawImage(o, 0, 0); g.globalCompositeOperation = 'source-over'; }
  if (L.rimA) for (const [dx, dy, a] of L.side ? [[0, 1, 1], [L.side < 0 ? 1 : -1, 0, .7]] : [[0, 1, 1]]) {   // 描边里面第一圈：上沿一条亮边
    const m = mk(w, h), z = ctx(m); z.drawImage(o, dx, dy); z.globalCompositeOperation = 'destination-out'; z.drawImage(o, dx * 2, dy * 2); z.globalCompositeOperation = 'destination-in'; z.drawImage(o, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = L.rim; z.fillRect(0, 0, w, h); g.globalAlpha = L.rimA * a; g.drawImage(m, 0, 0); g.globalAlpha = 1;
  }
  lit.set(id, c); if (lit.size > 900) lit.delete(lit.keys().next().value); return c;
}
// 整个剪影一种颜色（发白、琥珀光、倒影用）
function flat(id, c, col) { const k = id + '|flat|' + col; let q = lit.get(k); if (q) return q; q = mk(c.width, c.height); const g = ctx(q); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, q.width, q.height); lit.set(k, q); return q; }

// ── 像素光晕 ── 几圈台阶，边上抖动
const glows = new Map();
function glow(r, col) { const id = r + col; let c = glows.get(id); if (c) return c; const n = r * 2 + 1; c = mk(n, n); const g = ctx(c), D = g.createImageData(n, n), B = new Uint32Array(D.data.buffer), v = hex(col) & 0xffffff; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x - r, y - r) / r; if (d < 1) { const a = (1 - d) ** 2 * 5, q = Math.floor(a + BAYER[(y & 3) << 2 | (x & 3)]); B[y * n + x] = (v | Math.min(255, q * 38) << 24) >>> 0; } } g.putImageData(D, 0, 0); glows.set(id, c); return c; }

// ── 像素字 ── 缝合像素字体 12 像素的整数倍；切成硬边，外面一圈深色
const words = new Map();
function word(s, px, col, edge = '#2a1838', sh = 1) {
  const id = s + px + col + edge + sh; let c = words.get(id); if (c) return c; const t = ctx(mk(4, 4)); t.font = px + 'px PX'; const w = Math.ceil(t.measureText(s).width) + 4 * sh + 2, h = Math.ceil(px * 1.25) + 4 * sh, o = mk(w, h), q = ctx(o); q.font = px + 'px PX'; q.textBaseline = 'alphabetic'; q.fillStyle = '#fff'; q.fillText(s, 2 * sh, Math.round(px * .94) + sh);
  const D = q.getImageData(0, 0, w, h), B = new Uint32Array(D.data.buffer), M = new Uint8Array(w * h), C = hex(col), E = hex(edge); for (let i = 0; i < B.length; i++) M[i] = B[i] >>> 24 > 110 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = 0; if (M[i]) v = C; else if (edge !== 'none') { for (let a = -sh; a <= sh && !v; a++) for (let b = -sh; b <= sh; b++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && M[Y * w + X]) { v = E; break; } } } B[i] = v; } q.putImageData(D, 0, 0);
  c = o; words.set(id, c); if (words.size > 260) words.delete(words.keys().next().value); return c;
}

globalThis.PX = { A, load, add, light, bake, flat, glow, word, mk, ctx, hex, BAYER, lit };
void clamp; void lerp;
})();
