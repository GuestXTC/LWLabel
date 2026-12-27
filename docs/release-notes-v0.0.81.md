# v0.0.81 — P3-2 图形与图像增强

## 新增

- **图像色调**：亮度（±100）、对比度（±100）、Gamma（0.1–5）三条滑杆，作用于阈值/抖动前的亮度，实时重编码，预览与 `^GFA` 共用同一条管线；缺省为中性，不改变既有文件输出。
- **抖动算法**：在无/Floyd–Steinberg/有序抖动之外新增 Atkinson 与 Jarvis–Judice–Ninke 误差扩散，属性面板可选。
- **透明背景策略**：新增“透明像素按白/按黑”选项，导入含 Alpha 的 PNG/SVG 时不再只能固定填白；透明区域不会盖住底层图形。
- **数据库 BLOB 动态图片**：字段值为合法内联图片 `data:image/(png|jpeg|webp|gif|bmp|svg+xml);base64,...`（≤2,000,000 字符）时，逐行直接解码为标签图片，不写入本地图片库、不污染模板；非图片或超长值仍回退到既有图片键映射/图片名解析。静态解码结果进独立 16 项 LRU 缓存。
- **连线线型**：直线新增实线/虚线/点线，虚线长度与间隔可单独设置（点阵，默认随线宽推导）；ZPL 以原生 `^GB`/`^GD` 分段输出，不依赖位图，反白逐段包裹 `^LRY/^LRN`；异常密集图案（>4000 段）自动回退实线保护打印机缓冲。画布轴对齐与斜线均按相同 dash/gap 预览。
- **矩形四边独立线宽**：矩形属性面板可勾选“四边独立线宽”，分别设置上/右/下/左点阵宽度（0 = 隐藏该边），输出为四条实心原生 `^GB` 条；未勾选时仍输出单条 `^GB`，旧文件字节级不变；实心矩形忽略该模式并保持统一填充。
- **SVG 矢量转原生子集**：调色板导入 SVG 时先尝试转为原生图元——`<rect>` → box（含圆角索引）、`<circle>/<ellipse>` → ellipse、`<line>/<polyline>/<polygon>` 与仅含 `M/L/H/V/Z` 的直线 `<path>` → 多条 line；支持根/组级 `fill`、`stroke`、`stroke-width` 继承、viewBox 等比缩放居中、填充 + 描边同时存在时分别输出。含曲线/圆弧/变换/内联 style/文本/图片/非矩形填充多边形时整体回退既有光栅矢量对象，不丢内容。

## 明确未纳入（不硬凑）

- TIFF 依赖运行平台浏览器的 Canvas 解码能力，未内置 TIFF 解码器；遇到不支持的环境请先转 PNG/WebP。
- SVG 渐变、滤镜、裁剪路径、嵌套 `<use>` 与任意变换矩阵不做原生转换，统一走光栅矢量兜底。
- 四边独立线宽仅支持直角轮廓；同时设置圆角时按直角输出（面板提示已说明）。

## 验证

- 新增 `packages/core/src/registry/line.test.ts`（7 tests）：线型默认值/覆盖、水平分段坐标、末尾裁剪、反白逐段、斜线 `^GD` 分段、4000 段回退。
- 新增 `packages/core/src/registry/box.test.ts`（6 tests）：统一线宽不变、四边坐标与厚度、0 隐藏、实心忽略、反白包裹。
- 新增 `packages/core/src/lib/svgNative.test.ts`（9 tests）：rect/圆角、line/polyline/polygon、circle/ellipse、填充+描边、直线 path、曲线/变换/style/text/非矩形填充回退、viewBox 等比、空文档。
- `dither.test.ts` 扩展至 6 tests（Atkinson/Jarvis、亮度/对比度/Gamma）；`variableImage.test.ts` 扩展至 8 tests（内联 data URL、回退、SVG、非 base64 拒绝）。