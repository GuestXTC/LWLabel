# GHS 化学品标签模板、象形图包与字段校验

本模板用于在 LWLabel 中建立符合 GHS（全球化学品统一分类和标签制度）基本要素的化学品标签。具体尺寸、象形图、H 代码与警示词由客户按适用法规（如中国 GB 30000 系列、欧盟 CLP、美国 OSHA HazCom）确认。LWLabel 提供模板、图形素材与字段检查工具，不替代企业 EHS/质量部门对分类结果的审核。

## 1. 推荐标签尺寸与版式

| 区域 | 建议尺寸（mm） | 内容 |
|---|---|---|
| 顶部 | 全宽 × 12 | 产品标识（名称/型号）与供应商信息 |
| 左中 | 28 × 28 | GHS 象形图（红边白底菱形，按危险类别放置 1–9 个） |
| 右中 | 剩余宽度 | 信号词（危险 / 警告）+ 危险性说明（H 代码） |
| 下部 | 全宽 × 24 | 防范说明（P 代码）、应急电话、批次与净含量 |
| 底部 | 全宽 × 18 | 条码（Code 128 / GS1-128）与二维码（SDS/法规链接） |

LWLabel 内置起步模板已包含三种化学品版式：`ghs-chemical`（100×120 mm）、`ghs-small`（50×60 mm）、`ghs-secondary`（80×100 mm），另有 `hazardous-waste`（危险废物）模板。

## 2. 字段与数据绑定

| 字段 | 示例 | 类型 | 说明 |
|---|---|---|---|
| `productName` / `product_name` | 无水乙醇（分析纯） | 文本 | 必填 |
| `productCode` / `product_code` | ET-001-500 | 文本 | 料号/货号 |
| `signalWord` / `signal_word` | 危险 | 枚举 | `危险`/`Danger`、`警告`/`Warning`、`无`/`none` |
| `hCodes` / `h_codes` | H225, H319, H336 | 文本 | 危险性说明；支持逗号/分号/空格分隔或数组 |
| `pCodes` / `p_codes` | P210, P233, P280, P305+P351+P338 | 文本 | 防范说明；组合代码用 `+` 连接 |
| `pictograms` | GHS02, GHS07 | 文本 | 对应内置象形图 SVG 包（`public/ghs/`） |
| `supplier` | 供应商名称、地址 | 文本 | 必填 |
| `emergencyPhone` / `emergency_phone` | +86-xxx | 文本 | 应急咨询电话 |
| `netContent` / `net_content` | 500 mL | 文本 | 净含量；≤125 mL 会提示小包装简化评估 |
| `lotNo` / `lot_no` | 批次号 | 变量/序列 | 可绑定数据库或序列号 |
| `expiryDate` / `expiry_date` | 2027-12-31 | 日期 | 可选，格式 `YYYY-MM-DD` |
| `barcode` | 6901234567892 | 条码 | 建议 GS1-128 / Code 128 |

可直接导入的批量样例数据见 [`ghs-sample.csv`](./ghs-sample.csv)（UTF-8，含两条记录，可直接作为数据源导入）。

## 3. GHS 象形图 SVG 包

9 个象形图位于 `public/ghs/GHS01.svg`–`GHS09.svg`（也可经服务静态路径 `/ghs/GHS01.svg` 访问）。文件只使用 `polygon`、`circle`、`line`、`rect` 图元，28×28 mm 画布，红边 `#d0021b` 白底黑图，可被 LWLabel 原生 SVG 导入器直接导入为图像对象。重新生成命令：`node scripts/gen-ghs-pictograms.mjs`。

| 代码 | 中文名称 | 英文名称 | 危险类别 | 文件 |
|---|---|---|---|---|
| GHS01 | 爆炸的炸弹 | Exploding bomb | 爆炸物 | `ghs/GHS01.svg` |
| GHS02 | 火焰 | Flame | 易燃物 | `ghs/GHS02.svg` |
| GHS03 | 圆圈上的火焰 | Flame over circle | 氧化性物质 | `ghs/GHS03.svg` |
| GHS04 | 高压气瓶 | Gas cylinder | 加压气体 | `ghs/GHS04.svg` |
| GHS05 | 腐蚀 | Corrosion | 腐蚀性物质 | `ghs/GHS05.svg` |
| GHS06 | 骷髅与交叉骨 | Skull and crossbones | 急性毒性 | `ghs/GHS06.svg` |
| GHS07 | 感叹号 | Exclamation mark | 刺激/有害/麻醉 | `ghs/GHS07.svg` |
| GHS08 | 健康危害 | Health hazard | 严重健康危害 | `ghs/GHS08.svg` |
| GHS09 | 环境 | Environment | 危害水生环境 | `ghs/GHS09.svg` |

> 象形图为按 UN GHS 通用图形绘制的简化矢量素材，供企业内部标签排版使用；法规送审或客户指定字体/图形样式时，请以客户受控素材为准。

## 4. 字段检查接口（服务端）

服务端暴露校验接口（需要 `audit:read` 权限），可在 ERP/MES 打印前调用，或在批量数据导入流程中做门禁：

```bash
# 查看象形图清单
curl -H "Authorization: Bearer $LWLABEL_TOKEN" \
  https://lwlabel.cn/api/v1/compliance/ghs/pictograms

# 校验一条 GHS 标签数据
curl -X POST -H "Authorization: Bearer $LWLABEL_TOKEN" -H "Content-Type: application/json" \
  -d '{"productName":"无水乙醇","signalWord":"危险","hCodes":"H225,H319","pCodes":"P210,P305+P351+P338","pictograms":"GHS02,GHS07","supplier":"示例化工","emergencyPhone":"+86-512-0000-0000","netContent":"500 mL"}' \
  https://lwlabel.cn/api/v1/compliance/ghs/validate
```

返回结构：`{ valid, issues: [{ code, severity: error|warning|info, field, message }], normalized: { signalWord, hCodes, pCodes, pictograms, smallPackage }, summary }`。

校验规则：

- 必填：`productName`、`supplier`；信号词只能是危险/警告/无（含英文别名）。
- 危险/警告标签：至少一条合法 H 代码与 P 代码（缺失为 error）；无象形图为 warning（部分分类确实无需象形图）；缺应急电话为 warning。
- 代码格式：H 代码 `H###` 或 `H###+H###`；P 代码 `P###` 或 `P###+P###+...`；未知象形图（非 GHS01–GHS09）为 error。
- 日期格式必须为合法 `YYYY-MM-DD`；净含量可解析出 ≤125 mL 时给出 info 级小包装简化提示。
- 同字段代码大小写、空格与 `+` 两侧空格会自动归一化；重复代码给出 warning。

## 5. 制作步骤

1. 新建标签：宽度 `100 mm`、高度 `80 mm`（或直接使用内置 `ghs-chemical`/`ghs-secondary` 模板），分辨率按打印机（203/300 dpi）。
2. 用「图像」对象插入 `public/ghs/` 中的象形图 SVG（LWLabel 0.0.81 起支持原生 SVG 矩形/圆/线/多边形导入）。
3. 用「表格」或「文本」对象排布第 2 节字段；将 `lotNo`、`expiryDate`、`barcode` 设为变量并绑定数据源（可导入 `ghs-sample.csv`）。
4. 在「条形码」对象选择 GS1-128（或 Code 128）并绑定条码字段；启用 HRI。
5. 先调用 `/api/v1/compliance/ghs/validate`（或按第 7 节人工核对），再运行打印预检：检查最小字高（建议 ≥1.8 mm 或按法规）、条码 X 维与静区、超边界对象。
6. 打印首件，用扫码枪验证条码可扫、文字与 SDS 一致，留存首件照片。

## 6. 小包装与多语言提示

- 净含量 ≤125 mL 时可在系统中记录「小包装简化评估」结论；是否允许简化标签、哪些要素可省略必须由企业按适用法规确认，校验接口只给出 info 提示，不自动删减要素。
- 出口欧盟/美国时，信号词与 H/P 语句应使用目的国官方语言；建议为每个语言建立独立模板版本并在版本说明中记录对应 SDS 修订号。

## 7. 法规要素核对清单

- [ ] 产品标识与供应商信息完整
- [ ] 信号词与危险性说明匹配分类（H 代码无错配/漏项）
- [ ] 象形图红框清晰、白底黑图、尺寸合规（≥ 规定最小边长）
- [ ] 防范说明齐全（P 代码与危险类别对应）
- [ ] 应急电话可读
- [ ] 净含量与批次可追溯
- [ ] 条码/二维码可被扫码设备识别
- [ ] 小包装（≤125 mL）是否适用简化要求的客户确认记录已归档
- [ ] `/api/v1/compliance/ghs/validate` 返回 `valid: true`（或已人工豁免每条 warning 并记录原因）