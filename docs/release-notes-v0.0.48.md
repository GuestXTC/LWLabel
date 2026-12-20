# LWLabel 0.0.48（0.48）

## P1 · 模板、审计与打印诊断

- **模板迁移对照**：导入摘要新增「已保留对象 / 有损或已转换 / 需人工处理」三栏对照，按导入命令归并去重展示，导入前即可判断哪些内容需要人工处理。
- **权限与审计**：服务端支持可选只读令牌 `LWLABEL_READONLY_TOKEN`（写请求返回 403）；新增 `audit_log` 表与仅管理员可读的 `GET /api/v1/audit`，记录模板创建/修改/归档/版本/回滚/发布、审核与评论及打印发送/补打/导入；设置页「我的服务器」新增「权限与审计」区域，可按模板/打印筛选并按需刷新。
- **打印失败诊断闭环**：新增 10 类失败原因分类与三语处理建议，显示在打印队列失败项（附「打开打印机医生」入口）和打印审计失败行。
- **版本信息**：模板版本列表补充显示作者；迁移对照和诊断文案均覆盖英文 / 简体 / 繁体。

## P2 · 规则脚本、团队协作与 AI 入口

- **高级规则和脚本**：条件打印新增安全表达式脚本，支持直接引用变量名，如 `notEmpty(批号) && (qty >= 10 || matches(客户, "^VIP"))`；内置 `empty / notEmpty / len / contains / startsWith / endsWith / matches / upper / lower` 和 `&& || ! == != > >= < <=`、括号。面板提供「规则 / 表达式脚本」切换、错误提示和按当前默认值的实时预览；表达式为空或出错时按不打印处理，预览与 ZPL 导出一致。
- **团队协作**：模板状态新增「审核中」，支持「提交审核 → 通过并发布 / 退回修改」；审核期间锁定新版本与回滚；新增模板评论（列表、发表、标记已解决、重新打开）与审计记录。数据库升级到 migration 4（`template_comments` 表）；只读令牌可查看评论但不能写入。模板库详情新增「团队评审」面板。
- **AI 辅助生成标签**：空工作区、新建标签向导和欢迎卡片新增「AI 生成标签」入口；AI 助手加入物流面单、外箱箱贴、资产标签、零售价签，以及放大条码、加边框、整体居中等待填预设；明确提示先生成并校验摘要，点击「应用到画布」才生效，并可一步撤销。

## 兼容性

- 模板格式、`.lw` / `.prn` / `.xtc` 文件与 ZPL 输出保持兼容；旧文档和既有配置继续可用。
- 服务端数据库自动从旧版本升级（新增审计表与评论表）；旧版服务端没有审核/评论路由，使用团队评审需同步升级服务端。
- `v0.0.2` 审核样本 Release 保持不动。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.48_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.48-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.48_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy