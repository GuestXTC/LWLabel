# LWLabel 0.0.91

## P3-4 外部模板迁移增强

- **BarTender 外部 XML 常用子集**：新增零依赖 XML 解析器（元素、属性、文本、CDATA、注释、XML 声明、实体解码；拒绝标签不匹配、未加引号属性、重复属性、未闭合元素等畸形输入）。支持 `<BarTenderDocument><Format>` 的 mm/cm/inch 单位、Dpmm/Dpi 分辨率、宽高；转换 Text/Textbox 与 Code 128、Code 39、EAN-13、QR、DataMatrix 对象。
  - 坐标与条码/文字高度按 Format 计量单位换算为打印点，字体磅值按点→毫米→点阵换算；旋转 N/R/I/B 或 0/90/180/270 映射为 ZPL 方向；
  - `^FD` 字段数据复用核心 `fdField`：`^`、`~`、`_` 与控制字符通过 `^FH_` 十六进制转义，导入器可原样读回；
  - 变量 `NamedSubString`/`Variable`、不支持的旋转/对象类型、缺失分辨率/尺寸/字号均进入“需人工确认”报告，不静默猜测；
  - 转换后的 ZPL 走现有共享 ZPL 导入器与 `applyZplImport`，直接落到画布并保留 100×60 等原始物理尺寸。
- **NiceLabel 诊断**：
  - 识别 `<labels _FORMAT><label><variable ...>` 打印数据 XML，列出变量字段数量并给出指引（作为数据源使用，版式需来自 ZPL/BTXML/设计文件），不会生成空白画布；
  - 识别 NiceLabel 私有模板 XML（`NiceLabel`/`NiceLabelDocument`/`nlabel` 根），说明需导出 ZPL/BTXML 或提供样例后再做受控映射；
  - `.btw` / `.nlbl` 等私有二进制在打开、拖放、OS 双击和批量迁移中均给出导出转换指引，不解析、不猜测。
- **批量迁移工作台**（变量/模板属性区的“迁移外部模板”入口）：
  - 支持多选或拖放 `.lw/.prn/.zpl/.json/.ddl/.xtc/.epl/.btxml/.xml/.btw/.nlbl`，逐文件异步读取；
  - 左侧列表显示每个文件的状态徽标（可导入 / 含需人工确认项 / 不可直接导入）与对象数，右侧详情先预览后决定是否打开；
  - 复用 `MigrationComparePanel` 展示“保留 / 已转换 / 需人工确认”三栏报告；同时显示识别出的变量名、页面切换、对象清单与仅用于示意几何的转换结果 SVG 预览；
  - 支持移除、清空、打开单个可迁移文件、以及“打开全部可迁移文件”（自动跳过不可导入文件）；
  - 不可导入项显示本地化标题与指引（`.btw`、`.nlbl`、NiceLabel 数据/模板、无对象、不可识别 XML、读取失败）。
- **打开入口扩展**：原生打开对话框与拖放/双击文件过滤器加入 `.epl`、`.btxml`、`.xml`、`.btw`、`.nlbl`；BarTender BTXML 没有 LWLabel 负载时自动尝试外部子集转换；模板属性区的 BTXML 导入同样走该回退。
- **三语字符串**：迁移对话框、状态、报告说明与全部诊断指引新增 en / 简体中文 / 繁体中文。

## 验证

- `xmlLite`：XML 声明/属性/子节点/自闭合/注释/CDATA/实体、深度遍历、各类畸形输入返回 null。
- `externalTemplate`：BarTender 子集转 ZPL 并经共享导入器读回（文本、Code 128、EAN-13、QR、DataMatrix 字段转义往返）、inch/Dpmm 单位、旋转/字号回退报告、NiceLabel 数据变量抽取、私有模板/无法识别/无对象诊断、二进制识别。
- `previewMigration`：BarTender XML、ZPL、设计文件、`.btw`/`.nlbl`、NiceLabel 数据、坏 JSON/未知文本的状态、报告与示意图。
- `MigrationBatchDialog`：预览并打开、`.btw` 指引与禁用打开、批量打开跳过阻塞项、移除后恢复空态；`classifyLabelFile`/`openLabelFileText` 新增分类与导入/拒绝用例。
- 全量 `tsc`、类型测试、ESLint、Vitest、构建、许可证与归属检查通过。
- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。