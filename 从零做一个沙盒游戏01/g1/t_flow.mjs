import { world1 } from './world1.js'; import { Pilot, drive } from './pilot.js';
const G = world1({ seed: +(process.argv[2] || 7) }), P = new Pilot(G); const snd = {}; G.onsnd = (n) => { snd[n] = (snd[n] || 0) + 1; };
let last = ''; const r = drive(G, P.run(), { max: 500, each: (n) => { if (n % 600 === 0 || G.p.dead === .001) console.log((n / 60).toFixed(0) + 's', G.p.st, (G.p.x / 16).toFixed(1), (G.p.y / 16).toFixed(1), 'hp', G.p.hp, P.log.at(-1)?.[0], G.bag.s.filter(Boolean).map((q) => q.id + q.n).join(',')); } });
console.log(r, P.log, G.count, 'boss', G.boss.hp, G.boss.st, (G.count.bossEnd - G.count.bossT)?.toFixed(1), Object.keys(snd).join(' '));
