# 21 CFR Part 11 合规证据包与导出说明

> 本文件及系统导出的证据包是交付给受监管客户的合规证据工具，不构成法律意见或合规认证；上线前须由客户质量部门按 CSV（计算机化系统验证）计划审核、执行并签核。

## 1. 一键导出证据包

服务端提供真实数据库导出接口（需要 `audit:read` 权限，如管理员令牌或审核员/只读令牌）：

```bash
# JSON 证据包（含 integrity.checksum）
curl -H "Authorization: Bearer $LWLABEL_TOKEN" \
  https://lwlabel.cn/api/v1/compliance/part11/evidence > lwlabel-part11-evidence.json

# 人类可读 Markdown 证据包（响应头 X-LWLabel-Evidence-SHA256 为同一校验和）
curl -H "Authorization: Bearer $LWLABEL_TOKEN" \
  "https://lwlabel.cn/api/v1/compliance/part11/evidence?format=markdown" > lwlabel-part11-evidence.md

# IQ / OQ / PQ 验证协议模板
curl -H "Authorization: Bearer $LWLABEL_TOKEN" \
  "https://lwlabel.cn/api/v1/compliance/validation-template?format=markdown" > validation-protocol.md
```

- 每次导出都会在审计日志追加 `compliance.part11.export` 记录（对象类型 `evidence`，明细 `format=json|markdown`），证据包反映的是追加该记录之后、序列化之前的状态。
- `format` 仅支持 `json`（默认）与 `markdown`，其他值返回 400；无权限返回 403。

### 证据包字段（JSON schema v1）

| 字段 | 内容 |
|---|---|
| `schemaVersion` / `generatedAt` | 证据包格式版本（当前 1）与 UTC 生成时间 |
| `system` | 产品名 `LWLabel`、运行版本、数据库架构版本（迁移号） |
| `counts` | 审计条目、打印作业、模板、模板版本、电子签名数量 |
| `auditChain` | 审计链校验结果：`ok`、`total`、`chained`、`legacy`、`lastHash`、`anchor`、`brokenAt`、`reason` |
| `printJobsByStatus` | 按 `queued/sent/failed` 等状态汇总的打印作业数 |
| `templates` | 每个模板的 id、名称、状态、当前版本号及该版本 SHA-256 |
| `retention` | 审计/打印/签名保留天数及最近更新人、更新时间 |
| `signatures` | 签名总数、最近 100 条明细（签署人、角色、含义、原因、目标类型/ID/哈希、签名哈希、时间）与全部签名集合摘要 `digest` |
| `controls` | 13 项 Part 11 控制对照，状态区分「已实现 / 系统支持 + 客户执行 / 客户责任」 |
| `validationProtocol` | 配套验证协议标识（`lwlabel-part11-validation-v1`）与文档位置 |
| `limitations` | 边界声明：非认证产品、客户责任、UTC 时钟、非 PKI 签名等 |
| `integrity` | `{ "algorithm": "sha256", "checksum": "<hex>" }` |

### 校验证据包完整性

校验和对「去除 `integrity` 字段、按键名递归排序后的紧凑 JSON」计算 SHA-256。可用任意语言复算，Node.js 示例：

```js
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === "object"
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
    : v;
const bundle = JSON.parse(readFileSync("lwlabel-part11-evidence.json", "utf8"));
const { integrity, ...body } = bundle;
const actual = createHash("sha256").update(JSON.stringify(sortKeys(body))).digest("hex");
console.log(actual === integrity.checksum ? "证据包完整" : "证据包被修改");
```

任何字段被改动、删行或重排记录，校验都会失配；请将导出的 JSON/Markdown 及 SHA-256 一并存入受控记录库。

## 2. 系统信息登记（由客户填写）

| 项目 | 填写内容 |
|---|---|
| 产品名称 / 版本 | LWLabel ____（以 `/api/v1/health` 与证据包 `system.version` 为准） |
| 安装包哈希（SHA-256） | 由 `LWLabel_<版本>_x64-setup.exe` 计算 |
| 部署方式 | 本机桌面端 / 自有服务器 / lwlabel.cn（Docker 镜像标签 ____） |
| 操作系统与浏览器 | Windows ____ / Linux ____ / macOS ____ |
| 数据库 / 存储位置 | 本机用户数据目录 / 服务器 `lwlabel-data` 卷 |
| 保留期设置 | 审计 ____ 天 / 打印 ____ 天 / 签名 ____ 天（默认 2555 / 730 / 2555） |
| 账号与签名方式 | 管理员令牌 / 角色令牌 / OIDC / LDAP；签名二次确认：令牌或独立签名口令 |
| 时间同步来源 | NTP 服务器：________；时区策略：UTC 存储、________ 显示 |

## 3. 电子记录控制对照（系统实现与客户责任）

证据包内 `controls` 数组为完整 13 项，核心摘要如下：

| 条款/主题 | 系统实现 | 证据入口 | 状态 |
|---|---|---|---|
| §11.10(a) 验证 | 随产品提供 IQ/OQ/PQ 模板、release notes、金样测试与兼容实验室记录 | `docs/compliance/validation-protocol-template.md`、`GET /api/v1/compliance/validation-template` | 系统支持 + 客户执行 |
| §11.10(b) 有效/未被篡改记录 | 审计哈希链、模板版本与打印载荷 SHA-256、证据包校验和 | `GET /api/v1/compliance/audit/verify`、证据包 `integrity` | 已实现 |
| §11.10(c) 准确完整副本 | 审计/打印/签名 CSV 与 PDF 导出；证据包 JSON/Markdown | `GET /api/v1/compliance/report?type=audit\|print\|signatures&format=csv\|pdf` | 已实现 |
| §11.10(d) 记录保护与可检索 | 可配置保留期、备份/恢复、清理时保留审计链锚点 | `GET/PUT /api/v1/compliance/retention`、`POST /api/v1/compliance/retention/apply` | 系统支持 + 客户执行 |
| §11.10(e) 安全时间戳审计追踪 | 所有写操作自动追加 UTC 审计条目并链接前一条哈希 | `GET /api/v1/audit`、`/compliance/audit/verify` | 已实现 |
| §11.10(g) 权限检查 | 令牌/只读令牌/治理角色令牌、OIDC/LDAP、逐路由权限校验 | 角色矩阵与审计 `actor`/`role` | 系统支持 + 客户执行 |
| §11.10(h)(i)(j) 设备、培训与责任制度 | 服务器端校验；人员培训、设备物理管控与签名责任制度属企业 SOP | 客户 SOP | 客户责任 |
| §11.50 / §11.70 电子签名 | 二次确认后记录签署人、角色、含义、原因、目标哈希、签名哈希 | `POST/GET /api/v1/signatures` | 系统支持 + 客户执行 |
| §11.100 / §11.200 账号唯一性与双因子 | 本地令牌/角色或组织 SSO 账号；非连续签署需重新输入令牌或签名口令 | SSO 配置、`POST /api/v1/signatures` | 客户账号治理 + 二次确认已实现 |

**边界说明**：LWLabel 不是经过第三方认证的 Part 11 产品；电子签名为绑定 SHA-256 目标哈希的证据型签名，不是 PKI/CMS 数字证书签名；时间戳依赖服务器系统时钟。适用性、验证结论与放行决定由客户质量部门负责。

## 4. 验证文档与执行记录

- 完整协议模板见 [`validation-protocol-template.md`](./validation-protocol-template.md)，包含 IQ 6 项、OQ 12 项、PQ 6 项、偏差记录与批准签署栏；也可通过接口下载同一内容。
- 客户须在副本中填写站点编号、产品版本、测试设备、实测证据与签字，作为受控记录归档；协议末尾列出配套接口。

## 5. 变更与事件记录

| 日期 | 版本 | 变更内容 | 审批人 | 备份位置 | 回滚方式 |
|---|---|---|---|---|---|
| | | | | | |

以下变化需触发再验证评估：主/次版本升级、数据库架构迁移、打印通道变更、角色/签名策略调整、服务器迁移、备份恢复至新环境。

## 6. 归档检查清单

- [ ] 证据包 JSON 与 Markdown 均已导出，SHA-256 记录在归档清单中，复算一致。
- [ ] 审计链验证 `ok:true`；如存在历史未链接条目（`legacy > 0`），记录原因与迁移计划。
- [ ] 电子签名记录与批准的放行/审核单一一对应。
- [ ] 保留期策略经质量部门批准；dryRun 预览与实际清理记录已归档。
- [ ] 备份文件已在隔离环境完成恢复演练。
- [ ] IQ/OQ/PQ 协议及偏差已签署关闭，批准人签字齐全。

## 7. 签署

| 角色 | 姓名 | 签名 | 日期 |
|---|---|---|---|
| 系统所有者 | | | |
| 质量负责人 | | | |
| IT / 验证负责人 | | | |