# LWLabel 0.0.40（0.40）

## 新增

- **打印机档案库升级到 v2**：
  - 10 个内置设备档案（Zebra、TSC、QR-588、Xprinter、Godex、Honeywell、Brother）补齐默认标签参数、原生校准指令、状态查询方言和 quirks。
  - 设备档案 schema 同步扩展，未知机型可手动选择档案或走通用通道。
- **打印测试页**：
  - 按目标 DPI 直接生成整数点阵，包含外框、角标、1 mm / 5 mm 刻度、中心十字、校准方块和分辨率色块。
  - SVG 只作为界面预览，实际下发使用点阵原生指令，避免缩放失真。
  - 支持本地 GDI、本地 ZPL/TSPL 和网络 ZPL/TSPL，网络 TSPL 通过 RAW TCP 二进制发送。
- **一键校准**：
  - 支持按设备档案发送原生 ZPL / TSPL 传感器校准指令。
  - 支持打印测试页后回填左右/顶部实测边距，自动计算软件偏移并重印验证。
  - 软件偏移按设备保存，已接入本地打印与网络 ZPL 打印链路；支持重置。
- **打印诊断（打印机医生）**：
  - 检查系统打印队列、设备档案、打印通道、校准状态、设备偏移和网络连通性。
  - 网络 ZPL 设备可读取并解析打印机协议状态。
  - 诊断结果按通过 / 警告 / 失败 / 提示展示，并给出对应修复入口。

## 修复

- 修复校准测量值输入 `0` 时被错误当成默认值 `5` 的问题。
- 修复打印设置界面相关 TypeScript 与 ESLint 问题。

## 兼容性

无文件格式或存档结构变更，可直接覆盖升级；已有模板、变量、打印机设置和本地模板目录保持不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.40_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.40_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.40_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.