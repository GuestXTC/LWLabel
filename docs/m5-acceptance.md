# v0.11.0 M5 验收记录（回归与发版）

日期：2026-12-12
分支：`feature/v0.11-templates` → `main`；标签 `v0.11.0` → `899f8ca`

## T5.1 回归与修 bug

| 项目 | 结果 |
| --- | --- |
| Playwright 画布套件 | 64 例全过（32.3s） |
| 新增服务端回归 `packages/server/src/regression.v011.test.ts` | 13 例全过（M1 模板 2 / M2 打印记录 4 / M3 预检 7） |
| 修复缺陷 | 本地 `print-audit.jsonl` 回填丢通道：`importLocalJobs` 改为优先取行内 `channel`，旧行仍按传输方式推断 |

回归覆盖的关键分支：不可达打印机落库 failed、重打生成新任务并指向原单、回填幂等、只有 N bytes 的导入行重打 409、六条预检规则各自的 error/warn 级别。

## T5.2 文档

- `docs/templates.md`：数据模型、状态机、10 条路由、桌面端操作、curl 示例、排查表。
- `docs/printing-channels.md`：三层通道判定顺序、profile 字段、10 款清单、打分规则、故障对照。
- `docs/preflight-rules.md`：六条规则与 code 表、请求响应样例、桌面端行为、扩展步骤。

## T5.3 版本与门禁

版本 `0.11.0`（`package.json` 与 `src-tauri/Cargo.toml` 一致，`tauri.conf.json` 引用前者）。

本地门禁：tsc 0 错、eslint 0、vitest 7577 通过 / 1 skipped、vite build 通过、cargo test lib 102 通过 / 3 ignored、clippy `-D warnings` 干净。

CI 门禁（`899f8ca`）：Rust 全绿（fmt / attribution / clippy × ubuntu+macos+windows / metainfo）、CI gates 绿、Docker 两镜像绿。

期间修掉三处只在 CI 暴露的问题：

1. `cargo fmt --check` 失败 → 全仓 `cargo fmt`。
2. 非 Windows clippy 报 `now_ms` 未使用 → 该函数加 `#[cfg(windows)]`。
3. `THIRD-PARTY-LICENSES-RUST.md` 版本未随 bump 更新 → lwlabel 0.10.5 → 0.11.0。
4. Docker server 镜像 smoke 失败 → SQLite 需要可写目录：`mkdir /app/data`、`LWLABEL_DB=/app/data/lwlabel.db`。

## T5.4 出包、下载、安装、启动

| 步骤 | 结果 |
| --- | --- |
| CI 出包 | Release run `48823125823`（dry_run=true）成功，产物 `nsis-0.11.0` |
| 下载 | `LWLabel_0.11.0_x64-setup.exe`（57,740,820 B）+ `.sig` + `latest.json` + `notes.md` |
| 静默安装 | `setup.exe /S`，退出码 0 |
| 版本核对 | `%LOCALAPPDATA%\LWLabel\LWLabel.exe` FileVersion = `0.11.0`（原 0.10.5） |
| 启动验证 | 进程存活、窗口标题 `LWLabel`、Responding = True |

## T5.5 发布与同步

- 标签：Gitee 与 GitHub 的 `v0.11.0` 均指向 `899f8ca`。
- GitHub Release：Release 工作流 `dry_run=false` 触发（run `48828311205`），附 exe / sig / latest.json，notes 取 `docs/release-notes-v0.11.0.md`。
- 代码同步：Gitee `main` = GitHub `main` = `899f8ca`。
- Gitee Release 页面：本机仅有 Gitee 仓库密码凭据，无 API 令牌，附件与 Release 记录需在网页手动创建（tag 已同步）。

## T5.6 发布说明与话术

`docs/release-notes-v0.11.0.md`：四块新增、修复、升级注意、已知限制，以及给客户的一句话、三点价值、适用场景。Release notes 直接取该文件。

## 遗留

- T4.7 真机 5 台验收仍缺硬件，见 `docs/m4-acceptance.md`。
- Gitee Release 页面待手动创建。
