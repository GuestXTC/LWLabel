# 外联邮件与 PR 文案（只做真实合作，不伪造机构背书）

先说明：机构支持必须是真实使用、真实集成或真实合作。下面每封邮件都以「介绍开源项目 + 请求反馈/收录」为目标，不要求对方站台。

## 1. awesome-list PR / Issue 文案

**适用**：`awesome-tauri`、`awesome-selfhosted`（以自托管服务端版提交，需先确认其收录标准）、`awesome-barcode`、`awesome-label-printing` 等。先 Fork、按各仓库 CONTRIBUTING 的格式新增一行，再提 PR。

**PR 标题**：Add LWLabel (open-source label designer & print server)

**PR 正文**：

```markdown
Adds LWLabel to the [relevant section]:

- **LWLabel** – Open-source (MIT) label design and printing app for Windows, macOS, Linux and the web. Visual designer, ZPL/TSPL direct printing, CSV/Excel/DB batch printing, REST API/CLI and Docker server edition.
  - Website: https://lwlabel.cn/
  - Source: https://github.com/GuestXTC/LWLabel
  - License: MIT
```

**Issue 版本（不确定是否符合收录标准时先问）**：

> Hi maintainers, would LWLabel fit this list? It is MIT-licensed, actively developed (current v1.0.1), self-hostable via Docker and supports ZPL/TSPL label printers. Happy to adjust the entry or submit a PR following your format. Thanks!

## 2. Dolibarr / ERP 社区

LWLabel 已有 ERP 集成与独立标签打印能力，Dolibarr 用户常需要直接打印产品/仓储标签。**先在 Dolibarr 论坛搜索是否允许发布第三方工具**，再以「免费开源方案交流」发帖：

**English (Dolibarr forum / GitHub discussions of similar ERP projects)**

> Hi everyone,
>
> I maintain LWLabel, an MIT-licensed label designer and print platform. Besides the desktop app, it can run as a self-hosted REST/CLI server or be called from an ERP without modifying the ERP core, and it prints to ZPL printers over the network as well as TSPL thermal printers directly.
>
> We don't directly parse BarTender .btw files, but ZPL export and .ddl/.xtc import are supported. I'm looking for one or two people who integrate label printing with Dolibarr / ERP workflows to try it and share real feedback (what works, what is missing).
>
> Docs: https://lwlabel.cn/docs.html · Source: https://github.com/GuestXTC/LWLabel
>
> If this is not the right place to post, please let me know and I'll remove it. Thanks!

**中文：面向 ERP 实施/服务商**

> 你好，我们维护开源标签打印软件 LWLabel（MIT，免费商用），支持 Windows/macOS/Linux、Web 版与自托管服务端，能通过 HTTP API / CLI / 热文件夹被 ERP/MES 调用打标，也支持旧 `.ddl`/`.xtc` 模板迁移。想找 2 家做仓储/制造业 ERP 的团队做真实场景测试，提供免费技术对接与问题优先响应，不要求商业回报，只希望把实际使用反馈写进案例。官网：https://lwlabel.cn/ 

## 3. 创客空间 / 学校实训室 / 图书馆

**邮件主题**：免费开源的标签设计软件 LWLabel（MIT），适合创客空间与实训室

> 老师 / 你好：
>
> 我们是开源项目 LWLabel（https://lwlabel.cn/），一款 MIT 许可、可免费商用的标签设计打印软件，支持 Windows / macOS / Linux 与浏览器，内置条码二维码、表格、Excel 批量打印与 30 款打印机档案，适合标签制作、仓储物流、物联网与创客课程使用。
>
> 我们不收取任何授权费用，也没有商业推广预算；目前最需要的是真实使用反馈，特别是不同型号热敏打印机的测试结果。如果贵校/空间正在用热敏标签机，欢迎试用并把遇到的兼容问题反馈给我们；如果觉得适合推荐给学生，我们可以提供一份简短的上手指南。
>
> 官网：https://lwlabel.cn/  文档：https://lwlabel.cn/docs.html  源码：https://github.com/GuestXTC/LWLabel
>
> 感谢阅读，若不合适请忽略此邮件。

## 4. 独立技术博主 / 标签行业作者

**主题**：开源标签软件 LWLabel 资料包（可直接引用，无需付费）

> 你好，刷到你写的 [标签打印 / 条码 / 仓储管理] 内容，觉得很受启发。分享一个开源资料给你：LWLabel（MIT）是一款支持 ZPL/TSPL 的标签设计打印软件，官网有完整的中文文档、更新日志和打印机兼容表：https://lwlabel.cn/
>
> 如果之后要做“免费替代 BarTender”或“Excel 批量打印标签”选题，可以免费取用产品截图与数据，我们不需要软文或正面评价，如实评测即可。有需要补充的技术参数，直接回复邮件。
>
> 隐私说明：你不会加入任何群发列表，如不希望再收到邮件，回复“不再联系”即可。

## 5. 开源项目之间互链（真实的上下游关系）

- 上游 **ZPLab (u8array)**：在 README/Discussions 里礼貌告知二次开发情况并致谢，请求在项目描述允许范围内互链（不擅自修改上游仓库）。
- 同类开源工具（如其他标签设计师、条码生成器）：以技术交流为名发一段简短介绍，探讨互链或对比文档，不刷 PR 广告。
- 标签机/耗材商家：如果客户经常问“用什么软件打标签”，可以提供给客服/店主一份免费介绍卡片（官网链接 + 下载直链），请对方在真实推荐时使用；**不要购买评价、不要伪造客户 logo**。

## 6. 机构合作邮件跟进节奏

- 第 0 天发送；第 5 天礼貌跟进一次；再无回复就停止，不连续骚扰。
- 有真实使用反馈后：请求允许在官网「用户与案例」页署名（个人/团队/机构均可），务必留存书面许可截图；没有许可不写、不放 logo。
- 任何合作都不以“付费买背书”为前提；如果对方要求付费推广，按普通广告预算单独评估，不在官网伪装成机构背书。
