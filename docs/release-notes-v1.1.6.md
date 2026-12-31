# LWLabel v1.1.6 发布说明

本次为 **逻辑错误与 Bug 修复版本**：针对 v1.1.0 引入的功能工作台核心模块（`packages/core/src/lib/audit155/`）做了一轮逐函数审查，修复了命名公式、Excel 引用解析、集成条件求值、队列状态机、打印中心、批量打印包、断点续传与 Base64 解码中的 10 处逻辑问题，并补齐回归测试。不修改界面布局、数据格式与打印协议。

## 修复内容

### 命名公式（`namedFormula.ts`）

- `if()` / `iif()` 改为惰性求值：只计算被选中的分支，`if(数量 == 0, 0, 总数 / 数量)` 不再因未选中的除零分支而整体失败。
- `coalesce()` / `nz()` 同样按需求值，第一个参数有值时不计算备用分支。
- `replace("abc", "", "-")` 返回原字符串，不再把替换词插到每个字符之间。
- 拒绝 `1.2.3` 这类非法数字字面量，公式返回明确错误而不是 `NaN`。

### Excel 命名区域（`dataSources.ts`）

- `parseA1Cell("b2")` 小写列字母按大写列码计算导致列号错误（`b2` 被解析成第 33 列）；改为先转大写，`sliceNamedRange("Sheet1!b1:b3")` 等小写区域引用随之正确。

### 集成条件与 XSLT 风格转换（`automationTriggers.ts`）

- 集成条件中的 `>` `>=` `<` `<=` 不再把缺失变量或空字符串当作数字 `0`：`value >= 0` 在 `value` 为空时返回条件错误，与已有的 `==` 空串规则保持一致。
- XSLT 风格模板映射用函数替换输出，映射值包含 `$&`、`$1` 等字符时原样保留，不再被 `String.replace` 当作替换模式。

### 批量打印与队列（`batchAndJobs.ts`）

- `BatchQueueController` 在暂停等待中调用 `markAborted()` / `markCompleted()` 会唤醒等待者，`beforeNextItem()` 不再永久挂起。
- 打印中心合并 ZPL 时整段移除已有的 `^PQ` 指令（含 `^PQ2,1,1` 这类带参数的写法），不会再留下 `,1,1` 参数残片。
- `incrementTrailingNumber` 对超过 15 位的流水号使用 BigInt 递增，避免精度丢失；小数步进按整数向下取整，不再生成小数序列号。
- `createBatchPackage` 对非有限份数回退为 1；`parseBatchPackage` 过滤 `records` 中的 `null`、字符串、数组等非对象条目。

### 断点续传与 Base64（`opsAndPreview.ts`）

- `recordConfirmedBatchItems` 保留乱序到达的确认索引（`sentUnconfirmedIds`，类型同步改为 `number[]`），连续前缀推进后已确认项不会被丢弃，避免断点续传重复补打。
- Base64 解码显式拒绝缺失的尾部字符：此前 `indexOf("")` 返回 0，缺填充输入会被静默解出多余字节。

## 回归测试

新增 `packages/core/src/lib/audit155/auditFollowupRegression.test.ts`（9 项用例），覆盖惰性分支求值、空搜索替换、非法数字、小写 A1 引用与区域切片、空值比较、`$` 字面量、暂停中止唤醒、`^PQ` 参数清理、超长流水号、批量包清洗及乱序确认保留。

## 验证结果

- `tsc -p tsconfig.test.json --noEmit`：通过。
- 改动文件 ESLint `--max-warnings 0`：通过。
- `audit155` 全部测试文件：**121 项通过**。

## 已知边界

- 本轮为纯 TS 逻辑修复，未改动 Rust / Tauri 代码与界面；既有 ZPL / TSPL 输出与旧文件兼容能力保持不变。
