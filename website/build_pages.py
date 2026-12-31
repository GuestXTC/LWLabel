# -*- coding: utf-8 -*-
"""Build extra LWLabel official site pages (features, download, docs, AI, printers, web, about, sitemap, changelog).
Run: python build_pages.py
"""
import os, json, html
from pages_content import PAGES
from pages_changelog import CHANGELOG

HERE = os.path.dirname(os.path.abspath(__file__))

NAV = [
    ("features.html", "功能"),
    ("index.html#scenarios", "场景"),
    ("template-migration.html", "迁移"),
    ("ai-assistant.html", "AI 助手"),
    ("printers.html", "打印机"),
    ("docs.html", "文档"),
    ("changelog.html", "更新"),
    ("download.html", "下载"),
]

FOOTER = '''<footer>
  <div class="wrap">
    <div class="ft-grid">
      <div>
        <div class="ft-brand"><img src="assets/logo.png" alt="LWLabel Logo" width="30" height="30" loading="lazy">LWLabel</div>
        <p class="ft-desc">开源免费的标签设计打印软件。拖拽排版、条码二维码、批量数据与打印机直发，一条流水线完成。</p>
        <p class="ft-seo">标签设计打印软件 · 标签设计软件 · 标签打印软件 · 条码标签打印软件 · 免费标签设计打印软件 · 开源标签打印软件 · ZPL 标签设计 · TSPL 标签打印 · 批量打印标签 · Excel 批量标签打印 · 二维码标签制作 · GS1-128 标签 · 仓储库位标签 · 标签模板迁移</p>
      </div>
      <div>
        <h5>产品</h5>
        <ul>
          <li><a href="features.html">功能大全</a></li>
          <li><a href="index.html#scenarios">应用场景</a></li>
          <li><a href="template-migration.html">模板迁移指南</a></li>
          <li><a href="ai-assistant.html">AI 助手</a></li>
          <li><a href="printers.html">打印机兼容</a></li>
          <li><a href="web.html">Web 版</a></li>
          <li><a href="changelog.html">更新日志</a></li>
          <li><a href="download.html">下载中心</a></li>
        </ul>
      </div>
      <div>
        <h5>资源</h5>
        <ul>
          <li><a href="docs.html">使用文档</a></li>
          <li><a href="guide-zpl-label-design.html">ZPL 标签设计指南</a></li>
          <li><a href="guide-excel-batch-label-print.html">Excel 批量打印教程</a></li>
          <li><a href="template-migration.html">模板迁移指南</a></li>
          <li><a href="sitemap.html">网站地图</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">GitHub 仓库</a></li>
          <li><a href="https://gitee.com/GuestXTC/LWLabel" target="_blank" rel="noopener">Gitee 镜像</a></li>
          <li><a href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">国内直下镜像</a></li>
          <li><a href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">Gitee 发行版</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel/releases/latest" target="_blank" rel="noopener">GitHub Releases</a></li>
        </ul>
      </div>
      <div>
        <h5>更多</h5>
        <ul>
          <li><a href="about.html">关于 LWLabel</a></li>
          <li><a href="contribute.html">参与贡献</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel/discussions" target="_blank" rel="noopener">GitHub Discussions</a></li>
          <li><a href="index.html#faq">常见问题</a></li>
          <li><a href="index.html#langs">支持的语言</a></li>
          <li><a href="https://demo.lwlabel.cn" target="_blank" rel="noopener">在线 Web 演示</a></li>
          <li><a href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">Windows 安装包 v1.1.8</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel/blob/main/LICENSE" target="_blank" rel="noopener">MIT 许可证</a></li>
        </ul>
      </div>
    </div>
    <div class="ft-bottom">
      <span>© 2026 LWLabel · MIT License · Tauri 2 / React / Rust</span>
      <span>标签设计打印软件 · 开源免费 · 支持 36 种语言</span>
    </div>
    <div class="ft-bottom" style="margin-top:6px;opacity:.75">
      <span style="font-size:12px">商标与兼容性声明：LWLabel 为独立开源项目，未获任何第三方打印机品牌赞助或背书；文中提及的第三方品牌与产品名称仅用于说明硬件兼容性，其商标归各自所有者所有。</span>
    </div>
  </div>
</footer>'''


def esc(s):
    return html.escape(s, quote=True)


def render(p):
    slug = p["slug"]
    url = "https://lwlabel.cn/" + slug
    title = p["title"]
    desc = p["desc"]
    ogtype = p.get("ogtype", "article")

    inter = [(n, h) for n, h in p["crumbs"] if h != slug]
    crumbs = [("首页", "index.html")] + inter + [(p.get("crumb", p["h1_short"]), url)]
    crumb_items = [{"@type": "ListItem", "position": 1, "name": "首页", "item": "https://lwlabel.cn/"}]
    for i, (name, href) in enumerate(inter, start=2):
        full = href if href.startswith("http") else "https://lwlabel.cn/" + href
        crumb_items.append({"@type": "ListItem", "position": i, "name": name, "item": full})
    crumb_items.append({"@type": "ListItem", "position": len(crumb_items) + 1, "name": p.get("crumb", p["h1_short"]), "item": url})

    page_type = p.get("schema_type", "Article")
    graph = []
    if page_type == "Article":
        graph.append({
            "@type": "Article",
            "@id": url + "#article",
            "headline": p.get("headline", p["h1"]),
            "description": desc,
            "inLanguage": "zh-CN",
            "datePublished": p.get("published", "2026-12-29"),
            "dateModified": p.get("modified", "2026-12-29"),
            "mainEntityOfPage": {"@type": "WebPage", "@id": url},
            "image": ["https://lwlabel.cn/assets/og-cover.png", "https://lwlabel.cn/assets/screenshot-light.png"],
            "author": {"@type": "Organization", "name": "LWLabel", "url": "https://lwlabel.cn/"},
            "publisher": {"@type": "Organization", "name": "LWLabel", "logo": {"@type": "ImageObject", "url": "https://lwlabel.cn/assets/logo.png"}},
        })
    else:
        graph.append({
            "@type": page_type,
            "@id": url + "#webpage",
            "url": url,
            "name": title,
            "description": desc,
            "inLanguage": "zh-CN",
            "isPartOf": {"@type": "WebSite", "@id": "https://lwlabel.cn/#website", "url": "https://lwlabel.cn/", "name": "LWLabel"},
            "primaryImageOfPage": "https://lwlabel.cn/assets/og-cover.png",
            "datePublished": p.get("published", "2026-12-29"),
            "dateModified": p.get("modified", "2026-12-29"),
        })
    graph.append({"@type": "BreadcrumbList", "@id": url + "#breadcrumb", "itemListElement": crumb_items})
    for extra in p.get("extra_ld", []):
        graph.append(extra)
    ld = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1)

    nav_links = []
    for href, label in NAV:
        cur = ' aria-current="page"' if href == slug else ""
        nav_links.append('      <a href="%s"%s>%s</a>' % (href, cur, label))
    crumb_html = '<a href="index.html">首页</a>' + ''.join(
        '<span>/</span><a href="%s">%s</a>' % (href, esc(name)) for name, href in inter
    ) + '<span>/</span><span>%s</span>' % esc(p.get("crumb", p["h1_short"]))

    toc_html = ""
    toc_side = ""
    if p.get("toc"):
        toc_html = "\n".join('        <a href="#%s">%s</a>' % (tid, esc(label)) for tid, label in p["toc"])
        toc_side = '''  <aside class="toc-side" aria-label="本文目录">
    <h4>本文目录</h4>
%s
  </aside>''' % toc_html
        wrap_cls = "wrap article-wrap"
    else:
        wrap_cls = "wrap article-wrap single"

    html_out = '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%(title)s</title>
<meta name="description" content="%(desc)s">
<meta name="keywords" content="%(keywords)s">
<meta name="author" content="LWLabel">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="canonical" href="%(url)s">
<link rel="preload" as="image" href="assets/og-cover.png">
<meta property="og:type" content="%(ogtype)s">
<meta property="og:site_name" content="LWLabel">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="%(title)s">
<meta property="og:description" content="%(desc)s">
<meta property="og:url" content="%(url)s">
<meta property="og:image" content="https://lwlabel.cn/assets/og-cover.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="LWLabel 开源免费标签设计打印软件">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="%(title)s">
<meta name="twitter:description" content="%(desc)s">
<meta name="twitter:image" content="https://lwlabel.cn/assets/og-cover.png">
<meta name="application-name" content="LWLabel">
<meta name="theme-color" content="#07070f">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="assets/favicon.png">
<link rel="apple-touch-icon" href="assets/logo.png">
<link rel="stylesheet" href="assets/style.css">
<link rel="alternate" hreflang="zh-Hans" href="%(url)s">
<link rel="alternate" hreflang="x-default" href="https://lwlabel.cn/">
<script type="application/ld+json">
%(ld)s
</script>
</head>
<body>
<a class="skip" href="#article">跳到主要内容</a>

<header class="hd" id="hd">
  <div class="wrap nav">
    <a class="logo" href="index.html" aria-label="LWLabel 首页"><img src="assets/logo.png" alt="LWLabel Logo" width="32" height="32"><span>LWLabel</span></a>
    <nav class="nav-links" id="navLinks" aria-label="主导航">
%(nav)s
    </nav>
    <div class="nav-cta">
      <a class="nav-gh" href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">GitHub</a>
      <a class="btn btn-primary btn-sm" href="download.html">免费下载</a>
      <button class="nav-burger" id="navBurger" type="button" aria-label="打开导航菜单" aria-expanded="false" aria-controls="navLinks"><span></span></button>
    </div>
  </div>
</header>

<main id="top">
<section class="article-hero">
  <div class="wrap">
    <nav class="breadcrumb" aria-label="面包屑">
      %(crumbs)s
    </nav>
    <h1>%(h1)s</h1>
    <p class="article-lead">%(lead)s</p>
    <div class="article-meta">
%(meta)s
    </div>
  </div>
</section>

<div class="%(wrap_cls)s">
  <article class="article" id="article">
%(body)s
  </article>
%(toc_side)s
</div>
</main>

%(footer)s

<script src="assets/app.js" defer></script>
</body>
</html>
''' % {
        "title": esc(title), "desc": esc(desc), "keywords": esc(p["keywords"]), "url": url, "ogtype": ogtype,
        "ld": ld.replace("</", "<\\/"), "nav": "\n".join(nav_links), "crumbs": crumb_html,
        "h1": p["h1"], "lead": p["lead"],
        "meta": "\n".join("      <span>%s</span>" % esc(m) for m in p.get("meta", ["更新于 2026-12-31"])),
        "wrap_cls": wrap_cls, "body": p["body"], "toc_side": toc_side, "footer": FOOTER,
    }
    with open(os.path.join(HERE, slug), "w", encoding="utf-8", newline="\n") as f:
        f.write(html_out)
    print("wrote", slug, len(html_out))


def main():
    all_pages = list(PAGES)
    cl = dict(CHANGELOG)
    all_pages.append(cl)
    for p in all_pages:
        render(p)


if __name__ == "__main__":
    main()