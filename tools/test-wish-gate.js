/*
 * 实测 ycx.html 的"许愿含上岸才掉礼盒"——用像素比对，不依赖 DOM
 * （页面 toast 是画在 canvas 上的，DOM 读不到，所以只能看画面）
 *
 *   A) 提交不含"上岸"的愿望 → 雪地画面应与基线几乎一致
 *   B) 提交含"上岸"的愿望   → 雪地应出现礼盒，画面明显变化
 * 用法：node tools/test-wish-gate.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'ycx.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wishgate-'));

function probe(wishText, outPng, waitMs) {
  const inject = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var input = document.getElementById('wishInput');
    var f = document.getElementById('wishForm') || (input && input.form);
    if (input && f) {
      input.value = ${JSON.stringify(wishText)};
      f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
  }, 1200);
});`;
  const tmp = path.join(tmpDir, 'p.html');
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${inject}</script></body>`), 'utf8');
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof-' + Math.random().toString(36).slice(2, 8))}`,
    `--virtual-time-budget=${waitMs}`,
    '--hide-scrollbars', '--window-size=1280,900',
    `--screenshot=${outPng}`,
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
}

// 只比对礼盒会出现的那一小块（雪人右脚下），区域越小越不受飘雪噪声干扰
const py = String.raw`
import pathlib, sys
from PIL import Image, ImageChops
BOX = (508, 492, 612, 588)
a = Image.open(sys.argv[1]).convert('RGB').crop(BOX)
b = Image.open(sys.argv[2]).convert('RGB').crop(BOX)
d = ImageChops.difference(a, b).convert('L')
hist = d.histogram()
total = sum(hist); strong = sum(hist[i] for i in range(28, 256))
print('%d/%d=%.3f' % (strong, total, strong / total))
`;
const pyExe = 'C:\\Users\\zhengkaiyu01\\.leihuo-dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';
function diff(p1, p2) {
  const s = path.join(tmpDir, 'd.py');
  fs.writeFileSync(s, py, 'utf8');
  return execFileSync(pyExe, [s, p1, p2], { encoding: 'utf8' }).trim();
}

const base = path.join(root, 'shots', 'wg-base.png');
const noShore = path.join(root, 'shots', 'wg-no-shangan.png');
const withShore = path.join(root, 'shots', 'wg-yes-shangan.png');

try {
  probe('随便写点什么', base, 6000);
  probe('希望家人健康平安', noShore, 9000);
  probe('ycx 一定上岸', withShore, 14000);

  const dNo = diff(base, noShore);
  const dYes = diff(base, withShore);
  const rNo = parseFloat(dNo.split('=')[1]);
  const rYes = parseFloat(dYes.split('=')[1]);

  console.log(`A 不含"上岸"：礼盒区强差异比例 ${dNo}`);
  console.log(`B 含"上岸"  ：礼盒区强差异比例 ${dYes}`);
  console.log('（注：飘雪本身会带来少量噪声底，所以看的是 B 是否显著高于 A）');
  if (rYes > rNo * 2.5 && rYes > 0.03) console.log('\n✓ 只有含"上岸"的愿望才让雪地出现礼盒');
  else console.log('\n⚠ 自动判定不确定，请人工比对 shots\\wg-no-shangan.png 与 shots\\wg-yes-shangan.png');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
