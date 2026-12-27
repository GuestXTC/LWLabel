# 金样回归套件（P3-5）

`pnpm golden` 会在 20 个固定标签上跑 4 种打印密度 × 5 条输出通道的确定性回归，用来在发版前锁住版式、定位、点阵和条码可扫性。套件不依赖真实打印机，也不需要网络。

## 覆盖范围

| 项目 | 取值 |
|---|---|
| 金样标签 | 20 个（定义在 `src/test/golden/goldenSamples.ts`） |
| 打印密度 | 8 / 12 / 16 / 24 dots·mm⁻¹（203 / 300 / 406 / 600 dpi） |
| 通道 | PNG 基线、ZPL、TSPL（二进制 `BITMAP`）、GDI（4 字节对齐 DIB）、PDF（内嵌 1-bit 图像） |
| 渲染后端 | `@napi-rs/canvas`，统一注册 `PrintLabZPL-Bold.ttf`；非 ASCII 使用固定 5×5 方块字形，避免字体宿主差异 |
| 基线与记录 | `tests/golden/baselines/<样本>-<dpmm>.png`、`tests/golden/scan-records.json` |
| 失败截图 | `tests/golden/__diffs__/`（已加入 `.gitignore`） |

20 个样本覆盖印刷标签、仓库标签、A4 拼版、GS1、UDI、长产品名、反白面板、序列号、图片占位、重印审计、EAN-13 零售码、Code 39 资产码、DataMatrix 零件码、旋转说明、图形库、表格 BOM、中文产品、密集小字、双列货位、FNSKU 合规码。

## 每个样本 × 密度检查什么

1. **尺寸**：渲染点阵必须等于 `round(宽 mm × dpmm) × round(高 mm × dpmm)`。
2. **PNG 像素差**：阈值化后的 1-bit 点阵与冻结基线比较，`pixelmatch` 差异占比必须 ≤ 1%（当前全部为 0）。所有偏差都会按像素计分，不是目测。
3. **ZPL**：必须含 `^XA` / `^XZ` / `^PW` / `^LL`；字段数 ≥ 非图片对象数；`importZplText` 回读对象数不少于设计对象数；按类型匹配每个对象的 `^FO`/`^FT` 锚点，最大定位误差 ≤ 0.3 mm（当前最大 0.058 mm）。
4. **TSPL**：解析 `tsplFromMono` 生成的二进制 `BITMAP` 指令头与位流，按行反转位序后与参考点阵逐字节一致。
5. **GDI**：用 `packDibRows` 打包再解包，校验 4 字节行对齐与逐字节一致。
6. **PDF**：解析 `writePdf` 生成的 Flate 压缩 `/Subtype /Image` 流，反相后与参考点阵逐字节一致。
7. **条码可扫记录**：对每个渲染出的条码区域，用 ZXing `MultiFormatReader`（按 `code128` / `code39` / `ean13` / `qrcode` / `datamatrix` 限定格式）扫描，解码文本必须与设计内容一致。扫描会从 0.5 mm、1 mm、2 mm 三档白色边距依次重试，模拟扫码枪先紧后松的取样策略；`scan-records.json` 记录每次成功窗口与格式。

全部当前的汇总：80 组（20 × 4）、88 次条码扫描全部 `ok=true`、最大像素差 0、ZPL 最大定位误差 0.058 mm、三个二进制通道全部 exact。

## 命令

```powershell
# 只跑金样回归（约 15 秒）
pnpm golden

# 重新生成基线与扫描记录（仅在有意识更新版式/渲染逻辑时使用）
$env:GOLDEN_UPDATE='1'; pnpm golden; $env:GOLDEN_UPDATE=''
```

更新基线必须和版式改动一起提交，并在提交说明里写清原因；不要为了绕过失败而重写基线。

`pnpm test` 会包含这套金样测试，无需单独再加。

## 三端打包前回归

- **Linux**：`gates.yml` 的 `pnpm test` 在 Ubuntu 上执行金样套件，PR、`deploy.yml`、`release.yml` 共用。
- **Windows**：`release.yml` 在 `pnpm install` 后、NSIS 打包前执行 `pnpm golden`；失败则不产出安装包。
- **macOS**：`macos.yml` 在构建 arm64/x64 DMG 前执行 `pnpm golden`；字体或画布差异会直接阻断 DMG 构建。

> 说明：金样里的条码扫描是确定性软件解码（灰度 → 二值化 → ZXing 解码），证明「点阵可被解码器识别」。它不等于真机扫码枪实测；真机兼容性记录见 P4-4 设备实验室（未实测的机型不会标为兼容）。

## 大文档与大图性能

- 画布对象层按视口裁剪：`src/lib/canvasViewport.ts` 的 `cullLeavesToViewport` 把可见舞台矩形反向旋转成模型 dots 范围，只挂载可见对象（默认阈值 200 个对象、96 px 保护带）；选中对象、内联编辑对象、跨排副本和预览位图渲染会禁用或保留，不会出现选框丢失。单测覆盖 90°/180°/45° 旋转、6,000 对象大版（视口内常驻 < 20 个节点）、选中保留等场景。
- 图片对象：`src/components/Canvas/ImageObject.tsx` 用 `useMemo` 缓存单色/二值化预览画布，拖动、悬停、改选中态时不再重复做整张图的阈值/抖动栅格化，只有图片或渲染参数变化才重算。
- 大图、600 dpi 图片按物理/像素两套模式处理；数据库动态图片沿用 P3-2 的逐行切换。

## 维护约定

- 新增样本时同时更新 `goldenSamples.ts` 的 `GOLDEN_REQUIRED_TAGS` / 样本定义，跑 `GOLDEN_UPDATE=1 pnpm golden`，并把新 PNG 基线与 `scan-records.json` 一起提交。
- 基线 PNG 是 1-bit 阈值化点阵，不是屏幕截图；不要在图像编辑器中重新保存（会改变像素值）。
- 不要在测试里写入时间、随机数或宿主字体回退结果，否则三端基线会漂移。