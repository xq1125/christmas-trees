/* 对比本地与线上 gyff.html 的雪坑名字内容 */
const fs = require('fs');
const https = require('https');
const path = require('path');

const local = fs.readFileSync(path.join(__dirname, '..', 'gyff.html'), 'utf8');

function report(tag, s) {
  const m = /fillText\(\s*['"]([^'"]*)['"]/.exec(s);
  console.log(`${tag}:`);
  console.log('  高尹非非 出现 =', (s.match(/高尹非非/g) || []).length);
  console.log('  gyff 字面量出现 =', (s.match(/'gyff'/g) || []).length);
  console.log('  字节 =', s.length);
  /* 找出所有 fillText 的源文字 */
  const all = [...s.matchAll(/fillText\(\s*['"]([^'"]{1,12})['"]/g)].map(x => x[1]);
  console.log('  fillText 源文字 =', JSON.stringify(all));
}

report('本地', local);

https.get(`https://xq1125.github.io/christmas-trees/gyff.html?v=${Date.now()}`, r => {
  let d = '';
  r.setEncoding('utf8');
  r.on('data', c => { d += c; });
  r.on('end', () => report('线上', d));
});
