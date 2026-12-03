/* 把单人模式组件装进 index.html 的 </body> 之前。精确替换，幂等。 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const p = path.join(root, 'index.html');
const snippet = fs.readFileSync(path.join(root, 'tools', 'solo-snippet.js'), 'utf8').replace(/\s+$/, '');
const MARK = '单人模式 —— 从某棵树点「退出」回到这里时';

let src = fs.readFileSync(p, 'utf8');
const before = src.split('\n').length;
if (src.includes(MARK)) { console.log('index.html: 已安装，跳过'); process.exit(0); }

const tag = src.includes('\r\n</body>') ? '\r\n</body>' : '\n</body>';
if (!src.includes(tag)) { console.log('✗ 没找到 </body>'); process.exit(1); }
src = src.replace(tag, '\n\n<script>\n' + snippet + '\n</script>' + tag);

const after = src.split('\n').length;
if (after < before) { console.log('✗ 行数减少，不写入'); process.exit(1); }
fs.writeFileSync(p, src, 'utf8');
console.log(`index.html: 已装单人模式（${before} → ${after} 行）`);
