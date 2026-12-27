import { createHash } from "node:crypto";
import { verifyAuditChain, type AuditChainVerification } from "./audit.js";
import {
  listSignatures,
  getRetentionSettings,
  type ElectronicSignature,
  type RetentionSettings,
} from "./compliance.js";
import type { Db } from "./db.js";

export interface Part11Counts {
  auditEntries: number;
  printJobs: number;
  templates: number;
  templateVersions: number;
  signatures: number;
}

export interface Part11TemplateRecord {
  id: string;
  name: string;
  status: string;
  currentVersion: number;
  sha256: string | null;
}

export type Part11ControlStatus = "implemented" | "shared" | "customer";

export interface Part11Control {
  id: string;
  section: string;
  requirement: string;
  implementation: string;
  evidence: string;
  status: Part11ControlStatus;
}

export interface Part11EvidenceBody {
  schemaVersion: 1;
  generatedAt: string;
  system: { product: "LWLabel"; version: string; databaseSchemaVersion: number };
  counts: Part11Counts;
  auditChain: AuditChainVerification;
  printJobsByStatus: Record<string, number>;
  templates: Part11TemplateRecord[];
  retention: RetentionSettings;
  signatures: {
    total: number;
    latest: ElectronicSignature[];
    digest: string;
  };
  controls: Part11Control[];
  validationProtocol: { id: string; stages: string[]; document: string };
  limitations: string[];
}

export interface Part11Evidence extends Part11EvidenceBody {
  integrity: { algorithm: "sha256"; checksum: string };
}

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(source)
        .sort()
        .map((key) => [key, sortKeys(source[key])]),
    );
  }
  return value;
};

/** Deterministic JSON used for the bundle checksum: keys sorted at every level. */
export const canonicalJson = (value: unknown): string => JSON.stringify(sortKeys(value));

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

export const PART11_CONTROLS: Part11Control[] = [
  {
    id: "11.10-a",
    section: "§11.10(a)",
    requirement: "Validation of systems to ensure accuracy, reliability, consistent intended performance",
    implementation:
      "IQ/OQ/PQ validation protocol template, release notes, reproducible golden tests and compatibility lab records are shipped with the product.",
    evidence: "docs/compliance/validation-protocol-template.md; GET /api/v1/compliance/validation-template",
    status: "shared",
  },
  {
    id: "11.10-b",
    section: "§11.10(b)",
    requirement: "Ability to discern invalid or altered records",
    implementation:
      "Append-only audit log with SHA-256 hash chain and retention anchor; template versions and print jobs store SHA-256 payload hashes; evidence bundle carries its own SHA-256 checksum.",
    evidence: "GET /api/v1/compliance/audit/verify; GET /api/v1/compliance/part11/evidence",
    status: "implemented",
  },
  {
    id: "11.10-c",
    section: "§11.10(c)",
    requirement: "Generation of accurate and complete copies of records in human readable and electronic form",
    implementation:
      "CSV and PDF exports for audit, print and signature records; Markdown and JSON Part 11 evidence export.",
    evidence: "GET /api/v1/compliance/report; GET /api/v1/compliance/part11/evidence?format=markdown",
    status: "implemented",
  },
  {
    id: "11.10-d",
    section: "§11.10(d)",
    requirement: "Protection of records to enable their accurate and ready retrieval throughout the records retention period",
    implementation:
      "Configurable retention windows, SQLite database backup/restore and pruning that preserves an audit-chain anchor.",
    evidence: "GET/PUT /api/v1/compliance/retention; POST /api/v1/compliance/retention/apply",
    status: "shared",
  },
  {
    id: "11.10-e",
    section: "§11.10(e)",
    requirement: "Secure, computer-generated, time-stamped audit trail",
    implementation:
      "Every mutating API action appends a UTC timestamped entry chained to the previous hash; verification recomputes the full chain.",
    evidence: "GET /api/v1/audit; GET /api/v1/compliance/audit/verify",
    status: "implemented",
  },
  {
    id: "11.10-g",
    section: "§11.10(g)",
    requirement: "Use of authority checks to ensure only authorized individuals use the system",
    implementation:
      "Bearer tokens, read-only tokens, per-governance role tokens, optional OIDC/LDAP sign-in and route-level permission checks.",
    evidence: "RBAC/SSO configuration; server audit log actor/role columns",
    status: "shared",
  },
  {
    id: "11.10-h",
    section: "§11.10(h)",
    requirement: "Use of device checks where appropriate",
    implementation: "Server-side input validation and local printer channel selection; physical device controls are operational.",
    evidence: "Operational SOP (customer responsibility)",
    status: "customer",
  },
  {
    id: "11.10-i",
    section: "§11.10(i)",
    requirement: "Determination that persons have the education, training and experience to perform assigned tasks",
    implementation: "Training records and operator qualification are managed by the regulated organization.",
    evidence: "Customer training SOP",
    status: "customer",
  },
  {
    id: "11.10-j",
    section: "§11.10(j)",
    requirement: "Written policies holding individuals accountable for actions under their electronic signatures",
    implementation: "Signed-record identity comes from the configured account/token; legal accountability policy is organizational.",
    evidence: "Customer signature policy",
    status: "customer",
  },
  {
    id: "11.10-k",
    section: "§11.10(k)",
    requirement: "Documentation of system controls, access and change control",
    implementation:
      "Versioned releases, release notes, audit of governance changes, template version history and this control matrix.",
    evidence: "docs/release-notes-v*.md; template versions API",
    status: "shared",
  },
  {
    id: "11.50",
    section: "§11.50 / §11.70",
    requirement: "Signed electronic records show signer, date/time and meaning; signature linked to the record",
    implementation:
      "Electronic signatures require re-confirmation of the token or signing password and bind actor, role, meaning, reason and SHA-256 target hash; list is exported newest first.",
    evidence: "GET/POST /api/v1/signatures; GET /api/v1/compliance/report?type=signatures",
    status: "shared",
  },
  {
    id: "11.100",
    section: "§11.100",
    requirement: "Uniqueness of electronic signatures and identity verification",
    implementation:
      "Local tokens/roles can be distinct per person, but the system cannot prove legal identity; using organization-managed SSO accounts or personal tokens is the customer's responsibility.",
    evidence: "SSO/LDAP setup; account issuance SOP",
    status: "customer",
  },
  {
    id: "11.200",
    section: "§11.200",
    requirement: "Two identification components for non-continuous signing sessions",
    implementation:
      "Signature creation checks the bearer session plus a second factor: re-entry of the current token or the dedicated signing password.",
    evidence: "POST /api/v1/signatures; server signing-password option",
    status: "implemented",
  },
];

export const PART11_LIMITATIONS: string[] = [
  "LWLabel provides configurable controls and evidence exports; it is not certified as a 21 CFR Part 11 compliant product.",
  "The regulated organization is responsible for intended-use validation (IQ/OQ/PQ execution and approval), account identity proofing, SOPs, training and retention decisions.",
  "Timestamps use the server's system clock in UTC; clock synchronization and time-zone policy are operational responsibilities.",
  "Electronic signatures here are evidence records bound to a SHA-256 target hash; they are not certificate-based digital signatures (PKI/CMS).",
  "The evidence bundle proves integrity relative to the moment it was generated; store the exported file and its SHA-256 in a controlled repository.",
];

export const VALIDATION_PROTOCOL_ID = "lwlabel-part11-validation-v1";

/** Installation / Operational / Performance Qualification protocol shipped with the app. */
export const VALIDATION_PROTOCOL_TEMPLATE = `# LWLabel IQ / OQ / PQ 验证协议模板

文档编号：LW-VAL-\${SITE}-\${YYYYMMDD}  版本：1.0  适用产品版本：LWLabel \${VERSION}
适用法规框架：21 CFR Part 11（电子记录与电子签名）、EU GMP Annex 11（参考）
说明：本模板是验证起点，不构成合规认证。受监管企业须由质量部门批准、执行并签核，按实际工艺增删测试项。

## 1. 目的与范围
- 目的：证明 LWLabel 在既定用途下能准确、可靠、一致地生成、存储、检索标签模板与打印记录，并满足电子记录/电子签名控制要求。
- 范围：桌面设计器、打印通道（ZPL/TSPL/系统队列）、局域网服务端（模板库、审计日志、电子签名、合规导出、模板版本、备份恢复）。
- 不在范围：网络与操作系统基础设施、打印机硬件校准、操作员培训（另行验证）。

## 2. 角色与职责
| 角色 | 职责 | 签字日期 |
| --- | --- | --- |
| 质量负责人（QA） | 批准协议、偏差与最终报告 | |
| 系统负责人（SME） | 安装、配置、执行测试、整理证据 | |
| 独立复核人 | 复核原始证据与结论 | |

## 3. 验证前提与测试环境
- [ ] 已记录待测系统版本（应用关于页/健康接口 \`/api/v1/health\` 返回的版本号）、操作系统版本、浏览器/WebView 版本。
- [ ] 已记录服务端部署位置、数据库文件路径、数据卷与备份位置。
- [ ] 已定义受控账号：管理员令牌、只读令牌、业务角色令牌（或 OIDC/LDAP 账号）及电子签名二次确认口令。
- [ ] 已冻结测试数据（模板、CSV 数据源、测试打印机或文件输出通道）。
- [ ] 已从受控来源获取安装包及校验和（GitHub Release 资产）。
- [ ] 已记录系统时间来源（NTP）与时区策略（系统统一以 UTC 记录时间戳）。

## 4. IQ 安装确认（Installation Qualification）
| 编号 | 检查项 | 预期结果 | 实测/证据 | 结果 |
| --- | --- | --- | --- | --- |
| IQ-01 | 安装包版本与发布说明一致 | 版本号、安装路径、文件版本与批准清单一致 | 截图/哈希 | ☐ |
| IQ-02 | 服务端健康检查 | \`GET /api/v1/health\` 返回 \`ok:true\` 且版本正确 | JSON 输出 | ☐ |
| IQ-03 | 数据库初始化与迁移版本 | 启动后数据库架构迁移到当前版本，无报错 | 启动日志 | ☐ |
| IQ-04 | 账号与权限矩阵 | 管理员/只读/角色令牌权限与批准矩阵一致，只读令牌写入被拒 | HTTP 403 记录 | ☐ |
| IQ-05 | 备份与恢复能力 | 可生成数据库备份并在隔离环境恢复后查询到模板与审计记录 | 备份文件、恢复截图 | ☐ |
| IQ-06 | 打印机/输出通道 | 至少一台目标打印机或测试通道完成连通与测试页 | 测试页/日志 | ☐ |

## 5. OQ 运行确认（Operational Qualification）
| 编号 | 测试项 | 操作步骤 | 预期结果 | 证据 | 结果 |
| --- | --- | --- | --- | --- | --- |
| OQ-01 | 模板创建与版本留痕 | 创建标签模板，保存两个版本并填写变更说明 | 版本号递增，历史版本可查询、对比、回滚；版本含 SHA-256 | 版本接口 JSON | ☐ |
| OQ-02 | 打印作业与载荷哈希 | 使用测试数据打印 2 份，随后重印 1 份 | 打印日志记录模板/版本/份数/操作员/状态/载荷 SHA-256 与重印来源 | \`GET /api/v1/print/jobs\`/审计页 | ☐ |
| OQ-03 | 审计追踪防篡改 | 执行登录/修改/打印后查询审计链；在测试副本中直接篡改一条审计记录再验证 | 正常时 \`ok:true\`；篡改后返回 \`ok:false\` 且给出 \`brokenAt\`/原因 | 验证接口 JSON | ☐ |
| OQ-04 | 电子签名二次确认 | 错误口令签名一次；正确口令签名一次 | 错误返回 403 且不落库；正确记录签名者、角色、含义、原因、目标哈希与签名哈希 | 签名接口响应 | ☐ |
| OQ-05 | 签名与记录绑定 | 修改或被签名对象的目标哈希后列出签名 | 签名保留原 \`targetHash\`，可据此识别签署对象未被同步更改 | 签名列表 JSON | ☐ |
| OQ-06 | 记录导出 | 导出审计、打印、签名 CSV 与 PDF；导出 Part 11 证据包 JSON/Markdown | 导出文件可打开、内容完整、中文正常、证据包含校验和 | 导出文件 | ☐ |
| OQ-07 | 证据包完整性 | 重新计算证据包 SHA-256；修改副本中任一字段后再次校验 | 原始文件校验一致；被修改文件校验不一致 | 校验结果 | ☐ |
| OQ-08 | 保留期与归档清理 | 设置较短保留期，先 dryRun 再执行；验证审计链仍可验证 | dryRun 不删除；执行后旧记录删除且保留链锚 \`anchor\`，链条仍 \`ok:true\` | 保留接口 JSON | ☐ |
| OQ-09 | 并发与角色隔离 | 两个角色同时编辑/打印，只读角色尝试写入 | 无数据丢失，未授权写入被拒绝并记入审计 | 审计摘录 | ☐ |
| OQ-10 | 打印通道回退 | 断开目标网络打印机后打印 | 失败状态、错误原因与载荷哈希被记录，可安全重印且可追溯 | 打印日志 | ☐ |
| OQ-11 | 数据导入与变量求值 | 导入含多行数据的 CSV，批量预览并打印 | 每行数据与标签一一对应，空值/超界有预检告警 | 预览截图/日志 | ☐ |
| OQ-12 | 异常恢复 | 打印/导出过程中重启服务端后重新查询 | 已提交记录保留，审计链无断点，应用可继续操作 | 重启前后 JSON | ☐ |

## 6. PQ 性能确认（Performance Qualification）
在真实生产流程、真实打印机与经培训操作员下连续执行至少 \${PQ_DAYS}（建议 3–5）个生产日或 \${PQ_BATCHES}（建议 ≥3）个批次：
| 编号 | 检查项 | 预期结果 | 证据 | 结果 |
| --- | --- | --- | --- | --- |
| PQ-01 | 生产标签首件检查 | 首件条码/二维码可扫、内容与工单一致，抽检记录完整 | 首件记录 | ☐ |
| PQ-02 | 批量打印完整性 | 计划数量 = 成功打印数量 + 已记录失败数量，无未记录重印 | 生产日报/打印日志 | ☐ |
| PQ-03 | 签名审批流程 | 每批放行记录均有对应电子签名，含义与原因清晰 | 签名导出 | ☐ |
| PQ-04 | 审计复核 | 质量人员抽查审计链并签字确认 | 审核记录 | ☐ |
| PQ-05 | 异常与偏差处理 | 所有打印失败/偏差均记录原因、处理与重印去向 | 偏差日志 | ☐ |
| PQ-06 | 最终证据包归档 | 生成并归档 Part 11 证据包（JSON+Markdown）及 SHA-256 | 归档清单 | ☐ |

## 7. 偏差与变更记录
| 编号 | 日期 | 关联测试 | 偏差描述 | 影响评估 | 纠正措施 | 关闭人/日期 |
| --- | --- | --- | --- | --- | --- | --- |
| DEV-01 | | | | | | |

以下情形触发再验证或变更评估：升级主/次版本、变更数据库架构、更换打印通道、修改角色/签名策略、迁移服务器、恢复备份到新环境。

## 8. 结论与批准
- 验证结论：☐ 通过  ☐ 有条件通过（附偏差）  ☐ 不通过
- 质量负责人签字：________  日期：________
- 系统负责人签字：________  日期：________
- 独立复核人签字：________  日期：________

## 9. 配套证据获取方式
- 证据包：\`GET /api/v1/compliance/part11/evidence\`（JSON，默认）或 \`?format=markdown\`。
- 审计链校验：\`GET /api/v1/compliance/audit/verify\`。
- 记录导出：\`GET /api/v1/compliance/report?type=audit|print|signatures&format=csv|pdf\`。
- 电子签名：\`GET/POST /api/v1/signatures\`。
- 保留策略：\`GET/PUT /api/v1/compliance/retention\`、\`POST /api/v1/compliance/retention/apply\`。
- 验证协议模板接口：\`GET /api/v1/compliance/validation-template\`。
`;

export function buildPart11Evidence(db: Db, opts: { version: string; now?: Date }): Part11Evidence {
  const generatedAt = (opts.now ?? new Date()).toISOString();
  const count = (sql: string): number => (db.prepare(sql).get() as { n: number }).n;
  const auditEntries = count("SELECT COUNT(*) AS n FROM audit_log");
  const printJobs = count("SELECT COUNT(*) AS n FROM print_jobs");
  const templatesCount = count("SELECT COUNT(*) AS n FROM templates");
  const templateVersions = count("SELECT COUNT(*) AS n FROM template_versions");
  const signatureCount = count("SELECT COUNT(*) AS n FROM electronic_signatures");

  const statusRows = db.prepare("SELECT status, COUNT(*) AS n FROM print_jobs GROUP BY status ORDER BY status").all() as unknown as {
    status: string;
    n: number;
  }[];
  const printJobsByStatus: Record<string, number> = {};
  for (const row of statusRows) printJobsByStatus[row.status] = row.n;

  const templateRows = db
    .prepare(
      `SELECT t.id AS id, t.name AS name, t.status AS status, t.current_ver AS currentVersion, v.sha256 AS sha256
       FROM templates t
       LEFT JOIN template_versions v ON v.template_id = t.id AND v.version = t.current_ver
       ORDER BY t.id`,
    )
    .all() as unknown as Part11TemplateRecord[];
  const templates = templateRows.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    currentVersion: Number(row.currentVersion),
    sha256: row.sha256 ?? null,
  }));

  const allSignatures = listSignatures(db, { limit: 5000 });
  const latest = allSignatures.slice(0, 100);
  const digest = sha256(canonicalJson(allSignatures));

  const schemaRow = db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number | null } | undefined;
  const databaseSchemaVersion = schemaRow?.v ?? 0;

  const body: Part11EvidenceBody = {
    schemaVersion: 1,
    generatedAt,
    system: { product: "LWLabel", version: opts.version, databaseSchemaVersion },
    counts: { auditEntries, printJobs, templates: templatesCount, templateVersions, signatures: signatureCount },
    auditChain: verifyAuditChain(db),
    printJobsByStatus,
    templates,
    retention: getRetentionSettings(db),
    signatures: { total: signatureCount, latest, digest },
    controls: PART11_CONTROLS,
    validationProtocol: {
      id: VALIDATION_PROTOCOL_ID,
      stages: ["IQ", "OQ", "PQ"],
      document: "docs/compliance/validation-protocol-template.md",
    },
    limitations: PART11_LIMITATIONS,
  };
  const checksum = sha256(canonicalJson(body));
  return { ...body, integrity: { algorithm: "sha256", checksum } };
}

/** Recomputes the bundle checksum. Any edited field invalidates the bundle. */
export function verifyPart11Evidence(evidence: Part11Evidence): { ok: boolean; expected: string; actual: string } {
  const { integrity, ...body } = evidence;
  const actual = sha256(canonicalJson(body));
  return { ok: integrity.algorithm === "sha256" && integrity.checksum === actual, expected: integrity.checksum, actual };
}

const mdCell = (value: unknown): string => String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const statusText: Record<Part11ControlStatus, string> = {
  implemented: "已实现",
  shared: "系统支持 + 客户执行",
  customer: "客户责任",
};

export function renderPart11EvidenceMarkdown(evidence: Part11Evidence): string {
  const lines: string[] = [
    "# LWLabel 21 CFR Part 11 合规证据包",
    "",
    `- 生成时间（UTC）：${evidence.generatedAt}`,
    `- 系统版本：${evidence.system.product} ${evidence.system.version}（数据库架构 v${evidence.system.databaseSchemaVersion}）`,
    `- 证据包 schema：v${evidence.schemaVersion}`,
    `- SHA-256 校验和：\`${evidence.integrity.checksum}\``,
    "- 校验方式：去除 `integrity` 字段后对按键名排序的紧凑 JSON 计算 SHA-256",
    "",
    "## 1. 记录数量",
    "",
    "| 记录类型 | 数量 |",
    "| --- | ---: |",
    `| 审计条目 | ${evidence.counts.auditEntries} |`,
    `| 打印作业 | ${evidence.counts.printJobs} |`,
    `| 标签模板 | ${evidence.counts.templates} |`,
    `| 模板版本 | ${evidence.counts.templateVersions} |`,
    `| 电子签名 | ${evidence.counts.signatures} |`,
    "",
    "## 2. 审计链校验",
    "",
    `- 结果：${evidence.auditChain.ok ? "通过" : "失败"}`,
    `- 总条目：${evidence.auditChain.total}；带哈希链：${evidence.auditChain.chained}；历史未链接：${evidence.auditChain.legacy}`,
    `- 最新哈希：${evidence.auditChain.lastHash ? `\`${evidence.auditChain.lastHash}\`` : "-"}`,
    `- 保留期锚点：${evidence.auditChain.anchor ? `\`${evidence.auditChain.anchor}\`` : "-"}`,
    `- 首个断点：${evidence.auditChain.brokenAt ?? "-"}；原因：${evidence.auditChain.reason ?? "-"}`,
    "",
    "## 3. 打印作业状态分布",
    "",
    "| 状态 | 数量 |",
    "| --- | ---: |",
    ...(Object.keys(evidence.printJobsByStatus).length > 0
      ? Object.entries(evidence.printJobsByStatus).map(([status, n]) => `| ${mdCell(status)} | ${n} |`)
      : ["| （无） | 0 |"]),
    "",
    "## 4. 模板与当前版本哈希",
    "",
    "| 模板 ID | 名称 | 状态 | 当前版本 | SHA-256 |",
    "| --- | --- | --- | ---: | --- |",
    ...(evidence.templates.length > 0
      ? evidence.templates.map(
          (t) =>
            `| ${mdCell(t.id)} | ${mdCell(t.name)} | ${mdCell(t.status)} | ${t.currentVersion} | ${t.sha256 ? `\`${t.sha256}\`` : "-"} |`,
        )
      : ["| （无） | - | - | - | - |"]),
    "",
    "## 5. 保留策略",
    "",
    `- 审计日志：${evidence.retention.auditDays} 天`,
    `- 打印日志：${evidence.retention.printDays} 天`,
    `- 电子签名：${evidence.retention.signatureDays} 天`,
    `- 最近更新：${evidence.retention.updatedAt || "-"}（${evidence.retention.updatedBy || "-"}）`,
    "",
    "## 6. 电子签名摘录",
    "",
    `- 总数：${evidence.signatures.total}；签名集合摘要（SHA-256）：\`${evidence.signatures.digest}\``,
    "",
    ...(evidence.signatures.latest.length > 0
      ? [
          "| 时间（UTC） | 签署人 | 角色 | 含义 | 原因 | 对象 | 目标哈希 | 签名哈希 |",
          "| --- | --- | --- | --- | --- | --- | --- | --- |",
          ...evidence.signatures.latest.map(
            (sig) =>
              `| ${mdCell(sig.ts)} | ${mdCell(sig.actor)} | ${mdCell(sig.role)} | ${mdCell(sig.meaning)} | ${mdCell(sig.reason)} | ${mdCell(`${sig.targetType}:${sig.targetId}`)} | \`${sig.targetHash}\` | \`${sig.signatureHash}\` |`,
          ),
        ]
      : ["（暂无电子签名记录）"]),
    "",
    "## 7. 控制项对照（诚实声明）",
    "",
    "| 条款 | 要求 | 系统实现 | 证据入口 | 状态 |",
    "| --- | --- | --- | --- | --- |",
    ...evidence.controls.map(
      (c) =>
        `| ${mdCell(c.section)} | ${mdCell(c.requirement)} | ${mdCell(c.implementation)} | ${mdCell(c.evidence)} | ${statusText[c.status]} |`,
    ),
    "",
    "## 8. 验证协议",
    "",
    `- 协议标识：${evidence.validationProtocol.id}（${evidence.validationProtocol.stages.join(" / ")}）`,
    `- 协议文档：${evidence.validationProtocol.document}`,
    "- 在线获取：`GET /api/v1/compliance/validation-template`",
    "",
    "## 9. 边界与使用声明",
    "",
    ...evidence.limitations.map((line) => `- ${line}`),
    "",
    "## 10. 归档注意事项",
    "",
    "- 本证据包仅反映生成时刻的数据库状态；生成动作本身会在审计日志追加一条 `compliance.part11.export` 记录。",
    "- 请将本文件（或 JSON）连同其 SHA-256 哈希值存入受控记录库，并由质量人员按批准的 SOP 复核签署。",
    "",
  ];
  return lines.join("\n");
}