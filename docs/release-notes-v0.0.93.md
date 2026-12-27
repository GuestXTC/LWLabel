# LWLabel v0.0.93

## 本次更新

### P4-1 RFID Gen2 全流程（软件预检 / 模拟器；硬件行为待真机验证）

- **GS1 EPC 编码解码**：新增 SGTIN-96、SGTIN-64、SSCC-96、SGLN-96、GRAI-96、GIAI-96 分区表、校验位计算、Tag URI / Pure Identity URI 生成与反解（`packages/core/src/lib/rfidTagData.ts`）。
- **ZPL RFID 指令编排**：按 `rfidPrintOrder`（先写后印 / 先印后写 / 写-验-印）在对象字段前后输出 `^RB`、`^RFW,H`、原始 `rfidWrite`、访问/销毁密码 `^RFW,H,P`、锁定 `^RLB`、`^RLM`、`^RLP`、TID 回读 `^RFR` + `^HV`；支持 EPC 字段 `«变量»` 解析与 TID 令牌 `#H/#F/#E/#S/#P/#Q`（`rfidCommands.ts`、`rfidWrite.ts`、`zplGenerator.ts`）。
- **天线位置向导**：根据标签尺寸与热敏/热转印边距推荐 `^RS F<mm>`、给出允许窗口、当前值越界提示与安装清单（`rfidAntenna.ts`）。
- **软件模拟器与预检**：模拟 TID/EPC/密码区/锁状态/空标/双序列一致，生成 `VOID`、`blankTagIndices`、`killPending` 等结果；预检覆盖 EPC 非法、天线越界、锁缺密码、`^RLP` 与 `^RLB` 重叠、双写、空标未设重试；`localPreflight` 的能力检查同步扩展（`rfidSimulator.ts`、`localPreflight.ts`）。
- **打印机设置 → RFID**：新增 Gen2 面板，支持方案切换、校验位补全、实时 hex/URI/`^RB` 预览、密码草稿、锁定/永久锁、写入顺序、TID 回读、空标检测、Kill 意图、模拟 3 张与预检问题列表；固定显示“软件预检 · 待真机验证”（`RfidGen2Panel.tsx`）。
- **文档**：新增 `docs/rfid-gen2.md`，明确写出 8 项真机验收清单；未接真机前不宣称硬件可用。

### P4-2 打印集群、高可用与监控

- **数据库 v9**：新增 `cluster_nodes`、`cluster_queue`、`cluster_leases`、`site_sync_state`、`alert_rules`、`alert_events`、`tenant_settings` 七张表。
- **多节点打印队列与故障转移**：节点心跳、原子领取、租约回收、失败指数退避重试、死信队列、显式 `failover` 演练、单写者租约（`packages/server/src/cluster.ts`）。
- **多站点模板同步与离线缓存**：按游标增量拉取/推送模板及当前版本，冲突显式报告（同版本不同 sha 需 `force`），站点离线缓存可查询（`cluster.ts`）。
- **备份与恢复**：带 SHA-256 校验的 JSON 逻辑备份；`POST /backup`、`GET /backup/export`、`GET /backup/files`、`GET /backup/files/{filename}`、`POST /backup/restore`；恢复前自动生成安全备份，事务恢复并做外键检查，拒绝校验失败或更高 schema 版本（`backup.ts`）。
- **指标、大盘、告警与日志导出**：JSON 指标、Prometheus 文本、打印任务大盘、告警规则（`queue_backlog/queue_dead/print_failed_rate/print_failed_count/node_offline/alert_open`）、Webhook 送达（5 秒超时、失败记录不丢事件）、告警确认、窗口节流、审计/打印/告警日志合并导出 JSON/CSV（`observability.ts`）。
- **可选多租户命名空间**：`X-LWLabel-Tenant` 隔离集群队列/同步缓存/告警/日志；`LWLABEL_REQUIRE_TENANT=1` 可强制要求；`LWLABEL_BACKUP_DIR` 指定备份目录。
- **文档与测试**：新增 `docs/cluster-ha.md` 与 `packages/server/src/cluster.test.ts`（18 项测试），覆盖两节点故障演练、备份篡改/恢复、告警 Webhook 成功/失败、租户隔离、只读权限拒绝写入。

### 发布与依赖

- 将 `zbus` 从 5.18.0 更新到 5.19.0，修复 RustSec `RUSTSEC-2026-0724`（此前 v0.0.92 发布门禁失败原因），并同步 `src-tauri/THIRD-PARTY-LICENSES-RUST.md`。
- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。