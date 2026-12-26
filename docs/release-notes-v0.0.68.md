# LWLabel 0.0.68（0.68）

围绕 BarTender 类高频细节，先补齐可独立验证的核心能力与预检/表单链路；未接通界面或未实现的项目在文末明确列出。

## 已完成并接入

- **多子串组合模板**：新增 `compositeTemplate`，支持固定文本与变量分段拼接、每段独立变换，并可编译为公式；变量解析、导出与 ZPL 变量取值接入有序变换流水线（trim/upper/lower/replace/pad/substr/prefix/suffix）。
- **字段校验规则**：变量可声明长度（按 Unicode 码点）、数值范围、正则与掩码规则；非法规则降级为 warning。画布预检、本地预检与 headless 预检均会检查绑定记录值，error 级别阻断打印，warning 级别不阻断。
- **表单增强**：支持字段顺序、条件显隐（`dependsOn`/`showWhen`）、选项联动（`optionsByValue`）、打印后清空与会话级答案记忆；运行时表单已按顺序/显隐/联动渲染。
- **数据列模糊映射**：在自动映射按钮中保留精确匹配，新增保守模糊匹配（包含、词元重叠、Levenshtein 阈值），对歧义候选不猜测并回报未匹配/歧义字段。
- **节假日与工作日公式**：新增工作日日历，支持周末/节假日、向前向后顺延；公式新增 `workday()` 与 `isWorkday()`。
- **序列号调度引擎**：新增 `serialSchedule`，支持按记录/按份数生成、前后缀、回绕、跳号、续打键与格式化。
- **重印规划引擎**：新增 `reprint`，支持页码区间解析（如 `1-3,5`）、必填重印原因、越界校验、重印水印与时间戳。
- **输入方式切换**：新增 `inputMode`，可在 constant/manual/database 间切换并保留变量 ID、名称、变换、校验规则与引用。
- **中文界面**：预检新增“字段校验规则未通过”等多语言标签。

## 仅完成核心、尚未接通界面/打印管线（做不好的部分）

- 多子串组合模板：尚未做变量/字段 UI 与设计文件持久化入口。
- 序列号按份数解耦、回绕/跳号/续打：核心引擎已有测试，尚未接入 ZPL 生成、打印管线和持久化续打状态。
- 重印：核心规划已有测试，尚未接入打印作业历史快照、审计与重印 UI。
- 输入方式切换：核心切换逻辑已有测试，尚未接入变量面板按钮。
- 表单增强：schema 与运行时已支持，但表单设计器尚未提供顺序/联动/清空配置 UI。
- 状态提示：`fieldRuleViolation` 已接入预检定位与打印阻断，但未新增画布红框专有样式与规则编辑 UI。

## 本轮未实现

- 条码 X 维以 mm/mil 展示的专用 UI（仓库已有整数点约束与可读性检查）。
- HRI 隐藏校验位、原始值/编码后值切换、HRI 独立字体等完整独立控制。
- 反白条码专用颜色警告（静区/可读性 warning 已有）。
- QR/DataMatrix 中文 ECI。
- 时钟逐张实时刷新与节假日规则 UI（工作日公式已提供）。
- 可拖拽的变换流水线 UI。
- BTXML 与 COM 接口。
- 驻留图形下载与资源管理 UI（`^DF/^XF` 驻留模板已有）。

## 验证

- `pnpm typecheck:test`、`pnpm lint` 通过。
- 全量单测：575 个测试文件，8331 通过 / 1 跳过。

## 升级

- Windows：运行 `LWLabel_0.0.68_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.68_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.68-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy