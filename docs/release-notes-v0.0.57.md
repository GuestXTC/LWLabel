# LWLabel 0.0.57（0.57）

## 新增：Windows 资源管理器预览 `.lw` 设计文件

- 安装（或覆盖升级）后，在 Windows 资源管理器中选中 `.lw` 标签设计文件，开启右侧「预览窗格」即可直接看到标签首屏，无需启动 LWLabel 主程序，也不会触发主程序单实例冲突。
- 预览处理器是独立的轻量 COM DLL（`resources\lwlabel-preview.dll`），由安装器自动注册到当前用户；卸载时会自动反注册并清理 CLSID、预览处理器列表与 `.lw` ShellEx 关联。
- 支持的文字、图形与条码内容：
  - 文本：多行文字、粗体、反白、旋转、`blockWidth` 换行与对齐；文本变量 `«名称»` 使用变量默认值。
  - 图形：矩形 / 圆角矩形 / 椭圆 / 线条 / 常见图形符号（星形、箭头、菱形、多边形等）与矢量图标。
  - 表格：列宽、行高、合并单元格、对齐方式与网格线。
  - 条码 / 二维码：Code 128、EAN/UPC 等一维码与二维码 / Data Matrix / PDF417 / Aztec 的近似预览（按内容生成的装饰性图案，不作扫码用途）。
- 说明与限制：
  - 仅预览 `.lw` 文件（旧 `.xtc` / `.ddl` 不在本次范围）。
  - `.lw` 文件不内嵌图片数据，图片对象在预览中以占位框显示。
  - 仅显示设计的第一页；字体使用系统字体与安装目录 `resources\fonts` 中的内置字体。

## 修复与改进

- 表格预览按实际 `colWidths` / `rowHeights` 绘制网格，合并单元格内部不再穿过网格线，文字在合并区域居中。
- 文本设置了 `blockWidth` 时按宽度自动折行，并按 `blockJustify` 对齐，避免长备注溢出。

## 测试

- `cargo test --manifest-path src-tauri/preview-handler/Cargo.toml --features cli`：4 项通过（含合并单元格与 `blockWidth` 折行回归测试）。
- 本机验证：NSIS 安装器静默升级 → `LWLabel.exe` 版本 0.0.57、`resources\lwlabel-preview.dll` 就位、注册表 `InprocServer32` 指向安装目录、预览处理器列表与 `.lw` ShellEx 关联正确；卸载器清理注册表；COM 测试程序通过已安装 DLL 完成 CreateInstance → Initialize → SetWindow → DoPreview → GDI 绘制。

## 产物

| 文件 | 大小 | SHA-256 |
| --- | --- | --- |
| `LWLabel_0.0.57_x64-setup.exe` | 52,313,673 字节 | `4dfde48f54f285bc47a6d01e7a7895907cffc647438c4f499c932eecbbd6f178` |
| `LWLabel_0.0.57-portable.exe` | 13,270,016 字节 | `719c99a0fb96e7f53dd32cda47590dcf4fc5f78de2b7173219466338228ff762` |
| `LWLabel_0.0.57_x64-setup.exe.sig` | 440 字节 | — |
| `latest.json` | Tauri 更新清单 | — |

macOS DMG 与 Linux AppImage / DEB / RPM 未在本版本重新构建，继续使用 [v0.0.56](https://github.com/GuestXTC/LWLabel/releases/tag/v0.0.56) 的构建产物。

## 升级

```powershell
.\LWLabel_0.0.57_x64-setup.exe /S
```

安装器会自动重新注册 `.lw` 预览处理器。若资源管理器已打开旧缓存，重新选中任意 `.lw` 文件或重启资源管理器即可看到预览。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy