# -*- coding: utf-8 -*-
"""Generate LWLabel localized landing pages from langs_data.py.
The Simplified Chinese homepage (index.html) is hand-authored separately.
Run: python build_langs.py
"""
import os, sys, html, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from langs_data import LANGS, ALL_LANGS

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = "https://lwlabel.cn/"
REPO_GH = "https://github.com/GuestXTC/LWLabel"
REPO_GE = "https://gitee.com/GuestXTC/LWLabel"
REL_LATEST = "https://github.com/GuestXTC/LWLabel/releases/latest"
REL_GE = "https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8"
WIN_EXE = "https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe"
LATEST_JSON = "https://lwlabel.cn/downloads/latest.json"
DEMO = "https://demo.lwlabel.cn"
VER = "v1.1.8"

def esc(s: str) -> str:
    return html.escape(s, quote=True)

ICONS = [
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5v14M8 5v14M11 5v14M14 5v14M17 5v14M20 5v14"/><path d="M4 19h16" opacity=".4"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h10M4 18h7"/><path d="m16 15 2.2 2.2L22 13.5"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6 3 12l5 6M16 6l5 6-5 6"/><path d="m13.5 5-3 14"/></svg>',
]

HREFLANG = []
for code, file_, html_lang, native, _ in ALL_LANGS:
    if code == 'zh-hans':
        HREFLANG.append(f'<link rel="alternate" hreflang="{html_lang}" href="{SITE}">')
    else:
        HREFLANG.append(f'<link rel="alternate" hreflang="{html_lang}" href="{SITE}{file_}">')
HREFLANG.append(f'<link rel="alternate" hreflang="x-default" href="{SITE}">')
HREFLANG_STR = "\n".join(HREFLANG)

def lang_grid(active_file):
    items = []
    for code, file_, html_lang, native, _ in ALL_LANGS:
        cls = ' class="on"' if file_ == active_file else ''
        short = code.replace('zh-hans', 'zh')
        items.append(f'      <a href="{file_}"{cls}><span>{esc(native)}</span><em>{esc(short)}</em></a>')
    return "\n".join(items)

