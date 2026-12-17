# LWLabel 0.0.20（0.20）

## 变更内容

- **AI 重试上下文修复**：校验失败重试时不再截断系统提示里的 schema 规则，也不再丢弃模型上一次的 JSON 输出；上下文超限时只压缩上下文 JSON 并保留完整规则。
- **上下文截断改为结构化裁剪**：设计摘要超长时按数组/长字符串逐步收缩，保持输出为合法 JSON，避免直接切片导致 `【当前上下文】` 解析失败。
- **AI 设置页保留未保存编辑**：聊天/设置切换不再卸载设置面板，切换回来不会丢失未保存的方案修改。
- **Key 状态同步**：保存或删除 API Key 后同步刷新父组件 `configView.keyStatus`，切回聊天页不再显示旧状态。
- **字段映射重复校验**：同一变量被映射到多个数据列时直接报错，不再静默保留最后一条。
- **SSE 错误帧处理**：流式响应中收到的 `error` 帧会中止当前方案并上报错误，便于自动回退到其它已配置方案。
- **新建设计隔离旧覆盖项**：AI 新建标签只保留纸张宽/高/密度，不再继承旧设计的 `jmDensity`、`labelsAcross`、打印数量等设置。

## 兼容性

- `.lw` 文件格式、`ai-config.json` 与系统凭据库中的 Key 沿用 0.0.19，无迁移步骤。
- 0.0.19 起已使用新的 updater 公钥，0.0.19 及以上版本可正常自动更新到本版。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.20_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.20_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.20_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.