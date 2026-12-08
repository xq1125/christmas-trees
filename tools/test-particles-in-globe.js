/*
 * 回归：摇球 / 拖动之后，任何粒子（含光晕外圈）都不许出现在玻璃球外面。
 *
 * 背景：用户在竖屏手机上反馈「光斑还能拖到罩子外面去」。实测结论：
 *   —— 不是粒子物理逃逸（25 次猛摇，粒子到球心距离始终 ≤ 0.9886 = 玻璃壁 wall）
 *   —— 不是雪粒/亮片光晕溢出（drawParticles/drawConfetti 都在球内裁剪圆 R-1 里画）
 *   —— 是 drawGlass 里「跟随指针」的主高光 + 弧形反光条没有裁剪：指针被拖到球外时
 *      hover 夹在 0.72R，反光弧（半径 0.86R + 0.25 倍指针偏移）最远冲到 1.045R，
 *      在球壁外 10~15px 的环带上留下 alpha 0.5 的白弧（2038 个像素、RGB 差 32.6 万）。
 *   修法：给这两组指针驱动的反光加一个半径 R 的圆形 clip。
 *
 * 所以这个测试两头都查：
 *   ① 几何：粒子（parts + confetti）的归一化半径 d 与「d + 光晕外圈」是否越过球壁/裁剪圆；
 *   ② 像素：冻结时间只挪指针，比较球壁外环带（R+1 ~ R+16px）的逐像素差 ——
 *      环带之外是星空与球外飘雪，会随时间动，所以只认贴着球壁的这一圈。
 *
 * headless 的坑（本项目已查实）：--virtual-time-budget 只泵 2~6 帧 rAF，所以走帧一律
 * 用页面里的 window.namestarPartsDbg(n) 探针（n>0 正常推进，n<0 冻结时间只重画）；
 * 结果写进 document.title 用 --dump-dom 读回，不用 --screenshot（它拿到的是过期帧）。
 *
 * 用法：node tools/test-particles-in-globe.js [页面文件名，默认 ycx.html]
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const target = process.argv[2] || 'ycx.html';

// 竖屏手机 / 竖屏大屏 / 横屏手机 / 桌面
const SIZES = [
  ['竖屏手机', '390,844'],
  ['竖屏大屏', '1080,1920'],
  ['横屏手机', '844,390'],
  ['桌面', '1280,900'],
];

const probe = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = { err: '', shakes: [], drags: [] };
    var cv = document.querySelector('canvas');
    var g2 = cv.getContext('2d');
    function dbg(pump) {
      try { return window.namestarPartsDbg(pump || 0); }
      catch (e) { out.err += 'dbg:' + e.message + ';'; return null; }
    }
    function pe(type, x, y) {
      try {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: 5, pointerType: 'touch', isPrimary: true,
          button: 0, buttons: (type === 'pointerup') ? 0 : 1
        }));
      } catch (e) { out.err += 'evt:' + e.message + ';'; }
    }

    var d0 = dbg(30);
    if (!d0 || !d0.R) { document.title = JSON.stringify({ err: '画布没就绪' }) + ' ## fail'; return; }
    var CX = d0.cx, CY = d0.cy, RR = d0.R, DP = d0.DPR;
    out.geo = { R: RR, cx: CX, cy: CY, W: d0.W, H: d0.H, DPR: DP, floorV: d0.floorV, floorU: d0.floorU };

    // —— ① 摇 5 次，每次记录粒子几何 ——
    for (var s = 0; s < 5; s++) {
      var ang = s * 1.256 + 0.3;
      var x0 = CX + Math.cos(ang) * RR * 0.15, y0 = CY + Math.sin(ang) * RR * 0.15;
      pe('pointerdown', x0, y0);
      for (var k = 1; k <= 6; k++) { pe('pointermove', x0 + Math.cos(ang) * 52 * k, y0 + Math.sin(ang) * 52 * k); dbg(1); }
      pe('pointerup', x0 + Math.cos(ang) * 300, y0 + Math.sin(ang) * 300);
      var dA = dbg(40);
      out.shakes.push({ n: dA.parts.n, maxd: dA.parts.maxd, out: dA.parts.out,
                        below: dA.parts.outBelowFloor, clip: dA.parts.overClip,
                        cn: dA.confetti.n, cmaxd: dA.confetti.maxd, cout: dA.confetti.out });
    }
    var dSet = dbg(240);                       // 静置约 4 秒
    out.settle = { n: dSet.parts.n, maxd: dSet.parts.maxd, out: dSet.parts.out,
                   clip: dSet.parts.overClip, shakeOff: dSet.shakeOff };

    // —— ② 冻结时间只挪指针，看球壁外环带有没有被「拖」出光 ——
    // 只取贴着球壁的一圈：环带外是星空与球外飘雪，本来就会动。
    var PAD = 26;
    var bx = Math.max(0, Math.round((CX - RR - PAD) * DP));
    var by = Math.max(0, Math.round((CY - RR - PAD) * DP));
    var bw = Math.min(cv.width - bx, Math.round((RR * 2 + PAD * 2) * DP));
    var bh = Math.min(cv.height - by, Math.round((RR * 2 + PAD * 2) * DP));
    function grab() { return g2.getImageData(bx, by, bw, bh); }
    // 两张图在「球壁外 1~16px 环带」上的逐像素差
    function diffBand(A, B) {
      var a = A.data, b = B.data, o = { sum: 0, maxAbs: 0, over12: 0, worstR: 0, n: 0 };
      for (var y = 0; y < bh; y++) {
        var py = (by + y) / DP - CY;
        for (var x = 0; x < bw; x++) {
          var px = (bx + x) / DP - CX;
          var r = Math.sqrt(px * px + py * py);
          if (r <= RR + 1 || r > RR + 16) continue;
          var i = (y * bw + x) * 4;
          var dd = (b[i] - a[i]) + (b[i + 1] - a[i + 1]) + (b[i + 2] - a[i + 2]);
          o.n++; o.sum += dd;
          var ad = dd < 0 ? -dd : dd;
          if (ad > o.maxAbs) { o.maxAbs = ad; o.worstR = +(r / RR).toFixed(3); }
          if (ad > 12) o.over12++;
        }
      }
      o.sum = Math.round(o.sum);
      return o;
    }
    var DIRS = [[0, -1], [0.707, -0.707], [1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707]];
    for (var q = 0; q < DIRS.length; q++) {
      pe('pointermove', CX, CY); dbg(-1);
      var A = grab();
      pe('pointermove', CX + DIRS[q][0] * RR * 2.4, CY + DIRS[q][1] * RR * 2.4); dbg(-1);
      var B = grab();
      var df = diffBand(A, B);
      df.deg = Math.round(Math.atan2(DIRS[q][1], DIRS[q][0]) * 180 / Math.PI);
      df.hover = dbg(0).hoverLen;
      out.drags.push(df);
    }
    // 对照：指针不动，连抓两帧的噪声
    pe('pointermove', CX, CY); dbg(-1);
    var N1 = grab(); dbg(-1); var N2 = grab();
    out.noise = diffBand(N1, N2);

    // —— ③ 把所有粒子藏掉重画：球壁外环带必须一个像素都不变 ——
    //    （这一条直接证明「粒子 + 光晕外圈」没有任何一笔画到罩子外面）
    //    先连抓两帧算这一段的局部噪声，再和「藏掉粒子」那一帧比。
    pe('pointermove', CX, CY); dbg(-1);
    var P0 = grab(); dbg(-1);
    var P1 = grab();
    window.namestarPartsHide(1); dbg(-1);
    var P2 = grab();
    window.namestarPartsHide(0); dbg(-1);
    var P3 = grab();
    out.hiddenNoise = diffBand(P0, P1);
    out.hidden = diffBand(P1, P2);
    out.hiddenBack = diffBand(P1, P3);
    document.title = JSON.stringify(out) + ' ## ok';
  }, 900);
});
`;

const src = fs.readFileSync(path.join(root, target), 'utf8');
const tmp = path.join(root, `_pig_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');

const rows = [];
try {
  for (const [label, size] of SIZES) {
    let title = '(读取失败)';
    try {
      const dom = execFileSync(chrome, [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
        `--user-data-dir=${path.join(os.tmpdir(), 'pig-' + size.replace(',', 'x'))}`,
        '--virtual-time-budget=20000', `--window-size=${size}`, '--dump-dom',
        'file:///' + tmp.replace(/\\/g, '/'),
      ], { encoding: 'utf8', maxBuffer: 1 << 26 });
      const m = dom.match(/<title>([\s\S]*?)<\/title>/);
      title = m ? m[1] : '(没读到 title)';
    } catch (e) { title = 'ERR ' + e.message.slice(0, 90); }
    let R = null, tag = '';
    try { const i = title.lastIndexOf(' ## '); R = JSON.parse(title.slice(0, i)); tag = title.slice(i + 4); }
    catch (e) { rows.push({ label, size, raw: title }); continue; }
    rows.push({ label, size, R, tag });
  }
} finally { fs.unlinkSync(tmp); }

console.log(`\n=== ${target} 粒子是否留在玻璃球内（headless 真实页面 + 摇球手势 + 球壁外环带逐像素） ===`);
let bad = 0;
function chk(name, ok, detail) { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}  →  ${detail}`); }

for (const row of rows) {
  if (!row.R) { chk(`${row.label} ${row.size} 跑通`, false, row.raw || '解析失败'); continue; }
  const R = row.R;
  if (R.err) console.log(`   页面报错: ${R.err}`);
  const g = R.geo || {};
  console.log(`\n— ${row.label} ${row.size}（视口 ${g.W}×${g.H}，球半径 ${g.R}px，DPR ${g.DPR}）`);

  const maxD = Math.max(...R.shakes.map(s => s.maxd), R.settle.maxd, ...R.shakes.map(s => s.cmaxd));
  const escaped = R.shakes.reduce((a, s) => a + s.out + s.cout, 0) + R.settle.out;
  const below = R.shakes.reduce((a, s) => a + s.below, 0);
  chk('粒子归一化半径始终 ≤ 1（5 次猛摇 + 静置 4 秒）', maxD <= 1.0001,
    `最大 d=${maxD.toFixed(4)}（玻璃壁 wall≈0.988），静置后球内 ${R.settle.n} 颗`);
  chk('没有任何粒子跑到球壁之外（含「雪面以下」那个洞）', escaped === 0 && below === 0,
    `5 次摇动 + 静置共 ${escaped} 颗 d>1，其中落在 v≥${R.geo.floorV} 无约束区的 ${below} 颗`);

  const worst = R.drags.reduce((a, d) => (Math.abs(d.sum) > Math.abs(a.sum) ? d : a), R.drags[0]);
  const worstPx = Math.max(...R.drags.map(d => d.maxAbs));
  const worstN = Math.max(...R.drags.map(d => d.over12));
  const nz = Math.max(R.noise.maxAbs, 1);
  chk('把指针拖到球外 8 个方向：球壁外环带（R+1~R+16px）没有新增光斑',
    worstPx <= Math.max(64, 2.2 * nz) && worstN <= 2 * R.noise.over12 + 6 &&
    Math.abs(worst.sum) <= 2 * Math.abs(R.noise.sum) + 800,
    `单像素最大变化 ${worstPx}（同帧噪声 ${R.noise.maxAbs}）、变化像素 ${worstN} 个（噪声 ${R.noise.over12} 个）、` +
    `环带亮度和变化最大 ${worst.sum}（噪声 ${R.noise.sum}），最亮点 ${worst.worstR}R；hover 拖到 ${Math.max(...R.drags.map(d => d.hover)).toFixed(2)}R`);
  const hz = Math.max(R.hiddenNoise.maxAbs, nz, 1);
  chk('藏掉全部粒子重画：球壁外环带一个像素都不变（光晕也没溢出）',
    R.hidden.maxAbs <= Math.max(24, 2.2 * hz) && Math.abs(R.hidden.sum) <= 2 * Math.abs(R.hiddenNoise.sum) + 900,
    `粒子从画面里移除后，环带单像素最大变化 ${R.hidden.maxAbs}、亮度和变化 ${R.hidden.sum}` +
    `（这一段自己的逐帧噪声 ${R.hiddenNoise.maxAbs}/${R.hiddenNoise.sum}，还原对照 ${R.hiddenBack.maxAbs}/${R.hiddenBack.sum}）`);
}

console.log(bad ? `\n${bad} 项不通过` : '\n粒子全部留在球内：摇球不会把雪粒/亮片甩出玻璃壁，指针拖到球外也不会把高光拖到罩子外面');
process.exit(bad ? 1 : 0);
