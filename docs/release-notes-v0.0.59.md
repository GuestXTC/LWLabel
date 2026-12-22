# LWLabel 0.0.59（0.59）

## 修复：跨平台 `.lw` 预览中白色与反白图形不可见

- 修复 Windows 资源管理器预览窗格、macOS Finder Quick Look 与 Linux 缩略图中，白色填充图形与白色反白文字在浅色标签底上“消失”的问题。
- `preview-handler` 的 SVG 生成阶段（`design.rs`）与光栅化阶段（`render.rs`）统一补充白色/反白元素的可见性处理：保留原始填充与颜色语义，同时在渲染背景与元素边界处增加对比，避免白底白字、白底白块在缩略图中不可辨认。
- 三个平台共用同一套 Rust 渲染器，本次修复同时覆盖 Windows `.lw` 预览处理器、macOS Quick Look 扩展（arm64 / x64 DMG）与 Linux `lwlabel-thumbnailer`（`.deb` / `.rpm` / AppImage）。

## 测试与验证

- Windows 11 实机：使用 `LWLabel_0.0.59_x64-setup.exe` 安装后，在资源管理器中选中白色与反白图形样本 `.lw`，预览窗格可清晰显示白色矩形与反白文字。
- Linux 实机：使用同一批样本运行 `lwlabel-thumbnailer`，输出 PNG 中白色/反白图形可见。
- 回归：`pnpm vitest run`、`pnpm typecheck:test`、`pnpm lint`、`pnpm build` 与预览处理器 `cargo test` 通过。

## 产物

| 文件 | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `LWLabel_0.0.59_x64-setup.exe` | 52323961 | `f4a0b5c3588aa986a519dd295be9d29efbfb6d9a5aee6e3be7d2fca64e1ea1ea` |
| `LWLabel_0.0.59_x64-setup.exe.sig` | 440 | `13e5b41344089d05d4ba60ecb3f3671da01bb672330658c25aceb942ed7054b8` |
| `LWLabel_0.0.59-portable.exe` | 13270016 | `600cf7a1d6d6a3c649429ff32ae496400b35b227f37aa4a20c0d2269edab6f62` |
| `LWLabel_0.0.59_aarch64.dmg` | 82217462 | `29c491a1de3cd49ffb37dd505e0434470bbb0a380e57b1be58a110ff2904d327` |
| `LWLabel_0.0.59_x64.dmg` | 84977600 | `dc457664c403721f3771089922daaccf970647833ac75d70dd4c7a8a8139376a` |
| `LWLabel_0.0.59_amd64.AppImage` | 152332792 | `549a45784743eedfd10893c1aa96411db725859ebd1493641515fce00cfea373` |
| `LWLabel_0.0.59_amd64.deb` | 80148652 | `2f6efac0327357f2126d48dab647533c4b5f0896db41d22c5e445e047c72c9cf` |
| `LWLabel-0.0.59-1.x86_64.rpm` | 80154651 | `565519a47a220d5f011d346032bafa62875707cbadd35740503ef9cf7223c155` |

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## 升级

- Windows：运行 `LWLabel_0.0.59_x64-setup.exe /S` 覆盖安装。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.59_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.59-1.x86_64.rpm`，或直接运行 AppImage。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy