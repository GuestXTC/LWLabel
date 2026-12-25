# LWLabel 0.0.67（0.67）

## 修复打开 `.lw` 后保存仍提示覆盖

- **问题原因**：双击 / 文件关联打开 `.lw` 时，文件路径由 Rust 命令 `read_design_file` 读取，路径并不在 Tauri `plugin-fs` 的运行时作用域内。用户随后点「保存」时，原位写入 `writeFile` 被 fs 作用域拒绝，代码静默退回「另存为」；保存对话框默认填回原文件名，Windows 于是弹出「文件已存在，是否覆盖」。
- **修复方式**：新增 Rust 命令 `write_design_file`，对 `.lw` / `.prn` / `.zpl`（设计 JSON）/ `.xtc` 这几种可回写格式直接写盘；桌面端 `writeTextFileAt` 改为调用该命令，不再依赖 `plugin-fs` 作用域。首次保存与「另存为」仍正常弹出保存对话框。
- **保留的安全边界**：只允许回写 `.lw`、`.prn`、`.zpl`、`.xtc` 四种设计文件扩展名；`.ddl`、`.json` 与裸 ZPL 打开后仍走另存为，不原地覆盖。

## 验证

- 新增前端测试：已知路径通过 `write_design_file` 原位覆盖、不弹保存对话框；打开 `.lw` 后 `handleSave` 直接写回原路径、不调用另存为。
- 新增 Rust 测试：设计文件原位写入与二次覆盖；拒绝写入非设计文件扩展名。
- `pnpm typecheck:test`、`pnpm lint`、`pnpm build`、`cargo test --lib os_open::tests` 全部通过。

## 升级

- Windows：运行 `LWLabel_0.0.67_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.67_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.67-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy