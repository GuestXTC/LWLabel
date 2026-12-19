# LWLabel 0.0.41（0.41）

## 新增

- **Windows 无驱动 USB 直连**：
  - 通过系统 `usbprint.sys` 暴露的 USB Printer Class（Class 07）设备接口枚举打印机，不依赖厂商驱动或 Windows 打印队列。
  - 支持 RAW 字节直发、ZPL 指令发送与状态回读，适用于未安装驱动的 Zebra / TSPL 等标签机。
- **蓝牙 SPP 直连（桌面端）**：
  - 自动识别已配对的蓝牙 SPP 虚拟串口（`BthModem*`），并入 USB / 蓝牙直连设备列表。
  - 复用直连读写链路，支持发送标签数据与 ZPL 状态查询。
- **移动端浏览器直连**：
  - 非桌面环境新增 WebUSB 与 Web Bluetooth 直连，支持在打印面板内配对 USB / 蓝牙打印机。
  - WebUSB 按 16 KB 分块发送；Web Bluetooth 默认 180 字节分块，失败时自动降级到 20 字节重试。
- **打印入口与文案**：
  - USB 打印页签统一为「USB / 蓝牙」，补齐简体中文、繁体中文与英文说明。
  - 浏览器直连模式下在 USB 面板直接显示 `+ USB` / `+ Bluetooth` 配对按钮。

## 说明与限制

- Windows 无驱动直连覆盖标准 USB Printer Class（Class 07）；厂商自定义 USB 类仍需安装驱动或使用 WinUSB。
- 桌面端蓝牙覆盖经典 SPP 串口；BLE 打印机请使用移动端浏览器 Web Bluetooth。
- 移动端浏览器直连仅支持发送，不支持桌面端的 ZPL 状态回读与协议诊断。

## 兼容性

无文件格式或存档结构变更，可直接覆盖升级；已有模板、变量、打印机设置和本地模板目录保持不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.41_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.41_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.41_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.