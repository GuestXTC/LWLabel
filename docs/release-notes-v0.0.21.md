# LWLabel 0.0.21（0.21）

## 变更内容

- **JSON 解析容错**：模型输出前后说明文字里带有 `{}` 时，改为按括号配对扫描并选取合法 JSON 对象，同时正确处理字符串内的花括号和转义。
- **任务切换结果隔离**：切换「新建设计 / 修改当前标签 / 字段映射」时清理旧结果、对话记录与人工编辑面板；人工编辑后的「校验并应用」按产生该结果的任务校验，不再误用当前任务。
- **备用方案 ID 去重**：`sanitize_config` 对 `fallbackSchemeIds` 改为保序完整去重，不再只去掉相邻重复项（例如 `a,b,a` 保留 `a,b`）。
- **删除方案延迟删除 Key**：删除方案后不再立即删除 Key，只有保存配置成功后才删除对应 Key；点「重新加载」放弃未保存修改时方案与 Key 均保持完整。
- **Base URL 端点修复**：Base URL 粘贴 `/embeddings` 完整地址时自动规整为基础路径，`chat/completions`、`models`、`embeddings` 端点拼装不再出错。

## 兼容性

- `.lw` 文件格式、`ai-config.json` 与系统凭据库中的 Key 沿用 0.0.20，无迁移步骤。
- 0.0.19 及以上版本可正常自动更新到本版。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.21_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.21_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.21_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.