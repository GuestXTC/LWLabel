# -*- coding: utf-8 -*-
"""Content for LWLabel official site extra pages (rendered by build_pages.py)."""

DL_EXE = "https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe"
DL_MAC_ARM = "https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_aarch64.dmg"
DL_MAC_X64 = "https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_x64.dmg"
DL_EXE_GH = "https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_x64-setup.exe"
DL_LATEST = "https://lwlabel.cn/downloads/latest.json"
DL_SIG = "https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe.sig"
DL_GITEE_REL = "https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8"
DL_APPIMAGE = "https://github.com/GuestXTC/LWLabel/releases/latest"
DL_DEB = "https://github.com/GuestXTC/LWLabel/releases/latest"
DL_RPM = "https://github.com/GuestXTC/LWLabel/releases/latest"
GH = "https://github.com/GuestXTC/LWLabel"
GH_BLOB = "https://github.com/GuestXTC/LWLabel/blob/main/"
GH_TREE = "https://github.com/GuestXTC/LWLabel/tree/main/"
GITEE = "https://gitee.com/GuestXTC/LWLabel"
DEMO = "https://demo.lwlabel.cn"


def cta(title="现在就用 LWLabel 做一张标签", text="MIT 开源免费，Windows 安装包直链下载；也可以先在浏览器里体验 Web 版。"):
    return '''    <div class="article-cta">
      <h3>%s</h3>
      <p>%s</p>
      <a class="btn btn-white" href="%s" target="_blank" rel="noopener">下载 Windows 安装包 v1.1.8</a>
      <a class="btn btn-line" href="%s" target="_blank" rel="noopener">在线体验 Web 版</a>
      <a class="btn btn-line" href="download.html">查看全部下载</a>
    </div>''' % (title, text, DL_EXE, DEMO)


def related(items):
    links = "\n".join('        <a href="%s"><span>%s</span><span>→</span></a>' % (h, t) for h, t in items)
    return '''    <div class="related">
      <h3>继续阅读</h3>
      <div class="related-links">
%s
      </div>
    </div>''' % links


# --------------------------------------------------------------------------
# 功能大全
# --------------------------------------------------------------------------
FEATURES = {
    "slug": "features.html",
    "crumb": "功能大全",
    "h1_short": "功能大全",
    "title": "功能大全 - LWLabel 标签设计打印软件：排版、条码、批量打印、ZPL/TSPL、AI 与自动化",
    "desc": "LWLabel 功能全景：可视化画布与表格、文本排版与文字转曲线、28 种条码二维码、Excel/数据库批量打印、ZPL/TSPL 原生打印与 30 款打印机档案、AI 助手与 MCP、CLI/HTTP API、RBAC 与合规审计。",
    "keywords": "LWLabel 功能,标签设计打印软件功能,标签设计软件,标签打印软件,条码标签打印软件,ZPL 编辑器,TSPL 标签软件,批量标签打印,Excel 批量打印,AI 标签设计,文字转曲线,GS1 标签,UDI 标签,RFID 标签打印",
    "h1": "功能大全：LWLabel 能做什么",
    "lead": "从画布对象、表格、文字排版与条码，到 Excel/数据库批量、ZPL/TSPL 原生打印、AI 助手、CLI/HTTP API 与合规审计——按模块梳理 LWLabel 的实际能力与当前边界。",
    "meta": ["更新于 2026-12-31", "当前版本 v1.1.8", "约 10 分钟阅读"],
    "crumbs": [("功能大全", "features.html")],
    "toc": [
        ("canvas", "一、可视化画布与对象"),
        ("typography", "二、文字排版与字体"),
        ("barcode", "三、条码、二维码与行业编码"),
        ("data", "四、数据、批量打印与表单"),
        ("print", "五、打印通道、设备与预检"),
        ("zpl", "六、ZPL / TSPL 与旧模板迁移"),
        ("ai", "七、AI 助手与 MCP"),
        ("automation", "八、自动化、服务端与企业能力"),
        ("compliance", "九、合规与生产"),
        ("platform", "十、平台、语言与文件预览"),
    ],
    "body": '''
    <p>LWLabel 是一款<strong>开源免费（MIT）的标签设计打印软件</strong>，基于 Tauri 2 + React + Rust 构建，同时提供 Windows、macOS、Linux 桌面端与 Web 版。下面按模块列出已交付的功能；部分能力需要桌面端或服务端配合，文中会单独注明。</p>
    <div class="pill-row"><span>拖拽排版</span><span>28 种条码</span><span>Excel / 数据库批量</span><span>ZPL · TSPL 原生直发</span><span>30 款打印机档案</span><span>AI 助手</span><span>MCP</span><span>CLI / HTTP API</span><span>RBAC 与审计</span></div>

    <h2 id="canvas">一、可视化画布与对象</h2>
    <p>画布上都是<strong>原生可编辑对象</strong>而不是图片：拖进画布即可改内容、尺寸、位置与样式，输出时直接生成打印机指令。</p>
    <ul>
      <li><strong>对象类型</strong>：文本、富文本、路径文字、序列号、日期 / 有效期、一维码、二维码、图片、矢量图标、形状（矩形、圆角矩形、椭圆、线条、箭头）、表格、分组与多页标签。</li>
      <li><strong>精准排版</strong>：图层排序 / 锁定 / 隐藏，对齐与等距分布，智能参考线、网格、标尺、小地图；命名样式表、格式刷、原位粘贴、自定义快捷键、撤销重做。</li>
      <li><strong>数值输入支持算式</strong>：X/Y、尺寸、标尺参考线等输入框可直接写 <code>25.4/2</code>、<code>(100-10)/3</code> 一类四则运算，失焦或回车求值，不使用 <code>eval</code>。</li>
      <li><strong>新建标签向导</strong>：空工作区可选择常用规格或自定义宽高、交换方向、6 / 8 / 12 / 24 dpmm 分辨率与实时点阵预览，也可直接浏览内置模板。</li>
      <li><strong>多页与拼版</strong>：多标签页签、行 × 列纸张拼版（行距、四向页边距、先横后竖 / 先竖后横）、条件模板页、PDF 多标签拼版。</li>
      <li><strong>移动端</strong>：手机端重做画布与工具条，组件库改为半屏大卡片抽屉，支持单指平移、双指缩放、双击适应、长按菜单与打印三步向导；PC 三栏布局与快捷键保持不变。</li>
    </ul>

    <h2 id="typography">二、文字排版与字体</h2>
    <p>v1.0 系列补齐了文本对象与字体排版域，目标是<strong>画布所见即打印所得</strong>，打印时不再替换字体造成错位。</p>
    <ul>
      <li><strong>文本盒与外框</strong>：内边距、边框线宽、圆角 0–8、纯色填充、黑白反转、高度随内容伸缩；<code>^FB</code> / <code>^TB</code> 文本块支持顶 / 中 / 底垂直对齐、行距倍数、段后间距与「缩字适配最大行数」。</li>
      <li><strong>富文本</strong>：加粗、斜体、下划线、基线偏移（上下标微调）、左 / 中 / 右 / 两端对齐（J）/ 分散对齐（D）、片段级字体覆盖；支持粘贴或导入 <code>.rtf</code> 文件。</li>
      <li><strong>字符工具</strong>：字符映射表（单位、数学、货币、希腊字母、箭头、制表符、带圈数字、危险品标识等 12 类）、不可见字符可视化（空格、换行、GS/RS/US 与零宽字符）。</li>
      <li><strong>字体替换表</strong>：扫描整张标签的字体引用，选择替代字后一键批量替换，锁定对象保持不动，可一步撤销。</li>
      <li><strong>文字转曲线</strong>：按实际使用字体解析 TrueType 轮廓并转为填充矢量对象，打印不再依赖字体；主字体缺字时逐字回退到内置 <strong>Noto Sans SC Medium</strong>，中英文混排也能正确转曲。存在缺字（如 Emoji）时会列出并取消转换，不再静默丢字。</li>
      <li><strong>开源字体</strong>：随包附带多款 OFL 授权中文字体（Noto Sans SC / Noto Serif SC、资源圆体、霞鹜新晰黑、朱雀仿宋、站酷庆科黄油体等）及授权文本。</li>
    </ul>

    <h2 id="barcode">三、条码、二维码与行业编码</h2>
    <p>共 <strong>28 种条码与二维码</strong>，校验位自动生成，打印前预检可复核；1D 与 2D 的 X 维支持 dots / mm / mil 三种单位输入。</p>
    <ul>
      <li><strong>常用一维码</strong>：Code 128、GS1-128、Code 39、Code 93、EAN-13、EAN-8、UPC-A、UPC-E、UPC/EAN 扩展、GS1 DataBar、Interleaved 2 of 5、Codabar、MSI、Plessey、Code 11、Industrial 2 of 5、Standard 2 of 5、LOGMARS、POSTNET、Planet Code、TLC39 等。</li>
      <li><strong>主流二维码</strong>：QR Code、Data Matrix、GS1 DataMatrix、PDF417、MicroPDF417、Aztec、MaxiCode、CODABLOCK。</li>
      <li><strong>长尾编码</strong>：Telepen、Telepen Numeric、Code 16K、Pharmacode、Deutsche Post Identcode / Leitcode、USPS Intelligent Mail（IMb）、Royal Mail RM4SCC、Australia Post、Japan Post、Micro QR、Han Xin、DotCode 等 14 种由光栅统一驱动，画布与 ZPL <code>^GFA</code> 共用同一矩阵。</li>
      <li><strong>内容构建器</strong>：网址、Wi-Fi、联系人、邮件、电话、短信、坐标与 GS1 Digital Link。</li>
      <li><strong>GS1 / 行业编码包</strong>：GS1-128、GS1 DataMatrix、GS1 Composite、HIBC LIC / PAS 等 7 类行业码模板，带实时预览、字段校验与一键套用；GS1 EPC 编解码支持 SGTIN-96/64、SSCC-96、SGLN-96、GRAI-96、GIAI-96。</li>
    </ul>

    <h2 id="data">四、数据、批量打印与表单</h2>
    <p>一条数据打印一张标签：支持 CSV、Excel、SQLite、PostgreSQL、MySQL，也可在打印时用表单临时填值。</p>
    <ul>
      <li><strong>数据接入</strong>：CSV / Excel / 数据库导入向导（预览、诊断、映射）；Excel 命名区域（Named Ranges）取数；多个 CSV / TSV / TXT 按列名合并；数据源中心统一管理连接。</li>
      <li><strong>变量与映射</strong>：常量 / 手动 / 数据库三种输入方式；字段映射；变量引用 <code>«名称»</code> 与 <code>fx</code> 公式；文本对象命名后也可当变量被其他对象引用。</li>
      <li><strong>变换流水线</strong>：18 种步骤，覆盖裁剪、大小写、替换、填充、截取、前后缀、正则替换（<code>$1</code> 反向引用）等；多段组合模板把固定文本与变量拼成一段。</li>
      <li><strong>字段校验</strong>：长度（按 Unicode 码点）、数值范围、正则与掩码规则；错误级校验阻断打印，警告级不阻断。</li>
      <li><strong>序列号与日期</strong>：软件序号调度（多页文档、每份递增 / 每个序列相同）、按模板保存续打、计数器管理（查看上次序号、一键重置）；日期 / 有效期引擎。</li>
      <li><strong>条件打印</strong>：按表达式控制对象可见性、条件模板页与打印逻辑，支持脚本函数与实时默认值校验。</li>
      <li><strong>批量数据浏览</strong>：搜索、排序、去重列、记录区间、跳过前 N 行、每记录份数（映射数据列，上限 999）、已存筛选视图；批量打印队列与批量导出。</li>
      <li><strong>运行时表单与打印站</strong>：设计时定结构、打印时填值；表单字段类型含文本、下拉、条码 / 扫码、<strong>手写签名</strong>、<strong>图片上传</strong>（上限 2 MB）、多步表单与扫码自动流转。</li>
      <li><strong>WPS 表格加载项</strong>：WPS 功能区「LWLabel」选项卡读取选区（首行表头），选择本地模板与打印机，经仅监听 <code>127.0.0.1:17878</code> 的本地桥调用桌面端批量打印。</li>
    </ul>

    <h2 id="print">五、打印通道、设备与预检</h2>
    <p>按机型能力自动选择<strong>原生指令</strong>、<strong>RAW 字节透传</strong>或 <strong>GDI 位图</strong>三条通道，目标分辨率与 DPI 在画布、预览、打印间保持一致。</p>
    <ul>
      <li><strong>协议支持</strong>：ZPL II、TSPL、EPL / EPL2、CPCL，以及任意已安装驱动的系统打印队列。</li>
      <li><strong>连接方式</strong>：网络 9100 端口、Windows 免驱 USB（USB Printer Class）、蓝牙 SPP 串口、WebUSB / Web Bluetooth（Chromium 浏览器）、系统打印队列与服务端打印队列。</li>
      <li><strong>30 款打印机档案</strong>：覆盖 Zebra、TSC、Godex、Honeywell、芯烨、佳博、汉印、得力、启锐 QR-588 等；档案记录 DPI、最大宽度、指令集、切刀 / 剥离、RFID 能力与匹配模式。兼容矩阵按 203 / 300 / 406 / 600 DPI × 原生 / RAW / GDI 生成，只有三项真实记录全部通过的机型才标记「已验证」，其余如实显示「待真机验证」——详见 <a href="printers.html">打印机兼容说明</a>。</li>
      <li><strong>打印份数</strong>：所有打印机共用同一份数输入，ZPL / TSPL / GDI / 系统打印 / 本地打印 / WPS 桥接全通道按输入份数输出。</li>
      <li><strong>作业与重印</strong>：统一打印队列、历史记录、重印（ZPL、TSPL、GDI 位图与原始字节均保留快照）、失败分类诊断、耗材与打印头寿命运维（服务端）。</li>
      <li><strong>打印预检</strong>：越界、裁切、空内容、变量未绑定、条码校验、字体、对比度、反白 / 深色背景条码警告，支持一键修复并回跳定位。</li>
      <li><strong>首件校验与防重码</strong>：首件核对与重复码检测，降低整批报废风险。</li>
      <li><strong>校准与诊断</strong>：按目标 DPI 输出整数点阵测试页与 SVG 预览，原生 ZPL / TSPL 传感器校准，手动测量回填，按设备保存软件偏移；打印机医生覆盖队列、网络、设备档案、通道、校准、偏移与协议状态。</li>
      <li><strong>导出</strong>：ZPL / PRN、PDF（每页一张）、PNG 画布快照；图片支持亮度 / 对比度 / Gamma、Atkinson 与 Jarvis–Judice–Ninke 抖动及透明背景策略。</li>
    </ul>

    <h2 id="zpl">六、ZPL / TSPL 与旧模板迁移</h2>
    <ul>
      <li><strong>可编辑 ZPL 源码</strong>：底部实时显示生成指令，支持 <code>^XA…^XZ</code> 源码编辑与回读，导入的 ZPL 保留为可编辑源而不是「拍平」成图片。</li>
      <li><strong>命令覆盖</strong>：ZPL II 225 条命令中，浏览器端可视化建模 132 条，桌面端与服务端再补 15 条；每条命令带参考说明。</li>
      <li><strong>旧模板导入</strong>：直接打开 <code>.ddl</code> / <code>.xtc</code>，还原文字、线条、边框、条码、二维码与表格网格（嵌入图片暂不导入）；支持 EPL / EPL2 文本模板和通用外部 XML 标签模板常用子集迁移（不直接解析商业软件私有二进制模板）。</li>
      <li><strong>还原向导</strong>：旧标签图片 / PDF 智能还原、新建标签向导、打印预检一键修复、首件校验。</li>
      <li><strong>设计文件</strong>：默认保存 <code>.lw</code>，也可另存为内容完全一致的 <code>.prn</code>；打开支持 <code>.lw</code> / <code>.prn</code> / <code>.zpl</code> / 旧 <code>.json</code> / <code>.ddl</code> / <code>.xtc</code>，按内容自动识别格式。</li>
    </ul>

    <h2 id="ai">七、AI 助手与 MCP</h2>
    <ul>
      <li><strong>在线模型</strong>：DeepSeek、通义千问（DashScope 兼容模式）、SiliconFlow、OpenRouter、Kimi、智谱、OpenAI 等，也支持任意 OpenAI 兼容 <code>/v1</code> 接口。</li>
      <li><strong>本地模型</strong>：LM Studio、Ollama，改 Base URL 即可接入，数据不出内网或本机。</li>
      <li><strong>受约束的输出</strong>：模型只输出模板 JSON、结构化编辑操作或字段映射，经 schema、越界与重叠检查、序列化与 ZPL 渲染校验后才进入画布，每次编辑可一步撤销。</li>
      <li><strong>工程细节</strong>：流式输出、自动回退供应商、API Key 存入系统凭据库、可单独配置向量模型、token 用量估算。</li>
      <li><strong>MCP 服务</strong>：桌面端内置 MCP 服务，把标签设计、校验、补丁、导入导出与打印工具暴露给本地 AI 助手。详见 <a href="ai-assistant.html">AI 助手专题</a>。</li>
    </ul>

    <h2 id="automation">八、自动化、服务端与企业能力</h2>
    <p>桌面端可独立运行；需要无人值守、多用户或嵌入 ERP / MES / WMS 时，可部署 <code>lwlabel-server</code> 服务端。</p>
    <ul>
      <li><strong>CLI、HTTP API 与 OpenAPI</strong>：<code>@lwlabel/server</code> 提供 REST API、命令行与 OpenAPI 文档；模板渲染、预检、打印入队均可调用。</li>
      <li><strong>热文件夹与外部触发</strong>：监控目录自动取数渲染打印；设备触发规则支持 any / regex / equals / threshold / range / stable-scale 条件、设备与协议通配、字段映射。</li>
      <li><strong>ERP / MES 适配器</strong>：金蝶云星空、用友 U8 / NC / YonBIP、SAP IDoc / OData、Oracle EBS / Fusion、Microsoft Dynamics 365 及通用 JSON / XML / CSV，自动归一化单号、料号、品名、数量、批次、序列号等字段。</li>
      <li><strong>模板治理与 RBAC</strong>：admin / designer / reviewer / operator / auditor / viewer 六角色权限矩阵，模板签入签出、版本历史、双人复核发布、团队评审与评论。</li>
      <li><strong>企业 SSO</strong>：OIDC（授权码 + PKCE）与 LDAP / Active Directory，按组声明映射角色。</li>
      <li><strong>打印集群与高可用</strong>：服务端打印集群、节点监控、故障转移与运维接口。</li>
      <li><strong>自托管</strong>：提供 <code>ghcr.io/guestxtc/lwlabel</code>（静态 Web 设计器，Nginx 8080）与 <code>ghcr.io/guestxtc/lwlabel-server</code>（服务端，8787 端口，SQLite 数据卷）两个 Docker 镜像，详见 <a href="web.html">Web 版说明</a>。</li>
    </ul>

    <h2 id="compliance">九、合规与生产</h2>
    <ul>
      <li><strong>GS1 / UDI</strong>：GS1 内容构建、校验位复核、GS1 DataMatrix、GS1 Digital Link 与行业编码包。</li>
      <li><strong>审计与电子签名</strong>：防篡改 SHA-256 审计哈希链、一键校验接口、留存与清理锚点；电子签名记录签署人、角色、含义、原因与目标内容哈希，支持二次确认。</li>
      <li><strong>合规文档模板</strong>：21 CFR Part 11 证据包模板与 GHS 化学品标签模板（字段绑定表、制作步骤与核对清单）。</li>
      <li><strong>RFID 与介质控制</strong>：RFID Gen2（EPC 编解码、ZPL RFID 指令编排、天线位置向导，硬件行为待真机验证）、切刀与剥离控制、GS1 EPC 标签数据。</li>
      <li><strong>标签拼版</strong>：PDF 多标签拼版、行 × 列纸张与条件模板页。</li>
    </ul>

    <h2 id="platform">十、平台、语言与文件预览</h2>
    <ul>
      <li><strong>全平台</strong>：Windows 10/11 x64、macOS（Apple Silicon / Intel）、Linux x86_64（AppImage / deb / rpm）与 Web。桌面端完全离线运行。</li>
      <li><strong>36 种界面语言</strong>：含阿拉伯语、希伯来语、波斯语 RTL 排版；不提供日语界面。</li>
      <li><strong>外观主题</strong>：浅色、深色、绿色、蓝色四套主题。</li>
      <li><strong>跨平台 <code>.lw</code> 预览</strong>：Windows 资源管理器预览窗格（轻量 COM 处理器，不启动主程序）、macOS Finder Quick Look 扩展、Linux freedesktop 缩略图器。</li>
      <li><strong>应用内更新</strong>：读取带签名的 <code>latest.json</code>，发现新版本后后台自动下载，确认后才安装重启。</li>
    </ul>
    <p>版本演进与每个版本的详细变更见 <a href="changelog.html">更新日志</a>；安装包与系统要求见 <a href="download.html">下载中心</a>；更多操作说明见 <a href="docs.html">使用文档</a>。</p>
''' + cta() + '\n' + related([
        ("changelog.html", "更新日志：v1.1.8 与历史版本变更"),
        ("printers.html", "支持哪些标签打印机：通道、机型与校准"),
        ("guide-excel-batch-label-print.html", "Excel 批量标签打印教程：从字段映射到打印机直发"),
    ]),
}


# --------------------------------------------------------------------------
# 下载中心
# --------------------------------------------------------------------------
DOWNLOAD = {
    "slug": "download.html",
    "crumb": "下载中心",
    "h1_short": "下载中心",
    "title": "下载 LWLabel v1.1.8 - Windows / macOS / Linux / Web 开源免费标签设计打印软件",
    "desc": "下载 LWLabel v1.1.8：官网 lwlabel.cn 与 Gitee 发行版国内直下 Windows x64 安装包（NSIS，支持静默安装 /S），另有 macOS dmg、Linux AppImage / deb / rpm、Web 版 demo.lwlabel.cn 与 Docker 自托管镜像。",
    "keywords": "LWLabel 下载,标签设计打印软件下载,标签设计软件下载,免费标签打印软件下载,Windows 标签打印软件,macOS 标签软件,Linux 标签打印软件,标签设计软件安装包,ZPL 标签软件下载",
    "h1": "下载 LWLabel v1.1.8",
    "lead": "开源免费（MIT）的标签设计打印软件，支持 Windows、macOS、Linux 桌面端与 Web 版。国内可直接从官网 lwlabel.cn/downloads 或 Gitee 发行版下载 Windows 安装包，GitHub Releases 作为全球备用源。",
    "meta": ["当前版本 v1.1.8", "发布于 2026-12-31", "MIT License"],
    "crumbs": [("下载中心", "download.html")],
    "schema_type": "WebPage",
    "toc": [
        ("mirror", "国内直下镜像（推荐）"),
        ("win", "Windows x64"),
        ("mac", "macOS"),
        ("linux", "Linux x86_64"),
        ("web", "Web 版（无需安装）"),
        ("server", "服务端与 Docker"),
        ("req", "系统要求与浏览器"),
        ("update", "更新机制与版本策略"),
        ("sign", "代码签名、隐私与反馈"),
    ],
    "extra_ld": [{
        "@type": "SoftwareApplication",
        "name": "LWLabel",
        "softwareVersion": "1.1.8",
        "applicationCategory": "DesignApplication",
        "operatingSystem": "Windows 10/11, macOS, Linux, Web",
        "license": "https://github.com/GuestXTC/LWLabel/blob/main/LICENSE",
        "downloadUrl": DL_EXE,
        "url": "https://lwlabel.cn/download.html",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CNY"},
    }],
    "body": '''
    <p>当前版本 <strong>v1.1.8（2026-12-31）</strong>。Windows 安装包与更新清单优先放在<strong>官网国内直下镜像</strong> <code>lwlabel.cn/downloads/</code>，并同步到 <a href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">Gitee 发行版 v1.1.8</a> 与 <a href="%s" target="_blank" rel="noopener">GitHub Releases v1.1.8</a>；源码镜像见 <a href="%s" target="_blank" rel="noopener">Gitee 仓库</a>。每个版本的变更见 <a href="changelog.html">更新日志</a>。</p>

    <div class="article-cta" style="margin-top:22px">
      <h3>Windows 用户直接下载（国内直下）</h3>
      <p>LWLabel_1.1.8_x64-setup.exe · NSIS 安装包 · 支持静默安装 /S · 官网直下无需访问 GitHub</p>
      <a class="btn btn-white" href="%s" target="_blank" rel="noopener">下载 Windows 安装包 v1.1.8</a>
      <a class="btn btn-line" href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">Gitee 国内发行版</a>
      <a class="btn btn-line" href="%s" target="_blank" rel="noopener">在线体验 Web 版</a>
    </div>

    <h2 id="mirror">国内直下镜像（推荐）</h2>
    <p>国内用户无需访问 GitHub，可直接从官网静态镜像或 Gitee 发行版下载；两处文件同名同版本，均可用于覆盖安装或原位升级。</p>
    <table class="dl-table">
      <thead><tr><th>下载渠道</th><th>地址</th><th>说明</th></tr></thead>
      <tbody>
        <tr><td>官网国内镜像 · 安装包</td><td><a href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe</a></td><td>Windows x64 NSIS 安装包（推荐）</td></tr>
        <tr><td>官网国内镜像 · 更新清单</td><td><a href="https://lwlabel.cn/downloads/latest.json" target="_blank" rel="noopener">lwlabel.cn/downloads/latest.json</a></td><td>应用内更新优先读取的清单</td></tr>
        <tr><td>官网国内镜像 · 签名</td><td><a href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe.sig" target="_blank" rel="noopener">lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe.sig</a></td><td>更新包 minisign 签名</td></tr>
        <tr><td>Gitee 发行版 v1.1.8</td><td><a href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8</a></td><td>附件提供 exe、<code>.sig</code> 与 <code>latest.json</code>（国内备用）</td></tr>
        <tr><td>GitHub Releases</td><td><a href="https://github.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">github.com/GuestXTC/LWLabel/releases/tag/v1.1.8</a></td><td>Windows / macOS / Linux 全部安装包与更新清单（全球备用）</td></tr>
      </tbody>
    </table>

    <h2 id="win">Windows x64</h2>
    <table class="dl-table">
      <thead><tr><th>文件</th><th>说明</th></tr></thead>
      <tbody>
        <tr><td>安装包（NSIS）· 国内直下</td><td><a href="%s" target="_blank" rel="noopener">LWLabel_1.1.8_x64-setup.exe</a>（官网镜像）</td></tr>
        <tr><td>安装包（NSIS）· GitHub 备用</td><td><a href="https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">LWLabel_1.1.8_x64-setup.exe</a></td></tr>
        <tr><td>静默安装</td><td><code>LWLabel_1.1.8_x64-setup.exe /S</code>，适合批量部署与原位升级</td></tr>
        <tr><td>更新清单与签名</td><td>国内镜像 <code>latest.json</code> 与 <code>LWLabel_1.1.8_x64-setup.exe.sig</code>；GitHub Release 与 Gitee 发行版附件同步提供</td></tr>
      </tbody>
    </table>
    <p>安装后关联 <code>.lw</code>、<code>.prn</code>、<code>.xtc</code> 等文件，并在资源管理器注册轻量 <code>.lw</code> 预览处理器（无需启动主程序，卸载自动清理）。若首次启动被 SmartScreen 拦截，可点击「更多信息 → 仍要运行」。</p>

    <h2 id="mac">macOS（Apple Silicon / Intel）</h2>
    <ul>
      <li>Apple Silicon（arm64）：<a href="%s" target="_blank" rel="noopener">LWLabel_1.1.8_aarch64.dmg</a></li>
      <li>Intel（x64）：<a href="%s" target="_blank" rel="noopener">LWLabel_1.1.8_x64.dmg</a></li>
    </ul>
    <p>macOS 构建为 ad-hoc 签名（未公证）。首次打开请右键应用选择「打开」，或在拖入「应用程序」后执行：</p>
    <pre><code>xattr -dr com.apple.quarantine /Applications/LWLabel.app</code></pre>
    <p>DMG 内嵌 Finder Quick Look 扩展（<code>LWLabelPreview.appex</code>）。安装后先启动一次 LWLabel 完成注册，之后选中 <code>.lw</code> 文件按空格即可预览。</p>

    <h2 id="linux">Linux x86_64（Ubuntu / Debian / Fedora / openSUSE / RHEL）</h2>
    <ul>
      <li>AppImage：<a href="%s" target="_blank" rel="noopener">前往 GitHub Releases 下载最新 AppImage</a></li>
      <li>Debian / Ubuntu：<a href="%s" target="_blank" rel="noopener">前往 GitHub Releases 下载最新 .deb</a></li>
      <li>Fedora / openSUSE / RHEL：<a href="%s" target="_blank" rel="noopener">前往 GitHub Releases 下载最新 .rpm</a></li>
    </ul>
    <pre><code># 从 Releases 页下载对应版本附件后执行（将 <version> 替换为实际版本号）
chmod +x LWLabel_<version>_amd64.AppImage &amp;&amp; ./LWLabel_<version>_amd64.AppImage
sudo apt install ./LWLabel_<version>_amd64.deb
sudo dnf install ./LWLabel-<version>-1.x86_64.rpm</code></pre>
    <p><code>.deb</code> / <code>.rpm</code> 会安装 <code>/usr/bin/lwlabel-thumbnailer</code> 并注册 <code>application/x-lwlabel</code> MIME 类型，GNOME Files、Dolphin、Thunar 等文件管理器可直接显示 <code>.lw</code> 缩略图。便携版 AppImage 内含缩略图程序，但不会自行注册系统缩略图器。</p>

    <h2 id="web">Web 版（无需安装）</h2>
    <p>打开 <a href="%s" target="_blank" rel="noopener">demo.lwlabel.cn</a> 即可在浏览器里设计与打印标签，当前部署 v1.1.8 服务端完整版；也可将 <code>ghcr.io/guestxtc/lwlabel</code> 静态镜像部署到自己的服务器。功能范围与浏览器要求见 <a href="web.html">Web 版说明</a>。</p>

    <h2 id="server">服务端与 Docker 自托管</h2>
    <table>
      <thead><tr><th>镜像</th><th>用途</th><th>说明</th></tr></thead>
      <tbody>
        <tr><td><code>ghcr.io/guestxtc/lwlabel</code></td><td>静态 Web 设计器</td><td>Nginx 8080 端口，纯客户端运行</td></tr>
        <tr><td><code>ghcr.io/guestxtc/lwlabel-server</code></td><td>服务端完整版</td><td>8787 端口，提供设计器、REST API、CLI 与 SQLite 数据卷 <code>/app/data</code>；<code>/api/v1/health</code> 返回版本</td></tr>
      </tbody>
    </table>
    <pre><code>export LWLABEL_TOKEN=change-me
docker compose -f docker/compose.example.yml up -d</code></pre>
    <p>服务端需要管理员 Bearer Token（<code>LWLABEL_TOKEN</code>），可选 <code>LWLABEL_READONLY_TOKEN</code>、<code>LWLABEL_PRINTERS</code>、OIDC / LDAP 等配置；令牌以明文传输，请放在 Caddy / Nginx 等 TLS 反向代理之后。compose 示例见 <a href="%s" target="_blank" rel="noopener">docker/compose.example.yml</a>，环境变量见 <a href="%s" target="_blank" rel="noopener">packages/server/README.md</a>。</p>

    <h2 id="req">系统要求与浏览器</h2>
    <ul>
      <li><strong>Windows</strong>：Windows 10 / 11 x64；支持 ZPL 网络 9100、免驱 USB、蓝牙 SPP 与系统打印队列。</li>
      <li><strong>macOS</strong>：Apple Silicon 或 Intel；支持 <code>.lw</code> Quick Look 预览。</li>
      <li><strong>Linux</strong>：x86_64；官方构建在 Ubuntu 22.04 / 24.04 环境完成，提供 AppImage、deb 与 rpm。</li>
      <li><strong>Web</strong>：推荐使用较新版本的 Chrome / Edge；WebUSB 与 Web Bluetooth 直连需要 Chromium 内核浏览器并获用户授权，其他浏览器可通过系统打印对话框输出。</li>
      <li><strong>从源码构建</strong>：Node 24+、pnpm 10.30.3、Rust stable（含 rustfmt 与 clippy），各平台依赖见仓库 README。</li>
    </ul>

    <h2 id="update">更新机制与版本策略</h2>
    <ul>
      <li><strong>应用内更新</strong>：启动或手动检查时优先读取国内镜像 <code>https://lwlabel.cn/downloads/latest.json</code>，国内源不可达时自动回退到 GitHub 的 <code>releases/latest/download/latest.json</code>；发现新版本后后台自动下载带签名的安装包，下载完成后弹出确认，确认前不会安装或重启。</li>
      <li><strong>版本号规则</strong>：每次提交/发版补丁号加 1（<code>1.0.0 → 1.0.1 → … → 1.0.9 → 1.1.0</code>，不出现 <code>1.0.10</code>），同步更新 <code>package.json</code>、<code>Cargo.toml</code>、<code>Cargo.lock</code>、<code>THIRD-PARTY-LICENSES-RUST.md</code> 与对应的 release notes。</li>
      <li><strong>历史版本</strong>：全部发布记录在 <a href="changelog.html">更新日志</a> 与 <a href="%s/releases" target="_blank" rel="noopener">GitHub Releases</a>。</li>
    </ul>

    <h2 id="sign">代码签名、隐私与反馈</h2>
    <p><strong>Free code signing provided by SignPath.io, certificate by SignPath Foundation.</strong> 项目已申请 SignPath Foundation 免费代码签名：只有在本仓库 GitHub Actions 托管 runner 上构建、先经 <code>upload-artifact</code> 上传再由独立签名作业取回的安装包才会提交签名，每次签名都需人工审批；在签名启用前发布的安装包尚无代码签名。</p>
    <ul>
      <li>隐私政策：<a href="%sPRIVACY.md" target="_blank" rel="noopener">PRIVACY.md</a>——除非用户主动配置（AI 服务、数据源、打印服务器或更新检查），程序不会向其他联网系统传输信息。</li>
      <li>问题反馈：<a href="%s/issues" target="_blank" rel="noopener">GitHub Issues</a>；用户 QQ 群：69909136。</li>
      <li>从源码构建与测试门禁：见 <a href="%s" target="_blank" rel="noopener">README</a> 与 <a href="%s" target="_blank" rel="noopener">docs/development.md</a>。</li>
    </ul>
''' % (GH + "/releases/tag/v1.1.8", GITEE, DL_EXE, DEMO, DL_EXE, DL_MAC_ARM, DL_MAC_X64, DL_APPIMAGE, DL_DEB, DL_RPM, DEMO, GH_BLOB + "docker/compose.example.yml", GH_BLOB + "packages/server/README.md", GH, GH_BLOB, GH + "/issues", GH_BLOB + "README.md", GH_BLOB + "docs/development.md") + cta("还没决定？先看看它有哪些功能", "功能大全按模块整理了画布、排版、条码、批量、打印、AI 与自动化能力。") + '\n' + related([
        ("features.html", "功能大全：LWLabel 能做什么"),
        ("changelog.html", "更新日志：v1.1.8 与历史版本"),
        ("docs.html", "使用文档与帮助中心"),
    ]),
}


# --------------------------------------------------------------------------
# AI 助手
# --------------------------------------------------------------------------
AI = {
    "slug": "ai-assistant.html",
    "crumb": "AI 助手",
    "h1_short": "AI 助手",
    "title": "AI 助手 - 用一句话生成和修改标签的标签设计打印软件 | LWLabel",
    "desc": "LWLabel 内置 AI 助手：支持 DeepSeek、通义千问、Kimi、OpenAI 等在线模型与 LM Studio、Ollama 本地模型，受约束输出模板 JSON、结构化编辑与字段映射，经 schema、越界与重叠校验后才落到画布；桌面端内置 MCP 服务。",
    "keywords": "AI 标签设计,AI 生成标签,AI 标签设计软件,AI 标签打印,本地大模型标签设计,LM Studio 标签,Ollama 标签,MCP 标签打印,DeepSeek 标签设计,智能标签排版",
    "h1": "AI 助手：说一句话，把标签排好",
    "lead": "LWLabel 把大模型放进标签设计流程，但不让它直接乱动画布：模型只输出受约束的模板 JSON、结构化编辑操作或字段映射，经 schema、越界与重叠检查后才落到画布，并且每次编辑都能一步撤销。",
    "meta": ["更新于 2026-12-31", "在线模型 + 本地模型", "约 6 分钟阅读"],
    "crumbs": [("AI 助手", "ai-assistant.html")],
    "toc": [
        ("what", "一、AI 助手能做什么"),
        ("providers", "二、支持哪些模型"),
        ("local", "三、本地模型与数据隐私"),
        ("safety", "四、受约束的输出管线"),
        ("mcp", "五、内置 MCP 服务"),
        ("setup", "六、配置步骤"),
        ("faq", "七、常见问题"),
    ],
    "extra_ld": [{
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "LWLabel 的 AI 助手必须联网吗？", "acceptedAnswer": {"@type": "Answer", "text": "不必须。既可以配置 DeepSeek、通义千问、Kimi、OpenAI 等在线模型，也可以连接 LM Studio、Ollama 等本地模型，数据不出本机或内网。"}},
            {"@type": "Question", "name": "AI 生成的标签会直接改动画布吗？", "acceptedAnswer": {"@type": "Answer", "text": "模型只输出受约束的模板 JSON、结构化编辑或字段映射，必须经过 schema、越界与重叠检查，以及序列化与 ZPL 渲染校验后才会应用到画布，每次编辑支持一步撤销。"}},
            {"@type": "Question", "name": "API Key 存在哪里？", "acceptedAnswer": {"@type": "Answer", "text": "API Key 保存在操作系统凭据库中，不写入设计文件。"}},
            {"@type": "Question", "name": "可以接入自己的 AI 助手或本地工具吗？", "acceptedAnswer": {"@type": "Answer", "text": "可以。桌面端内置 MCP 服务，向本地 AI 助手提供标签设计、校验、补丁、导入导出与打印工具。"}},
        ]
    }],
    "body": '''
    <h2 id="what">一、AI 助手能做什么</h2>
    <ul>
      <li><strong>生成标签初稿</strong>：用自然语言描述标签尺寸、内容与用途（如「做一张 50×40 的仓库库位标签，含库位码二维码」），模型输出受约束的模板 JSON，校验后生成可编辑标签。</li>
      <li><strong>按指令局部修改</strong>：调整文字、位置、样式、字号或增删对象，模型输出<strong>结构化编辑操作</strong>，而不是重写整张标签。</li>
      <li><strong>字段映射</strong>：导入 Excel / CSV 后，让模型把模板变量对应到数据列，生成字段映射建议。</li>
      <li><strong>与手动编辑共存</strong>：AI 只是另一种编辑入口；所有对象仍是原生可编辑对象，可以继续手动拖拽、改属性、跑预检与导出 ZPL。</li>
    </ul>

    <h2 id="providers">二、支持哪些模型</h2>
    <table>
      <thead><tr><th>类别</th><th>服务商 / 运行时</th><th>接入方式</th></tr></thead>
      <tbody>
        <tr><td>在线模型</td><td>DeepSeek、通义千问（Qwen，DashScope 兼容模式）、SiliconFlow、OpenRouter、Kimi、智谱、OpenAI 等</td><td>选择服务商，填写 API Key 与模型名</td></tr>
        <tr><td>任意兼容接口</td><td>任何提供 OpenAI 兼容 <code>/v1</code> 接口的服务</td><td>填写 Base URL、API Key 与模型名</td></tr>
        <tr><td>本地运行时</td><td>LM Studio、Ollama</td><td>启动本地服务，把 Base URL 指向本机地址</td></tr>
        <tr><td>向量模型（可选）</td><td>独立配置的嵌入 / 向量模型</td><td>与对话模型分开配置</td></tr>
      </tbody>
    </table>
    <p>支持流式输出、自动回退供应商、token 用量估算，便于在多个模型间切换或控制成本。</p>

    <h2 id="local">三、本地模型与数据隐私</h2>
    <ul>
      <li><strong>数据不出本机</strong>：使用 LM Studio 或 Ollama 时，标签内容与提示词只在本机或内网服务之间传递，无需把设计数据发给云端。</li>
      <li><strong>凭据安全</strong>：API Key 存入操作系统凭据库，不随 <code>.lw</code> 设计文件保存或传播。</li>
      <li><strong>按需启用</strong>：不配置 AI 服务时，软件完全离线可用，不会主动向任何 AI 服务发送数据。</li>
      <li><strong>选型建议</strong>：本地 7B–14B 级别模型即可胜任模板生成与字段映射；需要复杂排版推理时可换在线大模型，再回到本地继续编辑。</li>
    </ul>

    <h2 id="safety">四、受约束的输出管线</h2>
    <p>标签是打印到纸上的生产文件，AI 输出必须可校验、可回退。LWLabel 的处理流程是：</p>
    <ol>
      <li><strong>受限输出</strong>：系统提示与工具 schema 限定模型只能输出模板 JSON、结构化编辑操作或字段映射。</li>
      <li><strong>Schema 校验</strong>：检查对象类型、字段、尺寸、密度与必需属性。</li>
      <li><strong>越界与重叠检查</strong>：检查对象是否超出标签边界、是否相互遮挡。</li>
      <li><strong>序列化与 ZPL 渲染校验</strong>：确认设计可以正常生成 ZPL / TSPL 指令。</li>
      <li><strong>应用到画布</strong>：全部通过后才写入画布；每次 AI 编辑都可一步撤销，未通过校验的改动不会进入设计。</li>
    </ol>

    <h2 id="mcp">五、内置 MCP 服务</h2>
    <p>桌面端内置 <strong>MCP（Model Context Protocol）服务</strong>，把以下能力以工具形式暴露给本地 AI 助手或支持 MCP 的客户端：</p>
    <ul>
      <li>标签设计读取与修改（结构化补丁）、标签校验与预检；</li>
      <li>导入 / 导出（ZPL、PDF、PNG 等）与模板信息查询；</li>
      <li>调用本机打印机与打印队列发起打印。</li>
    </ul>
    <p>这样你可以继续使用自己习惯的 AI 客户端，由它调用 LWLabel 完成标签设计与打印，而不是被锁在某个聊天窗口里。</p>

    <h2 id="setup">六、配置步骤</h2>
    <ol>
      <li>打开 LWLabel，进入<strong>设置 → AI 助手</strong>。</li>
      <li>选择服务商预设，或选择「OpenAI 兼容」自定义 <strong>Base URL</strong>（LM Studio 默认形如 <code>http://localhost:1234/v1</code>，Ollama 形如 <code>http://localhost:11434/v1</code>）。</li>
      <li>填写 <strong>API Key</strong>（本地模型可留空）与<strong>模型名称</strong>。</li>
      <li>按需单独配置向量模型；点击测试连接，确认可用。</li>
      <li>回到画布打开 AI 助手面板，用自然语言描述需求；检查生成结果并继续手动微调。</li>
    </ol>
    <div class="callout"><strong>提示：</strong>AI 生成后仍建议运行打印预检并做首件校验，尤其是含 GS1 / UDI、条码校验位或极小字号的标签。</div>

    <h2 id="faq">七、常见问题</h2>
    <h3>AI 助手必须联网吗？</h3>
    <p>不必须。在线模型需要网络；连接 LM Studio / Ollama 等本地模型时完全离线，数据不出本机。</p>
    <h3>AI 会直接改坏我的标签吗？</h3>
    <p>模型输出必须通过 schema、越界与重叠检查以及 ZPL 渲染校验才会写入画布，且每次编辑可一步撤销。</p>
    <h3>API Key 会被写进设计文件吗？</h3>
    <p>不会。API Key 存在系统凭据库中，<code>.lw</code> 设计文件只保存标签内容与编辑设置。</p>
    <h3>支持哪些本地模型？</h3>
    <p>任何能在 LM Studio 或 Ollama 中提供 OpenAI 兼容 <code>/v1</code> 接口的模型都可以接入，例如 Qwen 等通用与代码模型。</p>
''' + cta("试试让 AI 帮你排第一张标签", "先在 Web 版体验设计器，或下载桌面版接入在线 / 本地模型与 MCP。") + '\n' + related([
        ("features.html", "功能大全：LWLabel 能做什么"),
        ("guide-zpl-label-design.html", "ZPL 标签设计入门：从 ^XA 到可编辑的 ZPL 源码"),
        ("docs.html", "使用文档与帮助中心"),
    ]),
}


# --------------------------------------------------------------------------
# 打印机兼容
# --------------------------------------------------------------------------
PRINTERS = {
    "slug": "printers.html",
    "crumb": "打印机兼容",
    "h1_short": "打印机兼容",
    "title": "支持哪些标签打印机 - ZPL / TSPL 直发、30 款设备档案与打印诊断 | LWLabel",
    "desc": "LWLabel 支持 Zebra（ZPL）、TSC 与启锐 QR-588（TSPL）、EPL/EPL2、CPCL 与任意系统打印队列；内置 30 款打印机档案，覆盖网络 9100、免驱 USB、蓝牙 SPP、WebUSB / Web Bluetooth，并提供测试页、校准、打印机医生与打印预检。",
    "keywords": "标签打印机软件,ZPL 打印软件,TSPL 打印软件,标签打印机连接,启锐 QR-588,标签打印机驱动,打印机校准,标签打印预检,热敏标签打印机,条码打印机软件",
    "h1": "支持哪些标签打印机",
    "lead": "Zebra 用 ZPL、TSC 与启锐 QR-588 用 TSPL，其他品牌走系统打印队列——LWLabel 按机型能力自动选择原生指令、RAW 透传或 GDI 位图通道，并内置 30 款设备档案、测试页、校准与诊断工具。",
    "meta": ["更新于 2026-12-31", "当前版本 v1.1.8", "约 7 分钟阅读"],
    "crumbs": [("打印机兼容", "printers.html")],
    "toc": [
        ("channels", "一、三条打印通道"),
        ("protocols", "二、协议与连接方式"),
        ("profiles", "三、内置 30 款打印机档案"),
        ("verify", "四、兼容状态怎么标注"),
        ("tools", "五、预检、校准与打印机医生"),
        ("choose", "六、怎么选通道"),
    ],
    "extra_ld": [{
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "LWLabel 支持哪些标签打印机？", "acceptedAnswer": {"@type": "Answer", "text": "支持 Zebra（ZPL）、TSC、启锐 QR-588（TSPL）等热敏机型原生指令直发，也支持 EPL / EPL2、CPCL 与 GDI 位图通道；其他品牌只要安装系统驱动即可通过系统打印队列输出。内置 30 款打印机档案，可按驱动名、队列名与 USB VID 匹配。"}},
            {"@type": "Question", "name": "没有安装打印机驱动可以用 LWLabel 吗？", "acceptedAnswer": {"@type": "Answer", "text": "Windows 支持 USB Printer Class 免驱直连并 RAW 输出，也支持蓝牙 SPP 串口与网络 9100；也可以先安装通用驱动走系统打印队列。"}},
            {"@type": "Question", "name": "LWLabel 如何保证打印位置准确？", "acceptedAnswer": {"@type": "Answer", "text": "提供按目标 DPI 的整数点阵测试页、原生 ZPL / TSPL 传感器校准、手动测量回填与按设备保存的软件偏移，并可运行打印机医生诊断队列、网络、档案、通道与协议状态。"}},
        ]
    }],
    "body": '''
    <h2 id="channels">一、三条打印通道</h2>
    <table>
      <thead><tr><th>通道</th><th>工作方式</th><th>适用场景</th></tr></thead>
      <tbody>
        <tr><td><strong>原生指令</strong></td><td>由 LWLabel 直接生成 ZPL / TSPL / EPL / CPCL 指令发送给打印机</td><td>Zebra、TSC、启锐 QR-588 等支持对应指令集的热敏 / 热转印机型，速度与清晰度最佳</td></tr>
        <tr><td><strong>RAW 字节透传</strong></td><td>把完整指令流或位图流原样送到打印队列或端口</td><td>Windows 免驱 USB、蓝牙 SPP、网络 9100、服务端打印队列</td></tr>
        <tr><td><strong>GDI 位图</strong></td><td>把标签渲染成按目标 DPI 的位图，通过系统驱动打印</td><td>任意已安装驱动的打印机（办公激光、喷墨、便携标签机等）</td></tr>
      </tbody>
    </table>
    <p>同一份标签在 203 dpi 与 300 dpi、桌面端与产线机之间使用同一套对象与 DPI 引擎，输出结果一致；打印份数统一作用于所有打印机与所有通道。</p>

    <h2 id="protocols">二、协议与连接方式</h2>
    <ul>
      <li><strong>指令集</strong>：ZPL II（Zebra 等）、TSPL（TSC、启锐 QR-588 等）、EPL / EPL2、CPCL，以及任意系统驱动。</li>
      <li><strong>网络</strong>：TCP 9100 直发 ZPL / TSPL，可回读打印机状态；服务端版本可把局域网打印机加入打印队列供浏览器或 API 调用。</li>
      <li><strong>USB 直连</strong>：Windows 通过 USB Printer Class（usbprint）枚举并 RAW 输出，无需厂商驱动或打印队列。</li>
      <li><strong>蓝牙</strong>：自动识别已配对的蓝牙 SPP 虚拟 COM 口，支持状态回读。</li>
      <li><strong>浏览器直连</strong>：Web 版在 Chromium 浏览器中支持 WebUSB / Web Bluetooth 配对直连，BLE 大分块失败时自动降级。</li>
      <li><strong>系统打印队列</strong>：任何装好驱动的打印机都可走操作系统打印对话框输出，Web 版同样可用。</li>
    </ul>

    <h2 id="profiles">三、内置 30 款打印机档案</h2>
    <p>打印机档案记录 DPI、最大打印宽度、指令集、切刀 / 剥离、RFID 能力与匹配模式（驱动名、队列名、USB VID）。0.0.95 起在原有 10 款基础上扩充到 30 款，下表列出部分较新收录机型：</p>
    <table>
      <thead><tr><th>品牌</th><th>内置档案（部分机型）</th><th>常用指令集</th></tr></thead>
      <tbody>
        <tr><td>启锐 QIRUI</td><td>QR-588（50×40、100×70 常用规格）</td><td>TSPL（USB 直连）</td></tr>
        <tr><td>Zebra</td><td>ZD421、ZT231、ZT421、GK420T 等</td><td>ZPL II</td></tr>
        <tr><td>TSC</td><td>TA210、TE310、TTP-345、ML-241 等</td><td>TSPL</td></tr>
        <tr><td>Godex</td><td>G530、RT730i、EZ2250i 等</td><td>EZPL（类 ZPL）</td></tr>
        <tr><td>Honeywell</td><td>PC42d、PM45a 等</td><td>视机型（ZPL / EPL / DPL 等）</td></tr>
        <tr><td>芯烨 Xprinter</td><td>XP-470B、XP-460B、XP-420B 等</td><td>视机型（TSPL / ZPL 等）</td></tr>
        <tr><td>佳博 Gprinter</td><td>GP-1324D 等</td><td>TSPL 等</td></tr>
        <tr><td>汉印 HPRT</td><td>SL42、N41 等</td><td>TSPL 等</td></tr>
        <tr><td>得力 Deli</td><td>DL-888D 等</td><td>TSPL 等</td></tr>
      </tbody>
    </table>
    <p class="sec-note">档案可在「打印机医生 → 设备兼容表」中搜索、按厂商筛选，并查看该机型在 203 / 300 / 406 / 600 DPI 与原生 / RAW / GDI 三通道下的兼容矩阵。实际可用指令集以具体硬件与固件为准。</p>

    <h2 id="verify">四、兼容状态怎么标注</h2>
    <div class="callout"><strong>诚实标注：</strong>只有「固定样张出纸 + 条码扫码 + 定位偏差」三项真实记录全部通过的机型才会标记为「已验证」。目前仅启锐 QR-588 登记了 50×40 与 100×70 出纸的部分验证记录（C1 通过，扫码与定位待补测），其余机型如实显示「规格支持」或「待真机验证」，不虚标兼容。</div>
    <p>这不会限制你使用其他机型：内置档案用于自动带出默认参数与能力提醒，未收录的机型可手动选择协议、DPI 与端口，或直接走系统打印队列；也可以在打印机医生里按驱动名、队列名或 USB VID 匹配到相近档案后手动校准偏移。</p>

    <h2 id="tools">五、预检、校准与打印机医生</h2>
    <ul>
      <li><strong>测试页</strong>：按目标 DPI 输出整数点阵测试页并生成 SVG 预览，便于核对比例与清晰度。</li>
      <li><strong>一键校准</strong>：发送原生 ZPL / TSPL 传感器校准指令，或打印标尺样张后手动测量回填；软件偏移按设备保存并同时应用到本地与网络打印。</li>
      <li><strong>打印机医生</strong>：诊断打印队列、网络连通性、设备档案匹配、通道、校准状态、软件偏移与协议状态解析；切刀、剥离器、RFID 未声明的档案会给出说明并禁用对应控件。</li>
      <li><strong>打印预检</strong>：越界、裁切、空内容、变量未绑定、条码校验、字体、对比度与反白 / 深色背景条码警告，提供一键修复并回跳定位。</li>
      <li><strong>首件校验与防重码</strong>：大批量前先打首件并核对，重复码检测避免批量错误。</li>
      <li><strong>队列与重印</strong>：统一作业队列、历史、打印失败分类诊断；ZPL、TSPL 位图流、GDI 位图与原始字节作业都可按原格式重印。</li>
    </ul>

    <h2 id="choose">六、怎么选通道</h2>
    <ol>
      <li>先确认打印机支持的指令集与 DPI（常见 203 dpi ≈ 8 dot/mm，300 dpi ≈ 12 dot/mm）。</li>
      <li>Zebra 等 ZPL 机型优先网络 9100 或 USB 原生 ZPL；TSC / 启锐等 TSPL 机型选内置 TSPL 直发。</li>
      <li>没有安装驱动、需要免驱 USB 或蓝牙串口时，选 USB / 蓝牙 RAW 通道。</li>
      <li>办公打印机、便携标签机或其他品牌，安装系统驱动后走系统打印队列（GDI 位图）。</li>
      <li>首次使用先打测试页并校准偏移，再跑一次打印预检与首件校验。</li>
    </ol>
''' + cta("下载 LWLabel，连上你的打印机试试", "内置 30 款打印机档案与测试页，装好即可打印；也可以先在 Web 版体验排版。") + '\n' + related([
        ("features.html", "功能大全：LWLabel 能做什么"),
        ("guide-zpl-label-design.html", "ZPL 标签设计入门：坐标、命令与可视化编辑"),
        ("download.html", "下载 LWLabel v1.1.8（Windows / macOS / Linux / Web）"),
    ]),
}


