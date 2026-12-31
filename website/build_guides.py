# -*- coding: utf-8 -*-
"""Build LWLabel SEO guide pages (static HTML, shared style/header/footer).
Run: python build_guides.py
"""
import os, json, html
from string import Template

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = "https://lwlabel.cn/"

TPL = Template('''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>$title</title>
<meta name="description" content="$desc">
<meta name="keywords" content="$keywords">
<meta name="author" content="LWLabel">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="canonical" href="$url">
<link rel="preload" as="image" href="assets/og-cover.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="LWLabel">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="$title">
<meta property="og:description" content="$desc">
<meta property="og:url" content="$url">
<meta property="og:image" content="https://lwlabel.cn/assets/og-cover.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="$title">
<meta name="twitter:description" content="$desc">
<meta name="twitter:image" content="https://lwlabel.cn/assets/og-cover.png">
<meta name="application-name" content="LWLabel">
<meta name="theme-color" content="#07070f">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="assets/favicon.png">
<link rel="apple-touch-icon" href="assets/logo.png">
<link rel="stylesheet" href="assets/style.css">
<link rel="alternate" hreflang="zh-Hans" href="$url">
<link rel="alternate" hreflang="x-default" href="https://lwlabel.cn/">
<script type="application/ld+json">
$ld
</script>
</head>
<body>
<a class="skip" href="#article">跳到主要内容</a>

<header class="hd" id="hd">
  <div class="wrap nav">
    <a class="logo" href="index.html" aria-label="LWLabel 首页"><img src="assets/logo.png" alt="LWLabel Logo" width="32" height="32"><span>LWLabel</span></a>
    <nav class="nav-links" id="navLinks" aria-label="主导航">
      <a href="index.html#features">功能</a>
      <a href="index.html#scenarios">场景</a>
      <a href="template-migration.html">迁移</a>
      <a href="index.html#guides" aria-current="page">指南</a>
      <a href="changelog.html">更新</a>
      <a href="download.html">下载</a>
      <a href="index.html#faq">常见问题</a>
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
      <a href="index.html">首页</a><span>/</span><a href="index.html#guides">标签知识库</a><span>/</span><span>$crumb</span>
    </nav>
    <h1>$h1</h1>
    <p class="article-lead">$lead</p>
    <div class="article-meta">
      <span>更新于 2026-12-31</span>
      <span>阅读约 $minutes 分钟</span>
      <span>LWLabel 标签知识库</span>
    </div>
  </div>
</section>

<div class="wrap article-wrap">
  <article class="article" id="article">
$body
  </article>
  <aside class="toc-side" aria-label="本文目录">
    <h4>本文目录</h4>
$toc
  </aside>
</div>
</main>

<footer>
  <div class="wrap">
    <div class="ft-grid" style="grid-template-columns:1.6fr 1fr 1fr">
      <div>
        <div class="ft-brand"><img src="assets/logo.png" alt="LWLabel Logo" width="30" height="30" loading="lazy">LWLabel</div>
        <p class="ft-desc">开源免费的标签设计打印软件。拖拽排版、条码二维码、批量数据与打印机直发，一条流水线完成。</p>
        <p class="ft-seo">标签设计打印软件 · 标签设计软件 · 标签打印软件 · 条码标签打印软件 · 免费标签设计打印软件 · ZPL 标签设计 · TSPL 标签打印 · 批量打印标签 · 二维码标签制作</p>
      </div>
      <div>
        <h5>导航</h5>
        <ul>
          <li><a href="index.html#features">功能特性</a></li>
          <li><a href="features.html">功能大全</a></li>
          <li><a href="index.html#scenarios">应用场景</a></li>
          <li><a href="template-migration.html">模板迁移指南</a></li>
          <li><a href="changelog.html">更新日志</a></li>
          <li><a href="download.html">下载中心</a></li>
          <li><a href="docs.html">使用文档</a></li>
          <li><a href="index.html#guides">标签知识库</a></li>
        </ul>
      </div>
      <div>
        <h5>链接</h5>
        <ul>
          <li><a href="about.html">关于 LWLabel</a></li>
          <li><a href="contribute.html">参与贡献</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel/discussions" target="_blank" rel="noopener">GitHub Discussions</a></li>
          <li><a href="sitemap.html">网站地图</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">GitHub 仓库</a></li>
          <li><a href="https://gitee.com/GuestXTC/LWLabel" target="_blank" rel="noopener">Gitee 镜像</a></li>
          <li><a href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">国内直下镜像</a></li>
          <li><a href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">Gitee 发行版</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel/releases/latest" target="_blank" rel="noopener">GitHub Releases</a></li>
          <li><a href="https://demo.lwlabel.cn" target="_blank" rel="noopener">在线 Web 演示</a></li>
          <li><a href="index.html#langs">支持的语言</a></li>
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
</footer>

<script src="assets/app.js" defer></script>
</body>
</html>
''')

CTA = '''
    <div class="article-cta">
      <h3>现在就用 LWLabel 做一张标签</h3>
      <p>MIT 开源免费，Windows 安装包直链下载；也可以先在浏览器里体验 Web 版。</p>
      <a class="btn btn-white" href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">下载 Windows 安装包 v1.1.8</a>
      <a class="btn btn-line" href="https://demo.lwlabel.cn" target="_blank" rel="noopener">在线体验 Web 版</a>
      <a class="btn btn-line" href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">GitHub 仓库</a>
    </div>
'''

GUIDES = [
    {
        "file": "guide-zpl-label-design.html",
        "crumb": "ZPL 标签设计入门",
        "h1": "ZPL 标签设计入门：从 ^XA 到可编辑的 ZPL 源码",
        "title": "ZPL 标签设计入门指南：ZPL II 核心命令与可视化编辑 - LWLabel",
        "desc": "详解 ZPL II 标签的基本结构、核心命令、坐标与分辨率换算、中文与字体处理，并演示如何在 LWLabel 中导入、预览与可视化编辑 ZPL 源码。",
        "keywords": "ZPL 标签设计,ZPL 标签设计软件,ZPL II 教程,ZPL 标签打印,ZPL 编辑器,ZPL 可视化编辑,ZPL 坐标,203 dpi 300 dpi,标签设计打印软件,LWLabel",
        "lead": "ZPL 是热敏标签打印机最常见的指令语言。本文用一个真实尺寸的发件标签，讲清 ZPL II 的结构、常用命令与中文处理，并演示如何在 LWLabel 里把 ZPL 变成可编辑、可预览的标签模板。",
        "minutes": "8",
        "toc": [
            ("what", "一、什么时候需要 ZPL"),
            ("structure", "二、一张 ZPL 标签的基本结构"),
            ("commands", "三、ZPL II 核心命令速查"),
            ("chinese", "四、中文、字体与编码"),
            ("lwlabel", "五、在 LWLabel 中导入与可视化编辑"),
            ("pitfalls", "六、常见坑"),
        ],
        "body": '''
    <p><strong>ZPL（Zebra Programming Language）</strong>是 Zebra 及大量兼容热敏标签打印机使用的指令语言。它用纯文本描述一张标签：画布尺寸、每个对象的坐标、字体、条码类型与内容，最后以 <code>^XA</code> 开始、<code>^XZ</code> 结束。对使用标签设计打印软件的工程师来说，ZPL 既是打印机真正执行的“最终产物”，也是排查尺寸、偏移与条码问题的底层依据。</p>

    <h2 id="what">一、什么时候需要 ZPL</h2>
    <ul>
      <li><strong>直接驱动热敏打印机</strong>：通过 ZPL 原生直发，绕开系统驱动的字体替换与缩放，203 dpi 与 300 dpi 机型结果一致。</li>
      <li><strong>迁移旧标签</strong>：已有系统或旧模板导出的 ZPL，希望在可视化界面里继续修改，而不是重新画一遍。</li>
      <li><strong>对接 ERP / MES / WMS</strong>：业务系统只保存变量与模板编号，由打印服务实时拼出 ZPL 并发送到打印机。</li>
      <li><strong>排查打印问题</strong>：通过逐条命令与实时预览，定位是坐标越界、分辨率不符还是编码问题。</li>
    </ul>

    <h2 id="structure">二、一张 ZPL 标签的基本结构</h2>
    <p>以 <strong>100 × 60 mm、203 dpi（8 点/毫米）</strong>的标签为例，画布像素为 800 × 480。下面是一张“收件信息”标签的完整 ZPL：</p>
    <pre><code>^XA
^PW800
^LL480
^CI28
^FO40,40^A0N,44,44^FD收件信息^FS
^FO40,104^GB720,3,3^FS
^FO40,130^A0N,32,32^FD收件人：王五 138****0000^FS
^FO40,176^A0N,32,32^FD地址：苏州市工业园区星湖街 88 号^FS
^FO40,250^BY2^BCN,90,Y,N,N^FDSF1234567890^FS
^FO40,380^A0N,30,30^FD订单：SO-20261218^FS
^XZ</code></pre>
    <p>逐行看：<code>^XA</code> 与 <code>^XZ</code> 包住整张标签；<code>^PW800</code> / <code>^LL480</code> 设定打印宽度与标签长度（单位是点）；<code>^CI28</code> 切换为 UTF-8 编码；每个字段以 <code>^FO</code> 定位、以字体或条码命令绘制、以 <code>^FS</code> 结束。</p>

    <h2 id="commands">三、ZPL II 核心命令速查</h2>
    <table>
      <thead><tr><th>命令</th><th>作用</th><th>常用写法</th></tr></thead>
      <tbody>
        <tr><td>^XA / ^XZ</td><td>标签格式开始 / 结束</td><td>成对出现</td></tr>
        <tr><td>^PW / ^LL</td><td>打印宽度 / 标签长度（点）</td><td>^PW800 ^LL480</td></tr>
        <tr><td>^FO</td><td>字段原点（x, y 相对标签左上角）</td><td>^FO40,130</td></tr>
        <tr><td>^A0N</td><td>字体 0，正常方向，字宽与字高</td><td>^A0N,32,32</td></tr>
        <tr><td>^FD / ^FS</td><td>字段数据 / 字段分隔</td><td>^FDSF1234567890^FS</td></tr>
        <tr><td>^BC</td><td>Code 128 一维条码</td><td>^BY2^BCN,90,Y,N,N</td></tr>
        <tr><td>^BQ</td><td>QR Code 二维码</td><td>^BQN,2,8</td></tr>
        <tr><td>^GB</td><td>线条 / 方框 / 圆角框</td><td>^GB720,3,3</td></tr>
        <tr><td>^CI</td><td>字符编码，28 表示 UTF-8</td><td>^CI28</td></tr>
        <tr><td>^FX</td><td>注释，不发送到打印机</td><td>^FX 备注</td></tr>
      </tbody>
    </table>
    <p>LWLabel 对 ZPL II 的 225 条命令中的 132 条做了可视化建模，桌面端与服务端再补 15 条；对尚未建模的命令，保留可编辑源码与原始指令，不会被“拍平”成图片。</p>

    <h2 id="chinese">四、中文、字体与编码</h2>
    <p>ZPL 打印中文有两个前提：编码与字体。编码通常使用 <code>^CI28</code>（UTF-8）；字体则要求打印机内置中文字库，或由软件把文字转为曲线/图形再发送。不同打印机内置字体名不同（如 <code>SIMSUN.FNT</code>），直接写中文容易遇到缺字、乱码或方块。</p>
    <p>LWLabel 的文字转曲线支持中文，内置 Noto Sans SC 回退字体，缺字时会明确列出而不会静默丢字；画布所见即打印所得，避免“预览正常、打印变字体”的问题。</p>

    <h2 id="lwlabel">五、在 LWLabel 中导入与可视化编辑 ZPL</h2>
    <ol>
      <li><strong>粘贴或导入 ZPL</strong>：新建标签后打开 ZPL 面板，粘贴上面的示例，或直接打开 .zpl / .prn 文件。</li>
      <li><strong>实时预览</strong>：预览按当前标签尺寸与打印分辨率渲染，修改任一命令即时更新画布。</li>
      <li><strong>可视化编辑</strong>：已建模的命令可直接在画布上拖动、改字号、改条码内容和颜色；未建模的命令保留在源码里。</li>
      <li><strong>预检并打印</strong>：运行打印预检，检查越界、裁切、空内容与条码校验，再选择 ZPL 原生直发或导出 PRN / PDF / PNG。</li>
    </ol>
    <blockquote>建议：先用与打印机一致的分辨率建立文档（203 dpi = 8 dpmm，300 dpi = 12 dpmm），再粘贴 ZPL，避免坐标看起来“整体偏移”。</blockquote>

    <h2 id="pitfalls">六、常见坑</h2>
    <ul>
      <li><strong>分辨率换算</strong>：100 mm 在 203 dpi 下是 800 点，在 300 dpi 下是 1200 点；换机型后需要同步调整 <code>^PW</code>、<code>^LL</code> 与坐标。</li>
      <li><strong>条码模块宽度</strong>：<code>^BY</code> 的第二个参数决定窄条宽度，过小会导致扫码失败，过大可能超出标签宽度。</li>
      <li><strong>字段未闭合</strong>：每个 <code>^FO</code> 后的字段必须以 <code>^FS</code> 结束，否则后续内容会拼接错位。</li>
      <li><strong>中文字体</strong>：优先使用文字转曲线或确认打印机字库，不要依赖系统字体自动替换。</li>
    </ul>
    <p>延伸阅读：<a href="guide-excel-batch-label-print.html">Excel 批量标签打印教程</a>、<a href="index.html#features">LWLabel 功能特性</a>。</p>
''' + CTA,
        "related": [
            ("guide-excel-batch-label-print.html", "Excel 批量标签打印教程：从字段映射到打印机直发"),
            ("template-migration.html", "标签模板迁移指南：导入格式、步骤与检查清单"),
        ],
    },
    {
        "file": "guide-excel-batch-label-print.html",
        "crumb": "Excel 批量标签打印教程",
        "h1": "Excel 批量标签打印教程：从字段映射到打印机直发",
        "title": "Excel 批量标签打印教程：可变数据、字段映射与 ZPL/TSPL 直发 - LWLabel",
        "desc": "手把手用 Excel 或 CSV 批量打印标签：准备数据表、设计模板、绑定变量、设置序列号与日期、打印预检，最后直发 ZPL/TSPL 或导出 PDF。",
        "keywords": "Excel 批量标签打印,Excel 批量打印标签,CSV 批量打印,可变数据打印,批量标签打印教程,标签打印软件,条码标签批量打印,ZPL 批量打印,TSPL 批量打印,LWLabel",
        "lead": "手里有一张 Excel 出货表或资产清单，怎样一次打印几百上千张标签？本文以出货标签为例，完整走一遍数据准备、模板设计、变量绑定、预检与批量打印。",
        "minutes": "9",
        "toc": [
            ("data", "一、准备 Excel / CSV 数据表"),
            ("template", "二、设计标签模板并绑定变量"),
            ("serial", "三、序列号、日期与条件打印"),
            ("preflight", "四、打印预检与批量预览"),
            ("print", "五、选择打印通道并批量出纸"),
            ("forms", "六、运行时表单与打印站"),
            ("pitfalls", "七、常见坑"),
        ],
        "body": '''
    <p>批量标签打印的核心不是“画一张漂亮的标签”，而是把<strong>表格里的每一行数据</strong>正确映射到<strong>模板里的每一个变量</strong>，再稳定地发送给打印机。LWLabel 内置数据源与运行时表单，下面以最常见的出货标签为例。</p>

    <h2 id="data">一、准备 Excel / CSV 数据表</h2>
    <p>数据表的第一行必须是字段名，每一行代表一张标签。一个可用的示例：</p>
    <table>
      <thead><tr><th>订单号</th><th>收件人</th><th>电话</th><th>地址</th><th>箱号</th><th>数量</th><th>发货日期</th></tr></thead>
      <tbody>
        <tr><td>SO-20261218</td><td>王五</td><td>138****0000</td><td>苏州市工业园区星湖街 88 号</td><td>1/3</td><td>24</td><td>2026-12-18</td></tr>
        <tr><td>SO-20261219</td><td>李四</td><td>139****1111</td><td>上海市浦东新区张江路 66 号</td><td>1/2</td><td>12</td><td>2026-12-18</td></tr>
      </tbody>
    </table>
    <ul>
      <li>避免合并单元格与多行表头，否则字段识别会错位。</li>
      <li>条码内容不要包含换行与不可见字符；数字型单号避免被 Excel 转成科学计数法。</li>
      <li>日期建议使用标准日期格式（如 2026-12-18），必要时在模板中再做格式化。</li>
    </ul>

    <h2 id="template">二、设计标签模板并绑定变量</h2>
    <ol>
      <li><strong>设置标签</strong>：在属性面板输入标签宽高与打印分辨率（6 / 8 / 12 / 24 dpmm），或选择内置预设。</li>
      <li><strong>拖拽排版</strong>：从左侧拖入文本、一维条码、二维码、表格与图片；双击对象可居中放置并编辑属性。</li>
      <li><strong>接入数据</strong>：打开数据源面板，选择 Excel / CSV / SQLite / PostgreSQL / MySQL，导入文件或填写连接信息；先用“预览”确认行列解析正确。</li>
      <li><strong>映射字段</strong>：把模板中的文本、条码、二维码内容替换为变量字段，例如收件人 → <code>{收件人}</code>、订单号 → <code>{订单号}</code>。数据导入向导可预览、诊断并逐步完成映射。</li>
      <li><strong>检查长文本</strong>：为地址等长字段开启缩字适配或自动换行，避免越界裁切。</li>
    </ol>

    <h2 id="serial">三、序列号、日期与条件打印</h2>
    <ul>
      <li><strong>序列号</strong>：设置起始值、步长与位数，按行递增或按份递增，适合箱号、流水号与资产编号。</li>
      <li><strong>日期 / 有效期</strong>：支持打印当天日期、偏移天数后的有效期，以及自定义格式（如 <code>YYYY-MM-DD</code>）。</li>
      <li><strong>条件打印与对象可见性</strong>：按字段值显示或隐藏对象，例如数量为 0 时隐藏价格、特定客户增加“易碎”标识。</li>
      <li><strong>打印份数</strong>：打印份数统一作用于所有打印机与输出通道，不会因机型不同而隐藏或重置。</li>
    </ul>

    <h2 id="preflight">四、打印预检与批量预览</h2>
    <p>在批量打印前运行<strong>打印预检</strong>，LWLabel 会检查：</p>
    <ul>
      <li>对象越界、被裁切或超出可打印区域；</li>
      <li>文本为空、变量未绑定、数据源行数不匹配；</li>
      <li>条码内容非法、校验位错误、模块宽度过小；</li>
      <li>字体缺失与中文字形回退情况。</li>
    </ul>
    <p>预检结果可以一键修复并回跳到对应对象；也可以逐条或按行预览，确认第一条和最后一条无误后再批量出纸。</p>

    <h2 id="print">五、选择打印通道并批量出纸</h2>
    <p>LWLabel 提供三条打印通道，会按机型能力自动判定：</p>
    <ul>
      <li><strong>原生指令直发</strong>：Zebra（ZPL）、TSC / 启锐 QR-588（TSPL）等直接发送指令，支持网络 9100、USB 直连与蓝牙 SPP。</li>
      <li><strong>RAW 字节透传</strong>：将生成好的 ZPL / TSPL 原始字节送入系统打印队列。</li>
      <li><strong>GDI 位图</strong>：通过系统驱动打印，适合只提供 Windows 驱动的机型。</li>
    </ul>
    <p>批量作业会进入作业队列，失败可诊断并重打；也可不经过打印机，直接导出 ZPL / PRN / PDF / PNG 交给同事或归档。</p>

    <h2 id="forms">六、运行时表单与打印站</h2>
    <p>如果不想每次改 Excel，可以使用<strong>运行时表单</strong>：设计时定义好模板结构与变量，打印时只填值注入。它适合仓库收货、产线换线、门店补打价签等场景——操作员扫码或输入几个字段，即可打印一张标签，无需打开设计器。</p>

    <h2 id="pitfalls">七、常见坑</h2>
    <ul>
      <li><strong>数据表有空行</strong>：会多打印空白标签，导入后在预览中确认有效行数。</li>
      <li><strong>Excel 数字格式</strong>：长单号被科学计数法截断，导入前设为文本格式。</li>
      <li><strong>打印机分辨率不匹配</strong>：203 dpi 与 300 dpi 混用会导致条码密度与字号变化，模板建立时就要选对。</li>
      <li><strong>中文缺字</strong>：使用文字转曲线或确认打印机中文字库，避免打印时字体被替换。</li>
    </ul>
    <p>延伸阅读：<a href="guide-zpl-label-design.html">ZPL 标签设计入门</a>、<a href="index.html#faq">LWLabel 常见问题</a>。</p>
''' + CTA,
        "related": [
            ("guide-zpl-label-design.html", "ZPL 标签设计入门：从 ^XA 到可编辑的 ZPL 源码"),
            ("template-migration.html", "标签模板迁移指南：导入格式、步骤与检查清单"),
        ],
    },
    {
        "file": "template-migration.html",
        "crumb": "标签模板迁移指南",
        "h1": "标签模板迁移指南：从旧模板到 LWLabel 的完整路径",
        "title": "标签模板迁移指南：ZPL、DDL/XTC 与通用 XML 导入 - LWLabel",
        "desc": "介绍 LWLabel 的模板导入方式（ZPL、TSPL、DDL/XTC、通用 XML 与 Excel/CSV 数据），给出迁移步骤、检查清单与选型建议。",
        "keywords": "标签模板迁移,标签设计打印软件,开源标签打印软件,ZPL 标签软件,标签软件迁移,LWLabel,DDL 标签导入,XTC 标签导入",
        "lead": "从旧标签软件或旧项目迁移到 LWLabel，不需要一次性推翻现有流程。本文按可导入格式、迁移步骤、检查清单与适用范围，说明如何平滑完成模板迁移。",
        "minutes": "9",
        "toc": [
            ("fit", "一、先判断你的核心需求"),
            ("compare", "二、LWLabel 能力概览"),
            ("who", "三、哪些团队适合 LWLabel"),
            ("migrate", "四、模板迁移路径"),
            ("checklist", "五、迁移检查清单"),
            ("when", "六、什么时候仍应选择商业软件"),
        ],
        "body": '''
    <p>选标签设计打印软件时，真正影响成本的不只是“能不能画标签”，还包括<strong>授权方式、打印机协议、数据源、二次开发与迁移成本</strong>。下面的能力说明以通用标签软件的常见形态为参照，具体功能以 LWLabel 当前版本与文档为准。</p>

    <h2 id="fit">一、先判断你的核心需求</h2>
    <ul>
      <li>是否需要<strong>零授权成本</strong>、可自由部署到多台电脑与产线？</li>
      <li>是否需要<strong>修改源码</strong>或嵌入自有 ERP / MES / WMS 系统？</li>
      <li>是否主要打印<strong>ZPL / TSPL 热敏标签</strong>，并希望绕过驱动直接控制打印机？</li>
      <li>是否需要<strong>Excel / 数据库批量打印</strong>、序列号、日期与运行时表单？</li>
      <li>是否必须依赖<strong>企业级审批、集中权限、全球多站点管控</strong>或厂商 SLA？</li>
    </ul>
    <p>前四项越明确，LWLabel 越值得优先评估；最后一项越重，成熟商业产品的价值越明显。</p>

    <h2 id="compare">二、LWLabel 能力概览</h2>
    <table>
      <thead><tr><th>对比项</th><th>LWLabel</th><th>常见商业标签软件（通用描述）</th></tr></thead>
      <tbody>
        <tr><td>授权费用</td><td>MIT 开源，个人与企业均可免费使用、修改、商用</td><td>按版本 / 席位 / 年订阅购买许可证</td></tr>
        <tr><td>源码与二开</td><td>源码公开，可自行修改、集成与私有部署</td><td>闭源，定制与集成受许可限制</td></tr>
        <tr><td>运行平台</td><td>Windows / macOS / Linux / Web</td><td>多为 Windows，部分提供 Web / 服务端</td></tr>
        <tr><td>ZPL / TSPL</td><td>ZPL II 与 TSPL 原生直发；内置 ZPL 命令可视化建模</td><td>支持，具体能力与驱动视版本 / 模块</td></tr>
        <tr><td>离线可用</td><td>桌面端完全离线，数据不出本机</td><td>通常支持离线，取决于授权方式</td></tr>
        <tr><td>批量数据</td><td>Excel、CSV、SQLite、PostgreSQL、MySQL + 运行时表单</td><td>支持，高级数据源与自动化视版本</td></tr>
        <tr><td>AI 助手</td><td>在线模型 + LM Studio / Ollama 本地模型 + MCP</td><td>部分版本提供 AI 能力</td></tr>
        <tr><td>界面语言</td><td>36 种，含 RTL 排版</td><td>视版本与语言包</td></tr>
        <tr><td>企业治理</td><td>基础能力（本地/服务端），高级审批与集中管控相对有限</td><td>成熟的企业级权限、审计、集中管理与模板治理</td></tr>
      </tbody>
    </table>

    <h2 id="who">三、哪些团队适合 LWLabel</h2>
    <ul>
      <li><strong>预算敏感的工厂与仓库</strong>：多台电脑、多条产线需要装标签软件，按席位购买商业授权的成本较高。</li>
      <li><strong>需要二开与系统集成的团队</strong>：要把标签能力嵌进 ERP / MES / WMS，或需要自定义打印流程与界面。</li>
      <li><strong>以 ZPL / TSPL 热敏机为主</strong>：Zebra、TSC、启锐 QR-588 等机型直发，配合打印预检与任务队列。</li>
      <li><strong>重视离线与数据合规</strong>：桌面端本地运行，AI 可接 LM Studio / Ollama，不需要把数据发到云端。</li>
      <li><strong>跨平台办公</strong>：团队同时使用 Windows、macOS、Linux，或希望先在浏览器里体验 Web 版。</li>
    </ul>

    <h2 id="migrate">四、模板迁移路径</h2>
    <h3>1. ZPL 源码（最推荐）</h3>
    <p>在原系统或原软件中把模板导出为 ZPL，然后在 LWLabel 中粘贴或导入。已建模的 ZPL II 命令可以直接在画布上编辑，未建模的命令保留在可编辑源码中；配合实时预览逐项核对。</p>
    <h3>2. .ddl / .xtc 旧模板</h3>
    <p>LWLabel 支持打开旧 .ddl / .xtc 模板，逐项还原文字、线条、边框、条码、二维码与表格网格，再另存为 .lw 设计文件。</p>
    <h3>3. 其他外部模板与样张</h3>
    <p>对于不能直接导入的私有二进制模板，可行做法有三种：</p>
    <ol>
      <li>在原软件中导出该模板对应的 <strong>ZPL 指令</strong>，导入 LWLabel；</li>
      <li>打印或导出 <strong>PDF / 图片样张</strong>，在 LWLabel 中按尺寸与字体重建；</li>
      <li>若模板较简单，直接在 LWLabel 中重新拖拽排版，并绑定原有数据字段。</li>
    </ol>
    <blockquote>迁移前建议保留原软件一段时间做并行验证：同一批数据分别在两套软件中各打一版，核对条码内容、字号、位置与扫码结果。</blockquote>

    <h2 id="checklist">五、迁移检查清单</h2>
    <ul>
      <li><strong>标签尺寸与分辨率</strong>：确认 203 dpi / 300 dpi 与宽高，设置 6 / 8 / 12 dpmm 对应值。</li>
      <li><strong>字体</strong>：中文字体优先文字转曲线，确认缺字列表为空。</li>
      <li><strong>条码</strong>：核对码制（Code 128 / GS1-128 / EAN-13 / QR / Data Matrix 等）与校验位。</li>
      <li><strong>变量字段</strong>：逐一映射到 Excel / CSV / 数据库字段，检查长文本与空值。</li>
      <li><strong>打印机</strong>：按机型选择 ZPL / TSPL / 系统队列通道，完成首件打印与扫码验证。</li>
      <li><strong>预检</strong>：运行越界、裁切、变量未绑定与条码校验检查。</li>
      <li><strong>批量任务</strong>：抽取 10 行与最后一行数据试打，检查页数与打印份数。</li>
    </ul>

    <h2 id="when">六、什么时候仍应选择商业软件</h2>
    <p>如果企业需要严格的多站点中央管控、审批流、复杂的模板版本治理、成熟的全球技术支持与 SLA，或者大量依赖厂商行业模板库，成熟的商业标签产品仍然更合适。LWLabel 的定位是<strong>开源免费、轻量可控、对开发者友好</strong>的标签设计打印平台——它不承诺替代所有企业能力，但能覆盖大多数中小团队与产线的核心打印需求。</p>
    <p>延伸阅读：<a href="guide-zpl-label-design.html">ZPL 标签设计入门</a>、<a href="guide-excel-batch-label-print.html">Excel 批量标签打印教程</a>。</p>
''' + CTA,
        "related": [
            ("guide-zpl-label-design.html", "ZPL 标签设计入门：从 ^XA 到可编辑的 ZPL 源码"),
            ("guide-excel-batch-label-print.html", "Excel 批量标签打印教程：从字段映射到打印机直发"),
        ],
    },
]

