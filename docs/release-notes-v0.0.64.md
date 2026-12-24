# LWLabel 0.0.64（0.64）

## 撤销 `.zpl` 限制：恢复 `.zpl` 打开与保存

- **打开恢复 `.zpl`**：主「打开」对话框、浏览器文件选择 `accept`、系统文件关联与命令行打开、模板导入重新支持 `.zpl`；按内容识别的设计文件、`.ddl` / `.xtc` 导入与旧 `.prn` / `.json` 打开保持不变。
- **保存恢复 `.zpl`**：导出 ZPL 指令的保存对话框恢复 `ZPL` 与 `PRN` 两种类型，默认文件名恢复为 `label.zpl`（批量导出为 `label-batch.zpl`）；设计文件保存/另存仍为 `.lw` / `.prn` / `.xtc`。
- **同步恢复相关文档与测试**：`docs/templates.md`、README 的格式说明，以及文件过滤、打开路径、ZPL 导入导出、系统关联等测试均恢复为 0.0.63 之前的行为。

## 打开文件默认固定缩放 260%

- **不再自动适应画布**：撤销 0.0.63 打开文件时按画布尺寸自动计算缩放、以及 97% / 90% 受限边比例的行为。
- **打开文件固定 260%**：通过「打开」、多选打开、拖入、系统文件关联、WPS 插件或模板打开文件时，画布缩放重置为 260%，不沿用上一个文件的缩放；新建空白标签仍自动适应窗口，整张标签保持可见。

## 验证

- `pnpm licenses:check`、`pnpm attribution:check`、`pnpm test`（564 个测试文件，8263 passed / 1 skipped）、`pnpm typecheck:test`、`pnpm lint`、`pnpm build` 全部通过。
- Rust：`cargo fmt --all -- --check`、`cargo clippy --all-targets --locked -- -D warnings`、`cargo test --locked os_open`（4 项）全部通过。
- Playwright E2E：68 项全部通过。

## 升级

- Windows：运行 `LWLabel_0.0.64_x64-setup.exe /S` 覆盖安装，已有设计文件不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.64_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.64-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy