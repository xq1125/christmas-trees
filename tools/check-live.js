/*
 * 核查线上四页：重置按钮、兑奖券凭证、body 上的 reset-keys 是否都到位。
 * 用法：node tools/check-live.js
 */
const https = require('https');

const BASE = 'https://xq1125.github.io/christmas-trees/';
const pages = ['gyff', 'ycx', 'hjy', 'djl'];

function get(u) {
  return new Promise((res, rej) => {
    https.get(u, r => {
      let d = '';
      r.setEncoding('utf8');
      r.on('data', c => { d += c; });
      r.on('end', () => res({ code: r.statusCode, body: d }));
    }).on('error', rej);
  });
}

(async () => {
  let bad = 0;
  for (const p of pages) {
    const { code, body } = await get(`${BASE}${p}.html?v=${Date.now()}`);
    const bodyTag = (body.match(/^<body([^>]*)>/m) || ['', ''])[1];
    const keys = (/data-reset-keys="([^"]*)"/.exec(bodyTag) || [, null])[1];
    const resetBtn = (body.match(/↺ 重置/g) || []).length;
    const ticket = (body.match(/xmas_rp_ticket_/g) || []).length;
    const chip = (body.match(/rp-tkt-chip/g) || []).length;
    const danger = keys ? keys.split(',').filter(k => k.trim().indexOf('xmas_rp') === 0).length : 0;
    const ok = code === 200 && keys && !danger && resetBtn > 0 && ticket > 0 && chip > 0;
    if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${p}.html  HTTP ${code} | 重置按钮 ${resetBtn} 处 | 凭证代码 ${ticket} 处 | 凭证胶囊 ${chip} 处 | reset-keys=${keys || '缺失'}`);
  }
  console.log(bad ? `\n${bad} 页未就绪` : '\n线上四页：重置按钮、兑奖券凭证、key 声明全部到位');
  process.exit(bad ? 1 : 0);
})();
