# -*- coding: utf-8 -*-
"""Generate sitemap.xml for the LWLabel official site.
Run: python build_sitemap.py
"""
import os
from langs_data import ALL_LANGS

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = "https://lwlabel.cn/"
LASTMOD = "2026-12-28"

GUIDES = [
    ("guide-zpl-label-design.html", "ZPL 标签设计入门指南：ZPL II 核心命令与可视化编辑"),
    ("guide-excel-batch-label-print.html", "Excel 批量标签打印教程：可变数据、字段映射与 ZPL/TSPL 直发"),
    ("bartender-alternative.html", "BarTender 免费替代方案：能力对比与迁移指南"),
]

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

HREFLANG = []
for code, file_, html_lang, native, _ in ALL_LANGS:
    href = SITE if code == "zh-hans" else SITE + file_
    HREFLANG.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (html_lang, href))
HREFLANG.append('    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % SITE)
HREFLANG_STR = "\n".join(HREFLANG)

def url_block(loc, priority, changefreq, alternates=False, image=None, title=None):
    lines = ["  <url>", "    <loc>%s</loc>" % loc, "    <lastmod>%s</lastmod>" % LASTMOD,
             "    <changefreq>%s</changefreq>" % changefreq, "    <priority>%s</priority>" % priority]
    if image:
        lines.append("    <image:image>")
        lines.append("      <image:loc>%s</image:loc>" % image)
        if title:
            lines.append("      <image:title>%s</image:title>" % esc(title))
        lines.append("    </image:image>")
    if alternates:
        lines.append(HREFLANG_STR)
    lines.append("  </url>")
    return "\n".join(lines)

blocks = []
blocks.append(url_block(SITE, "1.0", "weekly", alternates=True,
                        image=SITE + "assets/og-cover.png",
                        title="LWLabel 开源免费标签设计打印软件"))
for code, file_, html_lang, native, _ in ALL_LANGS:
    if code == "zh-hans":
        continue
    blocks.append(url_block(SITE + file_, "0.6", "monthly", alternates=True))
for slug, title in GUIDES:
    blocks.append(url_block(SITE + slug, "0.7", "monthly", image=SITE + "assets/og-cover.png", title=title))

xml = ('<?xml version="1.0" encoding="UTF-8"?>\n'
       '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
       '        xmlns:xhtml="http://www.w3.org/1999/xhtml"\n'
       '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
       + "\n".join(blocks) + "\n</urlset>\n")
with open(os.path.join(HERE, "sitemap.xml"), "w", encoding="utf-8", newline="\n") as f:
    f.write(xml)
print("wrote sitemap.xml", len(blocks), "urls")