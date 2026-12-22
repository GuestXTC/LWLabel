# LWLabel 0.0.58（0.58）

## 新增：Windows 资源管理器 `.lw` 预览修复

- 修复 Windows 资源管理器预览窗格选中 `.lw` 时显示“没有预览”或“无法预览此文件”的问题：预览处理器的绘制窗口改在专用 UI 线程创建并运行消息循环，避免资源管理器低权限预览宿主（prevhost）不泵消息导致窗口始终不绘制。
- 新增 `IInitializeWithStream` 与 `IInitializeWithFile` 支持，兼容资源管理器通过文件路径或数据流传入设计文件；修正随包字体目录解析，中文与标签内容在预览窗格正常渲染。
- 修正安装器写入 `HKCU\Software\Microsoft\Windows\CurrentVersion\PreviewHandlers` 的注册方式（写为句柄名称值并清理旧子键），卸载时同步移除；连续切换不同 `.lw` 文件可正常刷新预览。

## 新增：macOS Finder Quick Look 与 Linux 缩略图预览 `.lw`

三端预览共用同一套 Rust 渲染器（`src-tauri/preview-handler`）：读取 `.lw` 设计 JSON → SVG → resvg 光栅化 → PNG，不启动 LWLabel 主程序，也不需要浏览器内核。文字（含默认变量值、粗体、反白、旋转、`blockWidth` 折行与对齐）、图形、表格（列宽/行高/合并单元格）、一维码与二维码近似图案均已覆盖；图片对象显示占位框，仅预览第一页，仅支持 `.lw`。

### macOS

- 新增 Finder Quick Look 预览扩展 `LWLabelPreview.appex`（`com.apple.quicklook.preview`），随 `LWLabel.app/Contents/PlugIns/` 一起打包进 arm64 与 x64 DMG。
- DMG 版声明导出 UTI `cn.lwlabel.design`，扩展只响应 `.lw` 文件；在 Finder 中选中 `.lw` 按空格即可预览标签首屏。
- 扩展通过 C ABI 调用同一 Rust 渲染静态库，优先加载应用自带的 `resources/fonts` 内置字体（中文字体完整），找不到时回退系统字体。
- DMG 使用 ad-hoc 签名（未公证），首次打开仍需右键 → 打开；装上后启动一次 LWLabel 以注册 Quick Look 扩展。

### Linux

- 新增 `lwlabel-thumbnailer`（Rust 二进制，包含在 `.deb` / `.rpm` 与 AppImage 中，`.deb` / `.rpm` 安装到 `/usr/bin/lwlabel-thumbnailer`）。
- `.deb` / `.rpm` 同时安装 `/usr/share/thumbnailers/lwlabel.thumbnailer` 与 `/usr/share/mime/packages/lwlabel.xml`，声明 `application/x-lwlabel` 与 `*.lw` 通配，并在安装/卸载脚本中刷新 MIME 数据库。
- GNOME Files（Nautilus）、Dolphin、Thunar 等支持 freedesktop 缩略图规范的文件管理器会直接显示 `.lw` 缩略图；缩略图 PNG 写入 `Thumb::URI` / `Thumb::MTime` 元数据便于缓存失效判断。
- AppImage 内含 `lwlabel-thumbnailer`，但便携 AppImage 不会自动向系统注册缩略图生成器；需要系统级缩略图预览时请安装 `.deb` 或 `.rpm`。

### 渲染器

- 字体族按平台自动选择：Windows 保持微软雅黑 / 宋体 / Consolas；macOS 回退 PingFang SC / Songti SC / Menlo；Linux 回退 Noto Sans SC / Noto Serif SC / Sarasa Mono SC 等，找到随包字体时优先使用随包字体。
- 新增 PNG 编码辅助（`render::encode_png`）和 macOS 使用的 C ABI（`lwlabel_render_png` / `lwlabel_free_buffer`）。

## 测试与验证

- `cargo test --manifest-path src-tauri/preview-handler/Cargo.toml --features cli`：4 项通过。
- Linux 实机：用含中文的 `.lw` 样例运行 `lwlabel-thumbnailer sample.lw thumb.png 256`，输出 256×180 RGBA PNG，中文、表格与备注行渲染正常，PNG 含 `Thumb::URI` / `Thumb::MTime` 文本块。
- Linux 打包：`.deb` 解包确认 `usr/bin/lwlabel-thumbnailer`、缩略图配置、MIME XML、字体资源与 postinst/postrm 均就位。
- Windows 11 实机：使用新安装包静默安装后，资源管理器预览窗格可显示 `50x40-YY-2501YG  YML123.lw` 标签图片，切换到第二个 `.lw` 也会更新；安装器预制步骤会关闭占用预览 DLL 的 `prevhost.exe`，避免升级时文件被锁旧版。
- macOS 由 GitHub Actions `macOS Build` 在 `macos-15-intel` 上构建 arm64 / x64 DMG，并校验 ad-hoc 签名与扩展 Info.plist。

## 产物

| 文件 | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `LWLabel_0.0.58_x64-setup.exe` | 52328762 | `e5a1cb503a819aedef46ff169e7f6bbb1ae8a66decd98945170b60b6c5887d0c` |
| `LWLabel_0.0.58_x64-setup.exe.sig` | 440 | `bebe476b7ac81d545762125c3a70f1e854b25b996e4c6f4e05ad3b090682df4b` |
| `LWLabel_0.0.58-portable.exe` | 13270016 | `f9ae6b1df686e6069586696f83c5be11985d53474e62f0782112103400b38eb1` |
| `LWLabel_0.0.58_aarch64.dmg` | 82216608 | `dc50a886d5f03da6680e386dc84a47263df4f9f651338a174e5372eb8df1f331` |
| `LWLabel_0.0.58_x64.dmg` | 84977401 | `c62cbc49f8f3fecb3fc0f04a7dcba515d23513457800932f6f5e440d1711cc18` |
| `LWLabel_0.0.58_amd64.AppImage` | 152336888 | `ecd83504f4ab70f5699d48dd12e0b07aac9ed5892dc962fd8ef79d28e77bb7fc` |
| `LWLabel_0.0.58_amd64.deb` | 80148748 | `3637dbe2ca1975bea51b850cd6caf604f56d66561dee6b4debac33ca1b417d49` |
| `LWLabel-0.0.58-1.x86_64.rpm` | 80154231 | `44c1f3d6e64fdd4131e89ef92e513affcfd9c411acb8228877973470662a5116` |

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## 升级

- Windows：运行 `LWLabel_0.0.58_x64-setup.exe /S` 覆盖安装，自动更新 `.lw` 资源管理器预览处理器。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次，再在 Finder 中选中 `.lw` 按空格。
- Linux：`sudo apt install ./LWLabel_0.0.58_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.58-1.x86_64.rpm`；安装后刷新或重启文件管理器（必要时 `nautilus -q` / `killall dolphin`）。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy---