# --------------------------------------------------------------------------
# Web 版
# --------------------------------------------------------------------------
WEB = {
    "slug": "web.html",
    "crumb": "Web 版",
    "h1_short": "Web 版",
    "title": "Web 版 LWLabel - 浏览器里直接设计和打印标签 | demo.lwlabel.cn",
    "desc": "打开 demo.lwlabel.cn 即可在浏览器中使用 LWLabel 标签设计打印软件 v1.1.8：拖拽排版、条码二维码、表格、打印预检、导出 PDF/PNG、系统打印与 WebUSB / Web Bluetooth 直连；也支持 Docker 自托管静态版与服务端完整版。",
    "keywords": "Web 标签设计,在线标签设计,在线标签打印,浏览器标签打印,免费在线标签制作,Web 标签设计软件,标签设计 Web 版,WebUSB 标签打印,Web Bluetooth 打印,LWLabel Web",
    "h1": "Web 版 LWLabel：打开浏览器就能设计标签",
    "lead": "无需安装，打开 demo.lwlabel.cn 即可使用与桌面端同源的标签设计器：拖拽排版、条码二维码、富文本、表格、打印预检与导出都在浏览器本地完成；需要局域网打印机或 REST API 时，可部署服务端完整版。",
    "meta": ["更新于 2026-12-31", "在线版本 v1.1.8", "约 5 分钟阅读"],
    "crumbs": [("Web 版", "web.html")],
    "schema_type": "WebPage",
    "toc": [
        ("try", "一、在线体验"),
        ("what", "二、Web 版能做什么"),
        ("diff", "三、桌面版与 Web 版区别"),
        ("selfhost", "四、自托管：静态版与服务端"),
        ("browser", "五、浏览器与打印说明"),
    ],
    "body": '''
    <div class="article-cta" style="margin-top:0">
      <h3>在线体验 LWLabel Web 版</h3>
      <p>demo.lwlabel.cn · 当前部署 v1.1.8 服务端完整版 · 打开即用</p>
      <a class="btn btn-white" href="https://demo.lwlabel.cn" target="_blank" rel="noopener">打开 Web 版 →</a>
      <a class="btn btn-line" href="download.html">下载桌面版</a>
    </div>

    <h2 id="try">一、在线体验</h2>
    <ol>
      <li>打开 <a href="https://demo.lwlabel.cn" target="_blank" rel="noopener">https://demo.lwlabel.cn</a>。</li>
      <li>从新建标签向导选择常用规格或自定义宽高、分辨率，也可以从内置模板开始。</li>
      <li>从左侧拖入文本、条码、二维码、表格与图片，在右侧属性面板编辑内容与样式。</li>
      <li>运行打印预检，选择系统打印、浏览器直连设备或导出 PDF / PNG / ZPL。</li>
    </ol>

    <h2 id="what">二、Web 版能做什么</h2>
    <ul>
      <li><strong>同源设计器</strong>：与桌面版共用同一套画布、对象模型、条码引擎与 DPI 引擎，模板可在桌面与 Web 间互通。</li>
      <li><strong>完整排版能力</strong>：文本盒与富文本、表格对象（拖内线调列宽行高、合并拆分单元格）、28 种条码与二维码、矢量图标、多页标签与行 × 列拼版。</li>
      <li><strong>数据与模板</strong>：导入 CSV / Excel、绑定变量与序列号、批量打印；云端模板库与本地模板文件夹（Chrome / Edge 支持本地文件夹授权）。</li>
      <li><strong>打印预检与导出</strong>：越界、裁切、变量未绑定、条码校验与一键修复；导出 PDF、PNG、ZPL / PRN。</li>
      <li><strong>打印输出</strong>：走浏览器「系统打印」对话框（由操作系统驱动输出），或通过 WebUSB / Web Bluetooth 在浏览器里直连支持的打印机。</li>
      <li><strong>移动端可用</strong>：手机与平板浏览器自适应，触屏平移缩放、卡片化组件库与打印三步向导。</li>
    </ul>

    <h2 id="diff">三、桌面版与 Web 版区别</h2>
    <table>
      <thead><tr><th>能力</th><th>桌面版（Windows / macOS / Linux）</th><th>Web 版</th></tr></thead>
      <tbody>
        <tr><td>运行方式</td><td>本地安装，完全离线运行</td><td>浏览器访问（官方演示站或自托管）</td></tr>
        <tr><td>原生 ZPL / TSPL 直发</td><td>支持网络 9100、USB 直连、蓝牙 SPP、系统队列</td><td>系统打印队列；Chromium 下支持 WebUSB / Web Bluetooth 直连</td></tr>
        <tr><td>服务端打印</td><td>可连接到自建服务端队列</td><td>演示站（服务端版）可由服务器转发到局域网 ZPL 打印机</td></tr>
        <tr><td>AI 助手</td><td>在线模型 + LM Studio / Ollama 本地模型 + 内置 MCP 服务</td><td>由浏览器网络环境与所配置的模型接口决定</td></tr>
        <tr><td>文件关联与系统预览</td><td>支持 .lw / .prn / .xtc 打开，资源管理器 / Quick Look / 缩略图预览</td><td>通过浏览器打开、下载设计文件</td></tr>
        <tr><td>本地模板文件夹</td><td>原生目录选择，递归读取 .lw / .json</td><td>Chrome / Edge 通过本地文件夹权限访问</td></tr>
        <tr><td>移动端触控</td><td>—</td><td>针对手机 / 平板优化</td></tr>
      </tbody>
    </table>

    <h2 id="selfhost">四、自托管：静态版与服务端</h2>
    <table>
      <thead><tr><th>形态</th><th>镜像</th><th>说明</th></tr></thead>
      <tbody>
        <tr><td>静态 Web 设计器</td><td><code>ghcr.io/guestxtc/lwlabel</code></td><td>Nginx 8080 端口，纯客户端运行，无后端与数据存储</td></tr>
        <tr><td>服务端完整版</td><td><code>ghcr.io/guestxtc/lwlabel-server</code></td><td>8787 端口：设计器 + REST API + CLI + SQLite 数据卷 <code>/app/data</code>，可访问局域网 ZPL 网络打印机；<code>/api/v1/health</code> 返回当前版本</td></tr>
      </tbody>
    </table>
    <pre><code>export LWLABEL_TOKEN=change-me
docker compose -f docker/compose.example.yml up -d</code></pre>
    <p>服务端使用 Bearer Token 鉴权（<code>LWLABEL_TOKEN</code> 管理员令牌，可选 <code>LWLABEL_READONLY_TOKEN</code> 只读令牌），并支持打印集群、SSO（OIDC / LDAP）、RBAC、审计与模板治理。令牌以明文传输，请务必部署在 Caddy / Nginx 等 TLS 反向代理之后。部署细节见 <a href="docs.html">使用文档</a> 与仓库内 <code>docker/compose.example.yml</code>。</p>

    <h2 id="browser">五、浏览器与打印说明</h2>
    <ul>
      <li>推荐使用较新版本的 <strong>Chrome / Edge</strong>；Firefox 与 Safari 可使用设计与系统打印，但 WebUSB / Web Bluetooth 直连依赖浏览器支持。</li>
      <li>首次使用 WebUSB / Web Bluetooth 打印时，浏览器会弹出设备授权窗口，由用户手动选择打印机。</li>
      <li>如果浏览器无法直连打印机，选择「系统打印」，在系统打印对话框中完成输出即可。</li>
      <li>Web 版不会在未经你操作的情况下上传设计文件；使用在线 AI 服务或云模板时会按对应功能发送所需数据。</li>
    </ul>
''' + cta("想要离线、原生直发与 AI 本地模型？下载桌面版", "桌面版完全离线运行，支持原生 ZPL / TSPL / RAW 通道、打印机校准与内置 MCP 服务。") + '\n' + related([
        ("printers.html", "支持哪些标签打印机：通道、机型与校准"),
        ("ai-assistant.html", "AI 助手：在线模型、本地模型与 MCP"),
        ("download.html", "下载 LWLabel v1.1.8"),
    ]),
}


# --------------------------------------------------------------------------
# 使用文档
# --------------------------------------------------------------------------
DOCS = {
    "slug": "docs.html",
    "crumb": "使用文档",
    "h1_short": "使用文档",
    "title": "使用文档与帮助中心 - LWLabel 标签设计打印软件",
    "desc": "LWLabel 使用文档导航：快速入门、ZPL 与批量打印教程、功能大全、打印机兼容、AI 助手、Web 版、开发者 API / CLI / Docker 部署、合规模板与版本更新，一页找到所需资料。",
    "keywords": "LWLabel 文档,LWLabel 教程,标签设计软件教程,标签打印软件使用说明,ZPL 教程,Excel 批量打印标签教程,标签软件 API 文档,LWLabel 帮助",
    "h1": "使用文档与帮助中心",
    "lead": "无论你是第一次安装，还是要接入 ERP、写脚本调用 API 或准备合规审计，都可以从下面找到对应的教程与参考。",
    "meta": ["更新于 2026-12-31", "对应版本 v1.1.8"],
    "crumbs": [("使用文档", "docs.html")],
    "schema_type": "CollectionPage",
    "toc": [
        ("start", "快速入门"),
        ("learn", "教程与知识库"),
        ("topics", "功能专题"),
        ("dev", "开发者与部署"),
        ("compliance", "合规、模板与版本"),
        ("help", "获取帮助"),
    ],
    "body": '''
    <h2 id="start">快速入门</h2>
    <div class="doc-grid">
      <a class="doc-card" href="download.html"><b>1. 下载与安装</b><span>Windows、macOS、Linux 安装包，系统要求，静默安装与更新机制。</span><em>查看下载中心 →</em></a>
      <a class="doc-card" href="index.html#steps"><b>2. 四步上手</b><span>设置标签尺寸与分辨率 → 拖拽排版 → 绑定数据 → 预检并打印。</span><em>查看四步说明 →</em></a>
      <a class="doc-card" href="features.html#canvas"><b>3. 画布与对象</b><span>对象类型、图层、对齐参考线、表格编辑、多页与行 × 列拼版。</span><em>查看功能大全 →</em></a>
      <a class="doc-card" href="printers.html"><b>4. 连接打印机</b><span>选择原生 ZPL / TSPL、RAW 或系统队列通道，测试页、校准与诊断。</span><em>查看打印机兼容 →</em></a>
    </div>

    <h2 id="learn">教程与知识库</h2>
    <div class="doc-grid">
      <a class="doc-card" href="guide-zpl-label-design.html"><b>ZPL 标签设计入门</b><span>理解 ZPL II 坐标与核心命令，用发件标签示例演示导入、预览与可视化编辑。</span><em>阅读指南 →</em></a>
      <a class="doc-card" href="guide-excel-batch-label-print.html"><b>Excel 批量标签打印教程</b><span>准备数据、映射字段、序列号与日期、打印预检，直发 ZPL / TSPL 或导出 PDF。</span><em>阅读教程 →</em></a>
      <a class="doc-card" href="template-migration.html"><b>标签模板迁移指南</b><span>从 ZPL、.ddl / .xtc 与通用 XML 到 LWLabel 的迁移步骤、检查清单与选型建议。</span><em>阅读指南 →</em></a>
      <a class="doc-card" href="changelog.html"><b>更新日志</b><span>v1.1.8 与历史各版本的变更要点。</span><em>查看更新 →</em></a>
    </div>

    <h2 id="topics">功能专题</h2>
    <div class="doc-grid">
      <a class="doc-card" href="features.html"><b>功能大全</b><span>画布、文字排版、条码、数据批量、打印、ZPL 迁移、AI、自动化与合规模块逐一说明。</span><em>查看功能 →</em></a>
      <a class="doc-card" href="ai-assistant.html"><b>AI 助手</b><span>在线模型与本地模型选型、受约束的输出管线、MCP 服务与配置步骤。</span><em>查看 AI 专题 →</em></a>
      <a class="doc-card" href="printers.html"><b>打印机兼容</b><span>三条打印通道、30 款设备档案、兼容状态标注、预检与打印机医生。</span><em>查看打印机专题 →</em></a>
      <a class="doc-card" href="web.html"><b>Web 版</b><span>在线体验 demo.lwlabel.cn、桌面版与 Web 版差异、Docker 自托管静态版与服务端。</span><em>查看 Web 版 →</em></a>
    </div>

    <h2 id="dev">开发者与部署</h2>
    <p>下列文档位于源码仓库的 <code>docs/</code> 与 <code>packages/</code> 目录，提供 GitHub 链接；国内访问可使用 <a href="%s" target="_blank" rel="noopener">Gitee 镜像</a> 的对应路径。</p>
    <div class="doc-grid">
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>README（总览与构建）</b><span>功能亮点、各平台构建命令、测试门禁、ZPL 覆盖率、版权与署名。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>开发指南 docs/development.md</b><span>本地开发环境、代码结构、测试与提交流程。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>ERP 与设备集成</b><span>REST API、CLI、OpenAPI、ERP 适配器与设备触发规则。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>XML 脚本 / Format 自动化协议</b><span>与外部系统通过 LWLabel XML 脚本与 Format 自动化脚本协议交换数据。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>WPS 加载项 docs/wps-addin.md</b><span>WPS 表格读取选区、本地桥 127.0.0.1:17878、安装与安全校验。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>打印通道 docs/printing-channels.md</b><span>ZPL / TSPL / RAW / GDI 通道、USB / 蓝牙 / 网络与队列行为。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>预检规则 docs/preflight-rules.md</b><span>越界、裁切、变量、条码、字体与对比度等预检规则说明。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>打印集群与高可用 docs/cluster-ha.md</b><span>服务端打印集群、监控与故障转移配置。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>RFID Gen2 docs/rfid-gen2.md</b><span>EPC 编解码、ZPL RFID 指令编排、天线位置向导与验证说明。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>服务端 packages/server/README.md</b><span>环境变量、LWLABEL_TOKEN、只读令牌、打印机、SSO 与数据卷。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>Docker Compose 示例</b><span>一键启动服务端完整版、数据卷与令牌配置。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>ZPL 命令覆盖 docs/zpl-coverage.md</b><span>225 条 ZPL II 命令的建模状态与分类统计。</span><em>GitHub →</em></a>
    </div>

    <h2 id="compliance">合规、模板与版本</h2>
    <div class="doc-grid">
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>GHS 化学品标签模板</b><span>推荐尺寸、字段绑定表、制作步骤与法规要素核对清单。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>21 CFR Part 11 证据包</b><span>版本与哈希、电子记录控制、IQ/OQ/PQ 清单与签署页模板。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>模板说明 docs/templates.md</b><span>标签模板结构、变量与导入导出约定。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>v1.1.8 发布说明</b><span>官网与 Gitee 国内直下镜像、应用内更新源切换，以及桌面端首启打印机设置向导。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>版本索引 VERSIONS.md</b><span>历史版本与主要变更摘要。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>隐私政策 PRIVACY.md</b><span>程序的数据处理与联网行为说明。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>许可证 LICENSE</b><span>MIT 许可证与上游 ZPLab 版权声明。</span><em>GitHub →</em></a>
      <a class="doc-card" href="%s" target="_blank" rel="noopener"><b>署名与修改声明 NOTICE.md</b><span>上游项目署名、本版本修改范围与分发要求。</span><em>GitHub →</em></a>
    </div>

    <h2 id="help">获取帮助</h2>
    <ul>
      <li>常见问题：<a href="index.html#faq">官网 FAQ</a>（是否免费、支持打印机、旧模板导入、Excel 批量、AI 离线、Web 版、macOS / Linux、模板迁移）。</li>
      <li>问题反馈与功能建议：<a href="%s/issues" target="_blank" rel="noopener">GitHub Issues</a>。</li>
      <li>用户 QQ 群：69909136。</li>
      <li>源码与发布：<a href="%s" target="_blank" rel="noopener">GitHub</a> · <a href="%s" target="_blank" rel="noopener">Gitee 镜像</a>。</li>
    </ul>
''' % (GITEE, GH_BLOB + "README.md", GH_BLOB + "docs/development.md", GH_BLOB + "docs/erp-device-integration.md", GH_BLOB + "docs/btxml-com.md", GH_BLOB + "docs/wps-addin.md", GH_BLOB + "docs/printing-channels.md", GH_BLOB + "docs/preflight-rules.md", GH_BLOB + "docs/cluster-ha.md", GH_BLOB + "docs/rfid-gen2.md", GH_BLOB + "packages/server/README.md", GH_BLOB + "docker/compose.example.yml", GH_BLOB + "docs/zpl-coverage.md", GH_BLOB + "docs/compliance/ghs-label-template.md", GH_BLOB + "docs/compliance/part11-evidence-pack.md", GH_BLOB + "docs/templates.md", GH_BLOB + "docs/release-notes-v1.1.8.md", GH_BLOB + "VERSIONS.md", GH_BLOB + "PRIVACY.md", GH_BLOB + "LICENSE", GH_BLOB + "NOTICE.md", GH, GH, GITEE) + cta() + '\n' + related([
        ("changelog.html", "更新日志：每个版本改了什么"),
        ("features.html", "功能大全：LWLabel 能做什么"),
        ("sitemap.html", "网站地图：全部页面索引"),
    ]),
}


