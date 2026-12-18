# LWLabel 0.0.33（0.33）

## 变更内容

- **更换品牌标识**：全应用的 logo 换成新版「标签 + LW」深色圆角方形图标（深灰蓝底 `#2b3440`、白色标签造型与 LW 字样）。
- 同步替换的位置：
  - Windows 安装程序图标与卸载程序图标（`icon.ico`）、窗口与任务栏图标（`icon.png`、`32x32`、`64x64`、`128x128`、`128x128@2x`）
  - macOS 应用图标（`icon.icns`）与 MSIX 商店磁贴（`StoreLogo`、`Square30`～`Square310` 各尺寸）
  - 桌面版左上角标题栏标识（`logo-mark.png`）
  - 网页版浏览器标签页图标（`favicon.png`）
  - README 顶部 logo（`docs/logo.png`）

## 兼容性

无格式或配置变更，可直接覆盖升级。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.33_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.33_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.33_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.