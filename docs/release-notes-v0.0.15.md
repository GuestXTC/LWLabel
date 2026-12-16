# LWLabel 0.0.15（0.15）

本版修复标题栏按住左键仍然拖不动窗口的问题。

## 变更内容

- **补齐窗口拖动权限**：桌面端 capability 增加 `core:window:allow-start-dragging`。0.0.14 虽然给标题栏整行启用了 Tauri `deep` 拖动区，但该权限不在 `core:default` 默认集里，Tauri 的 `start_dragging` 调用被拒绝，导致按住左键拖不动；现在权限已放行。
- 标题栏整行（左侧图标与应用名、标签右侧空白区）按住左键即可拖动窗口，双击空白区最大化 / 还原；最小化、最大化 / 还原、关闭，以及标签切换、关闭标签和「+」新建点击不受影响。

## 兼容性

- 0.0.14 的标题栏拖动区、0.0.13 的另存为与保存快捷键、0.0.12 的 `.lw` 打印机绑定等均包含在内；文件格式与自动更新不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.15_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.15_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.15_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.