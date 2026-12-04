/* 定位 gyff.html 里 gift-hint 组件的重复锚点，并补上缺失的 render/esc 函数 */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'gyff.html');
let s = fs.readFileSync(p, 'utf8');

const ANCHOR = "  var btn = document.createElement('button');";
let i = 0, n = 0;
while ((i = s.indexOf(ANCHOR, i)) >= 0) {
  n++;
  const line = s.slice(0, i).split('\n').length;
  console.log(`第${n}处 行 ${line}  前文: …${s.slice(Math.max(0, i - 110), i).replace(/\n/g, ' ⏎ ').slice(-110)}`);
  i += ANCHOR.length;
}
console.log('render 函数已存在:', s.includes('function render(s)'));

if (!s.includes('function render(s)')) {
  const FN = `  /* 属性值只存纯文本 + *强调* 标记，避免在 HTML 属性里塞标签
     （浏览器能容忍，但任何正则工具都会在第一个 ">" 处把 <body ...> 截断） */
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  }); }
  function render(t) { return esc(t).replace(/\\*([^*]+)\\*/g, '<em>$1</em>'); }

`;
  /* 只补在 gift-hint 组件那一个锚点前：它紧跟在 card.innerHTML 之后 */
  const target = "  card.innerHTML = '<button class=\"gh-x\" type=\"button\" aria-label=\"关闭\">×</button>' +\n    '<h4>这一棵树的礼盒怎么触发</h4><div>' + render(hint) + '</div>';\n\n";
  const at = s.indexOf(target);
  if (at < 0) { console.log('✗ 没找到 card.innerHTML 之后的插入点'); process.exit(1); }
  const cut = at + target.length;
  s = s.slice(0, cut) + FN + s.slice(cut);
  fs.writeFileSync(p, s, 'utf8');
  console.log('✓ 已补上 esc/render 函数');
}
