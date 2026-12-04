/*
 * 只读诊断线上 hjy.html：520 触发逻辑、额度耗尽时的行为、灯海署名是否还在画。
 * 用法：node tools/diag-hjy.js
 */
const https = require('https');

const url = `https://xq1125.github.io/christmas-trees/hjy.html?v=${Date.now()}`;

https.get(url, res => {
  let d = '';
  res.setEncoding('utf8');
  res.on('data', c => { d += c; });
  res.on('end', () => {
    console.log('=== 线上 hjy.html ' + res.statusCode + ' / ' + d.length + ' 字节 ===\n');

    const has = s => (d.match(new RegExp(s, 'g')) || []).length;

    console.log('【520 触发】');
    console.log('  RP_TARGET_SCORE = 520 :', has('RP_TARGET_SCORE = 520'));
    console.log('  rp520Update 定义+调用 :', has('rp520Update'));
    console.log('  rp520Available        :', has('rp520Available'));
    console.log('  rp520Hint             :', has('rp520Hint'));
    console.log('  rp520Earned           :', has('rp520Earned'));
    console.log('  rp520Caught           :', has('rp520Caught'));

    console.log('\n【灯海署名 nameglow】');
    console.log('  nameglow 出现次数     :', has('nameglow'));
    console.log('  nameglowDraw          :', has('nameglowDraw'));
    console.log('  nameglowBuild         :', has('nameglowBuild'));

    console.log('\n【ENHYPEN 彩蛋】');
    console.log('  penlight 应援棒       :', has('penlight'));
    console.log('  七色灯海 hjySea       :', has('hjySea'));
    console.log('  小鹿彩蛋             :', has('小鹿'));
    console.log('  爱心彩蛋 heartPop     :', has('heartPop'));

    /* 关键：额度耗尽时 520 会怎样？把 rp520Update 函数体打出来看 */
    const i = d.indexOf('function rp520Update');
    if (i >= 0) {
      console.log('\n【rp520Update 函数体（线上原文）】');
      console.log(d.slice(i, i + 900).split('\n').slice(0, 26).join('\n'));
    } else {
      console.log('\n✗ 线上找不到 rp520Update —— 520 触发根本没上线！');
    }

    const j = d.indexOf('function rp520Hint');
    if (j >= 0) {
      console.log('\n【rp520Hint 函数体（线上原文）】');
      console.log(d.slice(j, j + 420).split('\n').slice(0, 12).join('\n'));
    }
  });
});
