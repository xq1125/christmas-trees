/* 核查线上四页：线索组件是否到位、data-gift-hint 属性是否完整且不含 HTML 标签 */
const https = require('https');

function g(u) {
  return new Promise((res, rej) => {
    https.get(u, r => {
      let d = '';
      r.setEncoding('utf8');
      r.on('data', c => { d += c; });
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}

(async () => {
  let bad = 0;
  for (const p of ['gyff', 'ycx', 'hjy', 'djl']) {
    const d = await g(`https://xq1125.github.io/christmas-trees/${p}.html?v=${Date.now()}`);
    const bodyTag = (d.match(/^<body([^>]*)>$/m) || ['', ''])[1];
    const hintM = /data-gift-hint="([^"]*)"/.exec(bodyTag);
    const btn = (d.match(/gh-btn/g) || []).length;
    const hasTagInAttr = /<em>/.test(bodyTag);
    const ok = btn > 0 && hintM && !hasTagInAttr && hintM[1].length > 10;
    if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${p}.html  组件${btn}处  提示文案${hintM ? '完整(' + hintM[1].length + '字)' : '缺失'}  属性内含标签:${hasTagInAttr ? '有(坏)' : '无(好)'}`);
  }
  console.log(bad ? `\n${bad} 页未就绪` : '\n线上四页线索组件全部就绪，属性值干净');
})();
