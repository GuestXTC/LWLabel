# LWLabel 打印集群、高可用、备份与监控（P4-2）

适用镜像 `ghcr.io/guestxtc/lwlabel-server:0.0.93+`。所有接口在 `/api/v1` 下，使用现有 Bearer Token / 角色 Token / API Token 鉴权；不需要额外数据库，沿用 `lwlabel.db` 的 `schema_migrations v9`。

## 1. 新增配置

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `LWLABEL_BACKUP_DIR`（兼容 `ZPLAB_BACKUP_DIR`） | `backups` | 备份 JSON 文件目录；容器部署建议挂载到持久卷，例如 `-v lwlabel-backups:/data/backups` 并设 `/data/backups` |
| `LWLABEL_REQUIRE_TENANT` | 关闭 | `1`/`true` 时，所有 `/cluster/*`、`/backup/*` 接口必须携带 `X-LWLabel-Tenant: <id>`，缺失或非法返回 400 |

多租户是**可选命名空间**：通过 `X-LWLabel-Tenant`（或 `?tenant=` 查询参数）隔离集群队列、节点租约、多站点同步缓存、告警规则/事件与日志导出。模板库本身仍是当前数据库内共享，需要完全隔离的客户请为每个租户部署独立实例与独立数据库。

## 2. 节点心跳与队列（多节点打印/故障转移）

节点 ID 由部署方指定（主机名/容器名），同一租户内唯一。

| 方法与路径 | 权限 | 用途 |
| --- | --- | --- |
| `POST /cluster/nodes/heartbeat` | `print:run` | 上报节点存活。Body：`{"id":"print-a","version":"0.0.93","role":"worker","ttlMs":30000}`；`role` 可为 `primary`/`worker`/`standby` |
| `GET /cluster/status` | `print:read` | 节点在线数、队列状态计数、活跃租约、`serverTime` |
| `POST /cluster/queue` | `print:run` | 入队打印任务。Body：`{"printerId":"p1","payload":"^XA...^XZ","copies":1,"maxAttempts":3}`；返回 `job`，含 `payloadHash`（SHA-256） |
| `GET /cluster/queue?status=pending&limit=100` | `print:read` | 查看队列，可按 `pending`/`claimed`/`sent`/`failed`/`dead` 过滤 |
| `POST /cluster/queue/claim` | `print:run` | 节点领取最早可执行任务。Body：`{"nodeId":"print-a","leaseMs":30000}`；无任务返回 `job:null` |
| `POST /cluster/queue/{id}/complete` | `print:run` | 回报结果。Body：`{"nodeId":"print-a","ok":true,"result":{...}}`；失败自动重试（退避 `retryBaseMs × attempts`），达到 `maxAttempts` 进入 `dead` |
| `POST /cluster/reap` | `print:run` | 立即回收过期节点与过期任务租约：节点置 `offline`，任务回到 `pending`（已用尽次数进入 `dead`） |
| `POST /cluster/failover` | `print:run` | 故障演练：指定 `{"nodeId":"print-a"}` 强制下线，并立即把该节点 `claimed` 任务退回队列/死信 |
| `POST /cluster/leases/acquire` | `print:run` | 单写者租约，Body：`{"name":"scheduler","owner":"print-a","ttlMs":30000}`；仅当空闲/过期/同 owner 时 `acquired:true` |

### 两节点故障演练（验收脚本）

前置：两个 server 实例共享同一个 SQLite 数据库文件不适用于跨主机 NFS；跨主机演练需各自独立数据库但指向同一套节点/任务接口编排，或直接单实例调用接口模拟两个 worker。下面用单实例模拟两个节点，可在测试/验收环境直接执行：

