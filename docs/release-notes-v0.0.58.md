# LWLabel 0.0.58（0.58）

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
- macOS 由 GitHub Actions `macOS Build` 在 `macos-latest` 上构建 arm64 / x64 DMG，并校验签名与扩展 Info.plist。

## 产物

PLACEHOLDER_ARTIFACTS

## 升级

- Windows：运行 `LWLabel_0.0.58_x64-setup.exe /S` 覆盖安装，自动更新 `.lw` 资源管理器预览处理器。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次，再在 Finder 中选中 `.lw` 按空格。
- Linux：`sudo apt install ./LWLabel_0.0.58_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.58-1.x86_64.rpm`；安装后刷新或重启文件管理器（必要时 `nautilus -q` / `killall dolphin`）。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy---
