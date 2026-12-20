# M2 验收记录：打印中心

- 日期：2026-12-11
- 版本：`0.11.0-m2`
- 环境：Windows 11，Node v22.23.2，真实 HTTP 服务 `127.0.0.1:8801`，SQLite 文件库
- 打印机：`p1` 指向 `127.0.0.1:9`（无人监听，用于制造失败）
- 验收口径（见 `v0.11-plan.md` T2.1–T2.4 / M2）：失败单可查、可重打，通道 / 错误码 / payload 可见

## 现场链路

| 步骤 | 请求 | 实测结果 |
| --- | --- | --- |
| 1 | `POST /printers/p1/send` | `kind=refused`（连不上端口 9） |
| 2 | `GET /print-jobs?status=failed` | `total=1`，`channel=raw`，`status=failed`，`error=refused`，`payloadLen=37` |
| 3 | `GET /print-jobs/{id}` | 模板 `tpl-demo v1`、操作员 `alice`、`createdAt` 与 `finishedAt` 都有值 |
| 4 | `POST /print-jobs/{id}/reprint` | 新任务 `881380c7`，`reprintOf=e022e472`，仍为 `failed`（打印机依旧不可达） |
| 5 | `GET /print-jobs` | `total=2`（原单 + 重打单） |

## 覆盖与边界

- 成功路径由 `stubPrinter`（本地回环假打印机）覆盖：`packages/server/src/appPrintJobs.test.ts` 8 条，其中「发送成功落库为 sent」「重打成功且 `reprintOf` 关联」。
- 三通道落库由 `packages/server/src/printJobs.test.ts` 覆盖：`native` / `raw` / `gdi` 均能写入并按通道查回。
- 回填幂等：`POST /print-jobs/import` 两次，第二次 `imported=0, skipped=2`。
- 无载荷任务（本地回填的 `N bytes` / `file:`）重打返回 409，不会把摘要当成 ZPL 发出去。
- 面板侧 `src/components/PrintJobs/rows.test.ts` 6 条：来源合并排序、通道映射、失败原因、可重打判定、模板版本拼接、四种失败态文案。

## 与 T2.4 的对应

桌面端 `print-audit.jsonl` 不丢：面板同时读服务端 `print_jobs` 与本机日志，按时间合并；
「回填本机记录」把日志写进服务端后自动按 `local-<ts>` 去重，一次导入不会出现两行。

## 复跑方式

```powershell
cd packages/server
$env:LWLABEL_TOKEN='accept-token-2026'; $env:LWLABEL_PORT='8801'
$env:LWLABEL_DB='<临时库路径>.db'; $env:LWLABEL_VERSION='0.11.0-m2'
$env:LWLABEL_PRINTERS='[{"id":"p1","name":"Dead queue","host":"127.0.0.1","port":9}]'
pnpm start
# 另开终端按上表顺序发请求
```
