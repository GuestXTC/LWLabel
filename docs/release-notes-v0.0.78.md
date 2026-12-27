# v0.0.78 — P2-3 GS1 与行业编码包

## 新增

- **行业编码包窗口**：主菜单新增「行业编码包」入口，提供 7 类行业码模板的实时预览、字段校验、CSV/JSON 载荷展示与一键套用：
  - **GS1 Composite**：GS1-128 / EAN-13 / DataBar 线性部分 + 2D 组合部分，bwip-js 实时预览并支持导出 SVG/PNG。
  - **HIBC LIC / HIBC PAS**：按 ANSI/HIBC 2.6 / 5.0 生成主数据、批号/有效期次数据（`$$7`、`$$2`、`$$3`、`$$5`、`$$`）与 mod-43 校验符；PAS 支持增删 Where/What 字段。
  - **EU FMD**：生成 (01) GTIN + (21) 序列号 + (10) 批号 + (17) 有效期 的 GS1 DataMatrix 载荷。
  - **中国药品追溯码**：校验 20 位数字并生成 Code 128 标签内容。
  - **PTI 农产品追溯**：(01)/(10)/(37) 与可选 (21) 的 GS1 载荷。
  - **DPM 小尺寸预设**：0.20 / 0.254 / 0.33 / 0.38 mm DataMatrix 与 0.33 mm QR 预设，按当前标签密度换算模块点数，支持 GS1 元素串开关。
- **一键套用**：可写入当前选中的兼容条码（自动设置 GS1 模式或 DPM 模块尺寸/质量），或直接在画布插入对应条码对象；不兼容的选中对象会禁用套用并给出提示。
- **行业 Starter 模板**：模板库新增 6 个模板：欧盟 FMD 药品标签、中国药品追溯码、PTI 农产品周转箱、DPM 小尺寸 DataMatrix、HIBC LIC、HIBC PAS，中/英/繁三语名称与说明。
- **GS1 2 位年份窗口**：按 GS1 通用规范默认采用 49 年回溯 / 50 年展望滑动窗口解析两位数年份，并可在 `gs1Compliance` 中通过 `twoDigitYearWindow` 自定义；支持 YYMMDD 与 YYYYMMDD 校验。
- **GS1 AI 字典热更新**：新增「AI 字典更新」页，可导入 `lwlabel-gs1-ai-update` 格式 JSON 字典快照；原子校验（AI 语法、类型、长度、分组、标题、linters/req/ex/dlKey 等），校验失败不改动任何数据；应用后写入本地存储并立即重建 GS1 构建器调色板，重启自动恢复，可一键恢复内置字典；可下载更新模板。
- **AI 字典运行时覆盖层**：核心 GS1 解析器支持在运行时注册/重置覆盖条目，内置字典保持不变。

## 服务端

- **父子包装聚合与数据库回写**：数据库迁移至 schema v7，新增 `packaging_links` 表与索引；新增聚合 API：
  - `POST /api/v1/aggregation/link`（批量挂接子码、支持改挂父级，防自链/防环/防重复）
  - `POST /api/v1/aggregation/unlink`、`POST /api/v1/aggregation/clear`
  - `GET /api/v1/aggregation/tree`、`/summary`、`/roots`、`/links`
  - `GET /api/v1/aggregation/export`（CSV，带 BOM 与行数响应头）
  - `POST /api/v1/aggregation/import`（JSON 行或 CSV 批量回写，逐行返回错误）
- 聚合写操作写入防篡改审计链（`aggregation.link/unlink/clear/import`），读取需要 `print:read`，写入需要 `print:run`。

## 验证

- 全量 `pnpm test`：597 个测试文件、8486 passed / 1 skipped。
- 新增测试：`gs1Industry.test.ts`（13 项）、`packaging.test.ts`（7 项）、`gs1CatalogOverlay.test.ts`（4 项）、`IndustryCodesModal.test.tsx`（5 项）；`starterTemplates` / `starterStrings` 测试覆盖新增模板。
- 通过 `tsc -b`、`typecheck:test`、`lint`、`build`、`licenses:check`、`attribution:check`。