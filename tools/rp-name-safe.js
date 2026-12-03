/*
 * 给四棵树加显式的红包编号声明（data-rp-tree），并让 RP 模块优先读它。
 * 这样把文件改名成 gyff.html 之类之后，四棵树的红包额度仍然是各自独立的 4 份，
 * 不会退化成同一个 '00' 键被四个人共用。
 *
 * 只做「精确子串替换」，绝不用 [\s\S] 这类跨行正则 —— 上次就是这么把正文吃掉的。
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const MAP = [
  { file: 'gyff.html', tree: '01', to: 'gyff' },
  { file: 'ycx.html',  tree: '02', to: 'ycx'  },
  { file: 'hjy.html',  tree: '03', to: 'hjy'  },
  { file: 'djl.html',  tree: '04', to: 'djl'  },
];

const OLD_TREE = `  var TREE = (function () {
    try {
      var m = String(location.pathname || '').match(/(\\d{2})-[a-z][a-z-]*\\.html/i);
      if (m) return m[1];
    } catch (e) {}
    return '00';
  })();`;

const NEW_TREE = `  var TREE = (function () {
    try {
      /* 优先读页面上显式声明的编号：文件改名、换域名、本地双击都不会认错树 */
      var b = document.body;
      var d = b && b.getAttribute && b.getAttribute('data-rp-tree');
      if (d && /^\\d{2}$/.test(d)) return d;
      var m = String(location.pathname || '').match(/(\\d{2})[a-z-]*\\.html/i);
      if (m) return m[1];
    } catch (e) {}
    return '00';
  })();`;

function replaceExact(html, oldStr, newStr, label, file) {
  /* 先按 LF 找，找不到再按 CRLF 找 —— 仓库里两种行尾都有 */
  for (const variant of [[oldStr, newStr], [oldStr.replace(/\n/g, '\r\n'), newStr.replace(/\n/g, '\r\n')]]) {
    const [o, n] = variant;
    const first = html.indexOf(o);
    if (first < 0) continue;
    if (html.indexOf(o, first + 1) >= 0) throw new Error(`${file}: 「${label}」匹配到多处，中止`);
    return html.slice(0, first) + n + html.slice(first + o.length);
  }
  throw new Error(`${file}: 找不到「${label}」的精确原文，中止`);
}

let fail = 0;
for (const m of MAP) {
  const p = path.join(root, m.file);
  const src = fs.readFileSync(p, 'utf8');
  const linesBefore = src.split('\n').length;

  let out = src;
  try {
    out = replaceExact(out, OLD_TREE, NEW_TREE, 'TREE 识别块', m.file);
    out = replaceExact(out, '<body>', `<body data-rp-tree="${m.tree}">`, 'body 标签', m.file);
  } catch (e) {
    console.log('✗ ' + e.message);
    fail++;
    continue;
  }
  const linesAfter = out.split('\n').length;
  if (linesAfter < linesBefore) {
    console.log(`✗ ${m.file}: 行数 ${linesBefore} → ${linesAfter} 减少了，中止不写入`);
    fail++;
    continue;
  }
  fs.writeFileSync(p, out, 'utf8');
  console.log(`✓ ${m.file}: ${linesBefore} → ${linesAfter} 行，已声明 data-rp-tree="${m.tree}"`);
}

/* 同步更新模块源文件，保证以后新嵌入的页面也带这段 */
const modPath = path.join(root, 'tools', 'rp-module-v2.js');
let mod = fs.readFileSync(modPath, 'utf8');
try {
  mod = replaceExact(mod, OLD_TREE, NEW_TREE, 'TREE 识别块', 'rp-module-v2.js');
  fs.writeFileSync(modPath, mod, 'utf8');
  console.log('✓ tools/rp-module-v2.js 已同步');
} catch (e) {
  console.log('· tools/rp-module-v2.js: ' + e.message);
}

process.exit(fail ? 1 : 0);
