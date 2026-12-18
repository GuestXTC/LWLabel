# LWLabel 0.0.30（0.30）

## 变更内容

- **修复空白标签缺少「系统打印」入口**：之前 `输出` 对话框只在有内容的标签上提供「系统打印」，新建的空白标签只剩「网络 / 服务器」。现在只要是可打印的标签文档，即使画布为空也会显示并默认选中「系统打印」。
- 空白标签仍可调起操作系统打印对话框（输出空白页），文件导出（PDF / PNG）仍只在有对象时提供。
- 有内容的标签、网页版默认系统打印、旧 Browser Print 记录自动回落、网络直连与服务器打印均保持 0.0.29 的行为。

## 兼容性

无格式或配置变更，可直接覆盖升级。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.30_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.30_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.30_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.