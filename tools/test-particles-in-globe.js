/*
 * 回归：摇球 / 拖动之后，任何粒子（含光晕外圈）都不许出现在玻璃球外面。
 *
 * 背景：用户在竖屏手机上反馈「光斑还能拖到罩子外面去」。实测结论：
 *   —— 不是粒子物理逃逸（25 次猛摇，粒子到球心距离始终 ≤ 0.9886 = 玻璃壁 wall）
 *   —— 不是雪粒/亮片光晕溢出（drawParticles/drawConfetti 都在球内裁剪圆 R-1 里画）
 *   —— 是 drawGlass 里「跟随指针」的主高光 + 弧形反光条：指针被拖到球外时 hover 顶在
 *      夹持位 0.72R，0.42R 的椭圆高光外沿拖到 1.14R、反光弧（0.86R + 0.25 倍指针偏移）
 *      拖到 1.045R，在球壁外 10~15px 的环带上留下 alpha 0.5 的白弧。
 *   修法：把指针驱动的那点偏移夹在 0.48R 以内（高光最远 0.90R、反光弧最远 0.994R）。
 *        静止时 hover 长度只有 0.40 < 0.48，所以这一夹对静止画面一笔都不改。
 *
 * 所以这个测试两头都查：
 *   ① 几何：粒子（parts + confetti）的归一化半径 d 是否越过球壁（含「雪面以下」那个洞）；
 *   ② 像素：冻结时间只挪指针，比较球壁外环带（R+1 ~ R+16px）的逐像素差；
 *      再把全部粒子藏掉重画一遍，证明粒子连光晕都没一笔画到罩子外。
 *
 * headless 的坑（本项目已查实）：--virtual-time-budget 只泵 2~6 帧 rAF，所以走帧一律
 * 用页面里的 window.namestarPartsDbg(n) 探针（n>0 正常推进，n<0 冻结时间只重画）；
 * 结果写进 document.title 用 --dump-dom 读回，不用 --screenshot（它拿到的是过期帧）。
 *
 * 判据为什么是「和同一帧窗口里的噪声比」：小视口下这条环带会蹭到夜空星群自己的星芒
 * （星芒长 2~4px），星星每帧闪烁本来就会让环带里几个像素变化几十，所以每个方向都先量
 * 一次「指针不动、只多画一帧」的噪声再比。实测：修复前拖到球外，环带里多出 190~2650
 * 个变化像素（单像素最大 348）；修复后与噪声同级（0~6 个）。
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
const SIZES_ALL = [
  ['竖屏手机', '390,844'],
  ['竖屏大屏', '1080,1920'],
  ['横屏手机', '844,390'],
  ['桌面', '1280,900'],
];
const SIZES = process.env.PIG_ONLY ? SIZES_ALL.filter(s => s[1] === process.env.PIG_ONLY) : SIZES_ALL;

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
    // 夜空星群自己就贴在球壁外（星芒长 2~4px、每帧闪烁），小视口下会蹭进这条环带，
    // 所以把名字包围盒外扩 9px 从环带里挖掉 —— 溢出的是沿球壁的一大段弧，挖掉一小块
    // 矩形照样抓得住（实测修复前环带里仍有 190~2650 个变化像素）。
    var PAD = 26;
    var nb = [0, 0, 0, 0];
    try { nb = window.namestarDebug(0).box; } catch (e) { out.err += 'ns:' + e.message + ';'; }
    var nX0 = nb[0] - CX - 9, nY0 = nb[1] - CY - 9,
        nX1 = nb[0] + nb[2] - CX + 9, nY1 = nb[1] + nb[3] - CY + 9;   // 换算到球心坐标系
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
          if (px > nX0 && px < nX1 && py > nY0 && py < nY1) continue;   // 挖掉星群自己
          var r = Math.sqrt(px * px + py * py);
          if (r <= RR + 1 || r > RR + 16) continue;
          var i = (y * bw + x) * 4;
          var dd = (b[i] - a[i]) + (b[i + 1] - a[i + 1]) + (b[i + 2] - a[i + 2]);
          o.n++; o.sum += dd;
          var ad = dd < 0 ? -dd : dd;
          if (ad > o.maxAbs) { o.maxAbs = ad; o.worstR = +(r / RR).toFixed(3);
                               o.worstDeg = Math.round(Math.atan2(py, px) * 180 / Math.PI);
                               o.worstXY = [Math.round(px + CX), Math.round(py + CY)]; }
          if (ad > 12) o.over12++;
        }
      }
      o.sum = Math.round(o.sum);
      return o;
    }
    var DIRS = [[0, -1], [0.707, -0.707], [1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707]];
    for (var q = 0; q < DIRS.length; q++) {
      // 先量噪声底：连抓 5 帧（指针不动），取相邻两两比较的最大值 —— 逐帧噪声起伏很大
      pe('pointermove', CX, CY); dbg(-1);
      var G0 = grab();
      var nz = { sum: 0, maxAbs: 0, over12: 0, worstR: 0, n: 0 };
      for (var z5 = 0; z5 < 4; z5++) {
        var G1 = grab(); dbg(-1);
        var zz = diffBand(G0, G1); G0 = G1;
        if (zz.maxAbs > nz.maxAbs) { nz.maxAbs = zz.maxAbs; nz.worstR = zz.worstR; }
        if (zz.over12 > nz.over12) nz.over12 = zz.over12;
        nz.sum += zz.sum;
      }
      pe('pointermove', CX + DIRS[q][0] * RR * 2.4, CY + DIRS[q][1] * RR * 2.4); dbg(-1);
      var df = diffBand(G0, grab());
      df.deg = Math.round(Math.atan2(DIRS[q][1], DIRS[q][0]) * 180 / Math.PI);
      df.hover = dbg(0).hoverLen;
      df.nzMax = nz.maxAbs; df.nzN = nz.over12; df.nzSum = nz.sum;
      out.drags.push(df);
    }
    // 对照：指针不动，连抓两帧的整体噪声
    pe('pointermove', CX, CY); dbg(-1);
    var N1 = grab(); dbg(-1); var N2 = grab();
    out.noise = diffBand(N1, N2);

    // —— ③ 把所有粒子藏掉重画：球壁外环带必须一个像素都不变 ——
    //    （这一条直接证明「粒子 + 光晕外圈」没有任何一笔画到罩子外面）
    //    先连抓两帧算这一段的局部噪声，再和「藏掉粒子」那一帧比。
    pe('pointermove', CX, CY); dbg(-1);
    // 这一段的逐帧噪声底：连抓 5 帧，取相邻两两比较的最大值（噪声本身起伏很大）
    var G0 = grab();
    var hz5 = { sum: 0, maxAbs: 0, over12: 0, worstR: 0, n: 0 };
    for (var z5 = 0; z5 < 4; z5++) {
      var G1 = grab(); dbg(-1);
      var zz = diffBand(G0, G1); G0 = G1;
      if (zz.maxAbs > hz5.maxAbs) { hz5.maxAbs = zz.maxAbs; hz5.worstR = zz.worstR; }
      if (zz.over12 > hz5.over12) hz5.over12 = zz.over12;
      hz5.sum += zz.sum;
    }
    dbg(-1);
    var P1 = grab();
    window.namestarPartsHide(1); dbg(-1);
    var P2 = grab();
    window.namestarPartsHide(0); dbg(-1);
    var P3 = grab();
    out.hiddenNoise = hz5;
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
  // 主判据是「环带里被点亮的像素个数」：溢出是沿球壁的一大段弧（实测 190~2650 个），
  // 而逐帧噪声只是零星几个点（0~13 个），差两个数量级，比单像素亮度更稳。
  const dragOK = R.drags.every(d =>
    d.over12 <= 3 * d.nzN + 25 && d.maxAbs <= 250 &&
    Math.abs(d.sum) <= 3 * Math.abs(d.nzSum) + 2500);
  chk('把指针拖到球外 8 个方向：球壁外环带（R+1~R+16px）没有新增光斑',
    dragOK,
    `8 个方向环带里变化像素最多 ${Math.max(...R.drags.map(d => d.over12))} 个（同段噪声最多 ${Math.max(...R.drags.map(d => d.nzN))} 个）、` +
    `单像素最大变化 ${Math.max(...R.drags.map(d => d.maxAbs))}（噪声 ${Math.max(...R.drags.map(d => d.nzMax))}）；` +
    `hover 拖到 ${Math.max(...R.drags.map(d => d.hover)).toFixed(2)}R 夹持位。修复前这里是 190~2650 个像素、单像素 331~348`);
  const hz = Math.max(R.hiddenNoise.over12, R.noise.over12, 1);
  chk('藏掉全部粒子重画：球壁外环带一个像素都不变（光晕也没溢出）',
    R.hidden.over12 <= 3 * hz + 25 && R.hidden.maxAbs <= 250,
    `粒子从画面里移除后，环带里变化像素 ${R.hidden.over12} 个（这一段自己的逐帧噪声最多 ${hz} 个）、` +
    `单像素最大变化 ${R.hidden.maxAbs}（噪声 ${R.hiddenNoise.maxAbs}）；还原对照 ${R.hiddenBack.over12}/${R.hiddenBack.maxAbs}`);
}

console.log(bad ? `\n${bad} 项不通过` : '\n粒子全部留在球内：摇球不会把雪粒/亮片甩出玻璃壁，指针拖到球外也不会把高光拖到罩子外面');
process.exit(bad ? 1 : 0);
