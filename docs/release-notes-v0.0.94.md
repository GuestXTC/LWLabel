# LWLabel v0.0.94

## 本次更新

### P4-3 ERP/MES 与设备触发

- **ERP 适配器**：新增金蝶云星空、用友 U8/NC/YonBIP、SAP IDoc/OData、Oracle EBS/Fusion、Microsoft Dynamics 365 与通用 JSON/XML/CSV 六类适配器及样例；无依赖 XML/CSV 解析，自动归一化单号、料号、品名、数量、批次、序列号等字段并保留全部原始字段（`packages/server/src/erpAdapters.ts`）。
- **ERP 路由**：`GET /api/v1/integrations/erp/adapters`、`POST /api/v1/integrations/erp/parse`、`POST /api/v1/integrations/erp/import`；导入可按模板渲染并入集群打印队列，也可仅试算预览；写审计 `integration.erp.import`。
- **设备触发规则**：新增 `device_rules` / `device_events`（数据库 v10）；支持 `any/regex/equals/threshold/range/stable-scale` 条件、设备与协议通配、字段映射（字面值/点路径）、命中后渲染 ZPL 入集群队列，记录 `queued/partial/ignored_no_match/error` 决策（`deviceTriggers.ts`）。
- **现场接入通道**：内置无依赖 MQTT 3.1.1 订阅器（`LWLABEL_MQTT_URL`，自动重连/保活）、扫码枪与电子秤 TCP 行网关（`LWLABEL_DEVICE_TCP_PORT`，支持 `SCAN|`、`WEIGHT|`、JSON 行）、集群打印 worker（`LWLABEL_CLUSTER_WORKER=1`，心跳/领取/发送/完成/重试）。PLC/OPC UA 通过现场网关转为 HTTP/MQTT 事件接入。
- **HTTP 路由**：`GET /integrations/devices/protocols`、设备规则 CRUD、`POST/GET /integrations/devices/events`。
- **@lwlabel/sdk**：新增零依赖 ESM 客户端与类型声明（`packages/sdk/`），覆盖认证、ZPL、打印、模板、ERP、设备、集群、备份、指标与告警接口，支持多租户头与 `LwlabelApiError`。
- **文档与测试**：新增 `docs/erp-device-integration.md`；`packages/server/src/integrations.test.ts` 14 项测试覆盖 6 家 ERP 解析、设备规则与称重、MQTT 假 Broker、TCP 行网关、集群 worker 与 HTTP/SDK 全链路。

### 发布与说明

- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`（SDK `packages/sdk/package.json` 同步为 0.0.94）。
- ERP 适配以样本和自动化测试验证；正式客户上线需使用客户沙箱账套核对字段映射。
- **RustSec 门禁说明**：`RUSTSEC-2026-0724`（zbus D-Bus 未知头部字段导致拒绝服务）官方仅在 zbus >= 6.9.0 修复，而 Tauri 2 的 opener / single-instance 插件当前仍约束 `zbus ^5.9`，无法在不分叉上游插件的前提下升级；已在 `src-tauri/deny.toml` 显式登记临时忽略并注明原因（仅影响 Linux 本地 session D-Bus，后续插件支持 zbus 6 时移除）。同时修正 v0.0.93 发布说明中「升至 5.19.0 即可修复」的表述。
