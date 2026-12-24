# LWLabel 0.0.66（0.66）

## 新版本后台自动下载，下载完成后提示安装

- **发现更新即后台下载**：应用启动时的静默检查，或设置 → 应用 → 更新里的「检查更新」发现新版本后，不再只显示“有更新”并跳转 GitHub Releases，而是立即在后台下载更新包；下载期间可以继续正常使用软件，不需要停留在更新页面。
- **下载进度可见**：
  - 顶部工具条（Ribbon）右侧显示「更新中…」及百分比进度；
  - 设置 → 应用 → 更新显示新版本号、「更新中…」及百分比进度，并隐藏手动检查按钮，避免重复触发；
  - 下载完成后，工具条上的提示变为「重启生效」按钮，点击即可安装。
- **下载完成后弹出安装确认，不自动安装、不自动重启**：更新包下载完成后弹出确认对话框「新版本 {版本号} — 更新已下载，重启安装后生效」，可选择「安装并重启」或「关闭」；关闭后顶部仍保留提示条（新版本说明 + 「安装并重启」按钮 + 关闭按钮），设置页也保留「安装并重启」入口，随时可以再安装。
- **用户确认后才安装并重启**：只有在点击「安装并重启」后才调用安装器并重启应用；安装失败会显示错误，不会重启；下载失败同样显示错误并释放已下载资源，可重新「检查更新」重试。
- **关闭提示会释放已下载的更新包**：在顶部提示条点击关闭等价于放弃本次已下载的更新，状态回到空闲，下次检查会重新下载；下载中与安装中不允许关闭提示。
- **重复检查保护**：检查中、下载中、已下载待安装、安装中与已安装待重启状态下，重复触发检查会被忽略，避免并发下载或重复安装。
- **平台说明**：自动下载与安装依赖 Release 中 `latest.json` 的对应平台条目；当前清单仅包含 Windows x86_64，因此自动下载安装主要在 Windows 自更新路径生效。macOS / Linux 仍可手动检查并前往 GitHub Releases 下载对应安装包。

## 验证

- `pnpm licenses:check`、`pnpm attribution:check`、`pnpm typecheck:test`、`pnpm lint`、`pnpm build` 全部通过。
- `pnpm test`：565 个测试文件，8276 passed / 1 skipped；其中更新状态机测试 11 项、设置页 7 项、AppShell 冒烟测试 3 项（新增后台下载进度、下载完成后弹出安装确认等用例）。

## 升级

- Windows：运行 `LWLabel_0.0.66_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响（之后的版本可在应用内后台自动下载更新）。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.66_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.66-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy