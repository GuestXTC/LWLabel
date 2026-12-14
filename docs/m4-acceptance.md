# M4 验收记录：设备能力表 + 三层通道（T4.1–T4.6）

日期：2026-12-11
分支：`feature/v0.11-templates`
范围：T4.1–T4.6 已实现并通过门禁；T4.7（5 台真机各打一张）待硬件到位后补测。

## 门禁

| 项 | 命令 | 结果 |
| --- | --- | --- |
| Rust 单测 | `cargo test --manifest-path src-tauri/Cargo.toml --lib` | 102 passed / 0 failed / 3 ignored |
| Rust 静态检查 | `cargo clippy --all-targets -- -D warnings` | 0 警告 |
| 前端单测 | `pnpm exec vitest run` | 7564 passed / 1 skipped / 0 failed（469 文件） |
| 类型检查 | `pnpm exec tsc -b` | 0 错误 |
| ESLint | `pnpm exec eslint . --max-warnings 0` | 0 问题 |
| 生产构建 | `pnpm exec vite build` | 通过 |

本次新增前端测试 15 例：`localBitmap`（10，缩放/行对齐/位序/base64/dpi 换算）、`printChannel`（7，通道优先与 web 回退）、`printAudit`（2，CSV 通道列）。Rust 新增 8 例：能力表解析、自样本命中、仅 VID 定位品牌、未知设备、手动覆盖、通配符、通道判定、DIB 行对齐。

## T4.1 设备能力表

`src-tauri/profiles/` 下 10 个 JSON（编译期 `include_str!` 内嵌，打包后不依赖资源目录），字段按计划 §3.1：

- `id`（`^[a-z0-9-]+$`）、`vendor`、`match{usbVid?,usbPid?,driverPattern?,queuePattern?}`、`pdl[]`、`dpi[]`、`maxWidthMm`、`features{cutter,peeler,blackMark,rfid}`、`port{raw,usb}`、`rawPassthrough`、`notes`。
- 首批：Zebra ZD230 / ZD411 / ZT411、TSC TE244 / TTP-244 Pro、Godex G500、Honeywell PC42t、Brother QL-800、Xprinter XP-365B、QR-588。
- `schema.json` 为 draft 2020-12，`additionalProperties: false`，`pdl` 枚举 `zpl|tspl|epl|cpcl|raster`，`dpi` 枚举 `203|300|406|600`。
- 只有 Zebra（`0A5F`）与 Brother（`04F9`）带 `usbVid`：`usb.rs` 的 `UsbPrinter` 只暴露 `vendor_id`，没有 `product_id`，所以 `usbPid` 目前不在本机匹配路径上。

## T4.2 匹配

`resolve(profiles, info, manual)`，打分制而非字段优先级：

| 信号 | 分 |
| --- | --- |
| `driverPattern` 命中（大小写不敏感通配 `*` `?`） | +3 |
| `queuePattern` 命中 | +2 |
| `usbVid` 命中 | +3 |
| `usbPid` 命中 | +1 |

取最高分且 ≥ 2；同分保留表中靠前者（仅 VID 命中时落到该品牌第一款，而不是抖动）。`manual` 指定的 profile id 直接胜出，未知 id 回落样本匹配。

**不用 vid 优先的原因**：Zebra 三款共用 `0A5F`，vid 优先会把 ZD411/ZT411 误配到 ZD230；driver 权重更高才能按 `ZDesigner*ZD411*` 区分。

单测 `every_profile_matches_its_own_sample` 用每个 profile 自身的 match 样本替换 `*` 后回投，10 款全部命中自己。

## T4.3 RAW spool 与探测

- RAW 直发**已在 M1 前的打印链路中存在**：`send_zpl_local` 与 `send_raw_local` 都经 `printers` crate 以 `DATATYPE=RAW` 提交（`RAW_PROPS`），本次未重写 spool。
- 新增 `probe_local_printer(printer)`：返回 `{exists, queue, driver, port, portKind}`，`portKind` 按端口名判定 `usb|network|wsd|legacy|local|none`。
- 计划里的"试打探测"在 Windows 上不可行：spool 是单向的，写进去读不回。探针因此只做**能力判定**（队列存在性 + 端口类型 + 驱动名），真正的降级由前端按 `native → raw → gdi` 逐步尝试并记录。

## T4.4 `render_for_printer`

计划写在 `preview.rs`，实际落在前端：Rust 侧没有本地渲染管线（`preview.rs` 只有 Labelary 网络预览），渲染在 React/canvas。

- `src/lib/localBitmap.ts`：`scaleMono`（1-bit 最近邻缩放，203→300 时条形码不断条）、`packDibRows`（8 点行 → 4 字节对齐行）、`bytesToBase64`、`dotsAt(mm→dpi 点)`。
- `src-tauri/src/gdi.rs`：`print_gdi_bitmap(printer, bitsB64, width, height, dpi)`，Win32 GDI `CreateDCW("WINSPOOL", queue)` → `StartDocW` → `StartPage` → `StretchDIBits`（1bpp、负高度 top-down、`MM_TEXT` 1:1）→ `EndPage` → `EndDoc`。调色板 `[0]=白, [1]=黑` 与前端"1 = 墨"同位序，不做反色。非 Windows 返回明确错误而不是缺失命令。

## T4.5 通道记录

- Rust `PrintLogEntry` 新增 `channel: Option<String>`（`native|raw|gdi`），`send_zpl_local` / `send_zpl_tcp` 记 `native`，`send_raw_local` 记 `raw`，`print_gdi_bitmap` 记 `gdi`；旧行无该字段，读取端按 `None` 处理。
- 前端 `printAudit.ts` CSV 由 9 列扩到 10 列（`时间,传输,通道,目标,…`），旧行通道列留空。
- 服务端 `print_jobs.channel` 在 M1 已支持 `native|raw|gdi|local|auto`，无需迁移。

## T4.6 设置页

- `PrintTarget` 新增 `localChannel: "auto"|"native"|"raw"|"gdi"` 与 `profileId`（空 = 自动），会话迁移 v21→v22 回填，老会话不受影响。
- `PrintTargetTab` 在"本机队列"下新增两块：通道下拉（自动/原生/RAW/GDI）与设备型号下拉（自动 + 10 款内置表），并显示当前匹配结果（`profile:<id> · <channel>` 或"没有匹配到设备型号"）。
- 发送时 `ZebraWayPanel` 优先看手动设置：通道非 `auto` 或选了型号，就走 `handlePrintChannel`（resolve → 分派）；否则沿用原有自动判定（其它打印机→系统打印、TSPL→位图直发、其余→ZPL 直发）。

## 未完成

- **T4.7 真机验收**：需要 5 台设备（Zebra/TSC/Brother/Godex/QR-588）各打一张，验证无静默失败。当前环境无可用硬件，未测。
- `usbPid` 精确匹配：`usb.rs` 未暴露 `product_id`，要等 USB 枚举补字段。
- GDI 通道只做了编译与位图算法单测，未在真机驱动上验证出纸效果。
