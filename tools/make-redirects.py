"""为改名前的旧链接生成跳转占位页，避免之前复制过旧地址的朋友点开是 404。"""
import pathlib

root = pathlib.Path(r"C:\Users\zhengkaiyu01\Downloads\christmas-trees")
MAP = {
    "01-ornament-tree.html": ("gyff.html", "给 gyff 的装饰圣诞树"),
    "02-snow-globe.html":    ("ycx.html",  "给 ycx 的雪花玻璃球"),
    "03-gift-catcher.html":  ("hjy.html",  "给 hjy 的接礼物大作战"),
    "04-aurora-3d-tree.html":("djl.html",  "给 djl 的 3D 灯光树"),
}

TPL = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0; url={to}">
<title>{label}</title>
<style>
  html,body{{margin:0;height:100%}}
  body{{display:grid;place-items:center;background:#04101c;color:#eaf2ff;text-align:center;
        font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;padding:24px}}
  a{{color:#ffd970;font-size:17px;font-weight:700;text-decoration:none;
     border:1px solid rgba(245,196,86,.5);border-radius:999px;padding:9px 20px;display:inline-block;margin-top:16px}}
  a:hover{{background:rgba(245,196,86,.14)}}
  p{{color:#8ba6c6;font-size:14px;line-height:1.9;margin:0}}
</style>
</head>
<body>
<div>
  <p>这棵树搬家啦，链接现在直接用名字命名 🎁</p>
  <a href="{to}">前往 {label} →</a>
</div>
</body>
</html>
"""

for old, (to, label) in MAP.items():
    (root / old).write_text(TPL.format(to=to, label=label), encoding="utf-8")
    print("[ok] %s -> %s" % (old, to))
