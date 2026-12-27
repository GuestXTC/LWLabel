# LWLabel 外部集成：BTXML 与 COM 接口

## BTXML 子集

入口：左侧「模板」区块底部的 **BTXML 导入/导出**。

- 导出生成 `label.btxml`：根元素 `BarTenderDocument`（`Generator="LWLabel" Subset="LWLabel-1"`），包含 `Format`（标签宽高 mm、dpmm）、`NamedSubString`（变量及默认值）、`Object`（类型、坐标、标量属性）以及 `Payload`（无损设计 JSON 的 UTF-8 base64）。
- 导入支持本应用导出的 BTXML；无 `Payload` 的外部 BarTender 原文件会明确提示暂不支持，不会猜测导入。
- 核心实现：`packages/core/src/lib/btxml.ts`；导入仍走 `parseDesignFile` 全量校验。

## Windows COM 接口

`scripts/com/LWLabelAutomation.wsc` 是标准 Scriptlet COM 组件，注册后 ProgID 为 `LWLabel.Automation`。

管理员 PowerShell 执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\com\register-com.ps1
```

可选环境变量 `LWLABEL_CLI` 指向 `lwlabel.exe`（来自 `packages/server` 的 SEA 产物或 `pnpm lwlabel` 包装）；未设置时要求 `lwlabel` 在 PATH 中。

方法：

| 方法 | 说明 | 对应 CLI |
| --- | --- | --- |
| `RunCli(arguments)` | 透传任意 CLI 参数，返回进程退出码 | `lwlabel <arguments>` |
| `ExportZpl(designPath, outPath)` | 将 `.lw` 导出为 ZPL 文件 | `lwlabel export <design> -o <out>` |
| `SendDesign(hostPort, designPath, dataPath)` | 发送标签到网络打印机（9100），可选批量数据文件 | `lwlabel send <host:port> <design> [--data <data>]` |

VBScript 示例：

```vbscript
Set app = CreateObject("LWLabel.Automation")
rc = app.SendDesign("192.168.1.50:9100", "C:\labels\box.lw", "C:\labels\data.csv")
WScript.Echo "exit=" & rc
```

PowerShell 示例：

```powershell
$app = New-Object -ComObject LWLabel.Automation
$app.ExportZpl('C:\labels\box.lw', 'C:\labels\box.zpl')
$app.SendDesign('192.168.1.50:9100', 'C:\labels\box.lw', 'C:\labels\data.csv')
```

说明：COM 桥接依赖已安装的 LWLabel CLI；桌面 GUI 进程不常驻 COM 服务，打印逻辑在独立 CLI 进程执行並返回退出码。卸载：`register-com.ps1 -Unregister`。