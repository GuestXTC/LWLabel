# -*- coding: utf-8 -*-
"""Changelog page content (rendered by build_pages.py)."""
import os, re, html

HERE = os.path.dirname(os.path.abspath(__file__))
GH = "https://github.com/GuestXTC/LWLabel"

RELEASES = [
    ("1.1.8", "2026-12-31", True, "官网与 Gitee 国内直下镜像、应用内更新源切换，以及桌面端首启打印机设置向导", [
        "<strong>国内直下镜像</strong>：官网 <code>lwlabel.cn/downloads/</code> 提供 Windows 安装包 <code>LWLabel_1.1.8_x64-setup.exe</code>、签名 <code>.sig</code> 与更新清单 <code>latest.json</code>，国内下载无需访问 GitHub；Gitee 发行版 <code>v1.1.8</code> 同步提供 exe、<code>.sig</code> 与 <code>latest.json</code> 附件作为国内备用下载。",
        "<strong>应用内更新源切换</strong>：更新端点调整为优先请求 <code>https://lwlabel.cn/downloads/latest.json</code>，国内源不可达时自动回退到 GitHub Releases 的 <code>latest.json</code>；<code>make-latest-json.mjs</code> 支持传入下载基址生成国内清单。",
        "<strong>首启打印机设置向导</strong>：桌面端首次启动（或升级后尚未配置本地打印机）自动弹出三步向导——选择本机打印队列并默认选中第一个、确认自动识别的机型预设与标签纸预设（50×40 / 100×70 / 50×30 / 100×60 mm 或 10–300 mm 自定义尺寸）、预览并打印测试页确认出纸；完成后可按所选尺寸新建空白标签。",
        "<strong>快速入口</strong>：欢迎页顶部新增「先配置打印机并打印测试页」主入口，打印设置页打印方式标题旁新增「打印机快速设置」按钮；跳过或完成后记录 <code>printerSetupDone</code>，不再重复弹出。",
    ]),
    ("1.1.7", "2026-12-31", True, "桌面端本地打印机固定第一位并默认选中，图标改为台式电脑图形", [
        "<strong>本地打印机排第一</strong>：输出对话框的打印方式栏按「本地打印机 → 网络 → USB → 服务器 → 系统打印」排序，即使本地设备列表仍在加载也始终可见。",
        "<strong>默认选中本地打印机</strong>：桌面端打开打印对话框默认选中本地打印机，默认打印目标与旧会话迁移逻辑同步改为 <code>local</code>，已有打印机队列选择保持不变；手动切换到其它方式仍按当次选择生效。",
        "<strong>台式电脑图标</strong>：本地打印机图标由手机图形改为台式电脑（显示器）图形，设置页与打印站共用同一图标组件一并生效。",
    ]),
    ("1.1.6", "2026-12-31", False, "工作台核心模块 10 处逻辑错误与 Bug 修复", [
        "<strong>命名公式</strong>：<code>if</code> / <code>iif</code> / <code>coalesce</code> / <code>nz</code> 改为惰性求值，未选中的除零分支不再导致整体失败；<code>replace(&quot;abc&quot;, &quot;&quot;, &quot;-&quot;)</code> 返回原串；拒绝 <code>1.2.3</code> 这类非法数字字面量。",
        "<strong>Excel 命名区域</strong>：修复小写列字母（如 <code>b2</code>）列号计算错误，<code>sliceNamedRange(&quot;Sheet1!b1:b3&quot;)</code> 等小写区域引用随之正确。",
        "<strong>集成条件与 XSLT 映射</strong>：集成条件比较不再把缺失变量或空字符串当作数字 0；XSLT 风格模板映射输出含 <code>$&amp;</code>、<code>$1</code> 等字符时原样保留。",
        "<strong>队列与批量打印</strong>：暂停等待中中止 / 完成会唤醒等待者，<code>beforeNextItem()</code> 不再永久挂起；打印中心合并 ZPL 时整段移除已有 <code>^PQ</code>；超过 15 位流水号用 BigInt 递增；批量包过滤非对象条目。",
        "<strong>断点续传与 Base64</strong>：保留乱序到达的确认索引，避免重复补打；Base64 解码显式拒绝缺失尾部字符，缺填充输入不再静默解出多余字节。",
    ]),
    ("1.1.5", "2026-12-30", True, "逻辑修复、安全加固与品牌文案合规", [
        "<strong>打印份数</strong>：<code>printQuantity</code> 在 schema、批量总数、界面提示和 <code>^PQ</code> 生成入口统一按 1–99,999,999 整数处理，非法导入回落、旧运行时数据输出前归一化。",
        "<strong>刀模、越界与跨轴镜像</strong>：非正方形标签上的圆形刀模按真实圆计算；越界检查使用真实对象包围盒；跨轴镜像按对象边缘对称计算并递归处理分组。",
        "<strong>班次、序列号与切纸</strong>：跨零点班次同时检查当前与前一业务日；罗马数字限制 1–3999；修复简繁映射笔误；表头 + 表尾 + 分隔标签 + 批间切纸组合下每批只切纸一次。",
        "<strong>模板库与审批</strong>：冷归档 ID 改为日期 + 内容摘要 + 随机后缀；字体授权支持完整 <code>restricted</code> 选项；密码面板至少 8 位并修正失败状态；审批链新增审计轨迹，驳回退回第一步仍保留签名与意见。",
        "<strong>模板包路径安全与文案清理</strong>：导出与导入拒绝 <code>..</code>、反斜杠穿越、绝对路径、盘符 / UNC、空段与 NUL；清理核心命令目录及 35 个语言目录中的第三方品牌名、示例打印机名与品牌域名。",
    ]),
    ("1.1.4", "2026-12-30", True, "修复模板 XML 往返、动态图片、连接串与上次打印数量/记账问题，清理多语言与官网品牌文案风险", [
        "<strong>自有 XML 完整往返</strong>：LWLabelDocument XML 导出后可直接通过文件打开、双击、拖放与迁移预览重新导入，旧外部根节点兼容保留。",
        "<strong>图片与连接串安全</strong>：修复 HTTPS 前缀拼接，拦截协议相对地址、file:// 与目录穿越；数据库连接串按 ODBC/双引号/Oracle TNS 各自规则转义并校验端口。",
        "<strong>修改密码加固</strong>：修改密码同样最少 8 位，哈希升级为 PBKDF2-SHA256（21 万轮）并兼容旧哈希。",
        "<strong>上次打印数量与记账</strong>：从未打印的标签默认份数为 1；磁盘重开恢复上次打印数、会话内切标签保留未打印修改；标签页提前关闭后仍能补回数量与流水号；异步打印冻结点击快照。",
        "<strong>商标与文案合规</strong>：36 种语言界面与模板迁移提示去除第三方品牌词与域名，官网 SEO 关键词与全站商标免责声明同步更新，并补齐下载版本链接。",
    ]),
    ("1.0.1", "2026-12-28", True, "修复文字转曲线中文丢字；按实际字体解析轮廓；移除日语界面", [
        "<strong>按实际字体转曲</strong>：文字转曲线不再固定读取内置 PrintLab ZPL 字形，而是按画布所用字体解析 TrueType 轮廓——已上传的自定义字体、本机 / 内置系统字体、内置设备字体 A–H 与默认 PrintLab ZPL 均支持；中文、韩文与全角标点都能取到正确字形。",
        "<strong>逐字回退中文字体</strong>：主字体缺字时逐字符回退到随包内置的 <strong>Noto Sans SC Medium</strong>（离线可用），英文 / 默认字体下的中英混排也能把中文转成真实轮廓。",
        "<strong>不再静默丢字</strong>：转换前检查缺字，若主字体与中文回退都找不到字形（如 Emoji、极生僻字）则取消本次转曲并在面板列出缺字；CFF / OpenType-PS 字体给出改用 TrueType 的提示。",
        "<strong>尺寸与行高</strong>：按参与字体的 ascender / descender 并集计算行高，支持 <code>^A</code> 字宽（fontWidth）横向拉伸比例，转曲后的占位宽高与画布一致。",
        "<strong>移除日语界面</strong>：应用语言列表、设置字典、命令目录摘要、Microsoft Store 语言资源与 MSIX 声明中的日语全部删除；支持语言由 37 种调整为 36 种，后续不再支持日语。",
    ]),
    ("1.0.0", "2026-12-28", True, "文本对象与字体排版域收口：文本盒、富文本、RTF 导入、字体替换与文字转曲线", [
        "<strong>文本盒与外框</strong>：文本对象新增内边距、边框线宽、圆角 0–8、纯色填充、黑白反转与高度随内容伸缩；<code>^FB</code> / <code>^TB</code> 文本块支持顶 / 中 / 底垂直对齐、行距倍数、段后间距，多段内容按段发射 <code>^FB</code>；未启用外框时输出与旧版逐字节一致。",
        "<strong>块文本面板</strong>：新增「行距倍数」（1.0–4.0 倍）、「段后间距」与「缩字适配最大行数」一键按钮。",
        "<strong>富文本</strong>：新增斜体、基线偏移（dots）、两端对齐（J）与分散对齐（D）、片段级字体覆盖；修复换行后首字丢失与连续换行不产生空行的问题。",
        "<strong>字符工具</strong>：新增 12 类字符映射表弹窗（单位、数学、货币、希腊字母、箭头、制表符、几何图形、带圈数字、危险品标识等）与不可见字符可视化。",
        "<strong>RTF 导入</strong>：支持粘贴 RTF 源码或选择 <code>.rtf</code> 文件，解析粗体、斜体、下划线、字号、颜色表、上下标、换行与制表符后创建富文本片段。",
        "<strong>字体替换表</strong>：扫描整张标签所有字体引用并按使用次数列出，选择替代字体后一键批量改写全部匹配对象（可一步撤销，锁定对象保持不动）。",
        "<strong>文字转曲线</strong>：新增 TrueType 轮廓解析器，将文本原位替换为填充矢量对象，打印不再依赖字体（1.0.1 进一步支持中文与按实际字体解析）。",
        "<strong>质量门禁</strong>：本地 <code>tsc</code>、<code>vitest</code>（630 个测试文件 / 8774 项通过）、<code>lint</code> 与 22 项金样全部通过。",
    ]),
    ("0.0.96", "2026-12-27", True, "真机兼容实验室：30 款打印机档案、兼容矩阵与设备兼容表", [
        "打印机档案从 10 款扩充到 <strong>30 款</strong>，新增 Zebra、TSC、Godex、Honeywell、芯烨、佳博、汉印、得力等 20 款机型（含 DPI、最大宽度、指令集、切刀 / 剥离、RFID 与匹配模式）。",
        "新增兼容矩阵：按 203 / 300 / 406 / 600 DPI × 原生 / RAW / GDI 三通道生成；只有「固定样张出纸 + 条码扫码 + 定位偏差」三项真实记录全部通过才标记「已验证」，目前仅启锐 QR-588 有 50×40 / 100×70 部分出纸记录，其余如实显示「待真机验证」。",
        "打印机医生新增设备兼容表对话框：支持搜索、按厂商筛选、键盘选择与选中机型矩阵。",
        "同时包含 v0.0.95 的档案扩充与 P4-5 合规包、色彩专项收口。",
    ]),
    ("0.0.95", "2026-12-27", False, "打印机档案扩充到 30 款", [
        "新增 Zebra ZD421 / ZT231 / ZT421 / GK420T、TSC TA210 / TE310 / TTP-345 / ML-241、Godex G530 / RT730i / EZ2250i、Honeywell PC42d / PM45a、芯烨 XP-470B / XP-460B / XP-420B、佳博 GP-1324D、汉印 SL42 / N41、得力 DL-888D 等档案。",
        "新增兼容性实验室核心逻辑与真实记录库 <code>docs/compatibility-lab/records.json</code>，不虚标兼容。",
    ]),
    ("0.0.94", "2026-12-27", False, "ERP / MES 适配器与设备触发规则", [
        "新增金蝶云星空、用友 U8 / NC / YonBIP、SAP IDoc / OData、Oracle EBS / Fusion、Microsoft Dynamics 365 与通用 JSON / XML / CSV 六类适配器，自动归一化单号、料号、品名、数量、批次、序列号等字段并保留原始字段。",
        "新增 ERP 路由：查询适配器、解析载荷、导入渲染；可入集群打印队列或仅试算预览，并写入审计 <code>integration.erp.import</code>。",
        "新增设备触发规则（<code>device_rules</code> / <code>device_events</code>）：支持 any / regex / equals / threshold / range / stable-scale 条件、设备与协议通配、字段映射，命中后渲染并入队打印。",
    ]),
    ("0.0.93", "2026-12-27", False, "RFID Gen2 全流程与打印集群、高可用监控", [
        "新增 GS1 EPC 编解码：SGTIN-96 / SGTIN-64 / SSCC-96 / SGLN-96 / GRAI-96 / GIAI-96 分区表、校验位、Tag URI / Pure Identity URI 生成与反解。",
        "新增 ZPL RFID 指令编排：支持先写后印 / 先印后写 / 写-验-印，输出 <code>^RB</code>、<code>^RFW</code>、<code>^RLB</code>、TID 回读 <code>^RFR</code> + <code>^HV</code> 等，支持 EPC 变量解析与 TID 令牌。",
        "新增天线位置向导：按标签尺寸与边距推荐 <code>^RS</code> 参数，提示允许窗口与越界。",
        "打印集群、高可用与监控能力落地（节点、任务与状态接口）。RFID 硬件行为待真机验证。",
    ]),
    ("0.0.92", "2026-12-27", False, "依赖安全修复（包含 0.0.91）", [
        "升级 <code>zbus</code> 5.17 → 5.18，修复 <code>RUSTSEC-2026-0724</code>（D-Bus 未知头部字段可导致连接中断）。",
        "0.0.91 因安全门禁未生成正式 Release；本版本包含 0.0.91 的外部模板迁移增强并重新走完整发布链路。",
    ]),
    ("0.0.91", "2026-12-27", False, "外部模板迁移增强：通用外部 XML 常用子集", [
        "新增零依赖 XML 解析器，支持外部模板文档中 Format 的 mm / cm / inch 单位、Dpmm / Dpi 分辨率与宽高。",
        "转换 Text / Textbox 与 Code 128、Code 39、EAN-13、QR、DataMatrix 对象，按 Format 单位换算坐标与高度，旋转映射为 ZPL 方向。",
        "字段数据经 <code>^FH_</code> 十六进制转义，可原样读回；不直接解析商业软件私有二进制模板。",
    ]),
    ("0.0.90", "2026-12-27", False, "打印表单增强：签名、图片、扫码自动流转与全局序列号计数器", [
        "新增手写签名控件（鼠标 / 手指 / 手写笔），签名以 PNG 存入本次打印答案并进入标签图片对象动态字段。",
        "新增图片上传控件（上限 2 MB），显示缩略图并可移除，超限或非图片给出提示。",
        "扫码字段回车后自动聚焦下一个字段，最后一步全部有效时自动提交表单；新增多步表单。",
        "新增全局序列号计数器管理与重置。",
    ]),
    ("0.0.89", "2026-12-27", False, "重印全通道收口与重印审计", [
        "本机打印历史不再只保存 ZPL：TSPL 位图流、GDI 驱动位图与原始字节作业均保留逐字节一致的快照。",
        "重印时可按原格式重发：TSPL / 原始字节可重新入队、网络通道重发或 USB 重发；GDI 使用保存的 DIB 位图重新走本地打印。",
    ]),
    ("0.0.88", "2026-12-27", False, "多页文档软件序号展开", [
        "单标签的多页文档现在也会执行软件序号调度：每个物理份数按文档顺序输出全部页面，不再退回固件序号或丢失无序号页面。",
        "多页多个序号字段按页内顺序对应各自调度计划，同一份副本内各页序号一致；条件模板页只为实际打印的页面生成序号计划。",
    ]),
    ("0.0.87", "2026-12-27", False, "软件序号计数器管理", [
        "开启「按模板保存并续打」后，属性面板显示上次打印的序号，可一键重置计数器，下次打印从种子序号重新开始。",
        "新增 <code>resetSerialCounter(fieldId)</code>，只清除指定序列字段的计数，不影响其他字段。",
    ]),
    ("0.0.86", "2026-12-27", False, "数据批量打印收口（第一批）", [
        "数据浏览弹窗新增记录区间（起始行 / 结束行）、跳过前 N 行、去重列，筛选 / 去重 / 排序 / 区间 / 跳过按固定顺序生效并保留原始行号。",
        "新增每记录份数：可选择数据列作为每条记录的打印份数（非数字 / 0 回退为 1，上限 999），批量打印与导出按份数展开。",
        "新增已存筛选：把搜索词、排序、区间、跳过数、去重列保存为命名视图，可一键载入或删除。",
    ]),
    ("0.0.85", "2026-12-27", False, "CI 修复", [
        "修复 <code>src-tauri/src/excel.rs</code> 中 <code>map_or(true, ...)</code> 在较新 Clippy 下的报错，改为等价的 <code>is_none_or(...)</code>，行为不变。",
        "修复 GitHub Actions <code>rust.yml</code> 的 clippy-test 因 <code>-D warnings</code> 失败的问题。",
    ]),
    ("0.0.84", "2026-12-27", False, "合规包模板（文档部分）", [
        "新增 <code>docs/compliance/part11-evidence-pack.md</code>：21 CFR Part 11 合规证据包模板，覆盖系统版本与安装包哈希、电子记录控制、IQ/OQ/PQ 验证清单、变更记录与签署页。",
        "新增 <code>docs/compliance/ghs-label-template.md</code>：GHS 化学品标签推荐尺寸、字段绑定表、制作步骤与法规要素核对清单。",
    ]),
    ("0.0.83", "2026-12-27", False, "EPL / EPL2 文本模板迁移", [
        "识别 EPL <code>N … E</code> 结构，映射标签宽度（<code>q</code>）、长度（<code>Q</code>）、文本（<code>A</code>）、内联数据（<code>b</code>）、Code 128（<code>B3</code>）、Code 39（<code>B1</code>）与方框（<code>LO</code>）到 ZPL。",
        "不支持的 EPL 指令明确列出，不猜测、不静默丢弃；打开文件时按内容自动识别 EPL 文本。",
    ]),
    ("0.0.82", "2026-12-27", False, "打印机原生能力与驻留资源", [
        "新增 <code>^CW</code> 字体别名：配置字体后可让 <code>^A&lt;alias&gt;</code> 直接调用已下载的 TrueType 字体。",
        "新增位图压缩（<code>:Z64:</code>）开关：发送前把内联十六进制 <code>^GFA</code> 转为 Zebra zlib + base64 并附 CRC-16/XMODEM 校验；保存的 ZPL 与预览仍保持可读十六进制。",
        "新增打印机档案能力解析：切刀、剥离器、RFID 未声明的档案会显示说明并禁用对应控件，预检新增剥离模式与 RFID 缺能力警告。",
    ]),
    ("0.0.81", "2026-12-27", False, "图形与图像增强", [
        "图像新增亮度（±100）、对比度（±100）与 Gamma（0.1–5）滑杆，作用于阈值 / 抖动前，预览与 <code>^GFA</code> 共用同一条管线。",
        "抖动算法新增 Atkinson 与 Jarvis–Judice–Ninke 误差扩散；透明背景新增「按白 / 按黑」策略。",
    ]),
    ("0.0.80", "2026-12-27", False, "长尾条码：14 种光栅编码与画布 / 打印同源", [
        "新增 Telepen、Telepen Numeric、Code 16K、Pharmacode、Pharmacode 2、Deutsche Post Identcode、Leitcode、USPS Intelligent Mail（IMb）、Royal Mail RM4SCC、Australia Post、Japan Post、Micro QR、Han Xin、DotCode 共 14 种长尾码制。",
        "全部由 bwip-js 在对象精确点阵尺寸内编码为 1-bit 光栅，画布最近邻预览与 ZPL <code>^GFA</code> 输出共用同一矩阵；放不下一个点时直接报错，不裁剪失真。",
    ]),
    ("0.0.79", "2026-12-27", False, "企业 SSO（OIDC / LDAP）与会话凭据", [
        "新增 OIDC 单点登录：授权码 + PKCE，自动读取 <code>.well-known/openid-configuration</code>，校验 id_token 的 RS256 / HS256 签名、<code>iss</code>、<code>aud</code>、<code>exp</code> 与 <code>nonce</code>，一次性 <code>state</code> 10 分钟过期。",
        "新增 LDAP / Active Directory 登录：纯 Node BER 编解码，支持 <code>ldap://</code> 与 <code>ldaps://</code>，支持服务账号绑定或 <code>userDnTemplate</code>，空口令直接拒绝。",
        "支持组 → 角色映射：按 OIDC 组声明或 LDAP <code>memberOf</code> 匹配，命中多个组取最高权限角色，未命中回落默认角色。",
    ]),
    ("0.0.78", "2026-12-27", False, "GS1 与行业编码包", [
        "新增「行业编码包」窗口，提供 7 类行业码模板的实时预览、字段校验、CSV / JSON 载荷展示与一键套用。",
        "覆盖 GS1 Composite（线性部分 + 2D 组合部分）、HIBC LIC / HIBC PAS（主数据、批号 / 有效期次数据与 mod-43 校验符）等。",
    ]),
    ("0.0.77", "2026-12-27", False, "审计、电子签名与合规证据", [
        "防篡改审计哈希链：审计日志新增 <code>prev_hash</code> / <code>hash</code>，以 SHA-256 串联前一条记录；数据库触发器禁止更新审计行，提供审计链一键校验接口并定位被篡改记录。",
        "审计留存与清理锚点：可按天数设置审计、打印记录、电子签名留存策略，预演清理只统计不删除，清理后写入锚点哈希且审计链仍可校验。",
        "电子签名接口：记录签署人、角色、含义、原因、目标内容哈希并写入审计链，签名需二次确认（重新输入令牌或签名密码）。",
    ]),
    ("0.0.76", "2026-12-27", False, "模板治理与 RBAC", [
        "六角色权限体系：admin、designer、reviewer、operator、auditor、viewer，服务端模板、打印、审计路由按权限矩阵守卫，越权返回 403。",
        "模板签入 / 签出：签出锁定期间其他账号修改、新增版本、回滚会被拒绝（409），签入或管理员强制释放后恢复编辑。",
        "双人复核发布：非管理员发布必须存在另一位审核人的通过记录，审核事件独立落库形成审批轨迹。",
    ]),
    ("0.0.75", "2026-12-27", False, "数据源扩展（第二批）", [
        "多文件合并导入：「连接数据」与「导入 CSV 数据」支持一次选择多个 CSV / TSV / TXT 文件，按选择顺序把行合并为一份数据集（按列名 Union）。",
    ]),
    ("0.0.74", "2026-12-27", False, "数据源扩展（第一批）", [
        "支持 Excel 命名区域（Named Ranges）与按区域取数，支持 <code>Sheet1!$A$2:$D$20</code>、带空格的表名与单引号转义。",
    ]),
    ("0.0.73", "2026-12-27", False, "变换 / 公式与安全脚本", [
        "变换流水线扩展至 18 种步骤：新增正则替换（支持 <code>i/m/s/u</code> 标志、<code>$1</code> 反向引用、仅替换首个 / 替换全部）等。",
    ]),
    ("0.0.72", "2026-12-27", False, "模板几何与画布：行 × 列纸张与条件模板页", [
        "新增行 × 列纸张：行数、行间距、四向页边距与数据顺序（先横后竖 / 先竖后横），单张最多 100 格；画布按整张纸铺底并逐格绘制标签与参考线。",
        "新增条件模板页：页面可设置 <code>printCondition</code>，随 <code>.lw</code> 保存 / 读取，导出 PDF / PNG 联动只输出命中的页面。",
    ]),
    ("0.0.71", "2026-12-27", False, "P0 第一批：输入、文本与条码规范化", [
        "数值输入支持算式：X/Y、尺寸与标尺参考线输入框支持 <code>+ - * /</code>、括号与小数，不使用 <code>eval</code>，非法表达式保持原值。",
        "文本属性面板新增可折叠符号 / 字符映射面板；完成一批文本排版与条码规范化基础缺口。",
    ]),
    ("0.0.70", "2026-12-27", False, "条码 X 维单位与反白对比度预检", [
        "条码 X 维专用界面：1D 与 2D 条码支持 dots / mm / mil 分段切换，内部仍以整数 dots 存储并按当前 dpmm 换算。",
        "预检新增反白 / 深色背景条码对比度警告，并在条码属性面板内联提示。",
    ]),
    ("0.0.69", "2026-12-27", False, "组合模板界面与变量输入方式", [
        "变量面板新增「组合」入口：可编辑固定文本 / 变量片段、上下移动并为每段配置变换流水线，实时预览并随 <code>.lw</code> 保存。",
        "变量支持常量 / 手动 / 数据库三种输入方式，切换时保留变量 ID、名称、变换与校验规则。",
    ]),
    ("0.0.68", "2026-12-27", False, "多子串组合模板与字段校验规则", [
        "新增多子串组合模板：固定文本与变量分段拼接，每段独立变换，可编译为公式并参与导出与 ZPL 变量取值。",
        "变量可声明长度（按 Unicode 码点）、数值范围、正则与掩码校验规则；错误级阻断打印，警告级不阻断。",
    ]),
]


def _strip_md(s):
    s = s.strip()
    s = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1', s)
    s = s.replace('**', '').replace('`', '')
    return s.strip()


def _archive_rows():
    path = os.path.join(HERE, "..", "VERSIONS.md")
    rows = []
    if not os.path.exists(path):
        return rows
    for line in open(path, encoding="utf-8").read().splitlines():
        if not line.startswith("| 0.0."):
            continue
        parts = line.split("|")
        if len(parts) < 5:
            continue
        ver = parts[1].strip().split("（")[0].strip()
        summary = _strip_md(parts[3])
        rows.append((ver, summary))
    return rows


def _anchor(v):
    return "v" + v.replace(".", "-")


def build():
    items = []
    for i, (ver, date, major, title, bullets) in enumerate(RELEASES):
        cls = "rel-item is-major" if major else "rel-item"
        badge = '<span class="rel-latest">最新版本</span>' if ver == RELEASES[0][0] else (
            '<span class="rel-latest" style="background:#efedff;color:#4338ca">里程碑</span>' if major else "")
        ge_link = ('<a class="rel-src" href="https://gitee.com/GuestXTC/LWLabel/releases/tag/v%s" target="_blank" rel="noopener">Gitee 发行版 ↗</a>' % ver) if ver == "1.1.8" else ""
        lis = "\n".join("        <li>%s</li>" % b for b in bullets)
        items.append('''    <div class="%s" id="%s">
      <div class="rel-head"><span class="rel-ver">v%s</span><span class="rel-date">%s</span>%s%s<a class="rel-src" href="%s/releases/tag/v%s" target="_blank" rel="noopener">GitHub Release ↗</a></div>
      <h3>%s</h3>
      <ul>
%s
      </ul>
    </div>''' % (cls, _anchor(ver), ver, date, badge, ge_link, GH, ver, title, lis))

    rows = _archive_rows()
    archive = ""
    if rows:
        trs = "\n".join("        <tr><td>v%s</td><td>%s</td></tr>" % (html.escape(v), html.escape(s)) for v, s in rows)
        archive = '''    <h2 id="archive">更早版本（0.0.1 – 0.0.67）</h2>
    <p>以下版本摘要来自仓库 <code>VERSIONS.md</code>，按版本倒序排列。更详细的发布说明可在 <a href="%s/tree/main/docs" target="_blank" rel="noopener">GitHub docs/</a> 或 <a href="%s/releases" target="_blank" rel="noopener">GitHub Releases</a> 查看。</p>
    <table class="ver-table">
      <thead><tr><th>版本</th><th>主要变更</th></tr></thead>
      <tbody>
%s
      </tbody>
    </table>''' % (GH, GH, trs)

    body = '''
    <p>LWLabel 当前版本为 <strong>v1.1.8（2026-12-31）</strong>。本页按时间倒序整理 v0.0.68 以来每个版本的更新要点，并附 0.0.67 及更早版本的变更索引；每个版本的完整发布说明保存在仓库 <code>docs/release-notes-v*.md</code>、<a href="https://lwlabel.cn/downloads/latest.json" target="_blank" rel="noopener">国内更新清单</a> 与 GitHub Releases / Gitee 发行版。</p>
    <div class="pill-row"><span>v1.1.8 国内镜像与首启向导</span><span>v1.1.7 本地打印机优先</span><span>v1.1.5 逻辑与安全加固</span><span>v1.1.4 上次打印数量</span><span>30 款打印机档案</span><span>RBAC 与审计</span></div>
    <div class="callout"><strong>版本号规则：</strong>每次提交 / 发版补丁号加 1（<code>1.0.0 → 1.0.1 → … → 1.0.9 → 1.1.0</code>，不出现 <code>1.0.10</code>），并同步更新 <code>package.json</code>、<code>Cargo.toml</code>、<code>Cargo.lock</code>、<code>THIRD-PARTY-LICENSES-RUST.md</code> 与对应的 release notes。</div>
    <div class="rel">
%s
    </div>
%s
    <div class="rel-foot">想第一时间收到新版本？在桌面端设置中开启更新检查，应用会在后台自动下载带签名的安装包并提示确认安装。安装包见 <a href="download.html">下载中心</a>。</div>
''' % ("\n".join(items), archive)

    return {
        "slug": "changelog.html",
        "crumb": "更新日志",
        "h1_short": "更新日志",
        "title": "更新日志 - LWLabel 版本历史与发布说明（v1.1.8）",
        "desc": "LWLabel 更新日志：v1.1.8 官网与 Gitee 国内直下镜像、应用内更新源切换与桌面端首启打印机设置向导；v1.1.7 本地打印机排第一并默认选中；v1.1.6 / v1.1.5 逻辑修复与安全加固；以及 1.1.4 至 0.0.1 各版本变更。",
        "keywords": "LWLabel 更新日志,LWLabel 版本历史,标签设计打印软件更新,标签软件 release notes,v1.1.8 更新,LWLabel 新功能",
        "h1": "更新日志：每个版本改了什么",
        "lead": "从 v1.1.8 的国内直下镜像与首启打印机向导，到 v1.1.5 的逻辑与安全加固，再到 30 款打印机档案、ERP 适配器、RFID Gen2、RBAC 与审计——按版本记录 LWLabel 的每一次更新。",
        "meta": ["更新于 2026-12-31", "当前版本 v1.1.8（2026-12-31）", "持续更新"],
        "crumbs": [("更新日志", "changelog.html")],
        "schema_type": "CollectionPage",
        "toc": [
            ("v1-1-8", "v1.1.8（最新）"),
            ("v1-1-7", "v1.1.7 本地打印机优先"),
            ("v1-1-6", "v1.1.6 逻辑缺陷修复"),
            ("v1-1-5", "v1.1.5 逻辑与安全加固"),
            ("v1-1-4", "v1.1.4 上次打印数量与合规"),
            ("v1-0-1", "v1.0.1 文字转曲线修复"),
            ("v1-0-0", "v1.0.0 文本排版"),
            ("v0-0-96", "v0.0.96 打印机档案"),
            ("v0-0-94", "v0.0.94 ERP 适配器"),
            ("v0-0-93", "v0.0.93 RFID / 集群"),
            ("v0-0-90", "v0.0.90 打印表单"),
            ("v0-0-86", "v0.0.86 批量数据"),
            ("v0-0-80", "v0.0.80 长尾条码"),
            ("v0-0-76", "v0.0.76 RBAC 治理"),
            ("archive", "更早版本 0.0.1–0.0.67"),
        ],
        "body": body,
        "extra_ld": [{
            "@type": "ItemList",
            "name": "LWLabel 版本更新列表",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": "v%s %s" % (r[0], r[1]), "url": "https://lwlabel.cn/changelog.html#%s" % _anchor(r[0])}
                for i, r in enumerate(RELEASES[:12])
            ],
        }],
    }


CHANGELOG = build()