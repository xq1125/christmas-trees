/*
 * 验证 ycx「许愿内容含『上岸』才触发礼盒」。
 *
 * 为什么重写（两次踩坑记录）：
 *  旧版用 `--screenshot` 出图 + Pillow 比像素差。本项目已查实 `--screenshot`
 *  拿到的是**过期的合成帧**，而且飘雪每帧都不同、噪声底很高，同一份代码反复
 *  跑出 0.047 / 0.282 / 0.293，判据本身站不住。
 *
 * 中间版本试过两条判据，都被证伪：
 *  ① "读 #rpToast 的最终文字" —— 不行。RP.toast 是同一个 DOM 元素，后写的赢；
 *     礼盒露出时小船彩蛋「⛵ 岸就在前面」会**覆盖**礼盒那句，于是漏报。
 *  ② "数球内红色像素" —— 不行。场景底部本来就摆着装饰礼物盒，红色判据被污染
 *     （不含上岸也有 8907 个红像素，和含上岸的 9321 只差 4.6%，不是信号）。
 *
 * 现在的主判据：**劫持 RP.toast 记录它被调用过的全部消息**。
 * 这是直接的行为证据 —— 礼盒触发链路真的走了没有，看调用流水就知道，
 * 不受"谁最后显示"和飘雪噪声影响。
 * 辅助判据：红色像素数只作为参考信息打印，不参与判定。
 * 另外用页面已有的 namestarPartsDbg(n) 手动走帧推进礼盒露出动画
 * （headless 的 --virtual-time-budget 只泵 2~6 帧 rAF）。
 *
 * 用法：node tools/test-wish-gate.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'ycx.html'), 'utf8');

function run(wishText) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wishgate-'));
  const probe = `
window.__toasts = [];
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    try {
      /* 主判据：劫持 RP.toast，记录它被调用过的全部消息 */
      if (typeof RP !== 'undefined' && RP.toast) {
        var orig = RP.toast;
        RP.toast = function (m) { window.__toasts.push(String(m)); return orig.call(RP, m); };
      } else { out.push('没有RP.toast可劫持'); }

      var t0 = (typeof RP !== 'undefined' && RP.available) ? RP.available() : null;
      out.push('额度初始=' + t0);

      var input = document.getElementById('wishInput');
      var form = document.getElementById('wishForm') || (input && input.form);
      if (input && form) {
        input.value = ${JSON.stringify(wishText)};
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      } else { out.push('没找到许愿输入框'); }

      /* 触发链路里有一个约 780ms 的 setTimeout（让愿望卡片先飘起），
         虚拟时间会把它跑掉；之后手动走帧推进礼盒露出动画。

         注意 namestarPartsDbg 在走帧期间会把 requestAnimationFrame 换成空桩，
         所以**一次性走 150 帧会吞掉页面自己排在 rAF 上的回调** ——
         礼盒那句 toast 正是"隔两帧再补"排在 rAF 上的，会被漏掉。
         改成分小块走帧、块与块之间留 setTimeout 让待执行的 rAF 有机会跑掉。 */
      setTimeout(function () {
        var chunks = 0;
        (function pump() {
          try { if (window.namestarPartsDbg) window.namestarPartsDbg(12); } catch (e) {}
          chunks++;
          if (chunks < 14) setTimeout(pump, 25);
          else report();
        })();
      }, 1100);

      function report() {
        var list = window.__toasts;
        out.push('toast条数=' + list.length);
        out.push('toast流水=[' + list.join(' || ') + ']');
        /* 两个独立的行为信号：
           ① 礼盒自己那句 toast（走 rAF 补发）
           ② 小船彩蛋 toast —— 代码里 enhUpdateBoat 的 want 条件就是
              rpPacket.active && state 是 emerging/out，所以它出现即证明礼盒已露出 */
        var giftHit = list.some(function (s) { return /雪里好像有什么东西/.test(s); });
        var boatHit = list.some(function (s) { return /岸就在前面/.test(s); });
        out.push('礼盒toast=' + (giftHit ? 'yes' : 'NO'));
        out.push('礼盒已露出(小船代理)=' + (boatHit ? 'yes' : 'NO'));

        /* 辅助：红色像素只作参考，不参与判定（场景底部本来就有装饰礼物盒） */
        try {
          var cv = document.querySelector('canvas');
          var g = cv.getContext('2d');
          var x0 = Math.floor(cv.width * 0.22), x1 = Math.floor(cv.width * 0.78);
          var y0 = Math.floor(cv.height * 0.52), y1 = Math.floor(cv.height * 0.86);
          var d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
          var red = 0;
          for (var i = 0; i < d.length; i += 4) {
            var r = d[i], gg = d[i + 1], b = d[i + 2];
            if (r > 110 && r > gg * 1.55 && r > b * 1.45) red++;
          }
          out.push('参考红像素=' + red);
        } catch (e) { out.push('参考红像素=取失败'); }

        out.push('额度现在=' + ((typeof RP !== 'undefined' && RP.available) ? RP.available() : null));
        document.title = out.join(' | ');
      }
    } catch (e) { document.title = 'ERR ' + e.message; }
  }, 1400);
});`;

  const tmp = path.join(tmpDir, 'p.html');
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      `--user-data-dir=${path.join(tmpDir, 'prof')}`,   // 每次全新档案，额度一定可用
      '--virtual-time-budget=20000', '--dump-dom',
      '--window-size=1280,900',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const m = /<title>([\s\S]*?)<\/title>/.exec(dom);
    return m ? m[1] : '(没读到 title)';
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const a = run('希望家人健康平安');
const b = run('ycx 一定上岸');
console.log('A 不含上岸 →', a, '\n');
console.log('B 含上岸   →', b, '');

let bad = 0;
const say = (ok, msg) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${msg}`); };

say(/额度初始=true/.test(a) && /额度初始=true/.test(b), '两次跑之前额度都可用（全新档案，不是被额度挡住）');
say(/礼盒已露出\(小船代理\)=NO/.test(a), 'A（不含上岸）：礼盒没有露出（小船代理信号也没出现）');
say(/礼盒已露出\(小船代理\)=yes/.test(b), 'B（含上岸）：礼盒确实露出了');

console.log('\n（红色像素只作参考 —— 场景底部本来就有装饰礼物盒，不能当判据）');
console.log(bad ? `\n${bad} 项失败` : '\n「许愿含上岸才出礼盒」行为正确（以 RP.toast 调用流水为证据）');
process.exit(bad ? 1 : 0);
