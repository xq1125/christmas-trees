/* 核查线上 hjy：520 触发是否生效、旧的随机判定是否已清除 */
const https = require('https');

https.get(`https://xq1125.github.io/christmas-trees/hjy.html?v=${Date.now()}`, r => {
  let d = '';
  r.setEncoding('utf8');
  r.on('data', c => { d += c; });
  r.on('end', () => {
    const bodyTag = (d.match(/^<body([^>]*)>$/m) || ['', ''])[1];
    const hint = (/data-gift-hint="([^"]*)"/.exec(bodyTag) || [, ''])[1];
    const lift = (/data-hint-btn-bottom="(\d+)"/.exec(bodyTag) || [, ''])[1];
    const checks = [
      ['RP_TARGET_SCORE = 520', (d.match(/RP_TARGET_SCORE = 520/g) || []).length === 1],
      ['rp520Update 已接入', (d.match(/rp520Update/g) || []).length >= 2],
      ['rp520Hint 提示函数', (d.match(/rp520Hint/g) || []).length >= 2],
      ['旧 rpShouldSpawn 已清除', (d.match(/rpShouldSpawn/g) || []).length === 0],
      ['线索文案含 520', hint.includes('520')],
      ['线索按钮已抬高', lift !== '' && parseInt(lift, 10) >= 40],
    ];
    let bad = 0;
    for (const [name, ok] of checks) { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}`); }
    console.log(bad ? `\n${bad} 项未就绪` : '\n线上 hjy：520 分触发已生效，旧随机判定已清除');
  });
});
