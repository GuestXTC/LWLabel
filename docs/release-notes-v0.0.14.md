# LWLabel 0.0.14（0.14）

本版修复自绘标题栏无法拖动窗口的问题：标签右侧的空白区域现在按住左键即可拖动窗口。

## 变更内容

- **标题栏整行可拖动**：桌面版标题栏启用 Tauri `deep` 拖动区，图标、应用名、标签右侧的空白区都能按住左键拖动窗口；双击空白区最大化 / 还原。
- **按钮点击不受影响**：最小化、最大化 / 还原、关闭，以及文档标签切换、关闭标签和「+」新建均保持正常点击，不会被拖动判定拦截。
- 标题栏整行禁止选中文字，拖动时不再出现文本光标。

## 兼容性

- 0.0.13 的另存为与保存快捷键、0.0.12 的 `.lw` 打印机绑定、0.0.11 双击文字就地编辑等均包含在内；文件格式与自动更新不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.14_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.14_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.14_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.