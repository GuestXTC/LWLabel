# LWLabel 0.0.39（0.38）

## 修复

- **打开文件后保存目录不正确**：
  - 保存 / 另存为对话框现在默认定位到当前打开文件所在目录，并以当前文件名预填。
  - 打开 `.ddl`、`.json` 或裸 ZPL 等不能原位覆盖的文件时，也会记录来源目录；首次保存默认落在原目录，文件名自动切换为 `.lw`。
  - 覆盖保存失败回退到「另存为」时，同样从原文件目录开始。
  - 补充 Windows、POSIX 路径解析及目录回退的测试。

## 兼容性

无文件格式或存档结构变更，可直接覆盖升级。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.39_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.39_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.39_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.