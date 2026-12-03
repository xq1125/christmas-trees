/*
 * 实测"重置不会弄丢兑奖码"：
 *   阶段 1：拆礼盒 → 挑红包 → 记下兑换码 → 关券 → 看凭证胶囊是否出现
 *   阶段 2：同一档案重新打开页面（不拆礼盒）→ 凭证胶囊应仍在 → 点它能重新看到同一张券
 *   阶段 3：检查每页 data-reset-keys 里绝不含 xmas_rp_* （否则重置会把凭证抹掉）
 * 用法：node tools/test-reset-safety.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

function probe(page, script, tag) {
  const src = fs.readFileSync(path.join(root, page), 'utf8');
  const tmp = path.join(root, `_t_${tag}.html`);
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${script}</script></body>`), 'utf8');
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      `--user-data-dir=${process.env.TEMP}\\reset-safety`,
      '--virtual-time-budget=20000', '--dump-dom',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const m = dom.match(/<title>([\s\S]*?)<\/title>/);
    return m ? m[1] : '(没读到 title)';
  } finally { fs.unlinkSync(tmp); }
}

/* 阶段 1：拆到券，记下码，看凭证胶囊 */
const P1 = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    try {
      RP.open('测试礼盒');
      out.push('picker=' + (document.querySelector('.rp-pick.on') ? '出现' : '没出现'));
      var env = document.querySelector('.rp-env');
      if (env) env.click();
      setTimeout(function () {
        var t = document.getElementById('rpCode');
        var code = t ? t.textContent : '无';
        out.push('code=' + code);
        out.push('stored=' + (localStorage.getItem('xmas_rp_ticket_01') ? '有' : '无'));
        if (typeof RP.close === 'function') RP.close();
        setTimeout(function () {
          var chip = document.querySelector('.rp-tkt-chip');
          out.push('chip=' + (chip && chip.style.display !== 'none' ? chip.textContent : '没出现'));
          document.title = out.join(' | ');
        }, 500);
      }, 1400);
    } catch (e) { document.title = 'ERR ' + e.message; }
  }, 1200);
});`;

/* 阶段 2：不拆礼盒，只看凭证胶囊能不能把同一张券再调出来 */
const P2 = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    var chip = document.querySelector('.rp-tkt-chip');
    out.push('chip=' + (chip && chip.style.display !== 'none' ? chip.textContent : '没出现'));
    out.push('stored=' + (localStorage.getItem('xmas_rp_ticket_01') ? '有' : '无'));
    if (chip) chip.click();
    setTimeout(function () {
      var t = document.getElementById('rpCode');
      out.push('recall=' + (t ? t.textContent : '无'));
      document.title = out.join(' | ');
    }, 700);
  }, 1200);
});`;

console.log('阶段1（拆礼盒）gyff →', probe('gyff.html', P1, 'p1'));
console.log('阶段2（重开页）gyff →', probe('gyff.html', P2, 'p2'));

/* 阶段 3：核对每页的重置 key 不含礼盒凭证 */
let bad = 0;
for (const f of pages) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const m = s.match(/<body[^>]*data-reset-keys="([^"]*)"[^>]*>/);
  if (!m) { console.log(`✗ ${f}: body 上没有 data-reset-keys`); bad++; continue; }
  const keys = m[1].split(',');
  const danger = keys.filter(k => k.indexOf('xmas_rp') === 0);
  console.log(`${danger.length ? '✗' : '✓'} ${f}: 重置会清 [${keys.join(', ')}]${danger.length ? ' —— 含凭证，危险！' : ''}`);
  if (danger.length) bad++;
}
console.log(bad ? `\n${bad} 处问题` : '\n凭证不在重置范围内，重置不会弄丢兑换码');
