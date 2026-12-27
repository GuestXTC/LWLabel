# LWLabel 0.0.89

## P0-4 重印全通道收口与重印审计

- **TSPL / GDI / 原始字节重印**：本机打印历史不再只保存 ZPL。TSPL 位图流（QR-588 等）、GDI 驱动位图（Brother QL 等）和原始字节作业都会保留**逐字节一致的快照**（Base64 + 位图尺寸/DPI），在“重印”对话框中选择后可按原格式重发：
  - TSPL / 原始字节 → 本机打印队列重新入队，或从网络通道 `sendRawViaNetwork` 重发、从 USB 通道 `sendRawUsb` 重发；
  - GDI → 使用保存的 DIB 位图、宽高与 DPI 重新走 `sendGdiLocal`；
  - 历史中旧的 ZPL 作业仍按页拆分，兼容原有重印流程。
- **USB 与服务器通道重印**：ZPL 历史支持 `network` / `local` / `usb` / `server` 四种通道直接重印，分别走 TCP 9100、本机打印队列、`sendZplUsb`、`sendZplServer`。服务端作业现在也会进入本机最近历史（服务端自身的打印作业面板与 `print.reprint` 审计仍保留）。
- **重印审计**：
  - 新增本地重印审计日志（`lwlabel.reprint.audit.v1`，最多保留 500 条），逐条记录来源作业号、标题、格式、通道、打印机、页码、必填原因、是否加水印、结果（sent / queued / failed）与错误信息；
  - 重印对话框内可直接查看最近审计记录并清空；
  - 成功重印会作为新打印作业写回历史，带 `reprintOf` 与 `reprintReason`，历史下拉与详情行会显示“重印自 …”；
  - 服务端重印继续写入 `print.reprint` 审计。
- **二进制作业细节**：TSPL/GDI 等原始作业按整份重印，不提供挑页与文本水印（避免破坏位图数据）；可导出为 `.tspl` / `.bin` 原始字节文件；空数据或损坏 Base64 会被拒绝并给出提示。
- 打印队列作业携带格式、位图几何与重印来源元数据；队列确认发送后自动记录原始字节历史。

## 验证

- 新增 `reprintHistory.test.ts`：TSPL 字节精确保存与解码、GDI 尺寸/DPI 与重印元数据、旧 ZPL 兼容、空作业拒绝与损坏 Base64 处理。
- 新增 `reprintAudit.test.ts`：追加审计、损坏存储忽略、500 条上限滚动、清空。
- 全量 `tsc`、类型测试、ESLint、Vitest、构建、许可证与归属检查通过。
- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。