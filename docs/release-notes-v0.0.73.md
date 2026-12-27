# LWLabel 0.0.73（0.73）

P1 数据与自动化能力首批交付：**P1-2 变换 / 公式与安全脚本**。本版仍按每次提交补丁号 +1 管理。

## 本轮实现

- **变换流水线扩展至 18 种步骤**：在原有裁剪、大小写、替换、填充、截取、前后缀基础上新增：
  - 正则替换（支持 `i/m/s/u` 标志与 `$1` 反向引用、只替换首个 / 替换全部）；
  - 字符掩码（换行符、制表符、控制字符、不可见字符，可自定义替换文本）；
  - 数值格式化（小数位、四舍五入 / 银行家舍入 / 向下 / 向上取整、千分位、去尾零）；
  - 百分比（比例 ×100 或已是百分数、小数位、去尾零）；
  - 进制转换（2/8/10/16，BigInt 精度、最小位宽补零、大小写）；
  - 自定义进制（自定义数字字符表）；
  - 查表映射（多组原值→映射值、忽略大小写、未匹配保留原值 / 空值 / 固定值）；
  - 拼音（首字母 / 全拼、分隔符、保留非汉字、大写，基于 `pinyin-pro`）；
  - 条件执行（等于、不等于、包含、前缀、后缀、正则、大小比较、为空 / 非空，可嵌套子流水线）；
  - 脚本步骤（沙箱 JS 子集，`value` 入参，`return` 或改 `value` 输出）。
- **安全脚本引擎（纯 TypeScript 解释器，不使用 `eval` / `new Function`）**：
  - 支持常用 JS 子集语句/表达式与内置安全 API（Math、JSON、正则、字符串/数组方法、编码函数等）；
  - 提供 VB 写法别名与预处理：`Dim/As`、`If…Then/ElseIf/Else/End If`、`For…To…Step/Next`、`While/Wend`、`Do While/Loop`、`Sub/Function`、`And/Or/Not/Mod`、`<>`、`True/False`、`CStr/CInt/CLng/CDbl/Val/Len/Left/Right/Mid/Trim/UCase/LCase/Replace/InStr/IIf` 等；
  - 禁用 `window/document/fetch/XMLHttpRequest/WebSocket/require/process/eval/Function/localStorage` 等网络、文件与宿主入口，只允许对象自有属性，拦截原型链污染键；
  - 默认 150ms 超时 / 20,000 步数上限（变换脚本 100ms / 10,000 步），超时或步数超限带行列号报错；错误信息包含 line / column。
- **文档级脚本**：`LabelConfig.scripts` 新增 `onRecord` / `onProcess` / `onPostPrint`（随 `.lw` 保存与读取），在预览、批量 ZPL 发送、批量 PDF、首件校验与行值解析中执行记录改写；`onPostPrint` 在发送成功后执行观察逻辑，失败只记录告警、不影响打印成功记账。
- **界面**：
  - 新增可拖拽排序的**变换流水线编辑器**（支持全部步骤、条件子流程、上下移动、删除与实时结果芯片），组合模板弹窗与普通变量共用；
  - 每个变量新增「变换」入口，打开**变换测试台**：样例输入实时显示原值 → 每一步 → 最终结果，可一键恢复当前值，非法正则 / 脚本错误高亮并阻止保存；
  - 新增**文档脚本工作台**：三个事件标签、样例记录/变量 JSON、记录序号、试运行结果（返回值、运行后记录与变量、日志、行列号错误）、VB → JS 迁移对照；
  - 中文 / 繁体 / 英文三套界面文案已补齐。
- **预检门禁**：脚本语法错误、脚本运行错误、非法变换与运行失败的变换都会成为阻断级预检错误，桌面本地预检与在线预检合并路径均生效，确保「错误不打印」。
- **依赖与合规**：新增 `pinyin-pro@3.27.0`（MIT），同步更新 `THIRD-PARTY-LICENSES.md`，`licenses:check` 与 `attribution:check` 通过。

## 已知限制（P1 尚未完成项）

- 服务端打印门户 / CLI / OpenAPI 对文档级 `onRecord` / `onProcess` 的统一执行将在 P1-3 / P1-4 服务端管线中接入；桌面端预览、导出与打印已生效。
- `compositeToFormula` 仅支持原有 8 种变换，新步骤会返回明确的降级提示（组合模板本身可直接使用完整流水线，不影响打印）。
- P1-1（ODBC/Oracle/Access、Excel 多 Sheet、多表关联、凭据库等）、P1-3（Webhook、计划打印、回调、COM/SDK/OpenAPI）、P1-4（独立 Web 打印门户与队列治理）尚未开始，将按计划继续推进。

## 验证

- `pnpm exec tsc -b --pretty false`、`pnpm run typecheck:test`、`pnpm lint`、`pnpm run build` 通过。
- 全量单测：589 个测试文件，8422 通过 / 1 跳过。
- 新增 `scriptEngine.test.ts`（10 项）、`transformsAdvanced.test.ts`（9 项）、`localPreflight.p1.test.ts`（5 项）、`TransformScriptsDialogs.test.tsx`（4 项）、`printSuccess.p1.test.ts`（2 项）。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## 升级

- Windows：运行 `LWLabel_0.0.73_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.73_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.73-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy