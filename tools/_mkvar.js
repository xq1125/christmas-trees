/* 临时：造一个「只回退了 drawGlass 那处改动」的副本，用来证明 namestar 改动本身逐像素同构 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const w = fs.readFileSync(path.join(root, 'ycx.html'), 'utf8');

const A = [
  '  // 主高光 + 弧形反光条：跟随指针，所以必须裁在球壁之内 ——',
  '  // 否则手指拖到球外时（hover 被夹在 0.72R），这两道白光会越过玻璃边缘',
  '  // 拖到罩子外面的夜空里（实测最亮点在 1.045R、角度 −142°）。',
  '  // lineCap 原本是下面反光条设成 round 后一路留到「内壁冷反光」的，',
  '  // 加了 save/restore 就会把它关在里面，所以这里提前设一次，后面几笔一笔不差。',
  "  ctx.lineCap = 'round';",
  '  ctx.save();',
  '  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();',
  '  var hx = hover.u * R, hy = hover.v * R;'
].join('\n');
const B = [
  '  // 主高光：跟随指针位置',
  '  var hx = hover.u * R, hy = hover.v * R;'
].join('\n');
const C = [
  '  ctx.arc(hx * 0.25, hy * 0.25, R * 0.86, Math.PI * 1.44, Math.PI * 1.55);',
  '  ctx.stroke();',
  '  ctx.restore();'
].join('\n');
const D = [
  '  ctx.arc(hx * 0.25, hy * 0.25, R * 0.86, Math.PI * 1.44, Math.PI * 1.55);',
  '  ctx.stroke();'
].join('\n');

let v = w; const cnt = [];
for (const [f, t] of [[A, B], [C, D]]) {
  const k = v.split(f).length - 1;
  cnt.push(k);
  v = v.replace(f, t);
}
fs.writeFileSync(path.join(root, '_v_noglass.html'), v, 'utf8');
console.log('替换命中次数（必须是 1,1）:', cnt.join(','), ' 字节', w.length, '->', v.length);
