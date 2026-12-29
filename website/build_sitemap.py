# -*- coding: utf-8 -*-
"""Generate sitemap.xml for the LWLabel official site.
Run: python build_sitemap.py
"""
import os
from langs_data import ALL_LANGS

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = "https://lwlabel.cn/"
LASTMOD = "2026-12-29"

GUIDES = [
    ("guide-zpl-label-design.html", "ZPL 标签设计入门指南：ZPL II 核心命令与可视化编辑"),
    ("guide-excel-batch-label-print.html", "Excel 批量标签打印教程：可变数据、字段映射与 ZPL/TSPL 直发"),
    ("bartender-alternative.html", "BarTender 免费替代方案：能力对比与迁移指南"),
]

PAGES = [
    ("features.html", "0.9", "weekly", "功能大全：LWLabel 标签设计打印软件能力全景"),
    ("download.html", "0.9", "weekly", "下载 LWLabel v1.0.1（Windows / macOS / Linux / Web）"),
    ("changelog.html", "0.8", "weekly", "更新日志：LWLabel 版本历史与发布说明"),
    ("ai-assistant.html", "0.8", "monthly", "AI 助手：在线模型、本地模型与 MCP"),
    ("printers.html", "0.8", "monthly", "打印机兼容：ZPL / TSPL 直发与 30 款设备档案"),
    ("docs.html", "0.8", "monthly", "使用文档与帮助中心"),
    ("web.html", "0.7", "monthly", "Web 版：浏览器里直接设计和打印标签"),
    ("about.html", "0.5", "monthly", "关于 LWLabel：开源免费的标签设计打印软件"),
    ("contribute.html", "0.4", "monthly", "参与贡献：LWLabel 开源社区、代码、翻译与打印机回报"),
    ("sitemap.html", "0.3", "monthly", "网站地图"),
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
for slug, prio, freq, title in PAGES:
    blocks.append(url_block(SITE + slug, prio, freq, image=SITE + "assets/og-cover.png", title=title))

xml = ('<?xml version="1.0" encoding="UTF-8"?>\n'
       '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
       '        xmlns:xhtml="http://www.w3.org/1999/xhtml"\n'
       '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
       + "\n".join(blocks) + "\n</urlset>\n")
with open(os.path.join(HERE, "sitemap.xml"), "w", encoding="utf-8", newline="\n") as f:
    f.write(xml)
print("wrote sitemap.xml", len(blocks), "urls")