/*
 * 最后两处穿帮：hjy 开始界面的副标题写着"四棵圣诞树 · 第 3 棵"，
 * 以及四页红包模块头注释里的"四棵加起来最多 4 次"。
 * 精确替换，两种行尾都试。用法：node tools/rp-lastleak.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const PAIRS = [
  [`const subTxt = '四棵圣诞树 · 第 3 棵 · 雪橇越跑越快，礼物越掉越多';`,
   `const subTxt = 'To hjy · 雪橇越跑越快，礼物越掉越多';`],
  [`   一台设备在一棵树里只能拆 1 次，四棵加起来最多 4 次，不按天重置。`,
   `   一台设备在这一棵树里只能拆 1 次，不按天重置。`],
];

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

for (const f of ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html']) {
  const p = path.join(root, f);
  let src = fs.readFileSync(p, 'utf8');
  const hits = [];
  for (const [o, n] of PAIRS) { const [s2, c] = rep(src, o, n); src = s2; hits.push(c); }
  fs.writeFileSync(p, src, 'utf8');
  const left = (src.match(/四棵|四份|第 ?[1-4] ?棵/g) || []).length;
  console.log(`${f}: 命中 ${hits.join('/')}，剩余穿帮词 ${left} 处`);
}
