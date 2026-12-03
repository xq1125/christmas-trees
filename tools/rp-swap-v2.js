/* 把四棵树里的 RP 模块从 v1（共享每日 3 个）换成 v2（每棵树 1 个，共 4 个） */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pages = process.argv.length > 3
  ? process.argv.slice(2)
  : ['01-ornament-tree.html', '02-snow-globe.html', '03-gift-catcher.html', '04-aurora-3d-tree.html'];
const neu = fs.readFileSync(path.join(root, 'tools', 'rp-module-v2.js'), 'utf8').replace(/\s+$/, '');

// 从模块头注释一直匹配到该 <script> 块结尾的 })();
const re = /\/\* ={6,}[\s\S]{0,600}?圣诞红包模块 RP[\s\S]*?\}\)\(\);(?=\s*<\/script>)/;

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  let html = fs.readFileSync(p, 'utf8');
  const m = html.match(re);
  if (!m) {
    console.log(`${f}: 没找到 RP 模块 —— 跳过`);
    bad++;
    continue;
  }
  html = html.replace(re, () => neu);
  fs.writeFileSync(p, html, 'utf8');
  console.log(`${f}: 已换成 v2（旧块 ${m[0].length} 字符 → 新块 ${neu.length} 字符）`);
}
console.log(bad ? `\n${bad} 个文件未匹配，请检查` : '\n四个页面模块已全部替换为 v2');
