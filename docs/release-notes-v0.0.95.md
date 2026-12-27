# LWLabel v0.0.95

## 本次更新

### P4-4 真机兼容实验室

- **30 款打印机档案**：内置档案从 10 款扩充到 30 款，新增 Zebra ZD421/ZT231/ZT421/GK420T、TSC TA210/TE310/TTP-345/ML-241、Godex G530/RT730i/EZ2250i、Honeywell PC42d/PM45a、芯烨 XP-470B/XP-460B/XP-420B、佳博 GP-1324D、汉印 SL42/N41、得力 DL-888D；含 DPI、最大打印宽度、指令集、切刀/剥离、RFID 与匹配模式（`src-tauri/profiles/*.json`）。
- **兼容性矩阵与诚实状态**：新增 `packages/core/src/lib/compatibilityLab.ts`，按 4 种 DPI（203/300/406/600）× 3 条输出通道（原生指令 / RAW 透传 / GDI 位图）生成矩阵；只有「固定样张出纸 + 条码扫码 + 定位偏差」三项核心用例全部通过的**真实登记记录**才标记为「已验证」，其余一律「规格支持」或「待真机验证」，不虚标兼容。
- **真实记录库**：新增 `docs/compatibility-lab/records.json` 与记录模板 `record-template.json`，当前仅登记启锐 QR-588 的 50×40 与 100×70 实机出纸记录（C1 通过，扫码与定位待补测，综合判定「部分验证」），证据指向 `docs/t47-real-device-check.md`。
- **自动生成与门禁**：新增 `scripts/gen-compatibility-report.mjs`，由档案与记录自动生成 `docs/compatibility.md` 与 `packages/core/src/lib/printerCompatCatalog.generated.ts`；新增 `pnpm compat:generate` / `pnpm compat:check`（CI 校验生成物不过期）。
- **设备兼容表界面**：打印机医生面板新增「设备兼容表」对话框，可搜索/按厂商筛选 30 款档案，列出指令集、DPI、宽度、切刀/剥离与状态徽章；选中机型显示 4 DPI × 3 通道矩阵，支持键盘选择与筛选后自动定位首个匹配机型。
- **文档**：新增 `docs/compatibility-lab.md`（档案清单、C1–C5 固定样张/扫码/定位/切刀/剥离验收标准、登记流程与补测清单）与自动生成的 `docs/compatibility.md`。

### 发布与说明

- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`（SDK `packages/sdk/package.json` 同步为 0.0.95）。
- 兼容状态为诚实进度表：当前 30 款中 1 款部分验证（QR-588）、0 款全项已验证、29 款待真机验证；欢迎用户按 C1–C5 流程提交实测记录。