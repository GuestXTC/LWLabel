# LWLabel 0.0.10（0.10）

本版精简顶部工具条：去掉右上角的「打印预览」图标按钮与版本号刷新徽章，启动时静默检查更新，有新版本时只在右上角显示一行可点击的「有更新」文字，点击前往 GitHub Releases 下载页。

## 变更内容

- **去掉顶部右侧两个按钮**：移除工具条右上角的「打印预览」眼睛按钮和「vX.XX」版本号徽章；打印仍可通过顶部「打印」按钮或「文件」菜单里的「打印预览」打开输出面板。
- **更新提示改为纯文字**：启动后静默查询一次更新，未发现更新、检查中或检查失败都不在界面占位；发现新版本时只在右上角显示「有更新」，鼠标悬停提示新版本号，点击用系统浏览器打开 GitHub Releases 下载页（`https://github.com/GuestXTC/LWLabel/releases/latest`）。
- **移除顶部更新横幅**：原有的整行更新横幅（安装更新/重启按钮）不再出现；「设置 → 应用」里的检查/安装更新入口保留。
- **桌面端外链权限**：在 Tauri opener 白名单中补充 GitHub Releases 下载地址，保证桌面端点击「有更新」能正常打开浏览器。
- 37 种界面语言补齐「有更新」文案。

## 兼容性

- 0.0.9 的属性面板顺序调整、0.0.8 的打印缩放修复、0.0.7 的系统字体修复、0.0.6 的打印份数修复均包含在内；打开格式、默认保存 `.lw`、`latest.json` 自动更新不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.10_x64-setup.exe` | NSIS 安装程序，Windows x64，56,822,176 字节 |
| `LWLabel_0.0.10_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

SHA256：`DCA220269F4F979AAF976AE7C935B2E2C4353C77AC61DB94A5F3AA98D44C0BB1`

## 升级

```powershell
.\LWLabel_0.0.10_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.