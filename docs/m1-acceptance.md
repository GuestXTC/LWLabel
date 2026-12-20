# M1 验收记录：模板库闭环

- 日期：2026-12-11
- 版本：`0.11.0-m1`（`LWLABEL_VERSION`）
- 环境：Windows 11，Node v22.23.2，真实 HTTP 服务 `127.0.0.1:8799`，SQLite 文件库
- 分支：`feature/v0.11-templates`
- 验收口径（见 `v0.11-plan.md` T1.5 / T1.6）：新建 → 改（v2）→ 回滚 → 四步有记录

## 四步结果

| 步骤 | 动作 | 结果 |
| --- | --- | --- |
| 1 | `POST /api/v1/templates` 新建「M1-验收-样品标签」 | `id=1c4436df…`，`version=1`，`status=draft`，50×40 mm，dpi 203 |
| 2 | `POST /api/v1/templates/{id}/versions` 追加 v2（加一条 Code128） | `version=2`，note「加了一条 Code128」 |
| 3 | `POST /api/v1/templates/{id}/rollback/1` 回滚到 v1 | 新 head `version=3`，note「rollback of v1」 |
| 4 | `GET /api/v1/templates/{id}` 校验 | head=v3，内容与 v1 逐字节相同，对象数 1 |
| 5 | `POST /api/v1/templates/{id}/publish` | `status=approved` |
| 6 | `GET /api/v1/templates?q=M1` | 命中 1 条，`currentVersion=3` |

## 库内记录（`template_versions`）

| version | note | sha256（前 12 位） | 结论 |
| --- | --- | --- | --- |
| 1 | — | `b9ce31634367` | 原始版本 |
| 2 | 加了一条 Code128 | `a9e32e09fbad` | 内容变化 |
| 3 | rollback of v1 | `b9ce31634367` | 与 v1 **完全一致**，回滚是复制而非指针回退 |

表计数：`templates=1`、`template_versions=3`、`print_jobs=0`、`printers_cfg=0`、`schema_migrations=1`。

## 结论

M1 闭环成立：版本链完整、回滚 byte-level 一致、发布状态可迁移、搜索可用。
桌面端在未注入 `VITE_SERVER_API_URL` 时显示「未连接」而非报错，降级态由 `templateApi.test.ts` 覆盖。

## 复跑方式

```powershell
cd packages/server
$env:LWLABEL_TOKEN='accept-token-2026'; $env:LWLABEL_PORT='8799'
$env:LWLABEL_DB='<临时库路径>.db'; $env:LWLABEL_VERSION='0.11.0-m1'
pnpm start
# 另开终端按上表顺序发请求；库记录用 node:sqlite 读 template_versions
```
