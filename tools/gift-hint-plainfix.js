/*
 * 修掉一个坏实践：data-gift-hint 的属性值里塞了 <em> HTML 标签。
 * 浏览器虽然能容忍属性值内的 "<"，但任何基于正则的工具都会在第一个 ">" 处
 * 把 <body ...> 截断（本项目的 rp-tree-check.js 就是这么坏的）。
 *
 * 改成：属性值只放纯文本，用 *强调* 标记；组件渲染时再把 *x* 转成 <em>x</em>。
 * 用法：node tools/gift-hint-plainfix.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const OLD_NEW = {
  'gyff.html': [
    '连按 <em>空格</em> 摇树，摇够 <em>6~9 下</em>，礼盒就会从枝上掉出来 —— 点它拆开。',
    '连按 *空格* 摇树，摇够 *6~9 下*，礼盒就会从枝上掉出来 —— 点它拆开。',
  ],
  'ycx.html': [
    '在许愿框里写下一个心愿，只要里面藏着「<em>上岸</em>」两个字，雪里就会慢慢露出礼盒。',
    '在许愿框里写下一个心愿，只要里面藏着「*上岸*」两个字，雪里就会慢慢露出礼盒。',
  ],
  'hjy.html': [
    '撑到<em>第 3 关</em>，天上偶尔会掉下一个系金缎带、拖着光尾的礼盒（比别的礼物慢一些），用雪橇<em>接住</em>就能拆。',
    '撑到*第 3 关*，天上偶尔会掉下一个系金缎带、拖着光尾的礼盒（比别的礼物慢一些），用雪橇*接住*就能拆。',
  ],
  'djl.html': [
    '点树身<em>引爆</em>，等粒子重组完成，有概率在树顶聚出一个礼盒 —— 点它拆开。',
    '点树身*引爆*，等粒子重组完成，有概率在树顶聚出一个礼盒 —— 点它拆开。',
  ],
};

/* 组件里把 *x* 转成 <em>x</em>，其余字符按纯文本处理 */
const OLD_RENDER = `    '<h4>这一棵树的礼盒怎么触发</h4><div>' + hint + '</div>';`;
const NEW_RENDER = `    '<h4>这一棵树的礼盒怎么触发</h4><div>' + render(hint) + '</div>';`;

const FN = `  /* 属性值只存纯文本 + *强调* 标记，避免在 HTML 属性里塞标签
     （浏览器能容忍，但任何正则工具都会在第一个 ">" 处把 <body ...> 截断） */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  }); }
  function render(s) { return esc(s).replace(/\\*([^*]+)\\*/g, '<em>$1</em>'); }

`;

let bad = 0;
for (const f of Object.keys(OLD_NEW)) {
  const p = path.join(root, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = (s.match(/\n/g) || []).length;
  const [oldH, newH] = OLD_NEW[f];
  const n1 = s.split(oldH).length - 1;
  s = s.split(oldH).join(newH);
  const n2 = s.split(OLD_RENDER).length - 1;
  s = s.split(OLD_RENDER).join(NEW_RENDER);
  const anchor = '  var btn = document.createElement(\'button\');';
  const n3 = s.split(anchor).length - 1;
  if (n3 === 1) s = s.replace(anchor, FN + anchor);

  const after = (s.match(/\n/g) || []).length;
  if (after < before) { console.log(`✗ ${f}: 行数减少，不写入`); bad++; continue; }
  if (n1 !== 1 || n2 !== 1 || n3 !== 1) { console.log(`✗ ${f}: 命中数异常 hint=${n1} render=${n2} fn=${n3}，仍已写入可复核`); }
  fs.writeFileSync(p, s, 'utf8');

  const bodyTag = (s.match(/^<body([^>]*)>$/m) || ['', ''])[1];
  const stillHtml = /<em>/.test(bodyTag);
  console.log(`${stillHtml ? '✗' : '✓'} ${f}: hint替换${n1} 渲染${n2} 函数${n3}（${before}→${after} 行），body 内是否仍有标签: ${stillHtml ? '有' : '无'}`);
  if (stillHtml) bad++;
}
console.log(bad ? `\n${bad} 处需关注` : '\n属性值已改为纯文本 + *强调* 标记');
process.exit(bad ? 1 : 0);
