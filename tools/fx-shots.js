/*
 * 五种点击效果的截图自检：shots/fx-a.png … fx-e.png + fx-back.png
 *
 * 为什么不用 --screenshot：本项目已查实它拿到的画布比页面真实状态旧。这里一律
 * 在页面里 cv.toDataURL() 塞进 <pre>，用 --dump-dom 读回来 base64 解码。
 * 走帧用页面自带的 window.namestarPartsDbg(n)（n>0 正常推进 16.7ms/帧），
 * 它内部会先把 requestAnimationFrame 换成空桩，所以不会让主循环帧数翻倍。
 * 指定效果用 window.namestarForceFx(k)，只影响下一次点击，线上随机轮换不受影响。
 *
 * 用法：node tools/fx-shots.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const shotsDir = path.join(root, 'shots');
if (!fs.existsSync(shotsDir)) fs.mkdirSync(shotsDir, { recursive: true });
const src = fs.readFileSync(path.join(root, 'ycx.html'), 'utf8');

/* 每种效果截「中途」要走的帧数（16.7ms/帧），都是按 namestarFXCFG 里的时长算到峰值附近 */
const SHOTS = [
  ['fx-a', 0, 70],    // 传光：runDur 2.30s 的 50% → 波前在名字中间
  ['fx-b', 1, 30],    // 流星：metDur 0.94s 的 53% → 流星在名字上方、尾迹最长
  ['fx-c', 2, 40],    // 涟漪：扫到名字右半，两三圈波环同时在
  ['fx-d', 3, 48],    // 连线：lineDur 1.40s 的 57% → 线画到一半
  ['fx-e', 4, 47],    // 呼吸：breDur 1.88s 的 42% → 吸到最亮
];