```bash
TOKEN="change-me"; BASE="http://127.0.0.1:8787/api/v1"; H="Authorization: Bearer $TOKEN"
curl -s -X POST "$BASE/cluster/nodes/heartbeat" -H "$H" -H 'Content-Type: application/json' -d '{"id":"node-a","version":"0.0.93"}'
curl -s -X POST "$BASE/cluster/nodes/heartbeat" -H "$H" -H 'Content-Type: application/json' -d '{"id":"node-b","version":"0.0.93"}'
JOB=$(curl -s -X POST "$BASE/cluster/queue" -H "$H" -H 'Content-Type: application/json' -d '{"printerId":"p1","payload":"^XA^XZ"}' | jq -r .job.id)
curl -s -X POST "$BASE/cluster/queue/claim" -H "$H" -H 'Content-Type: application/json' -d '{"nodeId":"node-a"}' | jq -r .job.id   # 应为 $JOB
curl -s -X POST "$BASE/cluster/failover" -H "$H" -H 'Content-Type: application/json' -d '{"nodeId":"node-a"}'                    # requeued:1
curl -s -X POST "$BASE/cluster/queue/claim" -H "$H" -H 'Content-Type: application/json' -d '{"nodeId":"node-b"}' | jq -r .job.owner # node-b, attempts=2
curl -s -X POST "$BASE/cluster/queue/$JOB/complete" -H "$H" -H 'Content-Type: application/json' -d '{"nodeId":"node-b","ok":true}'
curl -s "$BASE/cluster/status" -H "$H"
```

无人为干预的心跳超时故障：节点 A 心跳租约过期（`ttlMs` 到期）后调用 `POST /cluster/reap`，任务自动回到队列，节点 B 再 `claim` 即可接手。

## 3. 多站点模板同步与离线缓存

- `GET /cluster/sync/pull?siteId=edge-1&since=<ISO>`：返回 `items[]`（每个模板带当前版本的完整 `designJson`、`sha256`、`version`、`updatedAt`）和 `cursor`；同时把拉取到的条目写入该站点的离线缓存 `site_sync_state`。
- `POST /cluster/sync/push`（`governance:manage`）：Body `{"siteId":"edge-1","items":[...],"force":false}`。同版本同 sha 跳过；同版本不同 sha 记入 `conflicts`（`force:true` 可覆盖）；旧版本跳过；新版本应用并写入 `template_versions`。返回 `{applied, skipped, conflicts}`。
- `GET /cluster/sync/offline-cache?siteId=edge-1`：离线缓存（上次 pull/push 后保存的全部模板 JSON），断网站点可用它渲染/导出版本。
- `GET /cluster/sync/status`：已同步站点列表与条目数、最后更新时间。

## 4. 备份与恢复

备份是带 `sha256` 校验的逻辑 JSON（所有业务表，保留 `schema_migrations` 版本号）。

| 方法与路径 | 权限 | 用途 |
| --- | --- | --- |
| `POST /backup` | `governance:manage` | 生成并保存到 `LWLABEL_BACKUP_DIR`，返回 `file:{filename,size,checksum,createdAt,schemaVersion}` |
| `GET /backup/export` | `governance:manage` | 直接下载完整备份 JSON（`lwlabel-backup-<时间>.json`） |
| `GET /backup/files` | `governance:manage` | 列出目录中校验通过的备份文件（按时间倒序） |
| `GET /backup/files/{filename}` | `governance:manage` | 下载指定备份文件（仅允许 `lwlabel-backup-*.json` 文件名） |
| `POST /backup/restore` | `governance:manage` | Body 可为备份 bundle，或 `{"filename":"lwlabel-backup-....json"}`。恢复前自动写入一份安全备份到 `LWLABEL_BACKUP_DIR`（返回 `safetyBackup`）；校验和不符、备份 schema 高于当前服务、未知表都会拒绝且不改动现有数据 |

恢复采用事务 + 临时关闭外键，完成后执行 `PRAGMA foreign_key_check`；`schema_migrations` 不会被备份覆盖。建议流程：升级/迁移前 `POST /backup` → 升级 → 异常时 `POST /backup/restore` 指定刚生成的 filename。

## 5. 指标、任务大盘、告警与日志导出

