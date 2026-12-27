# LWLabel 0.0.71（0.71）

P0 第一批开工（0.0.71）：完成设计域输入、文本排版/字符与条码规范化的一批基础缺口；本版按每次提交补丁号 +1 管理，仍属于 P0 分批交付。

## 本轮实现

- **数值输入支持算式**：`UnitNumberInput`、`NumberInput`、属性面板 X/Y 与标尺参考线输入改为文本输入（`inputMode=decimal`）；直接输入数字时实时生效，失焦/回车时按安全四则运算求值（支持 `+ - * / × ÷`、括号和小数，例如 `25.4/2`、`(100-10)/3`）。不引入 `eval`，非法或除零表达式保持原值。
- **符号 / 字符映射面板**：文本属性面板内容区新增可折叠符号面板，覆盖单位、数学符号、标点、箭头、状态图形等常用字符，点击追加到文本内容。
- **不可见字符检测与清理**：文本对象自动统计零宽空格、BOM、双向控制符等不可见字符；发现时给出提示并提供“清除不可见字符”按钮。
- **富文本下划线与上下标**：富文本片段新增下划线、上标、下标；画布按 65% 字号与基线偏移绘制，ZPL 导出使用对应字号坐标并追加 `^GB` 下划线（反白时同步 `^FR`）。
- **ITF-14 一键规范**：Interleaved 2 of 5 面板新增“一键规范为 ITF-14”，自动去分隔符、按 8/12/13/14 位 GTIN 左补零为 14 位并重算 GS1 校验位，同时显示校验结果。

## 已知限制（P0 尚未完成项）

- P0-1 的行×列纸张（多行 `rows`、行列顺序、页边距）、异形轮廓预览、条件模板页、背景/模板层角色与锁定、组内双击编辑、任意角度旋转/镜像尚未在本版实现。
- P0-2 的最大行溢出策略自动收缩、字体替换表 UI、不可见字符的画布可视化标记尚未实现（本版仅提供检测/清理与提示）。
- P0-3 的 Code128 强制子集/FNC 插入 UI、Code39 Extended、QR 版本/掩码、DataMatrix 容量 UI、静区白底校验等尚未实现；本版仅补齐 ITF-14 规范化。
- P0-4、P0-5 尚未开始。

## 验证

- `pnpm exec tsc -b --pretty false`、`pnpm lint`、`pnpm run typecheck:test`、`pnpm run build` 通过。
- 全量单测：582 个测试文件，8357 通过 / 1 跳过（新增 `numericExpression`、`invisibleChars`、`gtin` 测试并补充富文本上下标/下划线用例）。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## 升级

- Windows：运行 `LWLabel_0.0.71_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.71_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.71-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy