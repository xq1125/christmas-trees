/*
 * gyff 前景冰地的截图自检：冰面 / 一片片雪 / 划过推雪 / 砸冰 / 自愈中 / 自愈完 / 名字放大。
 *
 * ⚠️ 本项目已查实四个 headless 坑，这里全部绕开（做法同 tools/ng4-shots.js）：
 *   1) --virtual-time-budget 实测只泵 2~6 帧 rAF，靠时间自然推进的状态截不到
 *      → 一律不开虚拟时间，探针在 </body> 前同步跑（boot() 已在页面脚本里同步执行完），
 *        状态推进全靠手动 dbg.step(dt) / dbg.tick(dt) 走帧。
 *   2) --screenshot 拿到的画布比页面真实状态旧
 *      → 一律在页面里 cv.toDataURL('image/png') 塞进 <pre>，用 --dump-dom 读回 base64 解码。
 *   3) 探针手动调 render 必须先把 requestAnimationFrame 换成空桩，否则主循环帧数翻倍
 *   4) 截图前把 snowname.done 推到走完，免得入场反光混进"初始态"和"自愈完"两张图里
 * 用法：node tools/ice-shots.js [--prefix ice] [--only idle,push]
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const argv = process.argv.slice(2);
const prefix = (argv.indexOf('--prefix') >= 0) ? argv[argv.indexOf('--prefix') + 1] : 'ice';
const only = (argv.indexOf('--only') >= 0) ? argv[argv.indexOf('--only') + 1].split(',') : null;
const shotsDir = path.join(root, 'shots');
if (!fs.existsSync(shotsDir)) fs.mkdirSync(shotsDir, { recursive: true });
if (!fs.existsSync(chrome)) { console.error('找不到 Chrome: ' + chrome); process.exit(2); }

const src = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'iceshot-'));

/* 探针：MODE = idle | push | crack | heal | done | namezoom */
function probe(MODE) {
  return `
(function () {
  var MODE = ${JSON.stringify(MODE)};
  function emit(s) {
    var p = document.getElementById('shot');
    if (!p) { p = document.createElement('pre'); p.id = 'shot';
              p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = s;
  }
  var cv = document.getElementById('stage'), dbg = window.snowplayDbg;
  if (!dbg) { emit('ERR 没有 snowplayDbg 探针'); return; }
  // 页面主脚本在 IIFE 里，DPR 不是全局：从画布自己算（cv.width 是设备像素）
  var DPRX = cv.width / (cv.clientWidth || window.innerWidth || 1);
  window.requestAnimationFrame = function () { return 0; };   // 停掉主循环，免得帧数翻倍
  function fire(type, x, y, id) {
    cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
      clientX: x, clientY: y, pointerId: id || 7, pointerType: 'mouse', isPrimary: true,
      button: 0, buttons: (type === 'pointerup' ? 0 : 1) }));
  }
  function frames(n, dt) { for (var i = 0; i < n; i++) dbg.tick(dt || 0.016); }
  function steps(n, dt) { for (var i = 0; i < n; i++) dbg.step(dt || 0.033); }
  function crop(x, y, w, h, scale) {
    var o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(w * scale));
    o.height = Math.max(1, Math.round(h * scale));
    var g = o.getContext('2d');
    g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.drawImage(cv, Math.round(x * DPRX), Math.round(y * DPRX), Math.round(w * DPRX), Math.round(h * DPRX),
                0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }
  var st = dbg.stats();
  // ⚠️ 雪带的 top/bot 要等 boot() 之后第一帧 snowplayUpdate 才 layout 出来，
  // 探针刚注入时它们还是 0 —— 必须先 frames() 热身几帧再取 y，否则算出来是 0，
  // 事件全打在画面外，看起来就像"交互完全没反应"。
  function bandY(){ var s = dbg.stats(); return Math.round((s.top + s.bot)/2); }
  var y = 0;
  var info = [];
  try {
    if (MODE === 'idle') {
      frames(90);                                   // 把入场反光走完（1.25s + 0.4s 余量）
      info.push('cover=' + dbg.stats().coverInit + ' patches=' + dbg.stats().patches);
      emit(cv.toDataURL('image/png') + '\\n# ' + info.join(' '));
    } else if (MODE === 'push') {
      frames(90); y = bandY();
      var d0 = dbg.stats();
      var scan = [];
      for (var sx2 = 200; sx2 <= 900; sx2 += 175)
        scan.push(sx2 + ':' + (dbg.why ? dbg.why(sx2, y) : '?') + '/' + dbg.snowAt(sx2, y));
      info.push('cols=' + d0.cols + 'x' + d0.rows + ' ice=' + d0.ice + ' baked=' + d0.baked +
                ' band=' + d0.top + '~' + d0.bot + ' scan=' + scan.join(','));
      fire('pointerdown', 300, y);
      for (var i = 1; i <= 26; i++) { fire('pointermove', 300 + i * 24, y - 14 + Math.round(Math.sin(i * 0.35) * 10)); frames(1); }
      fire('pointerup', 300 + 26 * 24, y - 14);
      frames(4);
      info.push('coverNow=' + dbg.stats().coverNow + ' dig=' + dbg.stats().dig + ' pile=' + dbg.stats().pile);
      emit(cv.toDataURL('image/png') + '\\n# ' + info.join(' '));
    } else if (MODE === 'crack') {
      frames(90); y = bandY();
      // 先来回划几趟把雪推开（一趟推不干净，dig 要爬到接近 1 才算"露出的冰"），
      // 再在露出的冰上快点 —— 点雪是推、点冰才是碎
      for (var pass = 0; pass < 4; pass++) {
        var xa = pass % 2 ? 820 : 470, xb = pass % 2 ? 470 : 820;
        fire('pointerdown', xa, y);
        for (var k = 1; k <= 16; k++) { fire('pointermove', xa + (xb - xa) * k / 16, y); frames(1); }
        fire('pointerup', xb, y);
      }
      frames(2);
      var tx = 640;
      info.push('snowAt=' + dbg.snowAt(tx, y) + ' iceMax=' + dbg.iceMax);
      fire('pointerdown', tx, y, 11); fire('pointerup', tx, y, 11);
      frames(3);
      info.push('bursts=' + dbg.stats().bursts + ' chips=' + dbg.stats().chips);
      emit(cv.toDataURL('image/png') + '\\n# ' + info.join(' '));
    } else if (MODE === 'heal') {
      frames(90); y = bandY();
      for (var mp = 0; mp < 4; mp++) {
        var mxa = mp % 2 ? 820 : 470, mxb = mp % 2 ? 470 : 820;
        fire('pointerdown', mxa, y);
        for (var m = 1; m <= 16; m++) { fire('pointermove', mxa + (mxb - mxa) * m / 16, y); frames(1); }
        fire('pointerup', mxb, y);
      }
      fire('pointerdown', 620, y, 12); fire('pointerup', 620, y, 12);
      steps(70, 0.033);                              // ≈2.3s：雪正在回流、裂纹正在冻合
      frames(3);
      info.push('coverNow=' + dbg.stats().coverNow + ' dig=' + dbg.stats().dig + ' bursts=' + dbg.stats().bursts);
      emit(cv.toDataURL('image/png') + '\\n# ' + info.join(' '));
    } else if (MODE === 'done') {
      frames(90); y = bandY();
      for (var qp = 0; qp < 4; qp++) {
        var qxa = qp % 2 ? 820 : 470, qxb = qp % 2 ? 470 : 820;
        fire('pointerdown', qxa, y);
        for (var q2 = 1; q2 <= 16; q2++) { fire('pointermove', qxa + (qxb - qxa) * q2 / 16, y); frames(1); }
        fire('pointerup', qxb, y);
      }
      fire('pointerdown', 620, y, 13); fire('pointerup', 620, y, 13);
      steps(300, 0.033);                             // ≈10s：彻底自愈完
      frames(90);
      var s2 = dbg.stats();
      info.push('coverNow=' + s2.coverNow + ' field=' + (s2.dig + s2.pile + s2.wet + s2.crack) + ' dirty=' + s2.dirty);
      emit(cv.toDataURL('image/png') + '\\n# ' + info.join(' '));
    } else if (MODE === 'namezoom') {
      frames(90);
      var b = dbg.nameBox();
      if (!b) { emit('ERR 没有名字包围盒'); return; }
      var pad = 14;
      info.push('box=' + Math.round(b.l) + ',' + Math.round(b.t) + ',' + Math.round(b.r - b.l) + 'x' + Math.round(b.b - b.t));
      emit(crop(b.l - pad, b.t - pad, (b.r - b.l) + pad * 2, (b.b - b.t) + pad * 2, 4) + '\\n# ' + info.join(' '));
    } else if (MODE === 'iceonly') {
      // 只看冰面层本身（不含雪片）：蚀刻清不清楚 和 被雪盖住多少 是两件事，必须分开判
      var g = dbg.geom(), icv = dbg.iceCanvas && dbg.iceCanvas();
      if (!g || !icv) { emit('ERR 没有名字几何或冰面层'); return; }
      var bx = g.box, pad2 = 16, qq = g.q;
      var o = document.createElement('canvas');
      o.width = Math.round((bx.r - bx.l + pad2 * 2) * 4);
      o.height = Math.round((bx.b - bx.t + pad2 * 2) * 4);
      var g3 = o.getContext('2d');
      g3.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in g3) g3.imageSmoothingQuality = 'high';
      g3.fillStyle = '#123'; g3.fillRect(0, 0, o.width, o.height);
      g3.drawImage(icv,
        Math.round((bx.l - pad2) * qq), Math.round((bx.t - pad2 - g.top) * qq),
        Math.round((bx.r - bx.l + pad2 * 2) * qq), Math.round((bx.b - bx.t + pad2 * 2) * qq),
        0, 0, o.width, o.height);
      emit(o.toDataURL('image/png') + '\\n# iceonly ' + Math.round(bx.r - bx.l) + 'x' + Math.round(bx.b - bx.t) + ' q=' + qq);
    } else if (MODE === 'pushzoom') {
      // 推雪后的雪带放大 2.5x：路径露冰 / 两侧雪垄 / 冰上刻字，肉眼判这三件事用整页是不够的
      frames(90); y = bandY();
      var s3 = dbg.stats();
      fire('pointerdown', 380, y);
      for (var z = 1; z <= 20; z++) { fire('pointermove', 380 + z * 26, y); frames(1); }
      fire('pointerup', 380 + 20 * 26, y);
      frames(3);
      emit(crop(360, s3.top, 560, s3.bot - s3.top, 2.5) + '\\n# pushzoom dig=' + dbg.stats().dig + ' pile=' + dbg.stats().pile);
    } else if (MODE === 'crackzoom') {
      frames(90); y = bandY();
      var s4 = dbg.stats();
      for (var cp = 0; cp < 4; cp++) {
        var cxa = cp % 2 ? 820 : 470, cxb = cp % 2 ? 470 : 820;
        fire('pointerdown', cxa, y);
        for (var ck2 = 1; ck2 <= 16; ck2++) { fire('pointermove', cxa + (cxb - cxa) * ck2 / 16, y); frames(1); }
        fire('pointerup', cxb, y);
      }
      fire('pointerdown', 640, y, 21); fire('pointerup', 640, y, 21);
      frames(3);
      emit(crop(500, s4.top, 300, s4.bot - s4.top, 3) + '\\n# crackzoom bursts=' + dbg.stats().bursts + ' chips=' + dbg.stats().chips);
    } else {
      emit('ERR 未知模式 ' + MODE);
    }
  } catch (e) { emit('ERR ' + (e && e.stack || e)); }
})();`;
}