# --------------------------------------------------------------------------
# 关于
# --------------------------------------------------------------------------
ABOUT = {
    "slug": "about.html",
    "crumb": "关于 LWLabel",
    "h1_short": "关于 LWLabel",
    "title": "关于 LWLabel - 开源免费的标签设计打印软件（MIT）",
    "desc": "LWLabel 是基于开源 ZPLab 项目二次开发的标签设计打印软件，MIT 许可、Tauri 2 + React + Rust 构建，支持 Windows / macOS / Linux / Web 与 36 种界面语言，遵循 SignPath 代码签名策略并重视隐私与合规。",
    "keywords": "关于 LWLabel,LWLabel 开源,MIT 标签设计软件,ZPLab,Tauri 标签软件,开源标签打印软件,免费商用标签软件",
    "h1": "关于 LWLabel",
    "lead": "LWLabel 是一款开源免费、可商用的标签设计打印软件：把可视化排版、条码二维码、批量数据、ZPL / TSPL 原生打印与 AI 助手放进同一套工作流，让工厂、仓库与开发者都能用得起、改得动。",
    "meta": ["更新于 2026-12-31", "当前版本 v1.1.8", "MIT License"],
    "crumbs": [("关于 LWLabel", "about.html")],
    "schema_type": "AboutPage",
    "extra_ld": [{
        "@type": "Organization",
        "@id": "https://lwlabel.cn/#org",
        "name": "LWLabel",
        "url": "https://lwlabel.cn/",
        "logo": "https://lwlabel.cn/assets/logo.png",
        "description": "LWLabel 开源免费标签设计打印软件",
        "sameAs": [GH, GITEE],
    }],
    "toc": [
        ("position", "一、项目定位"),
        ("license", "二、开源许可与上游署名"),
        ("tech", "三、技术栈与版本"),
        ("sign", "四、代码签名策略"),
        ("privacy", "五、隐私与商标"),
        ("community", "六、社区与支持"),
    ],
    "body": '''
    <h2 id="position">一、项目定位</h2>
    <p>市面上的商业标签软件功能成熟，但授权按席位 / 年订阅计费、闭源且多绑定 Windows。LWLabel 想做的是<strong>开源免费、轻量可控、对开发者友好</strong>的替代选择：</p>
    <ul>
      <li><strong>零授权成本</strong>：MIT 许可，个人与企业均可免费使用、修改、自建与商用。</li>
      <li><strong>离线优先</strong>：桌面端完全离线运行，数据留在本机；AI 既可接在线模型，也可接 LM Studio / Ollama 本地模型。</li>
      <li><strong>协议直发</strong>：ZPL II、TSPL、EPL / EPL2、CPCL 原生指令与 RAW / GDI 三通道，减少驱动带来的位置与字体偏差。</li>
      <li><strong>可扩展</strong>：桌面端内置 MCP 服务，服务端提供 REST API、CLI、热文件夹、ERP 适配器与 WPS 加载项，可嵌入 ERP / MES / WMS。</li>
    </ul>

    <h2 id="license">二、开源许可与上游署名</h2>
    <p>LWLabel 是基于开源项目 <strong>ZPLab</strong>（作者 u8array，MIT 许可）的二次开发版本，而不是从零重写：</p>
    <ul>
      <li>原始版权声明保留在仓库 <a href="%sLICENSE" target="_blank" rel="noopener">LICENSE</a> 中（<code>Copyright (c) 2026 u8array</code>），该文件未被修改；</li>
      <li><a href="%sNOTICE.md" target="_blank" rel="noopener">NOTICE.md</a> 记录了修改声明；构建产物内附带 <code>LICENSE</code>、<code>NOTICE.md</code> 与第三方许可文件；</li>
      <li>本版本的打印管线（TSPL 直发器、系统字体打印、打印队列）、独立表格对象、文本排版与 TrueType 轮廓、<code>.ddl</code> / <code>.xtc</code> 导入、服务端 / CLI / MCP / WPS 集成、合规与生产工具、桌面布局与官网，均由本版本作者完成，<strong>并非上游作者的工作</strong>。</li>
      <li>对外描述建议写明「基于开源 ZPLab 项目（MIT）二次开发」。</li>
    </ul>

    <h2 id="tech">三、技术栈与版本</h2>
    <ul>
      <li><strong>架构</strong>：Tauri 2 + React + Rust（桌面端），同一份前端同时构建为 Web 版与服务端版；<code>@lwlabel/server</code> 提供 REST API、CLI 与 OpenAPI。</li>
      <li><strong>平台</strong>：Windows 10/11 x64、macOS（Apple Silicon / Intel）、Linux x86_64（AppImage / deb / rpm）、Web。</li>
      <li><strong>语言与主题</strong>：36 种界面语言（含阿拉伯语、希伯来语、波斯语 RTL；不提供日语），浅色 / 深色 / 绿色 / 蓝色四套主题。</li>
      <li><strong>当前版本</strong>：v1.1.8（2026-12-31），国内直下镜像见 <a href="https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe" target="_blank" rel="noopener">lwlabel.cn/downloads</a> 与 <a href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8" target="_blank" rel="noopener">Gitee 发行版</a>，并同步发布于 <a href="%s/releases/tag/v1.1.8" target="_blank" rel="noopener">GitHub Releases</a>；版本历史见 <a href="changelog.html">更新日志</a>。</li>
      <li><strong>官网与演示</strong>：官网 lwlabel.cn（纯静态站点，源码在仓库 <code>website/</code>）；标签 Web 版在 demo.lwlabel.cn。</li>
      <li><strong>容器镜像</strong>：<code>ghcr.io/guestxtc/lwlabel</code>（静态 Web 设计器）与 <code>ghcr.io/guestxtc/lwlabel-server</code>（服务端完整版）。</li>
    </ul>

    <h2 id="sign">四、代码签名策略</h2>
    <p><strong>Free code signing provided by SignPath.io, certificate by SignPath Foundation.</strong></p>
    <ul>
      <li>项目已申请 SignPath Foundation 免费代码签名；启用后，Windows 安装包由 SignPath Foundation 免费签名。</li>
      <li>只有在本仓库 GitHub Actions 的 GitHub 托管 runner（<code>windows-latest</code>）上构建、并先经 <code>upload-artifact</code> 上传再由独立签名作业取回的产物才会提交签名。</li>
      <li>每次签名请求都需要人工审批；未通过签名验证的产物不会附到 Release。</li>
      <li><strong>Authors / Committers</strong>：GuestXTC（开发、构建、测试并提交签名请求）；<strong>Reviewers</strong>：GuestXTC（审核外部贡献）；<strong>Approvers</strong>：GuestXTC（在 SignPath 门户逐次批准或拒绝签名请求）。</li>
      <li>签名策略：<code>release-signing</code>（正式版，人工审批）与 <code>test-signing</code>（测试签名）。</li>
      <li>本地与内网构建不走 SignPath，可使用 <code>scripts/sign-windows.ps1</code> 自签名；目标机器需先导入 <code>LWLabel-selfsigned.cer</code> 到「受信任的根证书颁发机构」。</li>
    </ul>

    <h2 id="privacy">五、隐私与商标</h2>
    <ul>
      <li><strong>隐私</strong>：除非用户主动配置或请求（AI 服务、数据源、打印服务器、lwlabel.cn / GitHub 更新检查等），程序不会向其他联网系统传输信息，详见 <a href="%sPRIVACY.md" target="_blank" rel="noopener">PRIVACY.md</a>。API Key 存入系统凭据库。</li>
      <li><strong>商标</strong>：LWLabel 为独立开源项目，与页面或文档中提及的任何第三方公司、品牌或产品均无关联，亦未获得其赞助、授权或背书。ZPL、TSPL、EPL、CPCL 及相关指令集名称仅用于说明兼容的打印协议或语言；Zebra、TSC、启锐（QIRUI）等品牌与产品名称归各自商标所有者所有，提及这些名称仅出于硬件兼容说明目的。其他品牌与商标同样归各自所有者。</li>
      <li><strong>合规工具</strong>：提供 Part 11 证据包模板、GHS 标签模板、审计哈希链与电子签名等工具，但最终合规责任由使用方按其质量与法规体系确认。</li>
    </ul>

    <h2 id="community">六、社区与支持</h2>
    <ul>
      <li>源码与问题反馈：<a href="%s" target="_blank" rel="noopener">GitHub 仓库</a> / <a href="%s/issues" target="_blank" rel="noopener">GitHub Issues</a>；国内镜像：<a href="%s" target="_blank" rel="noopener">Gitee</a>。</li>
      <li>用户 QQ 群：69909136。</li>
      <li>如果 LWLabel 为你节省了时间，欢迎在仓库 README 页通过微信扫码请作者喝咖啡（赞助完全自愿，不影响任何功能）。</li>
      <li>更多内容：<a href="features.html">功能大全</a> · <a href="docs.html">使用文档</a> · <a href="changelog.html">更新日志</a> · <a href="sitemap.html">网站地图</a>。</li>
    </ul>
''' % (GH_BLOB, GH_BLOB, GH, GH_BLOB, GH, GH, GITEE) + cta("下载 LWLabel，看看它是否适合你的产线", "MIT 开源免费，Windows / macOS / Linux 安装包与 Web 版均可立即使用。") + '\n' + related([
        ("changelog.html", "更新日志：v1.1.8 与历史版本"),
        ("docs.html", "使用文档与帮助中心"),
        ("features.html", "功能大全：LWLabel 能做什么"),
    ]),
}


# --------------------------------------------------------------------------
# 网站地图（HTML）
# --------------------------------------------------------------------------
from langs_data import ALL_LANGS

_lang_links = ""
for _code, _file, _hl, _native, _dir in ALL_LANGS:
    if _code == "zh-hans":
        continue
    _lang_links += '\n      <a href="%s"><span>%s</span><em>%s</em></a>' % (_file, _native, _code)

