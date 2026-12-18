# LWLabel 0.0.29（0.29）

## 变更内容

- **网页版移除 Zebra Browser Print 专用代理**：打印方式不再出现「浏览器」页签，也不再提示从 zebra.com 下载封闭的 Zebra Browser Print 代理；这样所有带系统驱动的打印机都能直接使用。
- **「其它」更名为「系统打印」并设为网页版默认**：打开输出对话框默认选中「系统打印」，点击打印即调起操作系统打印对话框，按已安装驱动输出；支持激光、喷墨、热敏及各类标签打印机。
- **旧选择自动回落**：此前保存过 Browser Print 连接方式的浏览器会话 / `.lw` 文件，在打开时自动改用「系统打印」，不会卡在不可用的代理上。
- **保留网络直连与服务器打印**：ZPL / TSPL 网络打印机可继续填 IP:9100 直发；已配置服务器打印机的部署可继续通过服务器发送并回读。
- **界面文案同步**：`tabSystem` 标签在 37 种语言中统一更新为「系统打印」的对应译名。

## 兼容性

- `.lw` / `.lw` 文件格式、网络 / 服务器 / 桌面端本地队列 / USB 打印方式不变；`printer.transport = "browserprint"` 的旧文件可正常打开并回落至系统打印。
- 桌面版打印链路不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.29_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.29_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.29_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.