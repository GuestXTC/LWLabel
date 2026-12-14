# 上游 ZPLab v0.10.0 合并评估

生成时间：2026-12-06　方法：本仓库工作树 vs 上游 `v0.10.0` 逐文件 SHA-256（文本统一行尾后比较，二进制按原字节）。

## 一个必须先纠正的前提

上一版评估按「本仓库 = 上游 0.9.1」算，结论不成立。实测数据：

| 项 | 文件数 |
| --- | --- |
| 上游 v0.10.0 文件总数 | 1927 |
| 本仓库文件总数（去掉 node_modules / target / dist） | 2011 |
| **与 0.10.0 逐字节一致** | **1497** |
| 与 0.10.0 有差异 | 371 |
| 上游有、本仓库没有 | 59 |
| 本仓库独有 | 143 |

也就是说，本仓库虽然根提交写的是「0.9.1」，内容其实已经包含了 0.10.0 的绝大部分（`packages/server`、`packages/headless`、MCP 重构后的结构都在；上游 0.10 删掉的 19 个文件在我们这边 19 个全部不存在）。所以这不是「从 0.9.1 升到 0.10」的问题，而是「补 0.10.0 剩余 59 个文件 + 处理 371 个分叉文件」。

## 一、真正的缺口：59 个文件，按功能分组

### 逐标签重复 / 每标签独立取值

- `packages/core/src/lib/repeatCopies.ts`、`repeatCopyId.ts`（+ 两个同名 `.test.ts`）
- `packages/core/src/lib/zplGenerator.separateRow.test.ts`、`zplImportService.rowSlots.test.ts`、`zplImportService.join.test.ts`
- `src/components/Canvas/RepeatCopy.tsx`

进度（0.9.121）：这一组已补齐。`rowSlots` 30 例、`join` 8 例、`separateRow` 33 例全通过；生成器换成 0.10 版（按排切行、短排整排成自己的格式、`^FN"prompt"` 随声明发出、计数器按到达的标签步进），`e2e/labelsAcross.spec.ts` 6 例在 Chromium 里全绿。为让副本拖动时跟手，`LabelCanvas` 接回了 0.10 的 `movingCopiesRef`：拖动源对象时副本随同一偏移走，不必等提交。

进度（0.9.122）：解析与锚定这组也补齐。

- 字段里写 `^RF`/`^WT` 时，那块 `^FD` 是标签内容、不画图：解析器记 `field.encodesTag`，收尾时清掉字段类型并把命令连同注释留在原件里，编辑旁边的对象时标签字节照原样输出。整页重生成会给出「画了图的字段里有 ^RF 或 ^WT」这条损失原因，不再静默丢字节。补 `discardOpenField` 里清 `encodesTag` 的一行，是「^RF 之后又来一个 ^FO」那两条用例挂掉的原因。
- 没有 `^FO`/`^FT` 的字段（含只有一个 `^GB`/`^GFA` 的段）现在也带对象跨度，原样重放；编辑它时整页重生成并提示「没有 ^FO 或 ^FT 的字段」。
- 锚点改成「先算未取整原点、再取整点」（`wholeDot`），图形的 footprint 由 registry 的 `anchorBox` 钩子给出：box/ellipse 是 props 宽高，image 是字节补齐后的 ^GF 宽与纵横高，line 是 `^GB`/`^GD` 实际画的那个框。`emittedAnchor` 用同一套算，生成器的 home 位移与离版预检因此和打印完全一致——上一轮为此保留的旧 `shiftObjectsByHome` 补丁随之退场。
- `walkHostCommands` 加 `REPLAY_BUDGET`（50 万次重放上限）与 `RECALL_DEPTH`（64 层递归），一个自乘的存储格式不再把走查拖死。
- 测试：`hostCommands` 9 例、`zplGenerator.hostCommands` 32 例、`zplImportService`（core 21 / app 215）、`zplImportService.storedGraphics` 108 例、`emittedAnchor` 全部转绿；另补 `src/lib/preflight.anchorRounding.test.ts` 3 例锁住取整落点。全量 7375 通过 / 1 skip，e2e 64 通过。

### 打印时提示取值（Prompt at print）

- `src/components/Output/PrintForm.tsx`、`printFormSubmit.ts`
- `src/lib/printFields.ts`、`printEncode.ts`、`printEnter.ts`（+ 测试）
- `src/hooks/usePrintFields.ts`
- `packages/core/src/lib/printValues.ts`、`valueFindings.ts`（+ 测试）
- `src/components/Variables/VariablesPanel.prompt.test.tsx`、`VariablesPanel.steppers.test.tsx`

### 多页 PDF / 输出分页

- `src/lib/outputPages.ts`、`zplCmPages.ts`（+ 测试）
- `src/components/Output/ZPLOutput.cursorPage.test.tsx`、`OutputDialog.form.test.tsx`、`OutputDialog.fieldCheck.test.tsx`

### 标签跨排（Labels across）

- `packages/core/src/types/LabelMark.ts`
- `e2e/labelsAcross.spec.ts`

### 校验告警

- `packages/core/src/lib/quietZone.ts`（静区过窄）
- `src/lib/barcodeEncodePreflight.test.ts`（校验位告警的测试）

进度（0.10.2）：这一组已补齐。`quietZone.ts` 本来就与上游一致，缺的是接线：`barcode1d` 统一挂 `quietZoneModules`（Code 128 按 ISO/IEC 15417 取 10 个模块），`preflight` 在离版检查之后按实测条宽再判静区，量不出来（`boundsAreApprox`）就不猜。为此补了「测量来自样例条」的标记 `MeasuredFootprint.sample`：`barcodeDims` 在退回样例内容量尺寸时打上它，`BarcodeObject` 也把展示样例的那次测量标出来，静区检查据此跳过样条。

`serialSeedOf` 也一并收到各类型自己的入口上：text 与 1D 各自给起始值，`asEmitted`/`propsOnRow` 从 `entry.serialSeedOf` 读，不再在 registry 里按类型分叉，空 `^FD` 的判定改成 `isBlankBarcodeContent`（只认真正空串）。`markerValueFindings` 的缓存键改成「这个字段读到的变量 + 一次打印读几条记录」，改别的变量不再让它的告警失效。

测试：`src/lib/preflight.test.ts` 106 例（含 7 例静区、2 例种子）、`src/lib/barcodeEncodePreflight.test.ts` 17 例、`src/registry/serialField.test.ts` 40 例全绿；全量 7413 通过 / 1 skip（449 文件），e2e 64 通过。

### 画布交互

- `src/components/Canvas/ZoomEntry.tsx`（缩放输入百分比 / 适应视图，+ 测试）
- `src/components/Canvas/hooks/useTypedField.ts`（放下即可打字）
- `src/components/Canvas/hooks/useCanvasPanZoom.test.tsx`、`sceneCapture.test.tsx`、`LabelCanvas.typedValue.test.tsx`、`LabelCanvas.gridSize.test.tsx`、`KonvaObject.serialSeed.test.tsx`

### 状态与安全

- `src/store/sessionCopy.ts`、`sessionCopy.test.ts`、`typedValues.test.ts`、`usePreviewBinding.test.tsx`、`printerPreviewFresh.test.ts`、`labelStore.pageIndex.test.tsx`
- `src/hooks/useSessionCopyStale.ts`
- `SECURITY.md`、`docker/security-headers.conf`
- 另有 6 张 `docs/screenshot-*.png`（文档截图，无功能影响）

合计约 20 个是纯测试文件，真正要接的源码大约 25 个，集中在 `packages/core` 与 `src/components/Output`。

## 二、371 个分叉文件：这是你改的，不要用上游覆盖

按目录分布（差异文件数）：

| 目录 | 数量 | 说明 |
| --- | --- | --- |
| src/locales | 69 | 37 种语言 + catalog，全是我们自己的译文 |
| packages/core | 66 | 打印/生成/导入链路的重写 |
| src/components | 58 | 自绘标题栏、菜单、功能条、面板 |
| src/lib | 49 | 打印链路周边 |
| store/microsoft | 31 | 微软商店素材 |
| src/store | 18 | 状态拆分与更新检查 |
| src-tauri/icons | 17 | 图标 |
| src/hooks | 15 | |
| src/registry | 5 | 属性面板注册表 |

改动量前 12（我方相对 0.10.0 的增删行）：

| 文件 | + | − |
| --- | --- | --- |
| src-tauri/Cargo.lock | 479 | 287 |
| README.md | 117 | 233 |
| packages/core/src/lib/zplGenerator.ts | 110 | 220 |
| THIRD-PARTY-LICENSES.md | 310 | 4 |
| src/components/Canvas/LabelCanvas.tsx | 150 | 155 |
| src/components/Output/ZplCodeMirror.test.tsx | 0 | 292 |
| packages/core/src/lib/zplImportService.ts | 40 | 213 |
| src/components/Properties/PropertiesPanel.tsx | 143 | 96 |
| src/store/labelStore.test.ts | 11 | 224 |
| src-tauri/src/print.rs | 167 | 15 |
| src/lib/sourceOffsets.ts | 18 | 182 |
| src/index.css | 132 | 31 |

这些差异是既有工作的证据（打印链路、菜单结构、37 语言、更新检查），**处理原则是守住本仓库版本，只在具体 hunk 上吸收上游的修复**，不做整文件替换。

## 三、落地顺序

1. `packages/core` 的 4 个新文件起步：`repeatCopies.ts`、`repeatCopyId.ts`、`printValues.ts`、`quietZone.ts`，加 `LabelMark.ts`。这一层不依赖界面，先跑 `packages/core` 单测。
2. `src/lib` 的 `printFields.ts` / `printEncode.ts` / `printEnter.ts` / `outputPages.ts` / `zplCmPages.ts`，逐个接进现有打印与输出链路。
3. `src/components/Output` 的 `PrintForm.tsx` + `printFormSubmit.ts`：输出对话框要按我们的对话框结构接，不能直接拷。
4. `src/components/Canvas` 的 `RepeatCopy.tsx`、`ZoomEntry.tsx`、`useTypedField.ts`：画布是我们改动最重的地方（LabelCanvas 已分叉 300+ 行），要按现有 Konva 结构改。
5. `src/store` 的 `sessionCopy.ts` + `typedValues`：注意与本仓库的 `appUpdateSlice`、会话存储键名共存。
6. 语言文案最后统一补：新功能引入的 key 要一次性铺到 37 种语言，避免中途返工。

## 四、两个坑

- 上游 0.10 的 `zpl.label_length_always` 行为变更（不再随预览自动打开）在新代码里，如果只摘部分文件，可能出现「预览还按老逻辑改打印机参数」的半吊子状态，摘 `print` 相关文件时一起核对。
- `packages/server` 两边同名同结构，`src` 下 14 个文件我们全都有（含 `shutdown.ts`），所以这层没有缺口；它同时挂着 SEA 打包与 MCP sidecar，合并时一律以本仓库为准。

> 数据明细：`_upstream/diff-vs-010.txt`（371 个差异文件）、`_upstream/missing-vs-010.txt`（59 个缺口）、`_upstream/churn-vs-010.csv`（逐文件增删行）。