CONTRIBUTE = {
    "slug": "contribute.html",
    "crumb": "参与贡献",
    "h1_short": "参与贡献",
    "title": "参与贡献 - LWLabel 开源标签设计打印软件社区",
    "desc": "如何参与 LWLabel 开源社区：Star、Fork、提交 Issue 与 PR、打印机兼容性回报、36 种语言翻译、文档与教程分享。MIT 许可，欢迎个人与团队加入。",
    "keywords": "LWLabel 参与贡献,LWLabel 开源社区,标签设计软件开源,贡献代码,打印机兼容回报,开源项目 GitHub,LWLabel Discussions",
    "h1": "参与 LWLabel 开源社区",
    "lead": "LWLabel 以 MIT 许可开源，成长靠的是真实用户的使用反馈与社区贡献。不需要会写代码，也能用几分钟帮到项目：点一个 Star、回报一台打印机的测试结果、纠正一句翻译，或者把使用经验写出来。",
    "meta": ["更新于 2026-12-31", "MIT License", "当前版本 v1.1.8"],
    "crumbs": [("参与贡献", "contribute.html")],
    "schema_type": "WebPage",
    "extra_ld": [{
        "@type": "FAQPage",
        "@id": "https://lwlabel.cn/contribute.html#faq",
        "mainEntity": [
            {"@type": "Question", "name": "完全不会编程，可以参与 LWLabel 吗？", "acceptedAnswer": {"@type": "Answer", "text": "可以。回报打印机实测结果、反馈 Bug 时附带样本文件、纠正翻译或文档、在 Discussions 里回答问题、把使用经验写成文章，都是项目需要的贡献。"}},
            {"@type": "Question", "name": "提交打印机兼容性报告需要提供什么？", "acceptedAnswer": {"@type": "Answer", "text": "请提供打印机品牌型号、打印头分辨率、标签尺寸与介质类型、使用的打印通道，以及打印结果照片或样例 ZPL/TSPL。正常工作与打印失败的机型都欢迎回报。"}},
            {"@type": "Question", "name": "代码贡献该如何开始？", "acceptedAnswer": {"@type": "Answer", "text": "先阅读 CONTRIBUTING.md，按 Node 24+、pnpm 10.30.3 与 Rust stable 准备环境，运行 pnpm install --frozen-lockfile 后即可开发。小修复可以直接提 Pull Request，较大的功能建议先开 Issue 对齐范围。"}},
            {"@type": "Question", "name": "LWLabel 使用什么许可证，可以商用吗？", "acceptedAnswer": {"@type": "Answer", "text": "LWLabel 使用 MIT 许可证，个人与企业均可免费使用、修改、自建与商用，再分发时请保留 LICENSE 与上游 ZPLab 的版权声明。"}}
        ]
    }],
    "toc": [
        ("ways", "一、参与方式一览"),
        ("star", "二、Star、Fork 与分享"),
        ("reports", "三、反馈问题与打印机回报"),
        ("no-code", "四、不会写代码也能贡献"),
        ("code", "五、代码与文档贡献"),
        ("community", "六、社区入口"),
        ("faq", "七、常见问题"),
    ],
    "body": '''
    <h2 id="ways">一、参与方式一览</h2>
    <p>LWLabel 是一个年轻的 MIT 开源项目（当前 v1.1.8），每个版本的更新都直接来自真实标签制作场景。以下每一种参与方式，都会留下公开可查的记录，帮助更多工厂、仓库、ERP 开发者和开源用户找到它：</p>
    <div class="site-map-grid">
      <a href="https://github.com/GuestXTC/LWLabel/stargazers" target="_blank" rel="noopener"><span>Star 仓库</span><small>让项目被更多人发现</small></a>
      <a href="https://github.com/GuestXTC/LWLabel/fork" target="_blank" rel="noopener"><span>Fork 与二开</span><small>MIT 许可，自由修改商用</small></a>
      <a href="https://github.com/GuestXTC/LWLabel/issues/new/choose" target="_blank" rel="noopener"><span>提交 Issue</span><small>Bug、功能建议、打印机回报</small></a>
      <a href="https://github.com/GuestXTC/LWLabel/pulls" target="_blank" rel="noopener"><span>提交 Pull Request</span><small>代码、翻译、文档修正</small></a>
      <a href="https://github.com/GuestXTC/LWLabel/discussions" target="_blank" rel="noopener"><span>Discussions</span><small>提问、展示标签、交流用法</small></a>
      <a href="about.html"><span>了解项目</span><small>许可、署名与路线</small></a>
    </div>

    <h2 id="star">二、Star、Fork 与分享</h2>
    <p>Star 不是虚荣指标：对开源软件来说，Star 与 Fork 是外部用户判断项目是否可信、是否活跃的第一批公开信号。如果你用 LWLabel 做成了标签，欢迎：</p>
    <ul>
      <li>在 GitHub 仓库右上角点 <strong>Star</strong>：<a href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">github.com/GuestXTC/LWLabel</a>。</li>
      <li>需要改代码、做企业定制或二次分发时点 <strong>Fork</strong>，按 MIT 许可保留 LICENSE 与 NOTICE 即可。</li>
      <li>把项目分享给正在评估标签设计打印软件的同事、仓库管理员或 ERP 集成商。</li>
      <li>国内访问可同时关注 <a href="https://gitee.com/GuestXTC/LWLabel" target="_blank" rel="noopener">Gitee 镜像</a>，加入 QQ 群 69909136 交流。</li>
    </ul>

    <h2 id="reports">三、反馈问题与打印机回报</h2>
    <p>一份信息完整的问题报告，通常比十句“用不了”更快推动修复。请尽量附上：</p>
    <ul>
      <li><strong>版本与平台</strong>：例如 v1.1.8 / Windows 11 x64 或 Ubuntu 24.04。</li>
      <li><strong>最小样本</strong>：能复现问题的 <code>.lw</code>、<code>.zpl</code>、<code>.ddl</code>、<code>.xtc</code> 或 CSV 文件（请去掉客户隐私数据）。</li>
      <li><strong>期望结果与实际结果</strong>，以及截图或日志。</li>
      <li><strong>打印相关</strong>：打印机型号、分辨率（203 / 300 dpi）、标签尺寸、连接方式（网络 / USB / 驱动 / WebUSB）和打印出来的标签照片。</li>
    </ul>
    <p>仓库已提供「问题反馈」「功能建议」「打印机兼容性回报」三类 Issue 模板，直达：<a href="https://github.com/GuestXTC/LWLabel/issues/new/choose" target="_blank" rel="noopener">新建 Issue</a>。经过验证的打印机结果会更新到官网 <a href="printers.html">打印机兼容列表</a>。</p>

    <h2 id="no-code">四、不会写代码也能贡献</h2>
    <ul>
      <li><strong>回报打印机实测</strong>：启锐、斑马、TSC、佳博、得力、立象等热敏标签机都可以测试，能打印和不能打印的结果同样有价值。</li>
      <li><strong>翻译与校对</strong>：LWLabel 支持 36 种界面语言（含阿拉伯语、希伯来语、波斯语 RTL 排版，不提供日语），发现生硬或错误译文可以直接提 PR 或在 Issue 中指出。</li>
      <li><strong>写教程与使用经验</strong>：Excel 批量打印、二维码标签、仓储库位标签、ZPL 导入迁移、WPS / ERP 集成等主题都可以写成图文教程。发布后欢迎在 Discussions 或 QQ 群告诉我们链接，官网会收录优秀文章。</li>
      <li><strong>在社区答疑</strong>：在 <a href="https://github.com/GuestXTC/LWLabel/discussions" target="_blank" rel="noopener">GitHub Discussions</a> 或 QQ 群帮助其他用户解决问题。</li>
      <li><strong>推荐给机构</strong>：学校实验室、创客空间、仓储物流企业、开源社区与 ERP 服务商如果适合使用，欢迎推荐给相关负责人。</li>
    </ul>

    <h2 id="code">五、代码与文档贡献</h2>
    <p>LWLabel 基于 Tauri 2 + React + Rust 构建，完整源码在 <a href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">GitHub</a>，开发说明见 <a href="https://github.com/GuestXTC/LWLabel#readme" target="_blank" rel="noopener">README</a>。准备环境：</p>
    <ul>
      <li>Node <strong>24+</strong>、pnpm <strong>10.30.3</strong>（可用 <code>corepack enable</code>）、Rust stable（含 rustfmt 与 clippy）。</li>
      <li>拉取代码后运行 <code>pnpm install --frozen-lockfile</code>，再运行 <code>pnpm dev</code> 启动本地开发。</li>
      <li>提交前请运行类型检查、lint、单元测试与 Rust 检查；CI 会在 Linux、Windows、macOS 上执行同样的门禁。</li>
    </ul>
    <ol>
      <li>先阅读 <a href="https://github.com/GuestXTC/LWLabel/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">CONTRIBUTING.md</a>，了解分支、提交信息格式与测试要求。</li>
      <li>从带 <code>good first issue</code> 标签的问题开始，或挑选文档、翻译、小 Bug 修复。</li>
      <li>较大的功能建议先开 Issue 对齐范围，再提交 Pull Request；Bug 修复请附带能复现的回归测试。</li>
      <li>安全问题请不要公开提交 Issue，按 <a href="https://github.com/GuestXTC/LWLabel/blob/main/SECURITY.md" target="_blank" rel="noopener">SECURITY.md</a> 私下报告。</li>
    </ol>

    <h2 id="community">六、社区入口</h2>
    <ul>
      <li><strong>GitHub 仓库</strong>：<a href="https://github.com/GuestXTC/LWLabel" target="_blank" rel="noopener">github.com/GuestXTC/LWLabel</a>（源码、Releases、Discussions、Issues）</li>
      <li><strong>GitHub Discussions</strong>：<a href="https://github.com/GuestXTC/LWLabel/discussions" target="_blank" rel="noopener">提问、展示标签、分享打印机配置</a></li>
      <li><strong>Gitee 镜像</strong>：<a href="https://gitee.com/GuestXTC/LWLabel" target="_blank" rel="noopener">gitee.com/GuestXTC/LWLabel</a></li>
      <li><strong>QQ 交流群</strong>：69909136</li>
      <li><strong>官网</strong>：<a href="index.html">lwlabel.cn</a> · <a href="changelog.html">更新日志</a> · <a href="docs.html">使用文档</a> · <a href="about.html">关于 LWLabel</a></li>
      <li><strong>在线体验</strong>：<a href="https://demo.lwlabel.cn" target="_blank" rel="noopener">demo.lwlabel.cn</a>（标签 Web 版，v1.1.8）</li>
    </ul>

    <h2 id="faq">七、常见问题</h2>
    <h3>完全不会编程，可以参与 LWLabel 吗？</h3>
    <p>可以。回报打印机实测结果、反馈 Bug 时附带样本文件、纠正翻译或文档、在 Discussions 里回答问题、把使用经验写成文章，都是项目需要的贡献。</p>
    <h3>提交打印机兼容性报告需要提供什么？</h3>
    <p>请提供打印机品牌型号、打印头分辨率、标签尺寸与介质类型、使用的打印通道，以及打印结果照片或样例 ZPL/TSPL。正常工作与打印失败的机型都欢迎回报。</p>
    <h3>代码贡献该如何开始？</h3>
    <p>先阅读 CONTRIBUTING.md，按 Node 24+、pnpm 10.30.3 与 Rust stable 准备环境，运行 <code>pnpm install --frozen-lockfile</code> 后即可开发。小修复可以直接提 Pull Request，较大的功能建议先开 Issue 对齐范围。</p>
    <h3>LWLabel 使用什么许可证，可以商用吗？</h3>
    <p>LWLabel 使用 MIT 许可证，个人与企业均可免费使用、修改、自建与商用，再分发时请保留 LICENSE 与上游 ZPLab 的版权声明。</p>
''' + cta("加入 LWLabel 开源社区", "点一个 Star、提一份打印机实测报告，或者在 GitHub 上提交你的第一个 Pull Request。") + '\n' + related([
        ("about.html", "关于 LWLabel：许可、署名与代码签名"),
        ("changelog.html", "更新日志：每个版本改了什么"),
        ("printers.html", "打印机兼容列表与实测回报"),
        ("docs.html", "使用文档与帮助中心"),
    ]),
}

SITEMAP = {
    "slug": "sitemap.html",
    "crumb": "网站地图",
    "h1_short": "网站地图",
    "title": "网站地图 - LWLabel 开源免费标签设计打印软件",
    "desc": "LWLabel 官网全部页面索引：功能大全、下载中心、更新日志、AI 助手、打印机兼容、Web 版、使用文档、标签知识库、关于页面与 35 种语言介绍页。",
    "keywords": "LWLabel 网站地图,LWLabel 官网导航,标签设计打印软件页面索引",
    "h1": "网站地图",
    "lead": "LWLabel 官网的全部页面与主要章节索引，方便你快速找到功能说明、下载、文档与更新记录。",
    "meta": ["更新于 2026-12-31"],
    "crumbs": [("网站地图", "sitemap.html")],
    "schema_type": "WebPage",
    "toc": [
        ("pages", "主要页面"),
        ("topics", "功能专题"),
        ("guides", "标签知识库"),
        ("home", "首页热门章节"),
        ("langs", "多语言页面"),
    ],
    "body": '''
    <h2 id="pages">主要页面</h2>
    <div class="site-map-grid">
      <a href="index.html"><span>首页</span><small>产品总览</small></a>
      <a href="features.html"><span>功能大全</span><small>十大模块</small></a>
      <a href="download.html"><span>下载中心</span><small>v1.1.8</small></a>
      <a href="changelog.html"><span>更新日志</span><small>全部版本</small></a>
      <a href="docs.html"><span>使用文档</span><small>教程与参考</small></a>
      <a href="about.html"><span>关于 LWLabel</span><small>许可与签名</small></a>
      <a href="contribute.html"><span>参与贡献</span><small>Star · PR · 打印机回报</small></a>
      <a href="sitemap.xml"><span>XML 网站地图</span><small>sitemap.xml</small></a>
    </div>

    <h2 id="topics">功能专题</h2>
    <div class="site-map-grid">
      <a href="ai-assistant.html"><span>AI 助手</span><small>在线 / 本地模型 · MCP</small></a>
      <a href="printers.html"><span>打印机兼容</span><small>通道 · 30 款档案 · 校准</small></a>
      <a href="web.html"><span>Web 版</span><small>demo.lwlabel.cn</small></a>
      <a href="template-migration.html"><span>模板迁移指南</span><small>格式导入 · 检查清单</small></a>
    </div>

    <h2 id="guides">标签知识库</h2>
    <div class="site-map-grid">
      <a href="guide-zpl-label-design.html"><span>ZPL 标签设计入门</span><small>ZPL 指南</small></a>
      <a href="guide-excel-batch-label-print.html"><span>Excel 批量标签打印教程</span><small>批量打印</small></a>
      <a href="template-migration.html"><span>标签模板迁移指南</span><small>迁移指南</small></a>
    </div>

    <h2 id="home">首页热门章节</h2>
    <div class="site-map-grid">
      <a href="index.html#features"><span>核心功能</span><small>#features</small></a>
      <a href="index.html#scenarios"><span>应用场景</span><small>#scenarios</small></a>
      <a href="index.html#compare"><span>选型对比</span><small>#compare</small></a>
      <a href="index.html#ai"><span>AI 助手</span><small>#ai</small></a>
      <a href="index.html#shots"><span>界面预览</span><small>#shots</small></a>
      <a href="index.html#guides"><span>标签知识库</span><small>#guides</small></a>
      <a href="index.html#updates"><span>最新更新</span><small>#updates</small></a>
      <a href="index.html#download"><span>下载</span><small>#download</small></a>
      <a href="index.html#langs"><span>多语言</span><small>#langs</small></a>
      <a href="index.html#faq"><span>常见问题</span><small>#faq</small></a>
    </div>

    <h2 id="langs">多语言页面（35 种语言 + 简体中文首页）</h2>
    <div class="lang-grid">
      <a href="index.html" class="on"><span>简体中文</span><em>zh</em></a>''' + _lang_links + '''
    </div>
''' + cta() + '\n' + related([
        ("changelog.html", "更新日志：每个版本改了什么"),
        ("download.html", "下载 LWLabel v1.1.8"),
    ]),
}

PAGES = [FEATURES, DOWNLOAD, AI, PRINTERS, WEB, DOCS, ABOUT, CONTRIBUTE, SITEMAP]