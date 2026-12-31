// 双击打开时，浏览器不允许模块和 fetch 直接读取磁盘。把依赖按顺序转为本地 Blob 模块。
import fs from 'node:fs';
import path from 'node:path/posix';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = file => fs.readFileSync(file, 'utf8');
const images = {};
for (const dir of ['./art/', './art1/', './art2/']) {
  images[dir] = JSON.parse(read(dir + 'sprites.json'));
  for (const sprite of Object.values(images[dir])) {
    sprite.local = 'data:image/png;base64,' + fs.readFileSync(dir + sprite.file).toString('base64');
  }
}
const modules = new Map();
function add(name) {
  if (modules.has(name)) return;
  const code = read(name).replace(/\bfrom\s+['"](\.{1,2}\/[^'"]+\.js)['"]/g, (_, spec) => {
    const target = path.join(path.dirname(name), spec);
    add(target);
    return "from '@/" + target + "'";
  });
  modules.set(name, code);
}
for (const match of read('index.html').matchAll(/loadModule\('([^']+)'\)/g)) add(match[1]);
function boot(sources) {
  const urls = window.localModules = {};
  for (const [name, code] of sources) {
    const source = code.replace(/'@\/([^']+)'/g, (_, key) => JSON.stringify(urls[key]));
    urls[name] = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
  }
}
fs.writeFileSync('offline.js', [
  '// 由 node build.mjs 生成。修改原始模块后请重新生成。',
  'window.localImages = ' + JSON.stringify(images) + ';',
  '(' + boot.toString() + ')(' + JSON.stringify([...modules]) + ');'
].join('\n'));
