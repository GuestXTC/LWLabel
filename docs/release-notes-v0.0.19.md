# LWLabel 0.0.19（0.19）

本版包含 0.0.18 的全部 AI 助手修复，并重新生成更新包签名密钥，确保 GitHub Actions 可以正常完成签名发布。

## 变更内容

- **包含 0.0.18 全部修复**：
  - SSE 中文流式输出按字节缓冲后再按 UTF-8 解码，不再乱码；
  - 「停止」会真正取消后端请求；
  - AI API Key 禁止经通用凭据 IPC 读写；
  - 已有重叠不再阻断修改，实心背景框可垫在文字下方；
  - AI 新建设计时保留数据源并校验字段映射列名；
  - 修改后不再残留未声明变量标记；
  - 对话连接测试改为真实探测模型。
- **更新签名密钥**：由于 0.0.16/0.0.17 使用的 updater 私钥无法从旧机器取回，本版在 LW1 重新生成密钥对，并替换 `tauri.conf.json` 中内嵌的 updater 公钥。

## 兼容性

- `.lw` 文件格式、`ai-config.json` 与系统凭据库中的 Key 均沿用 0.0.17，无迁移步骤。
- 0.0.17 及更早版本内置的是旧公钥，无法自动校验本版更新包，请**手动下载安装一次 0.0.19**；安装后后续版本可继续自动更新。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.19_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.19_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.19_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.