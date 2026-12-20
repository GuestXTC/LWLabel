# 打印通道与设备能力表（v0.11）

同一张标签有三种送法。选错通道的典型表现是「任务显示已发送、机器不出纸」，所以判定要按设备而不是按用户习惯。

## 1. 三层通道

| 通道 | 送什么 | 走哪条路 | 适用 |
| --- | --- | --- | --- |
| `native` | 设备自己的指令（ZPL/TSPL/EPL/CPCL） | 本地编译器生成 → 队列 RAW | Zebra、TSC、Godex、Xprinter、QR-588 |
| `raw` | 任意字节（含 TSPL BITMAP 二进制） | 队列 RAW（DATATYPE=RAW） | 驱动只做透传、不认 PDL 的队列 |
| `gdi` | 1-bit 位图 | Windows GDI → 厂商驱动 | 只认驱动位图的设备（Brother QL 等） |

`auto` 不是第四种通道，是「让设备能力表决定」。

## 2. 判定顺序

1. 设置里手动选了通道（非 `auto`）→ 直接用它。
2. 手动选了设备型号（`profileId`）→ 用该 profile 的推荐通道。
3. 否则用队列的驱动名/队列名查能力表 → 得出 profile → 推荐通道。
4. 查不到 profile → `gdi`（最保守：让驱动去决定）。

推荐通道规则：`pdl` 含 `zpl|tspl|epl|cpcl` → `native`；否则 `rawPassthrough=true` → `raw`；否则 `gdi`。

## 3. 能力表

`src-tauri/profiles/*.json`，编译期内嵌（打包后不依赖资源目录）。字段：

```json
{
  "id": "qr588",
  "vendor": "QR",
  "match": { "driverPattern": "*QR-588*", "queuePattern": "*QR-588*" },
  "pdl": ["tspl"],
  "dpi": [203],
  "maxWidthMm": 72,
  "features": { "cutter": false, "peeler": false, "blackMark": true, "rfid": false },
  "port": { "raw": 9100, "usb": true },
  "rawPassthrough": true,
  "notes": "50X40 / 100X70 标签；TSPL，USB 直连"
}
```

首批 10 款：Zebra ZD230 / ZD411 / ZT411、TSC TE244 / TTP-244 Pro、Godex G500、Honeywell PC42t、Brother QL-800、Xprinter XP-365B、QR-588。

匹配是打分制（大小写不敏感通配 `*` `?`）：

| 信号 | 分 |
| --- | --- |
| 驱动名命中 `driverPattern` | +3 |
| 队列名命中 `queuePattern` | +2 |
| USB VID 命中 | +3 |
| USB PID 命中 | +1 |

取最高分且 ≥2，同分取表中靠前者。手动指定 profile 时跳过匹配。为什么不是 VID 优先：Zebra 三款共用 VID `0A5F`，按 VID 优先会把 ZD411 误配成 ZD230，驱动名才分得开。

## 4. 设置页

「设置 → 打印目标 → 本机队列」下：

- **通道**：自动（按设备表）/ 原生（ZPL/TSPL）/ RAW（字节透传）/ GDI（渲染位图）。
- **设备型号**：自动（按队列匹配）+ 10 款内置型号；下方显示匹配结果，例如 `已匹配: qr588 · native`，未命中显示「没有匹配到设备型号」。

手动设置优先于自动判定，且只影响本机队列通道，不影响 USB/网络/服务端三种发送方式。

## 5. 记录与排查

每条打印都写 `print-audit.jsonl`（桌面）并带 `channel`：

```json
{"ts":1765500000000,"transport":"local-gdi","target":"Brother QL-800","bytes":4800,"result":"sent","attempts":1,"durationMs":12,"channel":"gdi"}
```

- 面板「打印记录」合并服务端 `print_jobs` 与本地记录；本地记录可「回填」到服务端（按 `ts` 去重，`channel` 原样保留）。
- 导出的 CSV 列：`时间,传输,通道,目标,字节数,结果,尝试次数,耗时ms,详情,失败件路径`。
- 原始字节落在 `%TEMP%\lwlabel-last-raw.bin`，出偏差时逐点比对。

| 现象 | 先查 | 处理 |
| --- | --- | --- |
| 显示已发送、不出纸 | `channel` 是否与设备匹配 | 手动切 `native`（标签机）或 `gdi`（办公打印机） |
| 出纸但空白 | 是否走了 `native` 给非 ZPL 设备 | 切 `raw`（TSPL 位图）或 `gdi` |
| 中文乱码 | 走了 `native` 且设备字库无中文 | 切 `raw`/`gdi`（按位图打印） |
| 条码断条 | GDI 缩放不是整数倍 | 把模板 dpi 对齐设备 dpi（203/300） |

## 6. 已知限制

- USB PID 未参与匹配：`usb.rs` 只暴露 `vendor_id`。
- GDI 通道需 Windows；非 Windows 返回明确错误。
- Windows spool 单向，无法「试打探测」；探测只做队列存在性、端口类型、驱动名。

回归用例：`packages/server/src/regression.v011.test.ts` 的「M2 打印记录」四例（含通道保留）。
