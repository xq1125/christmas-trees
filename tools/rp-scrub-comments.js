/* 把源码注释里残留的"全站四棵树 / 别的树"字样中性化。精确替换，两种行尾都试。 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const PAIRS = [
  ['/* ---- 全站四棵树的总进度 ---- */', '/* ---- 内部计数（不在界面上展示） ---- */'],
  ['// 开奖（露出前已查过额度；返回 false = 额度被别的树抢完 → 红包收回雪里）',
   '// 开奖（露出前已查过额度；返回 false = 已经拆过 → 礼盒收回雪里）'],
  ['/* ---- 本页（这棵树）的额度 ---- */', '/* ---- 本页额度 ---- */'],
];

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

const files = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html', 'tools/rp-module-v2.js', 'tools/rp-module.txt'];
for (const f of files) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  let src = fs.readFileSync(p, 'utf8');
  const hits = [];
  for (const [o, n] of PAIRS) { const [s2, c] = rep(src, o, n); src = s2; hits.push(c); }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`${f}: ${hits.join('/')}`);
}

/* 终检：四棵树里不该再有这些词 */
const BANNED = ['全站', '其它三棵树', '另外三棵', '别的树', '四棵树各', '已拆 ', '红包按金额', '各藏一个红包'];
let bad = 0;
for (const f of ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html']) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const hit = BANNED.filter(w => s.includes(w));
  if (hit.length) { console.log(`⚠ ${f}: ${hit.join(' / ')}`); bad++; } else console.log(`✓ ${f}: 干净`);
}
console.log(bad ? `\n${bad} 个文件仍有残留` : '\n四棵树内容完全独立，看不到彼此的存在');
