# LWLabel 0.0.62（0.62）

## 新功能：一次多选打开多个文件

- **桌面端打开对话框支持多选**：点击工具栏「打开」后在文件对话框中可一次选中多个 `.xtc` / `.ddl` / `.lw` / `.json` 等标签设计文件，逐份读取并为每个文件建立独立标签页，最后一个文件为当前激活页。
- **浏览器版同步支持多选**：网页版隐藏的文件选择框增加 `multiple`，选择多个文件时逐个读取并打开标签页；个别文件读取失败不会拦截其余文件。
- **部分失败安全处理**：多选读取过程中若部分文件失败，已成功读取的文件仍会正常打开；取消对话框则不做任何改动。

## 体验优化：打开文件默认缩放 300%

- **打开文件固定 300% 起始比例**：通过「打开」、拖入、系统文件关联、WPS 插件或模板打开文件时，画布缩放重置为 300%，不再因画布尺寸自动缩放到 383% 等不确定比例。
- **空白新建仍自动适应窗口**：新建空白标签不受影响，仍按窗口大小自动适应，避免画布内容超出可视区域；交互式 E2E 也据此区分「打开文件」与「新建空白标签」两种初始视图。

## 验证

- `pnpm exec playwright test`：68 项 E2E 全部通过。
- `pnpm vitest run`、`pnpm lint`、`pnpm typecheck:test`、`pnpm build` 全部通过。
- 本地 Windows 0.0.62 构建与安装验证：多选打开两份 `.xtc` 生成两个独立标签页，打开文件初始缩放显示 300%。

## 升级

- Windows：运行 `LWLabel_0.0.62_x64-setup.exe /S` 覆盖安装，已有设计文件不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.62_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.62-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy