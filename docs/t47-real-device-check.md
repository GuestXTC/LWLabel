# T4.7 真机验证记录 — 本机批次

> 计划里的 T4.7 要求「5 台真机各打一张、通道判定正确」。5 款目标机型（Zebra / TSC / Godex / Honeywell / Brother / Xprinter）目前不在 LW1 上，先把**本机已装的每一条队列**跑完，作为 T4.7 的第一批证据；外机到位后补第二批。

- 日期：2026-12-12
- 机器：LW1（Windows，Administrator）
- 版本：LWLabel 0.11.4（`f637ffd`）
- 环境：本机 6 条打印队列（5 条实体 + 1 条虚拟 PDF）

## 1. 通道判定（代码同路径）

用与 `resolve_printer_profile` 完全相同的 `profiles::resolve` + `suggested_channel` 扫了一遍本机队列，测试名 `t47_local_queues_resolve`：

| 队列 | 驱动 | 判定通道 | reason |
| --- | --- | --- | --- |
| `100X70` | QR-588 LABEL | native | `profile:qr588` |
| `50X40` | QR-588BT LABEL | native | `profile:qr588` |
| `HP Smart Tank 510 series` | HP Smart Tank 510 series | gdi | `no-profile` |
| `HPE2EB64 (HP Smart Tank 510 series)` | Microsoft IPP Class Driver | gdi | `no-profile` |
| `NantianPR-OKI` | NantianPR-OKI | gdi | `no-profile` |
| `导出为WPS PDF` | Kingsoft Virtual Printer Driver | gdi | `no-profile` |

结论：命中设备（QR-588 两台，靠驱动名 `*QR-588*` 拿 3 分）走 native/TSPL；表里没有的设备一律 `no-profile → gdi`，没有出现"认错型号"或"误判 native"。

复现：

```
cd src-tauri
cargo test --lib t47 -- --ignored --nocapture
```

## 2. 出纸记录

| 队列 | 通道 | 送出的内容 | 作业 | 结果 |
| --- | --- | --- | --- | --- |
| `100X70` | native TSPL | 347 B 自检标签（`SIZE 100 mm,70 mm`，TEXT + Code128） | 即时 | spool 接受，6 s 后队列清零 |
| `50X40` | native TSPL | 224 B 自检标签（`SIZE 50 mm,40 mm`） | 即时 | spool 接受，6 s 后队列清零 |
| `HP Smart Tank 510 series` | gdi | Windows 测试页（驱动渲染） | #14 | 约 25 s 打完，队列清零 |
| `HPE2EB64 (HP Smart Tank 510 series)` | gdi（IPP 通用驱动） | Windows 测试页 | — | 约 20 s 打完，队列清零 |
| `NantianPR-OKI` | gdi | Windows 测试页（A4） | #16 | 约 55 s 打完，队列清零 |
| `导出为WPS PDF` | gdi | 未打 | — | 会弹保存对话框，不适合无人值守，跳过 |

native 通道的发送方式与 `print::send_zpl_local` 一致：按队列名校验后 `StartDocPrinter(DATATYPE=RAW) → WritePrinter`，字节原样下发，不经过驱动排版。

复现：

```
pwsh -File scripts/t47-raw-print.ps1 -Printer 100X70 -Size 100x70
pwsh -File scripts/t47-raw-print.ps1 -Printer 50X40  -Size 50x40
```

## 3. 尚未覆盖

| 项 | 原因 | 归属 |
| --- | --- | --- |
| 5 款目标机型（ZD230/ZD411/ZT411、TE244/TTP-244 Pro、G500、PC42t、QL-800、XP-365B） | 设备不在 LW1 | T4.7 第二批，外机到位后补 |
| GDI 走应用自己的 1-bit 位图渲染（`print_gdi_bitmap`） | 需要 UI 触发，远程操作被 `CU_PAUSED` 拦住 | 与驱动链路分开记；本批只证明"队列能收 GDI 作业" |
| RAW 到 GDI 的试打探测与自动回退（T4.3） | 本机没有"驱动不支持 RAW"的设备可复现 | 待外机 |
| 虚拟 PDF 队列 | 弹窗阻塞 | 不纳入 |

## 4. 结论

本机批次：**通道判定 6/6 符合预期，实体队列出纸 5/5 无静默失败**。T4.7 仍未关闭——缺 5 款目标机型；M4「5 台真机各打一张」的判据按外机批次验收。
