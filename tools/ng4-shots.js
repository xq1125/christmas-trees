/*
 * hjy.html 夜空 nameglow 灯海的截图自检工具。
 *
 * 为什么不用 --screenshot：本项目已查实 headless 的 --screenshot 拿到的画布位图
 * 比页面真实状态旧（改压暗系数到极端值 png 里毫无变化）。这里一律在页面里
 * cv.toDataURL() 塞进 <pre>，用 --dump-dom 读回来 base64 解码。
 *
 * 用法：node tools/ng4-shots.js [--prefix ng4]
 *   shots/<prefix>.png        1280x900 整页
 *   shots/<prefix>-mid.png    名字区域 2x —— 关键判据图：能不能一眼认出三个字
 *   shots/<prefix>-zoom.png   名字里一小块 6x —— 放大看有没有行列、亮度有没有层次
 *   shots/<prefix>-states.png menu/playing/paused/gameover 四态拼图
 *   shots/<prefix>-wide.png   1673x688 超宽，确认不是 0 盏灯
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const prefix = (() => { const i = process.argv.indexOf('--prefix'); return i > 0 ? process.argv[i + 1] : 'ng4'; })();
const shotsDir = path.join(root, 'shots');
if (!fs.existsSync(shotsDir)) fs.mkdirSync(shotsDir, { recursive: true });

const src = fs.readFileSync(path.join(root, 'hjy.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngshot-'));

/* 探针：mode = page | crop | zoom | states，scale = 放大倍数 */
function probe(mode, scale, state) {
  return `
(function () {
  var MODE = ${JSON.stringify(mode)}, SCALE = ${scale}, ST = ${JSON.stringify(state || '')};
  function emit(s) {
    var p = document.getElementById('shot');
    if (!p) { p = document.createElement('pre'); p.id = 'shot';
              p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = s;
  }
  function frame() {
    var raf = window.requestAnimationFrame;
    window.requestAnimationFrame = function () { return 0; };
    if (ST) { game.state = ST; nameglowBuild(ST); }
    for (var i = 0; i < 3; i++) { game.clock += 0.05; render(performance.now()); }
    window.requestAnimationFrame = raf;
  }
  function crop(x, y, w, h, scale) {
    var o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(w * scale));
    o.height = Math.max(1, Math.round(h * scale));
    var g = o.getContext('2d');
    g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.fillStyle = '#000'; g.fillRect(0, 0, o.width, o.height);
    g.drawImage(canvas, Math.round(x * DPR), Math.round(y * DPR), Math.round(w * DPR), Math.round(h * DPR),
                0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }
  function run() {
    try {
      frame();
      var out;
      if (MODE === 'page') out = canvas.toDataURL('image/png');
      else if (MODE === 'crop') {
        var m = nameglow.w * 0.22, my = nameglow.h * 0.55;
        out = crop(nameglow.x0 - m, nameglow.y0 - my,
                   nameglow.w + m * 2, nameglow.h + my * 2, SCALE);
      } else if (MODE === 'zoom') {
        var zw = Math.min(nameglow.w * 0.30, 150), zh = zw * 0.72;
        out = crop(nameglow.x0 + nameglow.w * 0.30, nameglow.y0 + nameglow.h * 0.10, zw, zh, SCALE);
      } else if (MODE === 'states') {
        var list = ['menu', 'playing', 'paused', 'gameover'], tiles = [], mw = 0, mh = 0;
        for (var i = 0; i < list.length; i++) {
          game.state = list[i]; nameglowBuild(list[i]);
          var raf = window.requestAnimationFrame;
          window.requestAnimationFrame = function () { return 0; };
          for (var j = 0; j < 3; j++) { game.clock += 0.05; render(performance.now()); }
          window.requestAnimationFrame = raf;
          var mm = nameglow.w * 0.10;
          var x = nameglow.x0 - mm, y = nameglow.y0 - mm * 0.6;
          var w = nameglow.w + mm * 2, h = nameglow.h + mm * 1.2;
          var c = document.createElement('canvas');
          c.width = Math.round(w * DPR); c.height = Math.round(h * DPR);
          var g2 = c.getContext('2d');
          g2.drawImage(canvas, Math.round(x * DPR), Math.round(y * DPR),
                       Math.round(w * DPR), Math.round(h * DPR), 0, 0, c.width, c.height);
          tiles.push({ c: c, label: list[i] + '  n=' + nameglow.n, w: w, h: h });
          if (w > mw) mw = w; if (h > mh) mh = h;
        }
        game.state = 'menu'; nameglowBuild('menu');
        var o = document.createElement('canvas');
        o.width = Math.round(mw * DPR) * 2 + 24; o.height = (Math.round(mh * DPR) + 26) * 2 + 12;
        var g = o.getContext('2d');
        g.fillStyle = '#111'; g.fillRect(0, 0, o.width, o.height);
        g.fillStyle = '#e8e8e8'; g.font = '15px sans-serif';
        for (var t = 0; t < tiles.length; t++) {
          var col = t % 2, row = (t / 2) | 0;
          var px = col * (Math.round(mw * DPR) + 24), py = row * (Math.round(mh * DPR) + 38);
          g.drawImage(tiles[t].c, px, py + 20);
          g.fillText(tiles[t].label, px + 2, py + 15);
        }
        out = o.toDataURL('image/png');
      }
      emit(out || 'none');
    } catch (e) { emit('ERR ' + (e && e.message || e)); }
  }
  if (document.body) run(); else document.addEventListener('DOMContentLoaded', run);
})();`;
}

function shot(mode, file, size, scale, state) {
  const tmp = path.join(tmpDir, mode + '.html');
  fs.writeFileSync(tmp, src.replace('</body>', '<script>' + probe(mode, scale, state) + '</script></body>'), 'utf8');
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof-' + mode)}`,
    '--dump-dom', '--window-size=' + size,
    'file:///' + tmp.replace(/\\/g, '/')
  ], { encoding: 'utf8', maxBuffer: 1 << 27, timeout: 120000 });
  const m = dom.match(/<pre id="shot"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m || m[1].indexOf('data:image/png;base64,') !== 0) {
    console.log('  !! ' + mode + ' 没拿到图：' + (m ? m[1].slice(0, 120) : 'dump 里没有 #shot'));
    return null;
  }
  const buf = Buffer.from(m[1].slice('data:image/png;base64,'.length), 'base64');
  const out = path.join(shotsDir, file);
  fs.writeFileSync(out, buf);
  console.log('  -> shots/' + file + '  ' + (buf.length / 1024).toFixed(0) + ' KB');
  return out;
}

if (!fs.existsSync(chrome)) { console.error('找不到 Chrome: ' + chrome); process.exit(2); }
console.log('=== nameglow 截图自检（' + prefix + '）===');
shot('page', prefix + '.png', '1280,900', 1);
shot('crop', prefix + '-mid.png', '1280,900', 2);
shot('zoom', prefix + '-zoom.png', '1280,900', 6);
shot('states', prefix + '-states.png', '1280,900', 1);
shot('page', prefix + '-wide.png', '1673,688', 1);
fs.rmSync(tmpDir, { recursive: true, force: true });
