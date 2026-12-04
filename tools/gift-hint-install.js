/*
 * 给四棵树装"🎁 线索"组件：
 *   1) 在 <body> 上声明本页的触发说明 data-gift-hint="..."
 *   2) 把 tools/gift-hint-snippet.js 作为最后一个 <script> 追加到 </body> 之前
 * 只做精确子串替换 + 行数护栏，命中数不对就中止不写盘。
 * 用法：node tools/gift-hint-install.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const HINTS = {
  'gyff.html': '连按 <em>空格</em> 摇树，摇够 <em>6~9 下</em>，礼盒就会从枝上掉出来 —— 点它拆开。',
  'ycx.html': '在许愿框里写下一个心愿，只要里面藏着「<em>上岸</em>」两个字，雪里就会慢慢露出礼盒。',
  'hjy.html': '撑到<em>第 3 关</em>，天上偶尔会掉下一个系金缎带、拖着光尾的礼盒（比别的礼物慢一些），用雪橇<em>接住</em>就能拆。',
  'djl.html': '点树身<em>引爆</em>，等粒子重组完成，有概率在树顶聚出一个礼盒 —— 点它拆开。',
};

const snippet = fs.readFileSync(path.join(root, 'tools', 'gift-hint-snippet.js'), 'utf8').replace(/\s+$/, '');
const MARK = '礼物线索 —— 每棵树都藏着一个礼盒';

let bad = 0;
for (const f of Object.keys(HINTS)) {
  const p = path.join(root, f);
  const raw = fs.readFileSync(p, 'utf8');
  const src = raw.replace(/\r\n/g, '\n');          // 匹配统一在 LF 上做
  const before = (raw.match(/\n/g) || []).length;
  let s = src;
  const log = [];

  /* 1) body 上声明提示文案 */
  const bodyTag = (s.match(/^<body([^>]*)>$/m) || ['', ''])[1];
  if (/data-gift-hint="/.test(bodyTag)) {
    log.push('hint 已声明');
  } else {
    const [s2, c2] = [s.replace(/^<body([^>]*)>$/m, `<body data-gift-hint="${HINTS[f]}"$1>`), 1];
    s = s2; log.push('hint+');
    if (!c2) { console.log(`✗ ${f}: 没找到 <body> 标签`); bad++; continue; }
  }

  /* 2) 追加组件 */
  if (s.includes(MARK)) {
    log.push('组件已装');
  } else {
    const i = s.indexOf('\n</body>');
    if (i < 0) { console.log(`✗ ${f}: 没找到 </body>`); bad++; continue; }
    s = s.slice(0, i) + '\n\n<script>\n' + snippet + '\n</script>' + s.slice(i);
    log.push('组件+');
  }

  const after = (s.match(/\n/g) || []).length;
  if (after <= before) { console.log(`✗ ${f}: 行数 ${before} → ${after} 没增加，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${log.join(' | ')}  （${before} → ${after} 行）`);
}
console.log(bad ? `\n${bad} 处失败` : '\n四棵树都有「🎁 线索」了');
process.exit(bad ? 1 : 0);
