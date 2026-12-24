# LWLabel 0.0.63（0.63）

## 打开/保存格式精简：移除 `.zpl`

- **打开不再提供 `.zpl`**：移除主「打开」对话框中的 `.zpl` 过滤，浏览器文件选择 `accept`、系统文件关联与命令行/模板导入的文件过滤同步去掉 `.zpl`；`.lw` / `.prn` / 旧 `.json` / `.ddl` / `.xtc` 仍按内容识别打开。
- **保存不再提供 `.zpl`**：导出 ZPL 指令的保存对话框只保留 `PRN`，默认文件名改为 `label.prn`（批量导出为 `label-batch.prn`），不再出现 `.zpl` 保存类型；设计文件保存/另存仍为 `.lw` / `.prn` / `.xtc`。
- **旧文件不误覆盖**：旧 `.zpl` 设计文件即使通过拖入打开，也不再记录为可原位覆盖路径，保存时走另存为 `.lw`。
- **导入 ZPL 不受影响**：弹窗内粘贴指令仍照常可用，选择现成指令文件仍支持 `.zpl` / `.prn`。

## 体验优化：打开文件自动适应画布

- **不再固定 300%**：打开文件时按当前画布尺寸自动计算适应比例，宽度或高度受限的一边占可用画布 **97%**，同时重置平移并居中显示，整张标签完整可见。
- **所有打开入口统一生效**：对话框打开、浏览器多选、拖入、系统文件关联、WPS 插件与模板打开都会触发重新适应；手动「适应画布」也使用同一 97% 规则。

## 验证

- `pnpm test`：565 个测试文件，8267 passed / 1 skipped。
- `pnpm typecheck:test`、`pnpm lint`、`pnpm build` 全部通过。
- Rust：`cargo test --locked os_open`、`cargo clippy --all-targets --locked -- -D warnings` 通过。

## 升级

- Windows：运行 `LWLabel_0.0.63_x64-setup.exe /S` 覆盖安装，已有设计文件不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.63_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.63-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy