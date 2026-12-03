/* 把 index.html 里单人模式组件的那段底部隐藏逻辑换成新版。精确替换。 */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'index.html');

const OLD = `  /* 底部：收掉"发给四个人"、离线说明、剩余计数、快捷键提示 */
  var hide = document.querySelectorAll('.hint, .rpchip, footer > div:first-child');
  for (var j = 0; j < hide.length; j++) hide[j].style.display = 'none';`;

const NEW = `  /* 底部：只留 MERRY CHRISTMAS 那条缎带，其余（1-4 跳转说明、离线说明、
     剩余计数）全部收起来——不然等于告诉收件人还有别的树 */
  var chip = document.querySelector('.rpchip');
  if (chip) chip.style.display = 'none';
  var fb = document.querySelector('footer');
  if (fb && fb.children) {
    for (var j = 0; j < fb.children.length; j++) {
      if (fb.children[j].classList.contains('ribbon')) continue;
      fb.children[j].style.display = 'none';
    }
  }`;

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

let src = fs.readFileSync(p, 'utf8');
const before = src.split('\n').length;
const [out, n] = rep(src, OLD, NEW);
if (!n) { console.log('✗ 没找到旧片段'); process.exit(1); }
fs.writeFileSync(p, out, 'utf8');
console.log(`index.html: 替换 ${n} 处（${before} → ${out.split('\n').length} 行）`);