| 方法与路径 | 权限 | 用途 |
| --- | --- | --- |
| `GET /cluster/dashboard` | `print:read` | 打印任务按状态统计（含近 1 小时失败率）、集群队列计数、在线节点列表、未确认告警、最近 20 条打印任务与集群任务 |
| `GET /cluster/metrics` | `print:read` | JSON 指标：HTTP 请求数/5xx/延迟、打印任务、队列、节点、告警、Webhook 统计 |
| `GET /cluster/metrics/prometheus` | `print:read` | Prometheus 文本格式，可直接接入 scrape（`lwlabel_http_requests_total`、`lwlabel_cluster_queue_depth`、`lwlabel_print_jobs_total`、`lwlabel_cluster_nodes`、`lwlabel_alert_events_open` 等） |
| `GET /cluster/alerts/rules` | `print:read` | 列出告警规则 |
| `POST /cluster/alerts/rules` | `governance:manage` | 新建规则：`{"name":"积压","metric":"queue_backlog","operator":"gt","threshold":50,"windowSec":300,"severity":"warning","webhookUrl":"https://..."}` |
| `PATCH /cluster/alerts/rules/{id}` | `governance:manage` | 修改阈值/开关/严重级别/Webhook |
| `DELETE /cluster/alerts/rules/{id}` | `governance:manage` | 删除规则 |
| `GET /cluster/alerts/events?open=1` | `print:read` | 告警事件列表（含 `webhookStatus`） |
| `POST /cluster/alerts/ack` | `print:read` | 确认告警：`{"id":123}` |
| `POST /cluster/alerts/evaluate` | `print:run` | 立即评估当前租户启用规则；同一规则在 `windowSec` 内不重复触发；Webhook 5 秒超时，失败不影响事件落库并记 `failed:<原因>` |
| `GET /cluster/logs/export?format=json\|csv&since=<ISO>&limit=1000` | `audit:read` | 合并导出审计日志、打印任务、告警事件；CSV 带 UTF-8 文本头 |

可用指标（`metric`）：`queue_backlog`（待处理+执行中）、`queue_dead`（死信）、`print_failed_rate`（时间窗内失败百分比）、`print_failed_count`（时间窗内失败数）、`node_offline`（离线节点数）、`alert_open`（未确认告警数）。操作符：`gt`/`gte`/`lt`/`lte`；严重级别：`info`/`warning`/`critical`。

定时评估由外部调度（cron/systemd timer/外部监控）调用 `POST /cluster/alerts/evaluate`；Prometheus 可直接抓取 `/api/v1/cluster/metrics/prometheus`（配置 `Authorization: Bearer <readonly-token>`）。Webhook 载荷包含 `eventId/tenant/rule/severity/value/message/ts`，可直接对接飞书/钉钉/企微机器人中转或通用 HTTP 接收端。

## 6. 多租户可选

- `POST /cluster/tenants`（`governance:manage`）：`{"tenantId":"site-a","name":"A 厂"}`，写入 `tenant_settings`。
- `GET /cluster/tenants`（`governance:manage`）：列出命名空间。
- 所有集群接口按租户隔离；`X-LWLabel-Tenant` 仅允许 `[A-Za-z0-9][A-Za-z0-9._-]{0,63}`；未携带时默认 `default`（除非开启 `LWLABEL_REQUIRE_TENANT`）。
- 告警事件、规则、日志导出同样按租户隔离；Prometheus 指标当前汇总全库（若多租户共库部署，请为单租户使用独立实例或使用 `/cluster/metrics` 自行按事件过滤）。

## 7. 自动化测试与验收证据

`packages/server/src/cluster.test.ts` 共 18 项，覆盖：

- 队列原子领取、失败退避重试、耗尽进死信；节点心跳超时回收与第二个节点接手；
- 显式两节点故障演练（`failover` 后 `node-b` 接手、`attempts=2`）；
- 单写者租约互斥与过期接管；
- 多站点模板推送/拉取/离线缓存、同版本不同 sha 冲突与 `force` 覆盖、旧版本跳过、增量游标；
- 备份校验、文件读写、恢复与防篡改校验、高版本 schema 拒绝；
- 指标 JSON/Prometheus 文本、HTTP 计数；告警触发、Webhook 成功/失败记录、窗口节流、确认、规则更新/删除、日志导出；
- HTTP 路由端到端：队列/节点/状态、指标/大盘/告警/CSV、备份创建/列出/恢复及安全备份、租户头校验与隔离、多站点同步、只读 Token 拒绝写入。

真机/生产验收仍需按上文演练脚本在目标环境执行一次两节点故障演练、备份恢复和 Webhook 送达，并保留返回结果作为记录。