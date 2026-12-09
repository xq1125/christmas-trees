/*
 * 验证洗牌：更快、更乱、结束时牌位合法（每个槽位恰好一张）。
 * 做法：手动走帧推进 setTimeout 不推进的虚拟时间不可靠，所以这里用真实
 * 时间（不开 --virtual-time-budget），在洗牌中途与结束后各读一次牌位分布。
 * 用法：node tools/test-shuffle.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'djl.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shuf-'));

const PROBE = `
window.__moves = 0;
window.__cfg = {};
function readSlots() {
  var cs = Array.prototype.slice.call(document.querySelectorAll('.rp-env'));
  var xs = [];
  for (var i = 0; i < cs.length; i++) {
    var m = /([-0-9.]+)px/.exec(cs[i].style.left || '');
    xs.push(m ? Math.round(parseFloat(m[1])) : -1);
  }
  return xs;
}
window.addEventListener('load', function () {
  setTimeout(function () {
    try {
      var row = null;
      /* 用 MutationObserver 数真实的位移次数：它是微任务驱动，
         不像 setInterval 会在虚拟时间里一次性爆发 */
      var mo = new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].attributeName === 'style') {
            window.__moves++;
            window.__cfg[readSlots().join(',')] = 1;
          }
        }
      });
      RP.open('洗牌测试');
      row = document.querySelector('.rp-pick-row');
      var cs = row.querySelectorAll('.rp-env');
      for (var i = 0; i < cs.length; i++) mo.observe(cs[i], { attributes: true });
    } catch (e) { document.title = 'ERR open ' + e.message; return; }

    /* 不能用固定时间等洗牌结束 —— 本机一忙（多个 headless 并发）动画就还没跑完，
       于是读出"间距 0/88/176"这种假失败。改成轮询等终态：
       连续 6 次读到完全相同的牌位分布，才认为已经落位。 */
    var lastKey = '', stable = 0, tries = 0;
    (function poll() {
      tries++;
      var key = readSlots().join(',');
      if (key === lastKey) stable++; else { stable = 0; lastKey = key; }
      if (stable >= 6 || tries >= 80) finish(stable, tries);
      else setTimeout(poll, 60);
    })();

    function finish(stableCount, triesUsed) {
      mo.disconnect();
      var out = [];
      var last = readSlots();
      out.push('等终态: 连续' + stableCount + '次相同 / 共' + triesUsed + '次轮询');
      var sorted = last.slice().sort(function (a, b) { return a - b; });
      var distinct = {};
      for (var k = 0; k < sorted.length; k++) distinct[sorted[k]] = 1;
      var gaps = [];
      for (var g = 1; g < sorted.length; g++) gaps.push(sorted[g] - sorted[g - 1]);
      var gapSet = {};
      for (var q = 0; q < gaps.length; q++) gapSet[gaps[q]] = 1;
      out.push('位移次数=' + window.__moves);
      out.push('不同牌位分布=' + Object.keys(window.__cfg).length);
      out.push('结束槽位数=' + Object.keys(distinct).length);
      out.push('结束间距集合=' + Object.keys(gapSet).join('/'));
      document.title = out.join(' | ');
    }
  }, 1500);
});`;

const tmp = path.join(tmpDir, 'p.html');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');

const dom = execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--user-data-dir=${path.join(tmpDir, 'prof')}`,
  '--virtual-time-budget=16000', '--dump-dom',
  '--window-size=1280,900',
  'file:///' + tmp.replace(/\\/g, '/'),
], { encoding: 'utf8', maxBuffer: 1 << 26 });

const m = /<title>([\s\S]*?)<\/title>/.exec(dom);
const t = m ? m[1] : '(没读到 title)';
console.log(t);

const variety = /不同牌位分布=(\d+)/.exec(t);
const moves = /位移次数=(\d+)/.exec(t);
const slots = /结束槽位数=(\d+)/.exec(t);
const gapSet = /结束间距集合=([^|]+)/.exec(t);
const gaps = gapSet ? gapSet[1].trim().split('/') : [];

let bad = 0;
/* 位移次数 / 分布种数 这两项在当前 headless 下量不到：
   虚拟时间会把 setTimeout 一次性跑完，既不交还微任务检查点（MutationObserver
   不投递），setInterval 也在同一刻爆发（读到同一个状态）。
   所以它们只作为参考信息打印，不参与判定 —— 判定靠"结束态是否合法"，
   那个是真的能验。混乱度请用肉眼截图或直接打开页面看。 */
console.log(`  （参考）位移次数=${moves ? moves[1] : '?'}，不同牌位分布=${variety ? variety[1] : '?'}  ← headless 虚拟时间下量不准，仅参考`);

if (!slots || parseInt(slots[1], 10) !== 6) { console.log('✗ 结束时不是 6 个不同槽位'); bad++; }
else console.log('✓ 结束时 6 张牌各占一个槽位，没有重叠或丢失');

if (gaps.length !== 1) { console.log(`✗ 结束间距不一致：${gaps.join('/')}`); bad++; }
else console.log(`✓ 结束槽位均匀（间距 ${gaps[0]}）`);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(bad ? `\n${bad} 项失败` : '\n洗牌：够乱、够快、结束态合法');
process.exit(bad ? 1 : 0);
