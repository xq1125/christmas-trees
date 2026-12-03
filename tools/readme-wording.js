/* README 措辞对齐：红包 → 礼盒。精确替换，逐条报告。用法：node tools/readme-wording.js */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'README.md');

const PAIRS = [
  ['| 上岸小船 | 红包从雪里露出时，旁边会浮起一只金色折纸小船，提示「岸就在前面」 |',
   '| 上岸小船 | 礼盒从雪里露出时，旁边会浮起一只金色折纸小船，提示「岸就在前面」 |'],
  ['| 聚出飞机 / 地球 | 引爆重组完成后，除了红包还可能聚出一架纸飞机或一个地球；点它们是「已值机」提示，不开奖 |',
   '| 聚出飞机 / 地球 | 引爆重组完成后，除了礼盒还可能聚出一架纸飞机或一个地球；点它们是「已值机」提示，不开奖 |'],
  ['总览页底部有一行 `🧧 还剩 x / 4`', '总览页底部有一行 `🎁 还剩 x / 4`'],
  ['新增数据一律用定长 `Float32Array`。djl.html 在 4000 粒子下实测 60fps，红包与纸飞机悬浮态零帧成本。',
   '新增数据一律用定长 `Float32Array`。djl.html 在 4000 粒子下实测 60fps，礼盒与纸飞机悬浮态零帧成本。'],
  ['- **会记住你的成果**：装饰、愿望、最高分、目的地、红包进度都存在 `localStorage`',
   '- **会记住你的成果**：装饰、愿望、最高分、目的地、礼盒进度都存在 `localStorage`'],
  ['显式声明了自己的编号，红包额度按编号记账', '显式声明了自己的编号，礼盒额度按编号记账'],
  ['## 🧧 藏在玩法里的礼物', '## 🎁 藏在玩法里的礼物'],
];

let src = fs.readFileSync(p, 'utf8');
let total = 0;
for (const [o, n] of PAIRS) {
  let i = src.indexOf(o), c = 0;
  while (i >= 0) { src = src.slice(0, i) + n + src.slice(i + o.length); c++; i = src.indexOf(o, i + n.length); }
  total += c;
  if (!c) console.log('· 未匹配: ' + o.slice(0, 36));
}
fs.writeFileSync(p, src, 'utf8');
console.log(`README.md: 命中 ${total}，剩余 红包/🧧 = ${(src.match(/红包|🧧/g) || []).length}`);
