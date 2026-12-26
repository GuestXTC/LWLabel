# LWLabel 0.0.69（0.69）

把 0.0.68 中“仅完成核心”的 5 项细节全部接入界面、持久化与打印管线；并补充回归测试。

## 已完成并接入

- **多子串组合模板 UI 与持久化**：变量面板新增“组合”入口，可编辑固定文本/变量片段、上下移动，并为每段配置变换流水线（trim/upper/lower/replace/pad/substr/prefix/suffix）；支持实时预览、编辑与清除，`compositeSegments` 随 `.lw` 模板保存并参与导出与批量求值。
- **变量输入方式切换**：变量行新增常量 / 手动 / 数据库三种输入方式；数据库模式提供列下拉选择，切换时保留变量 ID、名称、变换与校验规则。
- **表单设计器增强**：设计器新增依赖字段、显示条件值、下拉联动选项（`值: 选项1 | 选项2`）与打印后清空配置；调整字段顺序会同步写回 `order`，运行时表单按新顺序渲染。
- **序列号软件调度接入界面与打印管线**：序列号设置区新增“软件序号调度”，支持同号重复份数 / 每份递增、最大序号回绕、跳过尾号、按模板保存续打与下次起始序号预览；打印时在软件中展开为逐张 ZPL 帧并移除 `^PQ`，避免份数重复放大；仅在发送成功后写回模板 `serialCounters`。
- **重印接入打印历史与界面**：打印输出对话框新增“重印”入口；发送成功后记录最近 **20** 次打印作业快照（含页码、载荷、标题、打印机与通道，带存储容量上限），支持选择历史作业、页码区间/列表（如 `1-3,5`）、必填重印原因与重印水印标记，可发送重印或导出重印 ZPL；USB/服务端/浏览器通道作业支持导出 ZPL 手动重发。

## 已知限制

- 多页文档（非批量）且启用软件序号调度时，暂回退为打印机固件 `^SN/^SF`，不做软件展开。
- 重印发送复用最近一次打印的通道：本地队列直接重发，网络打印机通过 TCP/HTTP 重发；USB/服务端/浏览器通道需导出 ZPL。
- 系统图像打印、TSPL 通道与 GDI 通道暂不进入 ZPL 重印历史（仅 ZPL/本地队列发送记录）。
- 重印历史保存在本机浏览器存储（localStorage），不跨设备同步。

## 验证

- `pnpm exec tsc -b --pretty false`、`pnpm run lint`、`pnpm run build` 通过。
- 全量单测：576 个测试文件，8335 通过 / 1 跳过（新增 `serialPrint.test.ts` 4 项测试）。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## 升级

- Windows：运行 `LWLabel_0.0.69_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.69_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.69-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy