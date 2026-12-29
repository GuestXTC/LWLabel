# 我受够了每年续费的标签软件，于是做了个 MIT 开源的 LWLabel

> 适用平台：知乎专栏 / 掘金 / CSDN / 微信公众号。发布时把标题改成你自己的口吻即可。
> 建议配图（按顺序）：官网首页截图、标签设计界面 `assets/screenshot-light.png`、打印预览或二维码标签特写、GitHub 仓库截图、功能大全页截图。

做仓库、工厂、门店的人大概都遇到过这类场景：Excel 里有一批物料数据，要打成 50×40 的条码标签；原来用 BarTender、NiceLabel 或者某款国产标签软件，换电脑、加产线、装第二台机器就要再加一份授权，模板还不能跟着系统一起迁移。

我自己的做法是：**基于 MIT 开源的 ZPLab 二次开发，做成了一款免费、可商用、跨平台的标签设计打印软件 LWLabel**，现在已经发布到 v1.0.1，官网是 https://lwlabel.cn/ ，源码在 GitHub：https://github.com/GuestXTC/LWLabel 。

这篇文章不讲情怀，只讲它解决什么问题、已经做到哪一步、有哪些还不够好，以及你如何免费使用或参与。

## 它到底是什么

LWLabel 是一个 Tauri 2 + React + Rust 构建的桌面应用，同时提供 Web 版（https://demo.lwlabel.cn/）和可自托管的服务端版本：

- **Windows / macOS / Linux**：同一个安装包覆盖三种系统，Windows 安装包安装即用。
- **开源免费可商用**：MIT 许可证，不限制员工数、机器数、产线数，可以内网自建，也可以按自己的需求改代码。
- **保留上游署名**：它基于 u8array 的 ZPLab（MIT）二次开发，LICENSE 与 NOTICE 均完整保留；打印链路、表格对象、文本排版、服务端与界面都做了重写。

## 真正用得上的一些功能

### 1. 打印机不挑：ZPL 原生、TSPL 直发、系统队列三条通道

Zebra 等 ZPL 机型走网络或 USB 原生指令；TSC、启锐 QR-588 这类 TSPL 机型走内置直发通道，不需要装厂商的笨重工具；其他品牌只要有 Windows 驱动，就能走系统打印队列。还支持 EPL / EPL2 / CPCL，以及 WebUSB / Web Bluetooth 直连。

这里要说实话：内置了 **30 款打印机档案**，但真正有出纸记录的是 **启锐 QR-588 的 50×40 与 100×70 标签**；其余机型是按规格支持、待真机验证。官网「打印机兼容」页对每一款的状态都做了如实标注，也欢迎你提交真实测试结果，通过 Issue 模板回报即可。

### 2. 旧模板与 ZPL 能直接打开

- 直接打开 `.ddl` / `.xtc` 旧标签模板，还原文字、线条、边框、条码、二维码和表格网格（暂不导入嵌入图片）。
- ZPL 源码是可编辑源，ZPL II 225 条命令里 132 条可视化建模，桌面/服务端再补 15 条。
- 注意：**不是直接解析 BarTender 的 `.btw`**。如果原模板是 `.btw`，需要先在 BarTender 里导出 ZPL 或 PDF 样张，再迁移到 LWLabel；具体的 BarTender 替代与迁移步骤官网有一整页说明。

### 3. Excel / CSV / 数据库批量打印

数据源支持 CSV、Excel、SQLite、PostgreSQL、MySQL，一行数据一张标签。内置数据源中心、批量打印队列、打印站表单、热文件夹、CLI 与 HTTP API；需要跟 ERP 对接时，可独立运行，也可交给服务端调用打印。

### 4. 能连本地模型的 AI 助手

不是聊天窗口套壳：模型只输出受约束的模板 JSON、结构化编辑操作或字段映射，经过 schema、越界、重叠校验和 ZPL 渲染后才应用到画布，可以一步撤销。支持 DeepSeek、通义千问、Kimi、OpenAI 等在线模型，也支持 LM Studio、Ollama 本地模型——数据不出本机。桌面端还内置 MCP 服务，方便本地 AI 助手调用。

### 5. 表格、文字排版与合规能力

- 表格是独立对象，画布上直接拖动列宽、行高，右键合并 / 拆分单元格。
- 1.0 之后的文本排版：文本框内边距、边框、圆角、背景、行距段距、富文本、RTF 导入、字符映射、真实 TrueType 轮廓转曲线（中英文可正确转曲）。
- 28 种条码 / 二维码、GS1 / UDI、多标签拼版、RFID Gen2、切刀 / 剥离控制、审计追踪、电子签名、GHS 象形图、模板版本管理。

## 它现在还不完美

- 新仓库：2026 年 12 月 19 日才开源，Star 和 Fork 还很少，社区文档也在补齐。
- 真机验证的打印机类型有限，目前主要是 QR-588 系列；其他机型需要更多用户实测。
- 样式/高级排版与 BarTender 这种二十多年积累的商业软件相比仍有差距，路线图在 GitHub 公开，欢迎投需求。
- Windows 代码签名已申请 SignPath，在完成签名前可能出现 SmartScreen 提示；macOS 为 ad-hoc 签名，需要右键打开或执行 `xattr -dr com.apple.quarantine /Applications/LWLabel.app`。
- 不支持日语界面：目前提供 36 种语言，已明确移除日语入口（项目决定，不再新增）。

## 哪里下载、哪里反馈

- 官网（下载、文档、更新日志、打印机兼容表）：https://lwlabel.cn/
- 在线体验 Web 版：https://demo.lwlabel.cn/
- GitHub 仓库（源码、Releases、Issues）：https://github.com/GuestXTC/LWLabel
- Gitee 镜像：https://gitee.com/GuestXTC/LWLabel
- QQ 交流群：69909136

如果你也在用热敏标签机，想找一款能免费商用、支持 ZPL/TSPL、能批量打印的软件，欢迎先下载试一下；如果觉得有用，**给 GitHub 点个 Star** 是最直接的帮助。也欢迎在评论区或 GitHub Discussions 写下你的打印机型号、标签尺寸和遇到的问题，真实的测试反馈比任何宣传都更有用。
