# 社区短帖与发布文案

> 原则：每个平台只发一次主帖，先读版规；不要同一链接硬广刷屏。用「分享开源项目 + 征集打印机实测」的语气，比发广告转化高得多。发完 24 小时内尽量回复所有评论。

## V2EX（分享创造节点）

**标题**：分享一个 MIT 开源的标签设计打印软件：支持 ZPL/TSPL、Excel 批量打印

**正文**：

> 大家好，我维护一个开源的标签设计打印软件 **LWLabel**（MIT，可免费商用），刚刚发布 v1.0.1，官网 https://lwlabel.cn/ ，源码 https://github.com/GuestXTC/LWLabel 。
>
> 它解决的问题：
> - 桌面端 Windows / macOS / Linux（Tauri 2 + React + Rust），也有 Web 版和可自托管的服务端版；
> - 打印三通道：Zebra 等 ZPL 原生直发、TSC/启锐等 TSPL 直发、其他品牌走系统驱动队列；
> - 能直接打开旧 `.ddl` / `.xtc` 模板，ZPL 源码可编辑；表格、条码/二维码、文本排版和转曲线都做了重写；
> - Excel / CSV / SQLite / PostgreSQL / MySQL 批量打印，支持数据源中心、打印站表单、热文件夹、CLI / HTTP API；
> - AI 助手可接 DeepSeek 等在线模型，也可接 LM Studio / Ollama 本地模型，模型输出有 schema 和越界校验；
> - 36 种界面语言（没有日语，项目决定不提供，抱歉）。
>
> 需要说明的是：内置 30 款打印机档案，但目前只有启锐 QR-588 有真实出纸记录，其他机型标注为「待真机验证」；暂时不直接解析 BarTender 的 `.btw` 文件，需要先导出 ZPL。
>
> 如果你正好在用热敏标签机，欢迎试用后回报打印机型号 + 标签尺寸 + 是否出纸正常，Discussions 和 Issue 模板都开好了。觉得有用的话求一个 Star 鼓励一下，也欢迎二开。
>
> 官网 / 文档 / 下载：https://lwlabel.cn/

**标签**：开源、分享创造、软件、打印机

## Show HN（Hacker News）

**Title**: Show HN: LWLabel – open-source label designer with ZPL/TSPL direct printing

**Text**:

> Hi HN — I maintain LWLabel, an MIT-licensed label design and printing desktop app (Tauri 2 + React + Rust) with a web demo and self-hosted server edition.
>
> The motivation: commercial label software charges per seat and many small thermal printers (TSPL) only work with vendor Windows tools. LWLabel sends ZPL over network/USB, talks TSPL directly, and falls back to the OS print queue for other printers. It also opens legacy .ddl/.xtc files, keeps ZPL editable, does CSV/Excel/DB batch printing, and has a constrained AI assistant that can use local models via LM Studio/Ollama.
>
> Honest state: v1.0.1, project is new, only one printer model (Gprinter QR-588) has real print-output records so far, and we do not parse BarTender .btw files. Windows signing is in progress.
>
> Site: https://lwlabel.cn/ — code: https://github.com/GuestXTC/LWLabel — feedback and printer test reports are very welcome.

## Reddit（选 1–2 个，避免重复刷同样的标题）

**r/selfhosted / r/opensource**

Title: LWLabel – open-source (MIT) label designer & print server with ZPL/TSPL support

Body:

> I've been working on LWLabel, an MIT-licensed label design and printing app. It's a desktop app (Windows/macOS/Linux, Tauri + React + Rust) plus a self-hosted server edition (REST API/CLI/Docker) and a web demo.
>
> Features: visual label designer, barcodes/2D codes, tables, CSV/Excel/SQLite/Postgres/MySQL batch printing, ZPL direct printing, TSPL direct sender, system-queue fallback, hot folders, print station forms, an AI assistant that supports local models (LM Studio/Ollama) and an MCP server.
>
> It is a young project (released Dec 2026). We ship 30 printer profiles but only the Gprinter QR-588 has real print tests so far — I'm looking for people with other thermal printers to report results.
>
> Website: https://lwlabel.cn/ · Demo: https://demo.lwlabel.cn/ · Code: https://github.com/GuestXTC/LWLabel
>
> Feedback, issues and printer reports welcome. If it's useful, a star helps a lot.

**r/labelprinting / r/printers / r/smallbusiness**（先确认版规，部分社区禁止推广）

Title: Free open-source alternative for simple barcode labels (ZPL/TSPL) — looking for printer testers

Body: 简短说明痛点 + 下载地址 + 请求实测，避免大段功能清单。

## Product Hunt（launch）

- **Tagline**: Open-source label design & printing for ZPL/TSPL thermal printers
- **Description**: LWLabel is a free (MIT) label designer for Windows, macOS, Linux and the web. Drag-and-drop layouts, 28 barcode types, batch printing from Excel/CSV/databases, direct ZPL and TSPL printing, legacy .ddl/.xtc import and a privacy-friendly AI assistant with local model support.
- **First comment**: Hi Product Hunt! I built LWLabel because label software licenses get expensive fast for small warehouses. It's MIT licensed and free for commercial use. We're early (v1.0.1) and looking for feedback, especially real printer test results. Happy to answer anything!
- **Topics**: Open Source, Productivity, Design Tools, Developer Tools

## 中文短帖（微信公众号 / 即刻 / 微博 / 小红书）

> 做了一张「免费开源标签设计软件」的图：MIT 许可，可商用；支持 ZPL / TSPL 打印机直发；Excel 批量打印；旧 .ddl/.xtc 模板可以直接打开；还能接本地 AI 模型。
>
> 它叫 LWLabel，刚发 v1.0.1，官网 lwlabel.cn，源码在 GitHub（GuestXTC/LWLabel）。
>
> 现在最缺的是真实打印机测试：你手边有热敏标签机吗？50×40 或 100×70 之类都行，试一下在 GitHub Discussions 里告诉我型号和结果，我把它写进兼容列表。觉得有用求个 Star 🙏

## GitHub Discussions 回帖话术（有人提问题时）

> Thanks for testing! Could you share: printer model, DPI (203/300), label size, connection (network/USB/WebUSB) and what actually printed? If possible attach a photo of the printed label and the sample ZPL. I'll add the result to the compatibility list either way — failing models are just as useful.
