# P4-1 RFID Gen2 全流程（软件预检 / 待真机验证）

本功能在 **打印机设置 → RFID** 标签页底部新增「GS1 EPC / Gen2 编码」面板，并在核心库实现 GS1 EPC Tag Data Standard 96/64 位编码、Gen2 ZPL 指令生成、预检与软件模拟器。  
**没有 RFID 真机时，所有输出都只代表编码/预检/模拟结果；界面和文档均标注「待真机验证」，不会把模拟通过当作真机兼容。**

## 1. 支持的 EPC 方案

| 方案 | 头 | 字段与位宽 | 行内校验 |
|---|---|---|---|
| SGTIN-96 | `0x30` | 8 header + 3 filter + 3 partition + 20–40 CP + 24–4 itemRef + 38 serial | GTIN-14 校验位、CP 与 GTIN 位置匹配、字段溢出、serial 禁止前导零 |
| SGTIN-64 | `10b` | 2 header + 3 filter + 14 CPI + 20 itemRef + 25 serial | CPI 0–16383 必填（索引表为 GS1 外部资料）；itemRef/serial 位宽检查 |
| SSCC-96 | `0x31` | 8 header + 3 filter + 3 partition + 20–40 CP + 38–18 serialRef + 24 reserved | SSCC-18 校验位、CP 位于 extension 之后、保留位写 0 |
| SGLN-96 | `0x32` | 8 header + 3 filter + 3 partition + 20–40 CP + 1–21 location + 41 extension | GLN-13 校验位、location 位宽、extension 41 位 |
| GRAI-96 | `0x33` | 8 header + 3 filter + 3 partition + 20–40 CP + 4–24 assetType + 38 serial | 接受 12 位主体或 13 位含校验；assetType 位宽 |
| GIAI-96 | `0x34` | 8 header + 3 filter + 3 partition + 20–40 CP + 42–62 assetRef | GIAI 以 CP 开头、数字资产号无前导零、位宽检查 |

实现位置：`packages/core/src/lib/rfidTagData.ts`。  
编码器输出：`hex`（96 位 24 个 Hex / 64 位 16 个 Hex）、`tagUri`（`urn:epc:tag:...`）、`pureUri`（`urn:epc:id:...`）。解码器 `decodeRfidTagHex()` 可反解 hex 并重建 GS1 Key（SGTIN-64 仅返回 CPI 索引与字段值）。

> 说明：SGTIN-64 的 14 位 Company Prefix Index 需查 GS1 CPI 转换表（外部资料），本工具要求手动填写索引；因此界面会显示「待真机验证」提醒。

## 2. 生成的 ZPL 指令

`packages/core/src/lib/rfidCommands.ts` 根据模板字段生成：

| 功能 | 指令 |
|---|---|
| EPC 分区 | `^RB96,8,3,3,<CPbits>,<restBits>,<38/24/41>` 或 `^RB64,2,3,14,20,25` |
| 结构化 EPC 写入 | `^RFW,H^FD<24/16位Hex>^FS`（位于 `^RB` 之后） |
| 原始写入 | 现有 `rfidWrite` → `^RF<W|L>,<A|H|E>,<block>,<length>,<bank>^FD...^FS`，字段支持 `«变量»` |
| 密码 | `^RFW,H,P^FD<access>,<kill>^FS`（仅 access 或仅 kill 时省略对应槽） |
| 锁定 | `^RLM<kill>,<access>,<epc>,<user>^FS`（`U/L/O/P`，未选槽留空） |
| 分区永久锁 | `^RLB,<start>,<count>^FS` |
| 全部永久锁 | `^RLP^FS` |
| TID 回读 | `^RU`；主机读取 `^RFR,H,0,8,2^FN9999^FS^HV9999,,TID:^FS`（原样字段输出 8 字节 TID） |
| 空标检测 | `^RS` 的 retries / error handling / void length 原有字段 + `rfidBlankCheck` 语义预检；模拟器可注入空标 |

### 写入与打印顺序

`rfidPrintOrder` 控制指令相对标签对象字段的位置：

- `write-print`（默认）：`^RB`/`^RFW`/密码/锁定命令都在对象字段之前；
- `print-write`：对象字段之后才出现 `^RB`/`^RFW`/密码/锁定命令；
- `write-verify-print`：先发 `^RU` + `^RB` + `^RFW`，随后 `^RFR,H,0,8,2^FN9999^FS^HV9999,,TID:^FS` 读回 TID，再输出对象字段。

> 注意：ZPL 各机型对时序的具体执行仍由固件/耗材/停纸位置决定，三种顺序需在真机逐项确认。

### TID 回填

- `rfidTidReadback=true` 时自动加入 `^RU`，原始 `^RF` 数据中 `#H`（38 位 Hex 序列）、`#F`（整段 EPC Hex）、`#E`、`#S`、`#P`、`#Q` 令牌会保留（未启用时会被当作非法字符过滤）。
- 模拟器按 TID 计算令牌并写回标签内存；界面提示 TID 为软件模型值。
- 真机上 `#H` 等令牌的序列位映射、TID 长度（部分标签 12 字节）需按机型验证。

### Kill 与硬件限制

