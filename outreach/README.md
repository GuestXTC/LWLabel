# LWLabel 外宣与公开信号建设包

这个目录解决一个具体问题：**项目本身已经有可用的 v1.0.1，但外部公开信号太少**——GitHub 新仓库（2026-12-19 创建）、Star / Fork / Contributors 少、缺少独立文章与讨论、没有机构背书。公开信号只能靠真实用户与真实内容慢慢积累，**不要购买 Star、刷 Fork、伪造贡献者或虚构机构背书**，这些既违反 GitHub 规则，也很容易被识破。

这里给出可以立即执行的物料和 30 天节奏。文件清单：

| 文件 | 用途 |
|---|---|
| `01-zh-article.md` | 知乎 / 掘金 / CSDN / 公众号长文（可直接粘贴发布） |
| `02-en-article.md` | dev.to / Hashnode / Medium 英文长文 |
| `03-community-posts.md` | V2EX、Show HN、Reddit、Product Hunt、微博/即刻短帖 |
| `04-outreach-emails.md` | 给 awesome-list、Dolibarr / ERP 社区、创客空间与职校的邮件 / PR 文案 |
| `05-30-day-plan.md` | 30 天执行表、指标与复盘方法 |

## 已完成的站内与仓库侧改造（2026-12-29）

- GitHub 仓库：补全 description、homepage（https://lwlabel.cn/）、18 个 topics；开启 Discussions 并发布欢迎帖；README 增加 Release / License / CI / Stars / Forks / Contributors / Last commit 徽章和「Community and contributing」区；新增 Issue 模板（Bug、功能建议、打印机兼容回报）、`SECURITY.md`、`CONTRIBUTING.md` 非代码贡献说明。
- 官网：新增 `contribute.html`（参与贡献指南 + FAQ 结构化数据），首页新增「开源社区」区，页脚 / 指南页 / 35 语言页加入 Discussions 与参与贡献入口，sitemap 更新为 49 个 URL。

## 发布前统一口径（不要写错）

- 当前版本 **v1.0.1（2026-12-28）**，MIT 许可，可免费商用；基于开源 ZPLab（MIT，u8array）二次开发。
- 36 种界面语言（**没有日语**）；Tauri 2 + React + Rust。
- 打印三通道：ZPL 原生（网络 / USB）、TSPL 直发、系统队列 / GDI；另支持 EPL / EPL2 / CPCL。
- 30 款打印机档案；**目前只有启锐 QR-588 50×40 / 100×70 有真实出纸记录**，其余如实写「规格支持 / 待真机验证」。
- 支持导入 `.ddl` / `.xtc` 与 ZPL；**不直接解析 BarTender `.btw`**，需要先在 BarTender 导出 ZPL 或按样张重绘。
- 签名策略：Windows 已申请 SignPath（免费代码签名，SignPath Foundation 提供证书），在获得签名前不要宣称「已签名」；macOS 为 ad-hoc 签名未公证。
- 常用链接：官网 https://lwlabel.cn/ ，在线体验 https://demo.lwlabel.cn/ ，GitHub https://github.com/GuestXTC/LWLabel ，Gitee https://gitee.com/GuestXTC/LWLabel ，QQ 群 69909136。

## 真实需求征集（发布前先做）

每篇文章末尾都留一个真实问题，方便收集评论与打印机实测：

> 你现在用什么打印机、标签尺寸多少？如果愿意，把型号和一张打印样张发到 GitHub Discussions，我们会把真实测试结果补进兼容列表。
