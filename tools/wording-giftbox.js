/*
 * 把首页与模块母本里的"红包 / 🧧"统一成"礼盒 / 🎁"。
 * 只做精确子串替换，逐条报告命中数；四棵树由各自的负责人改，这里不碰。
 * 用法：node tools/wording-giftbox.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const TARGETS = ['index.html', 'tools/rp-module.txt', 'tools/rp-module-v2.js', 'tools/rp-pool-snippet.js'];

const PAIRS = [
  // —— 首页可见文案
  [`每一棵里都藏了和 TA 喜好有关的小彩蛋，还有一个红包。`, `每一棵里都藏了和 TA 喜好有关的小彩蛋，还有一份礼盒。`],
  [`小船和红包会一起从雪里露出来`, `小船和礼盒会一起从雪里露出来`],
  [`title="四棵树里都藏着红包"`, `title="四棵树里都藏着礼盒"`],
  [`<span class="dot"></span>🧧 还剩 <b id="rpLeft">4</b> / 4 · 每棵树一个`,
   `<span class="dot"></span>🎁 还剩 <b id="rpLeft">4</b> / 4 · 每棵树一个`],
  [`spawnWord(mx, my + mr * 2.4, '红包藏在四棵树里，不在这里 🧧', '#ffd07a', 17);`,
   `spawnWord(mx, my + mr * 2.4, '礼物藏在四棵树里，不在这里 🎁', '#ffd07a', 17);`],
  [`chip.innerHTML = '<span class="dot" style="animation:none;opacity:.4"></span>🧧 四棵树的红包你都拆完了';`,
   `chip.innerHTML = '<span class="dot" style="animation:none;opacity:.4"></span>🎁 四棵树的礼盒你都拆完了';`],
  [`chip.innerHTML = '<span class="dot"></span>🧧 还剩 <b id="rpLeft">' + left + '</b> / 4 · 已拆 ' + drawn + ' 棵';`,
   `chip.innerHTML = '<span class="dot"></span>🎁 还剩 <b id="rpLeft">' + left + '</b> / 4 · 已拆 ' + drawn + ' 棵';`],
  // —— 注释
  [`/* 红包线索：只给一个数字，不解释，让人自己去树里找 */`, `/* 礼盒线索：只给一个数字，不解释，让人自己去树里找 */`],
  [`/* 红包线索：四棵树每棵一个、共 4 个，一台设备拆过就没了，不按天重置。`,
   `/* 礼盒线索：四棵树每棵一个、共 4 个，一台设备拆过就没了，不按天重置。`],
  // —— 模块母本（兑奖券默认文案）
  [`<h2 class="rp-title" id="rpTitle">树上掉下个红包</h2>`, `<h2 class="rp-title" id="rpTitle">树上掉下个礼盒</h2>`],
  [`if (h) h.textContent = title || '树上掉下个红包';`, `if (h) h.textContent = title || '树上掉下个礼盒';`],
  [`'手气不错，见者有份 🧧'`, `'手气不错，见者有份 🎁'`],
  [`页面只负责"红包怎么出现"，调用 RP.open() 即可开奖。`, `页面只负责"礼盒怎么出现"，调用 RP.open() 即可开奖。`],
  [`调用 RP.open()。红包的"出现方式"由每棵树自己的玩法决定，模块只负责额度、`, `调用 RP.open()。礼盒的"出现方式"由每棵树自己的玩法决定，模块只负责额度、`],
  [`/* 页面在画红包之前先问一句还有没有额度 */`, `/* 页面在画礼盒之前先问一句还有没有额度 */`],
  [`/* 真正的开奖。title 可自定义，例如「接住了一个红包」 */`, `/* 真正的开奖。title 可自定义，例如「接住了一个礼盒」 */`],
  [`toast('今天的 ' + DAILY_MAX + ' 个红包拆完啦，明天再来 🎄');`, `toast('今天的 ' + DAILY_MAX + ' 个礼盒拆完啦，明天再来 🎄');`],
  [`1) 把红包画进你自己的场景，并给它一个可点热区`, `1) 把礼盒画进你自己的场景，并给它一个可点热区`],
  [`RP.open('树上掉下个红包')`, `RP.open('树上掉下个礼盒')`],
  [`RP.open('雪里摇出来一个红包')`, `RP.open('雪里摇出来一个礼盒')`],
  [`RP.open('接住了一个红包！')`, `RP.open('接住了一个礼盒！')`],
  [`RP.open('粒子聚成了一个红包')`, `RP.open('粒子聚成了一个礼盒')`],
  [`返回 false 表示今日额度已用完，页面要把红包收回、不要留在场景里。`, `返回 false 表示今日额度已用完，页面要把礼盒收回、不要留在场景里。`],
  [`- 不要在红包出现前就消耗额度；只在 RP.open() 成功返回 true 后才把红包从场景里移除。`,
   `- 不要在礼盒出现前就消耗额度；只在 RP.open() 成功返回 true 后才把礼盒从场景里移除。`],
  [`- 额度用完时 RP.open() 会自己弹提示，页面只需把红包收掉。`, `- 额度用完时 RP.open() 会自己弹提示，页面只需把礼盒收掉。`],
  [`圣诞红包模块（四棵树共用）`, `圣诞礼盒模块（四棵树共用）`],
  [`圣诞红包模块 RP`, `圣诞礼盒模块 RP`],
  [`/* 奖池一览 —— 拆完礼物后能看见：`, `/* 奖池 —— 拆完礼物后能看见：`],
];

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

for (const f of TARGETS) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { console.log(`- ${f}: 不存在，跳过`); continue; }
  let src = fs.readFileSync(p, 'utf8');
  const before = src.split('\n').length;
  let total = 0;
  for (const [o, n] of PAIRS) { const [s2, c] = rep(src, o, n); src = s2; total += c; }
  const after = src.split('\n').length;
  if (after > before + 2) { console.log(`✗ ${f}: 行数异常，不写入`); continue; }
  fs.writeFileSync(p, src, 'utf8');
  const left = (src.match(/红包|🧧/g) || []).length;
  console.log(`${f}: 命中 ${total}，剩余"红包/🧧" ${left} 处`);
}
