# LWLabel 0.0.65（0.65）

## 打开文件时的默认缩放：设置里可选 4 套方案

- **设置入口**：设置 → 应用 → 编辑器 → 「打开文件时的默认缩放」，可选：
  1. `260%`（默认）
  2. `300%`
  3. `100%`
  4. `自适应画布`（受限边占可用画布 90%，居中显示）
- **每次打开文件都按所选方案起始**：通过「打开」对话框、多选打开、拖入、系统文件关联、WPS 插件或模板打开设计文件时，不再沿用上一个文件的缩放；选择结果会持久保存，重启后保留，重置设置会恢复 260%。
- **自适应画布按可用区域实时计算**：选择自适应画布时，画布等容器尺寸测量完成后按宽高两个方向取较小比例，让受限边恰好占可用区域的 90%；新建空白标签仍自动适应窗口，手动「适应窗口」与新建空白标签同样统一为 90% 受限边规则。
- **修复首开固定 100% 被空白标签自动适应覆盖的问题**：打开文件时记录一次性的起始视图请求，画布挂载或已挂载时按设置执行，不再靠缩放值是否等于 260% 猜测文档来源。

## 验证

- `pnpm licenses:check`、`pnpm attribution:check`、`pnpm test`（565 个测试文件，8268 passed / 1 skipped）、`pnpm typecheck:test`、`pnpm lint`、`pnpm build` 全部通过。
- Playwright E2E：69 项全部通过（新增四套打开缩放方案端到端用例；90% 自适应下参考线像素容差由 1px 调整为 1.5px）。

## 升级

- Windows：运行 `LWLabel_0.0.65_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.65_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.65-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy