# LWLabel 0.0.92

## 依赖安全修复（修复 0.0.91 发布门禁）

- 升级 `zbus` 5.17.0 → **5.18.0**（及 `zbus_macros`、`zbus_names`、`zvariant`、`zvariant_derive`、`zvariant_utils`、新增 `zcheapstr`），修复 `RUSTSEC-2026-0724`（D-Bus 未知头部字段可导致连接中断）。受影响来源为 `tauri-plugin-opener` 与 `tauri-plugin-single-instance`。
- 同步更新 `src-tauri/THIRD-PARTY-LICENSES-RUST.md` 的 MIT 组件版本列表。
- 0.0.91 因安全门禁未生成 Release；本版本包含 0.0.91 的 P3-4 外部模板迁移增强并重新走完整发布链路。

## P3-5 性能、预览与金样回归

- **大文档视口裁剪**：新增 `src/lib/canvasViewport.ts`，把舞台可见区域（含旋转、缩放、打印机 dpmm、96 px 保护带）反向投影为模型 dots 范围，只挂载可见对象；200 个对象以下、跨排副本、冻结编辑器、预览位图时自动关闭；选中对象、内联编辑对象、缺 bounds 对象强制保留，选框/变换器不受影响。
- **大图预览缓存**：`ImageObject` 的单色/二值化预览画布改用 `useMemo` 缓存，拖动、悬停、改选中态时不重复整图栅格化；图片或参数变化才重算。
- **金样测试套件**：20 个固定标签 × 4 种密度（8/12/16/24 dpmm = 203/300/406/600 dpi）× 5 条通道（PNG 基线、ZPL、TSPL 二进制 BITMAP、GDI DIB、PDF 内嵌图）：
  - PNG 与冻结基线 `pixelmatch` 对比，像素差 ≤ 1%（当前 80 组全部 0）；
  - TSPL/GDI/PDF 位流与参考点阵逐字节一致；
  - ZPL 字段数、对象数量与锚点回读定位误差 ≤ 0.3 mm（当前最大 0.058 mm）；
  - 每个条码用 ZXing 软件解码并写入 `tests/golden/scan-records.json`（当前 80 组、88 次扫描全部通过）；
  - 20 个样本覆盖 50×40、100×70、A4 拼版、GS1-128、UDI、长名称文本块、反白面板、序列号、图片占位、重印审计、EAN-13、Code 39、DataMatrix、旋转说明、图形库、BOM 表格、中文产品、密集小字、双列货位、FNSKU。
- **三端打包前回归**：Linux 由 `gates.yml` 的 `pnpm test` 覆盖；Windows `release.yml` 在 NSIS 打包前执行 `pnpm golden`；macOS `macos.yml` 在 DMG 构建前执行 `pnpm golden`。
- 新增 `pnpm golden` 脚本与 `docs/golden-samples.md`（样本清单、判定标准、基线更新流程、性能说明）。

## 验证

- `canvasViewport`：视口换算、保护带、90°/180°/45° 旋转、6,000 对象大版常驻 < 20 节点、选中对象保留、显式关闭。
- `goldenSamples`：22 条测试通过（20 样本 + 语料覆盖 + 扫描记录完整性），80 张基线、80 条记录、88 次扫码全绿。
- 全量 `tsc`、类型测试、ESLint、Vitest、构建、许可证与归属检查通过。
- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。