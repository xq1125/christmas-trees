/*
 * 行为测试：礼盒触发从"集满 520 分掉一个、要用雪橇接住"改成
 *           "集满 520 分直接打开礼盒进抽奖"。
 * 用 headless 真实页面 + 注入探针，直接驱动全局 update()/startGame()，验证：
 *   1) 分数 < 450 时 HUD 没有"还差 N 分"提示
 *   2) 分数在 450~519 时提示出现且数字正确（520 - 当前分）
 *   3) 分数没到 520 之前绝不会误开抽奖
 *   4) 分数达到 520 → 短暂仪式后抽奖浮层直接出现（不再需要接住）
 *   5) 浮层开着时游戏真暂停：state=paused，掉落物数量与坐标一帧都不再变化
 *   6) 关掉浮层后游戏自动恢复，且恢复瞬间头顶没有东西砸脸
 *   7) 额度已用完时不打开浮层，只弹横幅 + 亮片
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
    var isOpen = function () { return !!(window.RP && RP.isOpen && RP.isOpen()); };
    var snap = function () {
      var s = [];
      for (var i = 0; i < game.items.length; i++) {
        s.push(Math.round(game.items[i].x) + ',' + Math.round(game.items[i].y));
      }
      return game.items.length + ':' + s.join('/');
    };
    var run = function (n) { for (var i = 0; i < n; i++) update(0.016); };
    try {
      // ---- 额度恢复可用：本棵树还没拆过 ----
      try { localStorage.removeItem('xmas_rp_done_03'); } catch (e) {}

      startGame();
      game.lives = 99;
      spawnItem = function () {};   // 全程不再随机生成：分数只由探针自己设定，不会被误推到 520
      // 1) 低于 450：无提示
      game.score = 400; out.push('h400=' + (rp520Hint() || 'none'));
      // 2) 450~519：提示出现且数字正确
      game.score = 480; out.push('h480=' + (rp520Hint() || 'none'));
      game.score = 519; out.push('h519=' + (rp520Hint() || 'none'));
      // 3) 520 之前不会误开：先跑一段，确认浮层没弹、也没掉礼盒
      game.score = 519;
      run(60);
      var hasBox = false;
      for (var i = 0; i < game.items.length; i++) if (game.items[i].kind === 'redpacket') hasBox = true;
      out.push('before520open=' + isOpen());
      out.push('before520box=' + hasBox);

      // 4) 达到 520：跑帧 → 仪式 → 抽奖浮层直接出现
      game.score = 520;
      game.items.length = 0;
      // 场上留两颗正在下的东西，方便第 5 步验证"真的停住"
      var a = hjyFandomMakeGood('cd'); a.x = 300; a.y = 200; a.vy = 60; game.items.push(a);
      var b = { kind: 'good', type: 'gift', pts: 10, x: 700, y: 260, r: 15, vy: 60, rot: 0, vrot: 0, color: '#c0392b', ribbon: '#f5c456' };
      game.items.push(b);
      var ceremonyFrames = -1;
      for (var k = 0; k < 200; k++) {
        update(0.016);
        if (isOpen()) { ceremonyFrames = k; break; }
      }
      out.push('open=' + isOpen());
      out.push('ceremonyFrames=' + ceremonyFrames);   // 期望：约 60~120 帧（0.96~1.9 秒仪式）
      out.push('earned=' + rp520Earned);
      out.push('got=' + rpGotThisGame);              // 达标即开 → 结算卡片那行应为 1

      // 5) 浮层开着 = 真暂停：state 与掉落物一帧都不动
      out.push('stateOpen=' + game.state);
      var s1 = snap();
      var score1 = game.score;
      for (var k = 0; k < 40; k++) update(0.016);
      out.push('frozen=' + (s1 === snap()));
      out.push('scoreFrozen=' + (score1 === game.score));
      out.push('stillOpen=' + isOpen());

      // 6) 关掉浮层 → 自动恢复，且头顶没有东西砸脸
      RP.close();
      out.push('afterCloseOpen=' + isOpen());
      update(0.016);                                  // 轮询在这一帧里恢复
      out.push('stateResume=' + game.state);
      var near = 0;
      for (var i = 0; i < game.items.length; i++) {
        if (game.items[i].y > groundY - 300) near++;
      }
      out.push('nearSled=' + near);
      out.push('spawnDelay=' + (game.spawnTimer >= 1.0 ? 1 : 0));

      // 7) 额度已用完：只弹横幅，不开浮层
      try { localStorage.setItem('xmas_rp_done_03', '1'); } catch (e) {}
      startGame();
      game.lives = 99;
      spawnItem = function () {};
      game.banner = null;
      game.score = 520;
      var sparks0 = rpFx.length, bn = 'none';
      for (var k = 0; k < 200; k++) {
        update(0.016);
        if (bn === 'none' && game.banner) bn = game.banner.text;
        if (isOpen()) break;
      }
      out.push('noQuotaOpen=' + isOpen());
      out.push('noQuotaBanner=' + bn);
      out.push('noQuotaFx=' + (rpFx.length > sparks0 ? 1 : 0));
      out.push('noQuotaState=' + game.state);
      try { localStorage.removeItem('xmas_rp_done_03'); } catch (e) {}
    } catch (e) {
      out.push('ERR=' + (e && e.message ? e.message : String(e)));
    }
    document.title = out.join(' | ');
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
    '--virtual-time-budget=15000', '--dump-dom',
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
const ceremony = parseFloat(grab(/ceremonyFrames=(-?\d+)/));

const checks = [
  ['分数<450 无提示', grab(/h400=([^|]+)/) === 'none'],
  ['450~519 提示数字正确(480→还差40)', /h480=还差 40 分就有惊喜/.test(title)],
  ['450~519 提示数字正确(519→还差1)', /h519=还差 1 分就有惊喜/.test(title)],
  ['520 之前不误开浮层', /before520open=false/.test(title)],
  ['520 之前不再掉出待接的礼盒', /before520box=false/.test(title)],
  ['达到520 抽奖浮层直接出现', /open=true/.test(title)],
  ['达标瞬间有约 1 秒仪式（60~120 帧）', ceremony >= 60 && ceremony <= 120],
  ['首次达标已置位 rp520Earned', /earned=true/.test(title)],
  ['结算卡片那行计数为 1（达标即开）', /got=1/.test(title)],
  ['浮层开着时 state=paused', /stateOpen=paused/.test(title)],
  ['浮层开着时掉落物坐标一帧不动', /frozen=true/.test(title)],
  ['浮层开着时分数不再变化', /scoreFrozen=true/.test(title)],
  ['关掉浮层后游戏自动恢复', /stateResume=playing/.test(title)],
  ['恢复瞬间头顶没有东西砸脸', /nearSled=0/.test(title)],
  ['恢复后生成留了缓冲', /spawnDelay=1/.test(title)],
  ['额度用完时不打开浮层', /noQuotaOpen=false/.test(title)],
  ['额度用完时仍弹 520 横幅', /noQuotaBanner=🎁 520 分达成！/.test(title)],
  ['额度用完时仍有亮片庆祝', /noQuotaFx=1/.test(title)],
  ['额度用完时不会卡在暂停', /noQuotaState=playing/.test(title)],
];

console.log(`探针 title → ${title}`);
let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name}`);
}
console.log(bad ? `\n${bad} 项未通过` : `\n520 分直接开礼盒：全部 ${checks.length} 项行为符合预期`);
process.exit(bad ? 1 : 0);
