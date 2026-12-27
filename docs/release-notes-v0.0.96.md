# LWLabel v0.0.96

## 本次更新

### 同时包含 v0.0.95：P4-4 真机兼容实验室

- **30 款打印机档案**：在原有 10 款基础上新增 Zebra、TSC、Godex、Honeywell、芯烨、佳博、汉印、得力共 20 款档案，覆盖 DPI、最大宽度、指令集、切刀/剥离、RFID 与匹配模式。
- **兼容矩阵与诚实状态**：按 203/300/406/600 DPI × 原生/RAW/GDI 三通道生成矩阵；只有「固定样张出纸 + 条码扫码 + 定位偏差」三项真实记录全部通过才标记「已验证」。当前仅启锐 QR-588 登记 50×40/100×70 出纸部分验证记录（C1 通过，扫码/定位待补测），其余 29 款如实显示「待真机验证」。
- **设备兼容表界面**：打印机医生面板新增对话框，支持搜索、按厂商筛选、键盘选择、选中机型矩阵；筛选后自动定位首个匹配机型。
- **自动生成门禁**：`pnpm compat:generate` / `pnpm compat:check` 由 30 款档案与 `docs/compatibility-lab/records.json` 生成 `docs/compatibility.md` 与 `packages/core/src/lib/printerCompatCatalog.generated.ts`。

### P4-5 合规包与色彩专项收口

- **Part 11 证据包导出（真实数据）**：新增 `GET /api/v1/compliance/part11/evidence`，从 SQLite 实时汇总系统版本/数据库架构版本、记录数量、审计链校验结果、打印作业状态分布、模板与当前版本 SHA-256、保留策略、电子签名（最近 100 条明细 + 全量签名集合摘要）、13 项控制矩阵与边界声明；每次导出追加 `compliance.part11.export` 审计记录。
  - `format=json`（默认）返回 schema v1 证据包，附 `integrity.sha256`；`format=markdown` 返回人类可读证据文档并带 `X-LWLabel-Evidence-SHA256` 响应头。
  - 校验和对去除 `integrity` 后按键名递归排序的紧凑 JSON 计算；任何字段被修改都会失配（`verifyPart11Evidence`）。
- **IQ / OQ / PQ 验证协议模板**：新增 `GET /api/v1/compliance/validation-template`（JSON / Markdown），内容与 `docs/compliance/validation-protocol-template.md` 同步（测试锁定一致）；IQ 6 项、OQ 12 项、PQ 6 项、偏差与再验证触发条件、批准签署栏，覆盖审计链防篡改、电子签名二次确认、证据包校验、保留清理锚点与异常恢复。
- **文档升级**：重写 `docs/compliance/part11-evidence-pack.md`，加入真实导出命令、证据字段表、Node.js 校验和复算示例、控制项对照与边界声明；明确 LWLabel 非认证产品、电子签名为哈希绑定证据记录而非 PKI 证书签名。
- **GHS 象形图 SVG 包**：新增 `public/ghs/GHS01.svg`–`GHS09.svg`（28×28 mm、红边白底黑图，仅 polygon/circle/line/rect 图元，可由原生 SVG 导入器直接导入），提供 `pnpm ghs:generate` 重新生成。
- **GHS 字段校验**：新增 `packages/core/src/lib/ghsCompliance.ts`，校验产品名称/供应商、信号词（中英文别名）、H/P 代码格式与组合（`H300+H310`、`P305+P351+P338`）、象形图代码（GHS01–GHS09）、有效期格式、重复项、缺项与 ≤125 mL 小包装简化提示；兼容 camelCase 与 snake_case 字段。
- **GHS 服务端接口**：`GET /api/v1/compliance/ghs/pictograms` 返回 9 个象形图元数据；`POST /api/v1/compliance/ghs/validate` 返回 `valid / issues / normalized / summary`，便于 ERP/MES 在打印前做数据门禁（`audit:read` 权限）。
- **GHS 文档与样例**：更新 `docs/compliance/ghs-label-template.md`（模板尺寸、9 个象形图清单、校验规则、小包装/多语言提示、核对清单），新增可直接导入的 `docs/compliance/ghs-sample.csv`。
- **SDK**：`@lwlabel/sdk` 新增 `part11Evidence()`、`validationTemplate()`、`ghsPictograms()`、`validateGhs()`。
- **色彩专项（ICC / CMYK / Pantone / 白墨 / 陷印）**：按计划在无客户确认彩色机型前不伪造支持，正式登记为 Backlog：`docs/color-management-backlog.md`（现状边界、立项输入清单、COL-001–006 范围与验收标准、技术选型与不承诺声明）；现有黑白标签链路不受影响。

### 发布与说明

- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`（SDK `packages/sdk/package.json` 同步为 0.0.96）。
- 新增测试：`packages/core/src/lib/ghsCompliance.test.ts`（9 个 SVG 存在与图元约束、样例校验、格式/缺项错误、snake_case、体积解析与小包装提示）与 `packages/server/src/part11.test.ts`（证据包汇总/校验和篡改检测/Markdown 渲染、协议文档一致性、HTTP 权限与审计、GHS 接口）。
- 至此 `docs/bartender-466-gap-plan.md` 的 P2 → P4 计划项全部收口；P4-5 中唯一未开发项为需客户机型确认的色彩管理专项，已登记 Backlog。