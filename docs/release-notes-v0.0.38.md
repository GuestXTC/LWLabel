# LWLabel 0.0.38（0.37）

## 变更内容

- **移除 Labelary（在线服务）**：
  - 打印/预览设置不再提供「Labelary（在线服务）」选项，只保留「已连接的打印机」和内置画布渲染，默认使用内置画布。
  - 删除在线渲染请求、代理转发、同意弹窗、API 地址与密钥设置、系统凭据存储以及对应的桌面端 Rust 命令。
  - 清理 37 种语言中的 Labelary 文案、隐私政策、开发文档、Dockerfile、微软商店描述和相关测试。
  - 旧版本保存的会话在升级后自动迁移：清理 Labelary 配置与同意状态，原先选中 Labelary 的会话回退到内置画布。

## 兼容性

存档结构版本升至 v23，自动完成迁移，无需手动处理；设计文件格式未变，可直接覆盖安装升级。原本使用「已连接的打印机」预览的会话保持不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.38_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.38_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.38_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.