Gen2 的 Kill 是空口命令。根据 Zebra Link-OS ZPL 文档，打印机可用 `^RFW,H,P` 保存 kill 密码，但**不能自行发出 Kill**。因此：

- `rfidKillAfterWrite` 仅作为意图保存；
- 预检与模拟器显示「需要支持 Kill 的外部读写器/应用」；未传入 `externalKillReader: true` 时标签保持有效，`killPending=true`；
- 传入 `externalKillReader: true` 且 kill 密码非零、未被永久锁定时，模拟器将标签标记为 `killed=true`。

## 3. 预检与软件模拟器

`packages/core/src/lib/rfidSimulator.ts`：

- `simulateRfidJob(label, options)`：
  - 按张数逐张建模标签（TID 由种子递增生成）；
  - 写入 EPC/原始 bank、密码、`^RLM`、`^RLB`、`^RLP`；
  - 空标：`blankTagIndices` 注入缺失转置器，按 retries 次数报错并按 `rfidBlankCheck` 标记 `voided`；
  - TID 令牌回填（`#H` 等）写入模拟内存；
  - **双路序列一致**：`printedSerials` 与 EPC 内序列比较（纯数字按数值比较，允许 HRI 前导零；否则逐字符比较），不一致时 `sequenceOk=false` 且 `ok=false`；
  - 返回 `hardwareVerified: false`、`requiresHardwareValidation: true`，永不声称真机验证。
- `rfidPreflightIssues(label)` 进入桌面 `runLocalPreflight()`：
  - 结构化 EPC 非法 → error；
  - `^RS F<mm>` 不在 Inlay 窗口 → error；
  - 无访问密码却配置 `^RLM U/L` → warn；
  - 同时配置结构化和原始写入 → warn；
  - `^RLP` 与 `^RLB` 同时启用 → warn；
  - 空标检测未显式设置重试次数 → warn；
  - 上述问题与「打印机未声明 RFID 能力」的既有能力告警一起出现。
- 天线向导 `buildRfidAntennaGuide(label)`（`rfidAntenna.ts`）：输入 Inlay 中心距上边缘/宽/高/公差/端口，输出推荐 `^RS F<mm>`、允许窗口、当前状态（`ok/outside/unknown`）与 5 步安装检查清单；界面可一键把推荐值写入 `rfidPosition`。

## 4. 界面操作

打印机设置 → RFID：

1. 在「GS1 EPC / Gen2 编码」选择方案并填写字段；GTIN/SSCC/GLN/GRAI 若先输入去校验位主体，会出现「补全校验位」按钮。
2. 实时预览显示 EPC Hex、Tag URI、Pure URI、`^RB` 分区；可复制 Hex；非法输入直接给出原因。
3. 访问密码 / Kill 密码仅接受 8 位 Hex；合法值即写回模板，非法输入本地高亮提示。
4. 锁定区按四个密码区分别选择 `U/L/O/P`，可加 `^RLB` 分区永久锁或 `^RLP` 全锁。
5. 写入时机、TID 回读、空标检测、Kill 意图与天线向导同页完成。
6. 点击「模拟 3 张并校验双序列」显示每张 TID/EPC/序列/结果与生成的 RFID 指令；下方列出预检发现。

## 5. 验证状态

| 项目 | 覆盖方式 | 状态 |
|---|---|---|
| 96/64 位 EPC 编码、解码、字段校验 | `packages/core/src/lib/rfidTagData.test.ts`（9 项） | 已通过（软件） |
| `^RB/^RFW/^RU/^RLM/^RLB/^RLP`、顺序、变量替换、TID 令牌 | `packages/core/src/lib/rfidCommands.test.ts`（12 项） | 已通过（字符串/单测） |
| 空标、锁定权限、永久锁、Kill 外部读写器、双序列一致 | 同上模拟器测试 | 已通过（软件模拟） |
| 桌面预检接入 | `runLocalPreflight` 调用 `rfidPreflightIssues` | 已接入 |
| 真机耦合、`^RB` 64 位兼容性、`^RU` 令牌映射、Kill | 需 Zebra R/Z 系列或兼容 Gen2 编码打印机 | **待真机验证** |
| 天线端口切换（^RR/SGD）、首张定位误差 | 需带双天线/RFID 机型 | **待真机验证** |

### 真机验收清单（P4-4 设备实验室复用）

1. 打印测试标签，确认 `^RB` 分区被固件接受（无 `^ER`/格式错误）。
2. 连续 10 张 SGTIN-96，外部读写器读取 EPC 与预览 Hex 一致；同时扫码/读印刷序列号，双路一致。
3. 分别测试 `write-print`、`print-write`、`write-verify-print`，记录哪种顺序在目标机型稳定。
4. 设置访问密码后执行 `^RLM L` 再尝试重写，应被拒绝；用同一密码 `U` 解锁后恢复。
5. 抽 1 张测试 `^RLP`（不可恢复，使用一次性标签）。
6. 抽 1 张空标，验证 retries 后 VOID/停机策略与 `rfidBlankCheck` 设置一致。
7. 如机型支持，验证 `^RU` 的 `#H/#F` 回填与主机 `^HV` TID 返回长度。
8. 记录机型、固件版本、标签 Inlay 型号、天线端口、`^RS` 位置与实测结果，填入 P4-4 兼容表；未完成上述实测的机型不得标记兼容。