# 真机兼容实验室（P4-4）

公开兼容表见 [`docs/compatibility.md`](compatibility.md)（自动生成）。本文说明档案库、测试矩阵、固定样张流程和“未测不得标兼容”的证据规则。

## 1. 设备档案库（30 款）

- 数据源：`src-tauri/profiles/*.json`，编译时嵌入桌面程序（`BUILTIN`），运行时零外部资源依赖。
- 当前 30 款：Zebra 7 款（ZD230/ZD411/ZD421/ZT231/ZT411/ZT421/GK420T）、TSC 6 款（TE244/TTP-244 Pro/TA210/TE310/TTP-345/ML241）、Godex 4 款（G500/G530/RT730i/EZ2250i）、Honeywell 3 款（PC42t/PC42d/PM45A）、Brother QL-800、Xprinter 4 款（XP-365B/XP-470B/XP-460B/XP-420B）、Gainscha GP-1324D、HPRT SL42/N41、Deli DL-888D、QR-588。
- 每个档案包含：识别规则（驱动名/队列名/VID）、指令集（ZPL/TSPL/EPL/光栅）、DPI 列表、最大宽度、切刀/剥离/黑标/RFID 能力、端口、默认打印参数、原生校准指令、状态查询方言。
- **能力字段是规格参考，不代表真机实测通过**；未完成实验室三项核心测试的机型在兼容表与界面中一律显示“待真机验证”。

## 2. 固定样张与五项测试

| 编号 | 测试 | 操作 | 通过标准 |
| --- | --- | --- | --- |
| C1 | 固定样张出纸 | 打印机医生 → 测试页（`TestPageTool`）在该机型当前 DPI/通道打印 | 队列接受、无报错、实际出纸内容完整 |
| C2 | 条码扫码 | 用扫码枪扫样张上的 Code128 与二维码 | 扫码内容与模板数据逐字符一致 |
| C3 | 定位偏差 | 测量样张 X/Y 相对标签边距偏差 | 在 ±0.5 mm 内（记录实测值） |
| C4 | 切刀 | 选配切刀时连续切 10 张 | 每张切断且不卡纸；无切刀填 `not-applicable` |
| C5 | 剥离 | 选配剥离器时连续剥离 10 张 | 每张正常剥离；无剥离器填 `not-applicable` |

核心三项为 C1+C2+C3，全部 `passed` 才能得到 `verified`（真机已验证/兼容）；只过其中一项为 `partial`（部分验证，不可标兼容）；出现 `failed` 为失败；无记录为 `not-verified`。

## 3. 4 种 DPI × 3 通道矩阵

- DPI：203 / 300 / 406 / 600（对应档案 `dpi` 枚举）。
- 通道：`native`（原生 ZPL/TSPL/EPL 指令直发）、`raw`（驱动 RAW 透传）、`gdi`（系统位图回退）。
- 矩阵同时区分“档案声明支持”和“真机已验证”：只有该机型在精确 DPI×通道格子上存在核心三项全过的实验室记录才标“已验证”。当前实测只覆盖 QR-588 203 dpi / native 通道的 C1 出纸，因此该格仍只标“仅出纸”，不标“已验证”。
- 公开矩阵见 `docs/compatibility.md` 第 2、3 节；UI 在 打印机设置 → 打印机医生 → “设备兼容表” 中可搜索厂商/型号并展开 12 格矩阵。

## 4. 登记新记录

1. 复制 `docs/compatibility-lab/record-template.json`，按真实测试填写 `profileId/model/tester/firmware/queue/dpi/channel/cases`，未测项写 `not-tested`，不要猜。
2. 把记录追加到 `docs/compatibility-lab/records.json` 的 `records` 数组（证据写到仓库 `docs/compatibility-lab/evidence/` 或外部归档路径）。
3. 运行 `pnpm compat:generate` 更新 `docs/compatibility.md` 与 `packages/core/src/lib/printerCompatCatalog.generated.ts`。
4. 运行 `pnpm compat:check`、`pnpm test` 和 Rust `cargo test --lib profiles::tests` 确认一致。

## 5. 当前诚实状态

- 设备档案：30 款（规格/识别数据完整，均通过“自匹配不串型”单元测试）。
- 真机记录：1 条（QR-588 50X40 / 100X70，2026-12-12，C1 出纸通过；C2/C3 未测，C4/C5 不适用）。
- 真机已验证：0 款；部分验证：1 款；待真机验证：29 款。**没有伪造任何未测机型的实测记录**。
- 其余 29 款与 HP Smart Tank 510 / 南天 PR9 等 GDI 设备的补测需要实体机器接入台架后按上述流程登记。