def build(g):
    url = SITE + g["file"]
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Article",
                "@id": url + "#article",
                "headline": g["h1"],
                "description": g["desc"],
                "inLanguage": "zh-CN",
                "datePublished": "2026-12-28",
                "dateModified": "2026-12-28",
                "mainEntityOfPage": {"@type": "WebPage", "@id": url},
                "image": "https://lwlabel.cn/assets/og-cover.png",
                "author": {"@type": "Organization", "name": "LWLabel", "url": "https://lwlabel.cn/"},
                "publisher": {
                    "@type": "Organization",
                    "name": "LWLabel",
                    "logo": {"@type": "ImageObject", "url": "https://lwlabel.cn/assets/logo.png"},
                },
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "首页", "item": "https://lwlabel.cn/"},
                    {"@type": "ListItem", "position": 2, "name": "标签知识库", "item": "https://lwlabel.cn/#guides"},
                    {"@type": "ListItem", "position": 3, "name": g["crumb"], "item": url},
                ],
            },
        ],
    }
    toc = "\n".join('    <a href="#%s">%s</a>' % (i, html.escape(t)) for i, t in g["toc"])
    related = '\n'.join(
        '        <a href="%s"><span>%s</span><span>→</span></a>' % (href, html.escape(text))
        for href, text in g["related"]
    )
    body = g["body"] + '\n    <div class="related">\n      <h3>继续阅读</h3>\n      <div class="related-links">\n' + related + '\n      </div>\n    </div>'
    page = TPL.substitute(
        title=html.escape(g["title"]), desc=html.escape(g["desc"]), keywords=html.escape(g["keywords"]),
        url=url, crumb=html.escape(g["crumb"]), h1=html.escape(g["h1"]), lead=html.escape(g["lead"]),
        minutes=g["minutes"], body=body, toc=toc, ld=json.dumps(ld, ensure_ascii=False, indent=1),
    )
    with open(os.path.join(HERE, g["file"]), "w", encoding="utf-8") as f:
        f.write(page)
    print("wrote", g["file"])

if __name__ == "__main__":
    for item in GUIDES:
        build(item)