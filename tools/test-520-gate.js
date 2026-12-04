/*
 * 行为测试：礼盒触发从"第 3 关随机掉"改成"本局集满 520 分就掉"。
 * 用 headless 真实页面 + 注入探针，直接驱动全局 update()/startGame()，
 * 验证四件事：
 *   1) 分数 < 450 时 HUD 没有"还差 N 分"提示（rp520Hint() 返回 null）
 *   2) 分数在 450~519 时提示出现且数字正确（520 - 当前分）
 *   3) 分数达到 520 时场上确实出现 redpacket 掉落物
 *   4) 没接住（清空场上）后，约 4 秒会再掉一个
 * 探针结果写进 document.title，用 --dump-dom 读回。
 * 用法：node tools/test-520-gate.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const page = 'hjy.html';

const PROBE = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    var has = function () {
      for (var i = 0; i < game.items.length; i++) { if (game.items[i].kind === 'redpacket') return true; }
      return false;
    };
    try {
      startGame();
      game.lives = 99;
      // 1) 低于 450：无提示
      game.score = 400; out.push('h400=' + (rp520Hint() || 'none'));
      // 2) 450~519：提示出现且数字正确
      game.score = 480; out.push('h480=' + (rp520Hint() || 'none'));
      game.score = 519; out.push('h519=' + (rp520Hint() || 'none'));
      // 3) 达到 520：跑一帧 → 场上出现 redpacket
      game.score = 520;
      update(0.016);
      out.push('drop1=' + has());
      out.push('earned=' + rp520Earned);
      out.push('hAfter=' + (rp520Hint() || 'none'));   // 已触发后不再显示提示
      // 4) 没接住（清空场上）→ 约 4 秒后再掉一个
      game.items.length = 0;
      rp520DropTimer = 0;
      var reDropAt = -1;
      for (var k = 0; k < 400; k++) {
        game.lives = 99;
        update(0.02);
        if (has()) { reDropAt = Math.round(k * 0.02 * 100) / 100; break; }
      }
      out.push('reDropAt=' + reDropAt);
    } catch (e) {
      out.push('ERR=' + (e && e.message ? e.message : String(e)));
    }
    document.title = out.join(' | ');
    // 收尾：清场并回到菜单，避免探针跑完后主循环接住礼盒、写入 RP 额度污染下次运行
    game.items.length = 0;
    game.state = 'menu';
  }, 1200);
});`;

const src = fs.readFileSync(path.join(root, page), 'utf8');
const tmp = path.join(root, `_g520_${page}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');

const profile = path.join(os.tmpdir(), 'g520-gate-' + Date.now());
let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${profile}`,
    '--virtual-time-budget=12000', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  title = m ? m[1] : '(没读到 title)';
} catch (e) {
  title = 'ERR ' + e.message.slice(0, 80);
} finally {
  try { fs.unlinkSync(tmp); } catch (e) {}
}

const grab = (re) => { const m = title.match(re); return m ? m[1].trim() : null; };
const reDrop = parseFloat(grab(/reDropAt=([\d.]+)/));

const checks = [
  ['分数<450 无提示', grab(/h400=([^|]+)/) === 'none'],
  ['450~519 提示数字正确(480→还差40)', /h480=还差 40 分就有惊喜/.test(title)],
  ['450~519 提示数字正确(519→还差1)', /h519=还差 1 分就有惊喜/.test(title)],
  ['达到520 场上掉出 redpacket', /drop1=true/.test(title)],
  ['首次达标已置位 rp520Earned', /earned=true/.test(title)],
  ['触发后不再显示提示', grab(/hAfter=([^|]+)/) === 'none'],
  ['没接住约4秒后再掉一个', !isNaN(reDrop) && reDrop >= 3.8 && reDrop <= 4.5],
];

console.log(`探针 title → ${title}`);
let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name}`);
}
console.log(bad ? `\n${bad} 项未通过` : '\n520 分触发礼盒：全部行为符合预期');
process.exit(bad ? 1 : 0);
