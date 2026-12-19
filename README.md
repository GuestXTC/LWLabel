# LWLabel

<img src="docs/logo.png" alt="LWLabel logo" width="96" align="right" />

LWLabel 是一个可视化标签设计器，同时也是一个 ZPL 编辑器。可以跑在浏览器里，也可以作为桌面程序使用（Tauri 2 + React + Rust）。

把对象拖到画布上、改属性、然后复制或导出 ZPL。导入的 ZPL 会作为可编辑的源保留下来。

本项目基于开源项目 **ZPLab**（MIT，作者 u8array）二次开发，在原版基础上重做了打印链路、表格对象和界面，面向「所见即所印」的实际贴标场景。版权与署名要求见下方「版权与署名」一节。

---

## 亮点

- **支持所有打印机**：Zebra 走 ZPL（网络 / USB / 系统打印队列），QR-588 等 TSPL 机型走内置 TSPL 直发；Windows 无驱动 USB 直连与蓝牙 SPP 串口直连，移动端浏览器支持 WebUSB / Web Bluetooth 直连，其它品牌只要有 Windows 驱动就能通过系统打印队列输出。
- **支持表格**：表格是独立对象，整张表由一个 Canvas 一次绘制完成。可以拖内部竖线改列宽、拖横线改行高，右键合并 / 拆分单元格，单元格里直接写文字。
- **能打开 `.ddl` / `.xtc` 老文件**：两者都能直接打开转成可编辑设计（文字、条线、框、条码 / 二维码、表格网格都还原；内嵌图片暂不导入）；安装后 `.xtc` 文件可直接双击用 LWLabel 打开。
- **所见即所印**：画布用系统原字体渲染，打印时不再替换字体，避免「屏幕上好好的、打出来字叠在一起」。
- 可视化画布：图层、对齐参考线、文本、序列号、28 种条码、形状、图片和图形符号。
- 可编辑的 ZPL 源码，并附带每条 ZPL II 命令的参考。
- 变量、CSV、Excel 和数据库批量。
- GS1 与 EAN/UPC 内容构建器，带校验。
- QR / Data Matrix / Aztec 内容构建器：网址、Wi-Fi、联系人、邮件、电话、短信、坐标，以及 QR 与 Data Matrix 上的 GS1 Digital Link。
- 37 种界面语言，浅色 / 深色主题。
- 桌面端内置 MCP 服务，可接本地 AI 助手。
- **内置 AI 助手**：接入在线（DeepSeek、通义千问 DashScope 兼容模式、硅基流动、OpenRouter、Kimi、智谱、OpenAI 等）与本地（LM Studio、Ollama，OpenAI 兼容 `/v1`，只需改 Base URL）方案；模型只输出受约束的模板 JSON / 结构化变更操作 / 字段映射，经 LWLabel 的 Schema、越界与重叠检查、序列化和 ZPL 渲染校验后落到画布，修改可一步撤销；支持流式输出、自动回退备用方案、密钥存入系统凭据库、独立配置向量模型与 token 消耗估算。

## 安装包下载

当前版本 **0.0.43（0.42）**（Windows x64，NSIS 安装程序）：

- GitHub Releases（推荐）：<https://github.com/GuestXTC/LWLabel/releases/latest>
- 直链：<https://github.com/GuestXTC/LWLabel/releases/download/v0.0.43/LWLabel_0.0.43_x64-setup.exe>
- Gitee 仓库：<https://gitee.com/GuestXTC/LWLabel>（发行版页，包以 GitHub Releases 为准）

Release 同时附带 `latest.json` 与 `LWLabel_0.0.43_x64-setup.exe.sig`，应用内「检查更新」会读取 `releases/latest/download/latest.json` 并校验签名。

版本说明见 [`VERSIONS.md`](VERSIONS.md)。版本号每次提交加 0.01（0.01 → 0.02 → 0.03……），界面显示取末位。

**LWLabel标签软件交流qq群：69909136**

```powershell
# 静默安装（覆盖升级）
.\LWLabel_0.0.43_x64-setup.exe /S
```

首次运行若被 SmartScreen 拦截，点「更多信息 → 仍要运行」即可（SignPath Foundation 签名接入完成前发布的安装包尚未做代码签名；接入后只有签名后的安装包才会发布）。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

本仓库已向 SignPath Foundation 提交免费代码签名申请；接入后，Windows 安装包由 SignPath Foundation 提供免费代码签名。只有在本仓库的 GitHub Actions（GitHub 托管 runner）上构建、并由同一次运行产出的安装包才会被提交签名；每一次签名请求都要人工审批。

- **Authors / Committers（作者与提交者）**：GuestXTC（[@GuestXTC](https://github.com/GuestXTC)）— 负责开发、构建、测试并提交签名请求。
- **Reviewers（审核人）**：GuestXTC — 审核外部提交的变更。
- **Approvers（审批人）**：GuestXTC — 在 SignPath 后台逐条人工审批或拒绝签名请求。
- **构建系统**：GitHub Actions，`windows-latest` 托管 runner；产物先 `upload-artifact`，再由独立的签名 job 取回签名。
- **签名策略**：正式发布使用 `release-signing`（需人工审批）；试签使用 `test-signing`。
- **产物流向**：未签名安装包 → workflow artifact → SignPath 签名 → 校验 → 只有签名后的安装包才会挂到 Release / 提供下载。
- **本地与内网构建**：不经过 SignPath，用 `scripts/sign-windows.ps1` 做自签名；目标机器需把 `LWLabel-selfsigned.cer` 导入「受信任的根证书颁发机构」才会显示发布者。
- **隐私政策**：[PRIVACY.md](PRIVACY.md)。本程序不会向其他联网系统传输信息，除非用户或安装/操作人员明确要求（例如已配置的 AI 服务、数据源、打印服务器或 GitHub 更新检查，详见隐私政策）。
- **集成细节**：见 [`docs/code-signing.md`](docs/code-signing.md)。

## 快速上手

### 1. 先设标签

点空白画布取消选中，然后在 **属性** 页设置标签尺寸和打印分辨率。分辨率要和打印机一致，多数机型是 8 dot/mm（203 dpi），另有 6（152 dpi）、12（300 dpi）、24（600 dpi）。

### 2. 加对象

从左侧对象栏拖到画布，或双击直接放到中心。

<details>
<summary>对象栏里的条码</summary>

**一维：** Code 128、GS1-128、Code 39、Code 93、EAN-13、EAN-8、UPC-A、UPC-E、UPC/EAN 扩展、GS1 Databar、交叉二五码

**二维：** QR Code、Data Matrix、GS1 DataMatrix、PDF417、MicroPDF417、Aztec、Maxicode、CODABLOCK

**传统码制：** Codabar、Code 11、Code 49、工业二五码、标准二五码、LOGMARS、MSI、Plessey、Planet Code、POSTNET、TLC39

</details>

### 3. 改属性

选中对象后在 **属性** 页改内容、尺寸、字体和条码参数。Shift 点选或框选可以多选，位置和尺寸的改动会作用到所有选中对象。

表格的编辑方式不同：选中表格后，**按在格子里拖 = 移动整张表**，**按在内部线上拖 = 改列宽 / 行高**，右键菜单可以合并、拆分单元格。

### 4. 打印或导出

底部 **ZPL** 面板实时显示生成的指令，**复制** 直接进剪贴板，**输出** 打开输出对话框。

- **文件 → 导出 ZPL**：存 `.zpl`，或另存为 `.prn`
- **文件 → 输出**：两种去向
  - **打印**：Zebra 走网络、服务器打印，或桌面端的系统队列 / USB；TSPL 机型走内置直发；网页版与其它打印机使用「系统打印」，交给操作系统的打印对话框按驱动输出，不需要安装 Zebra Browser Print 代理
  - **文件**：导出 **PDF**（每个标签页一页）或 **PNG**（当前标签的画布快照）

### 5. 保存设计

**文件 → 保存设计** 默认写一个 `.lw`（内容是设计 JSON），也可以在同一对话框里选 `.prn`——两者字节完全一致，只是扩展名不同。文件包含导入的源和编辑器设置：分组、对象名、锁定与可见性、导出排除项、变量绑定。打开时按内容判断，旧的 `.prn` / `.zpl` / `.json` 设计也能直接打开，`.ddl` / `.xtc` 同样按内容识别后导入。

> 打开支持 `.ddl` / `.xtc` / `.zpl` / `.prn`（以及旧的 `.json`）；保存默认 `.lw`，可选 `.prn`（同内容）或 `.xtc`（旧版工程）。除这些之外不再支持其它格式。
> JSON同源的标签软件如下，理论上AI都可以适配
> 
>
> - TagSpaces：跨平台文件打标，标签存 sidecar json
> - MizTagger：Windows 资源管理器右键打标，数据 json 保存
> - Taganrog：单二进制跨平台，标签库整体 json
> - Labelme：图像标注，输出 json 标注文件
> - Label Studio：标注平台，支持 json 导入导出标注
> - 百川标签工具：标签模板用 json，兼容 ZPL/TSPL
> - JetLabel：Mac 标签工具，支持 json 数据源
> - Trilium Notes：知识库，标签属性可导出 json
> - `.ddl` 标签文件：旧标签软件导出的 XML 备份
> - TagStudio：文件图库标签管理，元数据开放可 json 导出
>   

## 从源码构建

```bash
pnpm install
pnpm dev                              # 本地开发
pnpm tauri build --bundles nsis       # 打 Windows 安装包
```

环境：Node 20+、pnpm 9+、Rust stable；Windows 上 `pnpm tauri build` 会自动准备 NSIS。

校验：

```bash
pnpm exec tsc -b
pnpm exec eslint src
pnpm exec vitest run
```

## 自托管

`docker/` 下有现成的 compose 配置，也可直接把 `dist/` 静态托管。Web 版通过「系统打印」对话框、网络直连或服务器打印机输出，不再依赖 Zebra Browser Print 代理。

## ZPL 命令覆盖

<!-- coverage:start (generated from packages/core/src/catalog/commands.json by scripts/gen-coverage.mjs; run `pnpm coverage:gen`) -->
132 of the 225 ZPL II commands are modelled in the browser. 15 more work with a connected printer on desktop and server. 2 more are planned for every build. 55 need a connected printer and are planned for desktop and server. See per-command coverage: [docs/zpl-coverage.md](docs/zpl-coverage.md).

| Area | Modelled |
|---|---|
| Layout & flow | 15 / 15 |
| Templates & variables | 3 / 3 |
| Barcodes | 29 / 29 |
| Fields | 16 / 17 |
| Serialisation | 2 / 2 |
| Encoding & language | 3 / 3 |
| Clock & time | 4 / 4 |
| Identity & access | 2 / 2 |
| Graphics | 10 / 14 |
| Media & feed | 9 / 9 |
| Text & fonts | 14 / 15 |
| Print quality | 10 / 18 |
| Configuration & persistence | 4 / 5 |
| Hardware / Host comm / RFID / Network | 11 / 89 |
<!-- coverage:end -->

## 版权与署名

本仓库是 **二次开发版**，请把下面的关系说清楚，避免把改动算到原作者头上：

- **上游项目**：ZPLab，作者 u8array，MIT 协议。原始版权声明保留在 [`LICENSE`](LICENSE)（`Copyright (c) 2026 u8array`），本仓库未修改该文件。
- **本定制版的改动**：打印链路重做（内置 TSPL 直发、系统原字体打印）、表格独立对象与手写 Canvas 绘制、界面按驰腾重排、新增 `.ddl` / `.xtc` 导入（转 ZPL 后走既有导入管线）、设计文件默认扩展名先改为 `.prn`、0.0.3 起改为 `.lw`（`.prn` 仍可另存，内容一致）等，均由本定制版作者完成，**不是上游作者的成果**。
- **分发要求**：按 MIT 协议，再分发时须同时保留 `LICENSE` 与上述版权声明；对外介绍时请写「基于开源项目 ZPLab（MIT）二次开发」。
- **商标**：Zebra 是 Zebra Technologies Corp. 的商标，本项目与其无隶属、无背书关系；其它商标归各自所有者。

## 赞助

感谢您的赞助！如果这个定制版帮你省了事，可以扫码请作者喝杯咖啡。

<img src="docs/sponsor-wechat.jpg" alt="微信支付赞赏码" width="260" />