const probe = `
(function () {
  var SHOTS = ${JSON.stringify(SHOTS)};
  function emit(tag, s) {
    var p = document.getElementById('shot-' + tag);
    if (!p) { p = document.createElement('pre'); p.id = 'shot-' + tag;
              p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = s;
  }
  function crop(cv, DP, x, y, w, h, scale) {
    var o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(w * scale));
    o.height = Math.max(1, Math.round(h * scale));
    var g = o.getContext('2d');
    g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.fillStyle = '#000'; g.fillRect(0, 0, o.width, o.height);
    g.drawImage(cv, Math.round(x * DP), Math.round(y * DP), Math.round(w * DP), Math.round(h * DP),
                0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }
  window.addEventListener('load', function () {
    setTimeout(function () {
      try {
      var cv = document.querySelector('canvas');
      var DP = cv.width / (parseFloat(cv.style.width) || 1);
      function pe(type, x, y) {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: 9, pointerType: 'mouse', isPrimary: true,
          button: 0, buttons: (type === 'pointerup') ? 0 : 1
        }));
      }
      var d0 = window.namestarDebug(0);
      if (!d0 || !d0.n) { emit('err', 'no-stars'); return; }
      var box = d0.box;
      var mx = 70, my = 60;
      var cx0 = box[0] - mx, cy0 = box[1] - my;
      var cw = box[2] + mx * 2, chh = box[3] + my * 2 + 46;   // 下方多留一点给祝福浮字
      var ord = window.namestarOrder();
      var info = [];
      var LOG = [];
      emit('log', 'begin');

      for (var i = 0; i < SHOTS.length; i++) {
        var tag = SHOTS[i][0], fxk = SHOTS[i][1], fr = SHOTS[i][2];
        window.namestarForceFx(fxk);
        // 点在名字中间偏左的一颗主角星上，五种效果从这里都好看
        var si = ord.ord[Math.floor(ord.n * 0.30)];
        var px = ord.sx[si], py = ord.sy[si];
        pe('pointermove', px, py);
        pe('pointerdown', px, py);
        pe('pointerup', px, py);
        window.namestarPartsDbg(fr);
        var dd = window.namestarDebug(0);
        emit('log', 'after ' + tag + ' frames=' + fr + ' efx=' + dd.efx + ' et=' + dd.et.toFixed(2));
        info.push({ tag: tag, efx: dd.efx, key: dd.efxKey, et: +dd.et.toFixed(2),
                    lit: dd.lit, glow: +dd.glow.toFixed(2), wf: +(dd.wf || 0).toFixed(1),
                    cur: dd.cur, mcnt: dd.mcnt, lineA: +dd.lineA.toFixed(2), bre: +dd.bre.toFixed(2),
                    dk: +dd.dk.toFixed(2), bless: dd.bless });
        emit(tag, crop(cv, DP, cx0, cy0, cw, chh, 2));
        // 跑完这一种 + 祝福淡出 + 状态落干，再截下一种
        var g = 0;
        while (g++ < 900) {
          window.namestarPartsDbg(1);
          var s = window.namestarDebug(0);
          if (s.efx < 0 && s.glow <= 0 && s.bless < 0 && s.lightMax === 0) break;
        }
        window.namestarPartsDbg(60);
      }
      // 全部复原后的基线：先把光标挪开（① 唤醒与 ② 轻推要等光标离开才会落干），
      // 再跑到「没有在跑的效果、亮度/偏移/新增字段全为 0」，这一张应与静止基线一致。
      pe('pointermove', 1260, 20);
      pe('pointerout', 1260, 20);
      var g2 = 0;
      while (g2++ < 900) {
        window.namestarPartsDbg(1);
        var q = window.namestarDebug(0);
        if (q.efx < 0 && q.glow <= 0 && q.bless < 0 && q.lightMax === 0 &&
            q.awakeMax < 0.001 && q.offMax < 0.001) break;
      }
      window.namestarPartsDbg(40);
      var fin = window.namestarDebug(0);
      info.push({ tag: 'fx-back', resid: fin.fxResid, posErr: fin.posErr, light: fin.lightMax,
                  glow: fin.glow, efx: fin.efx, awake: +fin.awakeMax.toFixed(5),
                  off: +fin.offMax.toFixed(5), frames: g2 });
      emit('fx-back', crop(cv, DP, cx0, cy0, cw, chh, 2));
      var p = document.createElement('pre');
      p.id = 'shot-info'; p.style.cssText = 'position:fixed;left:-99999px;top:0';
      p.textContent = JSON.stringify({ box: box.map(Math.round), info: info });
      document.body.appendChild(p);
      } catch (e) { emit('err', 'probe:' + e.message + '@' + (e.stack || '').split(String.fromCharCode(10))[1]); }
    }, 700);
  });
})();`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fxshot-'));
const tmp = path.join(tmpDir, 'fx.html');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
if (process.env.FX_KEEP) fs.copyFileSync(tmp, path.join(root, '_fxtest.html'));
const dom = execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--user-data-dir=${path.join(tmpDir, 'prof')}`,
  '--virtual-time-budget=60000', '--window-size=1280,900', '--dump-dom',
  'file:///' + tmp.replace(/\\/g, '/'),
], { encoding: 'utf8', maxBuffer: 1 << 27 });

let ok = 0;
const mErr = dom.match(/<pre id="shot-err"[^>]*>([\s\S]*?)<\/pre>/);
if (mErr) console.log('!! 探针报错: ' + mErr[1].slice(0, 300));
const mLog = dom.match(/<pre id="shot-log"[^>]*>([\s\S]*?)<\/pre>/);
console.log('探针进度: ' + (mLog ? mLog[1].slice(0, 400) : '(无)'));
for (const [tag] of SHOTS.concat([['fx-back']])) {
  const m = dom.match(new RegExp('<pre id="shot-' + tag + '"[^>]*>([\\s\\S]*?)<\\/pre>'));
  if (!m || m[1].indexOf('data:image/png;base64,') !== 0) { console.log('!! ' + tag + ' 没拿到图'); continue; }
  const buf = Buffer.from(m[1].slice('data:image/png;base64,'.length), 'base64');
  fs.writeFileSync(path.join(shotsDir, tag + '.png'), buf);
  console.log('  -> shots/' + tag + '.png  ' + (buf.length / 1024).toFixed(0) + ' KB');
  ok++;
}
const mi = dom.match(/<pre id="shot-info"[^>]*>([\s\S]*?)<\/pre>/);
if (mi) console.log('\n' + JSON.stringify(JSON.parse(mi[1]).info, null, 1));
console.log('\n共 ' + ok + '/6 张');
fs.rmSync(tmpDir, { recursive: true, force: true });
