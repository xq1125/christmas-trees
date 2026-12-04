/*
 * 1) 把四页内嵌的 gift-hint 组件换成最新母本（支持 data-hint-btn-bottom）
 * 2) 给 djl（右下角有 FPS）和 hjy（右下角有礼物胶囊）声明抬高值
 * 只做精确子串替换 + 行数护栏。用法：node tools/gift-hint-lift.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const MARK = '礼物线索 —— 每棵树都藏着一个礼盒';
const snippet = fs.readFileSync(path.join(root, 'tools', 'gift-hint-snippet.js'), 'utf8').replace(/\s+$/, '');
const LIFT = { 'djl.html': 46, 'hjy.html': 52 };
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const raw = fs.readFileSync(p, 'utf8');
  const src = raw.replace(/\r\n/g, '\n');
  const before = (raw.match(/\n/g) || []).length;
  let s = src;
  const log = [];

  /* 换组件 */
  const at = s.indexOf(MARK);
  if (at < 0) { console.log(`✗ ${f}: 找不到线索组件标记`); bad++; continue; }
  const i0 = s.lastIndexOf('<script>', at);
  const i1 = s.indexOf('\n</script>', at);
  if (i0 < 0 || i1 < 0) { console.log(`✗ ${f}: 组件块边界不完整`); bad++; continue; }
  const embedded = s.slice(i0 + '<script>\n'.length, i1).replace(/\s+$/, '');
  if (embedded === snippet) {
    log.push('组件已是最新');
  } else {
    s = s.slice(0, i0) + '<script>\n' + snippet + s.slice(i1);
    log.push('组件已更新');
  }

  /* 声明抬高 */
  if (LIFT[f]) {
    const bodyTag = (s.match(/^<body([^>]*)>$/m) || ['', ''])[1];
    if (/data-hint-btn-bottom="/.test(bodyTag)) {
      log.push('抬高已声明');
    } else {
      s = s.replace(/^<body([^>]*)>$/m, `<body data-hint-btn-bottom="${LIFT[f]}"$1>`);
      log.push(`抬高=${LIFT[f]}`);
    }
  }

  const after = (s.match(/\n/g) || []).length;
  if (after < before) { console.log(`✗ ${f}: 行数 ${before} → ${after} 减少，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${log.join(' | ')}  （${before} → ${after} 行）`);
}
console.log(bad ? `\n${bad} 处失败` : '\n线索按钮已支持按页抬高，djl / hjy 不再与右下角元素重叠');
process.exit(bad ? 1 : 0);
