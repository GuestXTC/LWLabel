# v0.0.80 — P3-1 长尾条码（14 种光栅编码与画布/打印同源）

## 新增

- **14 种 ZPL 固件不原生支持的长尾码制**：Telepen、Telepen Numeric、Code 16K、Pharmacode、Pharmacode 2、Deutsche Post Identcode、Leitcode、USPS Intelligent Mail (IMb)、Royal Mail RM4SCC、Australia Post、Japan Post、Micro QR、Han Xin、DotCode。
- **单一光栅源**：全部由 bwip-js 在对象精确点阵尺寸（8 的倍数填充行）内编码为 1-bit 光栅，画布预览（最近邻、无插值）与 ZPL `^GFA` 输出共用同一矩阵，所见即所印；1D 码按整数模块铺满模宽、4-state 邮政码保留条高变化，2D 码按整数模块左上对齐，放不下一个点时直接报错而不是裁剪失真。
- **新增对象与属性面板**：调色板新增对应条目与条码图标；属性面板提供内容编辑器、宽/高点阵（最小 8）、码制说明与字符集/长度约束；内容支持模板与变量解析。
- **打印预检接入**：`barcodeEncodeIssueWith` 对长尾码制调用真实编码器，非法内容（如 IMb 非 20/25/29/31 位、Pharmacode 越界）在预检中给出编码器原因；空白字段沿用既有“空字段”提示。
- **画布状态反馈**：空白字段按样本码预览并叠加橙色状态框，不可编码内容显示红色状态框与码制占位，拖拽、选中、缩放（`commitTransform` 点阵吸附）、复制粘贴、撤销重做、`.lw` 保存与 ZPL 导出全链路可用。
- **打印安全**：空白或不可编码的长尾字段只输出空的 `^FO…^FS`，不会在标签上烧出占位方框；合法内容输出带 `^FO` 锚点的 `^GFA`。

## 明确未纳入（不硬凑）

- Grid Matrix、CIP、独立 UK Plessey 编码：当前内嵌编码器 bwip-js 不提供可靠编码，未伪造实现；需要时由后续引入专用编码器再接入。
- PDF417 截断/宏/固定行数参数、QR 结构化追加、文本转曲：本轮未改既有 PDF417/QR 行为与文本管道，保留为后续增强项。

## 验证

- 新增 `packages/core/src/lib/longTailBarcodes.test.ts`（11 个测试）：14 种码制默认样本尺寸/有墨/确定性 + FNV-1a 黄金哈希、`^GFA` 头字段与缓存一致、编码错误与空内容、Micro QR 模块整数对齐、Telepen 满高、ZPL 锚点与空内容回落、`contentSpec`/`anchorBox`、预检结果。
- `src/registry/registry-isolation.test.ts` 对象总数更新为 53；`src/lib/zplParser.test.ts` 的 `^BY` 漂移守卫豁免光栅长尾码制（它们输出 `^GFA`，不消费 `^BY`）。
- 全量 `pnpm test`：599 个测试文件、8528 passed / 1 skipped；`tsc -b`、`typecheck:test`、`lint`、`build`、`licenses:check`、`attribution:check` 全部通过。