def build_page(entry):
    code, file_, html_lang, native, t = entry
    dir_attr = ' dir="rtl"' if code in ('ar', 'he', 'fa') else ''
    title = t.get('title') or f"{t['h1a']} {t['h1b']} - LWLabel"
    desc = t.get('meta') or t['lead']
    seo = t['seo']
    lang_codes = ["zh-Hans","zh-Hant","ko","vi","hi","bn","ar","he","fa","tr","en","de","fr","es","ca","pt","it","nl","el","sv","no","da","fi","pl","cs","sk","hu","ro","bg","hr","sr","sl","et","lv","lt","ru"]
    ld = {
        "@context": "https://schema.org", "@type": "SoftwareApplication",
        "name": "LWLabel", "applicationCategory": "DesignApplication",
        "operatingSystem": "Windows, macOS, Linux, Web",
        "description": desc,
        "inLanguage": lang_codes,
        "softwareVersion": "1.1.8",
        "license": REPO_GH + "/blob/main/LICENSE",
        "codeRepository": REPO_GH,
        "sameAs": [REPO_GH, REPO_GE],
        "downloadUrl": WIN_EXE,
        "screenshot": SITE + "assets/screenshot-light.png",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CNY"},
    }
    cards = []
    for i in range(6):
        cards.append(f'''      <article class="card reveal">
        <div class="f-ico">{ICONS[i]}</div>
        <h3>{esc(t['f%d' % (i+1) + 't'])}</h3>
        <p>{esc(t['f%d' % (i+1) + 'd'])}</p>
      </article>''')
    cards_str = "\n".join(cards)

    nav = t.get('nav', {})
    nf = nav.get('f', 'Features'); nd = nav.get('d', 'Download'); nl = nav.get('l', 'Languages')
    dlbtn = t.get('dlBtn', 'Download')

    page = f'''<!DOCTYPE html>
<html lang="{html_lang}"{dir_attr}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="keywords" content="{esc(seo)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="canonical" href="{SITE}{file_}">
<link rel="preload" as="image" href="assets/screenshot-light.png" fetchpriority="high">
<meta property="og:type" content="website">
<meta property="og:site_name" content="LWLabel">
<meta property="og:locale" content="{html_lang.replace('-', '_')}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}{file_}">
<meta property="og:image" content="{SITE}assets/og-cover.png">
<meta property="og:image:secure_url" content="{SITE}assets/og-cover.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="LWLabel — open-source label design and printing software">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{SITE}assets/og-cover.png">
<meta name="application-name" content="LWLabel">
<meta name="theme-color" content="#07070f">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="assets/favicon.png">
<link rel="apple-touch-icon" href="assets/logo.png">
<link rel="stylesheet" href="assets/style.css">
{HREFLANG_STR}
<script type="application/ld+json">
{json.dumps(ld, ensure_ascii=False)}
</script>
</head>
<body>

<header class="hd" id="hd">
  <div class="wrap nav">
    <a class="logo" href="{file_}" aria-label="LWLabel"><img src="assets/logo.png" alt="LWLabel Logo" width="32" height="32"><span>LWLabel</span></a>
    <nav class="nav-links" id="navLinks" aria-label="{esc(nf)}">
      <a href="#features">{esc(nf)}</a>
      <a href="#ai">AI</a>
      <a href="#download">{esc(nd)}</a>
      <a href="#langs">{esc(nl)}</a>
    </nav>
    <div class="nav-cta">
      <a class="nav-gh" href="{REPO_GH}" target="_blank" rel="noopener">GitHub</a>
      <a class="btn btn-primary btn-sm" href="#download">{esc(dlbtn)}</a>
      <button class="nav-burger" id="navBurger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="navLinks"><span></span></button>
    </div>
  </div>
</header>

<main id="top">

<section class="hero">
  <div class="wrap hero-grid">
    <div>
      <span class="badge"><span class="dot"></span><span>Open source &amp; free · MIT · {VER}</span></span>
      <h1>{esc(t['h1a'])}<br><em>{esc(t['h1b'])}</em></h1>
      <p class="lead">{esc(t['lead'])}</p>
      <div class="hero-cta">
        <a class="btn btn-primary" href="{WIN_EXE}" target="_blank" rel="noopener">
          <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 19h16"/></svg>
          {esc(dlbtn)}
        </a>
        <a class="btn btn-ghost" href="{DEMO}" target="_blank" rel="noopener">{esc(t.get('demoBtn', 'Web Demo'))}</a>
        <a class="btn btn-soft" href="{REPO_GE}" target="_blank" rel="noopener">Gitee</a>
      </div>
      <div class="hero-meta">
        <span><i></i>Windows · macOS · Linux · Web</span>
        <span><i></i>MIT License</span>
        <span><i></i>36 languages</span>
      </div>
    </div>
    <div class="shot reveal">
      <div class="window">
        <div class="window-bar"><span class="dots"><i></i><i></i><i></i></span><span>LWLabel · 80 × 50 mm · 8 dpmm</span></div>
        <img src="assets/screenshot-light.png" alt="LWLabel label designer interface" width="2624" height="1634" fetchpriority="high">
      </div>
    </div>
  </div>
</section>

<div class="stats reveal">
  <div class="stats-in cols4">
    <div class="stat"><b>28</b><span>{esc(t['stat1'])}</span></div>
    <div class="stat"><b>36</b><span>{esc(t['stat2'])}</span></div>
    <div class="stat"><b>132<i>/225</i></b><span>{esc(t['stat3'])}</span></div>
    <div class="stat"><b>3<i>+</i></b><span>{esc(t['stat4'])}</span></div>
  </div>
</div>

<section class="sec" id="features">
  <div class="wrap">
    <div class="sec-head reveal">
      <span class="eyebrow">{esc(nf)}</span>
      <h2>{esc(t['fHead'])}</h2>
    </div>
    <div class="grid g3">
{cards_str}
    </div>
  </div>
</section>

<section class="sec sec-alt" id="ai">
  <div class="wrap">
    <div class="ai-band reveal">
      <div>
        <h2>{esc(t['aiTitle'])}</h2>
        <p>{esc(t['aiDesc'])}</p>
        <div class="ai-chips"><span>DeepSeek</span><span>Qwen</span><span>Kimi</span><span>OpenAI</span><span>LM Studio</span><span>Ollama</span><span>MCP</span></div>
      </div>
      <div class="ai-card" aria-hidden="true">
        <div class="row"><span class="c">//</span><span>Create a 50×40 warehouse location label with QR code</span></div>
        <div class="row"><span class="k">assistant</span><span class="c">→</span><span class="s">apply_edits</span><span>{{</span></div>
        <div class="row"><span class="c">  "label":</span><span>{{ "width": <b>50</b>, "height": <b>40</b>, "dpmm": <b>8</b> }},</span></div>
        <div class="row"><span class="c">  "objects":</span><span>[ <b>text("A-01-02")</b>, <b>qrcode(field: "location")</b> ]</span></div>
        <div class="row"><span class="k">validated</span><span class="c">✓ schema</span> <span class="c">✓ bounds</span> <span class="c">✓ overlap</span></div>
        <div class="row"><span class="c">// one-step undo; invalid edits never reach the canvas</span></div>
      </div>
    </div>
  </div>
</section>

<section class="sec" id="download" style="padding-top:0">
  <div class="wrap">
    <div class="dl-shell reveal">
      <div class="dl-grid">
        <div>
          <h2>{esc(t['dlTitle'])}</h2>
          <p>{esc(t['dlText'])}</p>
          <div class="dl-actions">
            <a class="btn btn-white" href="{WIN_EXE}" target="_blank" rel="noopener">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 19h16"/></svg>
              {esc(t.get('dlWin', 'Download Windows installer v1.1.8'))}
            </a>
            <a class="btn btn-line" href="{REL_GE}" target="_blank" rel="noopener">Gitee Release</a>
            <a class="btn btn-line" href="{REL_LATEST}" target="_blank" rel="noopener">GitHub Releases</a>
            <a class="btn btn-line" href="{DEMO}" target="_blank" rel="noopener">{esc(t.get('demoBtn', 'Web Demo'))}</a>
          </div>
          <div class="dl-meta">
            <span>v1.1.8</span>
            <span>LWLabel_1.1.8_x64-setup.exe</span>
            <span>NSIS /S</span>
            <span>MIT License</span>
          </div>
        </div>
        <div class="dl-card">
          <h4>LINKS</h4>
          <a href="{WIN_EXE}" target="_blank" rel="noopener"><span>lwlabel.cn mirror<small>Direct download in China · Windows installer</small></span><span class="arr">↗</span></a>
          <a href="{REL_GE}" target="_blank" rel="noopener"><span>Gitee Release v1.1.8<small>China mirror · exe · latest.json · .sig</small></span><span class="arr">↗</span></a>
          <a href="{REPO_GH}" target="_blank" rel="noopener"><span>GitHub<small>Source · Issues · Releases</small></span><span class="arr">↗</span></a>
          <a href="{REPO_GE}" target="_blank" rel="noopener"><span>Gitee<small>Mirror repository</small></span><span class="arr">↗</span></a>
          <a href="{REL_LATEST}" target="_blank" rel="noopener"><span>Releases<small>Installers · latest.json</small></span><span class="arr">↗</span></a>
          <a href="{DEMO}" target="_blank" rel="noopener"><span>Web Demo<small>demo.lwlabel.cn</small></span><span class="arr">↗</span></a>
        </div>
      </div>
      <p class="dl-fine">In-app updates read {LATEST_JSON} first and fall back to GitHub Releases. macOS (Apple Silicon / Intel dmg) and Linux (AppImage / deb / rpm) builds are available on GitHub Releases. Free code signing provided by SignPath.io, certificate by SignPath Foundation.</p>
    </div>
  </div>
</section>

<section class="sec sec-alt" id="langs">
  <div class="wrap">
    <div class="sec-head reveal">
      <span class="eyebrow">36</span>
      <h2>{esc(t['langTitle'])}</h2>
    </div>
    <div class="lang-grid reveal">
{lang_grid(file_)}
    </div>
  </div>
</section>

</main>

<footer>
  <div class="wrap">
    <div class="ft-grid" style="grid-template-columns:1.6fr 1fr 1fr">
      <div>
        <div class="ft-brand"><img src="assets/logo.png" alt="LWLabel">LWLabel</div>
        <p class="ft-desc">{esc(t['ftDesc'])}</p>
        <p class="ft-seo">{esc(seo)}</p>
      </div>
      <div>
        <h5>LWLabel</h5>
        <ul>
          <li><a href="{file_}#features">{esc(nf)}</a></li>
          <li><a href="{file_}#ai">AI</a></li>
          <li><a href="{file_}#download">{esc(nd)}</a></li>
          <li><a href="{file_}#langs">{esc(nl)}</a></li>
        </ul>
      </div>
      <div>
        <h5>LINKS</h5>
        <ul>
          <li><a href="{REPO_GH}" target="_blank" rel="noopener">GitHub</a></li>
          <li><a href="{REPO_GE}" target="_blank" rel="noopener">Gitee</a></li>
          <li><a href="{REL_LATEST}" target="_blank" rel="noopener">Releases</a></li>
          <li><a href="{DEMO}" target="_blank" rel="noopener">Web Demo</a></li>
          <li><a href="download.html">Downloads</a></li>
          <li><a href="changelog.html">Changelog</a></li>
          <li><a href="contribute.html">Contribute</a></li>
          <li><a href="https://github.com/GuestXTC/LWLabel/discussions" target="_blank" rel="noopener">Discussions</a></li>
          <li><a href="index.html">简体中文</a></li>
        </ul>
      </div>
    </div>
    <div class="ft-bottom">
      <span>© 2026 LWLabel · MIT License · Tauri 2 / React / Rust</span>
      <span>LWLabel · Label design &amp; printing software · Open source &amp; free</span>
    </div>
  </div>
</footer>

<script src="assets/app.js" defer></script>
</body>
</html>
'''
    with open(os.path.join(HERE, file_), 'w', encoding='utf-8') as f:
        f.write(page)
    return file_

if __name__ == '__main__':
    for entry in LANGS:
        print('wrote', build_page(entry))