function shot(MODE, file, size, quiet) {
  const tmp = path.join(tmpDir, MODE + '.html');
  fs.writeFileSync(tmp, src.replace('</body>', '<script>' + probe(MODE) + '</script></body>'), 'utf8');
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof-' + MODE)}`,
    '--dump-dom', '--window-size=' + size,
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 27, timeout: 180000 });
  const m = dom.match(/<pre id="shot"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m || m[1].indexOf('data:image/png;base64,') !== 0) {
    console.log('  !! ' + MODE + ' 没拿到图：' + (m ? m[1].slice(0, 200) : 'dump 里没有 #shot'));
    return null;
  }
  const parts = m[1].split('\n# ');
  const buf = Buffer.from(parts[0].slice('data:image/png;base64,'.length), 'base64');
  const out = path.join(shotsDir, file);
  fs.writeFileSync(out, buf);
  if (!quiet) console.log('  -> shots/' + file + '  ' + (buf.length / 1024).toFixed(0) + ' KB' + (parts[1] ? '   ' + parts[1] : ''));
  else console.log('  -> shots/' + file + '  ' + (buf.length / 1024).toFixed(0) + ' KB');
  return out;
}

const all = [['idle', prefix + '-idle.png'], ['push', prefix + '-push.png'],
             ['crack', prefix + '-crack.png'], ['heal', prefix + '-heal.png'],
             ['done', prefix + '-done.png'], ['namezoom', prefix + '-name-zoom.png'],
             ['iceonly', prefix + '-ice-only.png'],
             ['pushzoom', prefix + '-push-zoom.png'],
             ['crackzoom', prefix + '-crack-zoom.png']];
console.log('=== 冰地截图自检（' + prefix + '）===');
let bad = 0;
for (const [mode, file] of all) {
  if (only && !only.includes(mode)) continue;
  if (!shot(mode, file, '1280,900')) bad++;
}
fs.rmSync(tmpDir, { recursive: true, force: true });
if (bad) process.exit(1);
