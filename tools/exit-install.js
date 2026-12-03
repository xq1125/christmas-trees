/*
 * 给四棵树装"退出"入口：
 *   1) 删掉旧的 Esc 脚本（否则按一次 Esc 会先关券、再被新组件判定为"券已关"而退出）
 *   2) 在 </body> 前追加 tools/exit-snippet.js
 *   3) 给 <body> 加 data-exit-hint，左下角显示按键说明
 * 只做精确子串替换，逐条报告命中数；行数暴跌就中止不写入。
 * 用法：node tools/exit-install.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const snippet = fs.readFileSync(path.join(root, 'tools', 'exit-snippet.js'), 'utf8').replace(/\s+$/, '');
const MARK = '退出入口 —— 每棵树都是独立礼物';

const HINTS = {
  'gyff.html': '1–7 选饰品 · 空格 摇树 · Esc 退出',
  'ycx.html':  '空格 摇一摇 · 方向键 定向摇 · Esc 退出',
  'hjy.html':  '← → 移动 · 空格 暂停 / 继续 · Esc 退出',
  'djl.html':  '拖拽 旋转 · 1-5 灯光秀 · Esc 退出',
};

/* 旧 Esc 脚本块（注释有两种措辞，都覆盖） */
function oldEsc(comment) {
  return `<script>\n${comment}\n(function () {\n  'use strict';\n  document.addEventListener('keydown', function (e) {\n    if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;\n    var t = e.target || {};\n    var tag = (t.tagName || '').toUpperCase();\n    if (tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable) return;\n    e.preventDefault();\n    if (typeof RP !== 'undefined' && RP.isOpen && RP.isOpen()) RP.close();\n  });\n})();\n</script>`;
}
const COMMENTS = [
  '/* Esc = 关闭兑奖券。在输入框里打字时不抢按键。 */',
  '/* Esc = 关闭兑奖券。在许愿框里打字时不抢按键。 */',
];

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

let problems = 0;
for (const f of Object.keys(HINTS)) {
  const p = path.join(root, f);
  let src = fs.readFileSync(p, 'utf8');
  const before = src.split('\n').length;
  const log = [];

  /* 1) 删旧 Esc 块 */
  let removed = 0;
  for (const c of COMMENTS) {
    const [s2, n2] = rep(src, oldEsc(c), '');
    src = s2; removed += n2;
  }
  log.push(`删旧Esc=${removed}`);
  if (src.includes('RP.isOpen()) RP.close();')) { console.log(`⚠ ${f}: 旧 Esc 脚本没删干净`); problems++; }

  /* 2) 装退出组件 */
  if (src.includes(MARK)) {
    log.push('退出组件已存在');
  } else {
    const [s3, n3] = rep(src, '\n</body>', '\n\n<script>\n' + snippet + '\n</script>\n</body>');
    src = s3; log.push(`装退出=${n3}`);
    if (!n3) { console.log(`⚠ ${f}: 没找到 </body>`); problems++; }
  }

  /* 3) 按键提示属性 */
  const [s4, n4] = rep(src, '<body data-rp-tree="', `<body data-exit-hint="${HINTS[f]}" data-rp-tree="`);
  src = s4; log.push(`提示=${n4}`);
  if (!n4) { console.log(`⚠ ${f}: 没找到带 data-rp-tree 的 body`); problems++; }

  const after = src.split('\n').length;
  if (after < before - 20) { console.log(`✗ ${f}: 行数 ${before} → ${after} 跌太多，不写入`); problems++; continue; }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`${f}: ${log.join('  ')}  （${before} → ${after} 行）`);
}
console.log(problems ? `\n${problems} 处需要关注` : '\n四棵树都有退出了');
process.exit(problems ? 1 : 0);
