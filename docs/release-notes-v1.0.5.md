# LWLabel v1.0.5 — 第一批 74 项收尾补强（自查实测缺口清零）

本版本针对已发布的 v1.0.4 第一批 A 类 74 项做代码与运行时自查（使用真实 bwip 编码器与 ZXing 解码器实测），将仍存在的 6 处半接线/边界失效问题全部修复并补齐 UI 与回归测试，使第一批 74 项真正做到「名实相符、端到端可用」。

## 本版修复与补强明细

1. **#164 GS1 Composite 复合码（复合部件与配置全链路接通）**
   - 条码属性面板新增完整的「GS1 Composite 复合码」卡片：启用开关、4 种复合配置下拉（GS1-128、EAN-13、DataBar Omni、DataBar Expanded）、复合副码（CC 部件）内容输入、实时参数校验错误提示与成功状态。
   - 修复内容框输入 `主码|副码` 时被旧 `ccText` 覆盖不更新的问题：内联 `|` 后副码优先于旧 `ccText`。
   - DataBar Omni / Expanded 线性主码自动规整：纯 12–14 位数字自动补全为带正确 Mod-10 校验位的 `(01)` GTIN-14；DataBar Omni 非单一 GTIN 或含多余 AI 时给出明确校验错误，避免生成空光栅坏条码。
   - 复合码弹窗切换 profile 时自动填入对应该配置的合法主码示例（解决切到 DataBar 后仍沿用带序列号的 GS1-128 默认主码导致编码失败的问题）。
2. **#137 Aztec 层数 / Reader Init / Rune 修复**
   - 修复仅勾选 Reader Init 菜单符号而不设层数时 bwip 抛错返回空光栅（打印回退普通条码）的问题：现在自动从小到大探测能容纳内容且满足 1–22 层的全尺寸层数并编码成功。
   - 理顺 `ecLevel`、Compact（101–104）、Full 与手动锁定层数的优先级：紧凑模式下不再被冲突层数参数覆盖；面板新增「紧凑模式 Compact」「全尺寸自动」按钮。
   - 纠正 Rune 按钮误导文案（原写「13位数据」，实测标准为 0–255 整数）：改为「Rune 模式（0–255 整数）」，内容超出 0–255 或非数字时显示红字提示并提供一键填入合法示例值。
3. **#138 MaxiCode 模式 2/3 结构化载体助手接入 UI**
   - 原先已写好但仅单测引用的 `buildMaxicodeScmContent` 正式接入属性面板：新增邮编、国家码、服务等级、主消息 4 个输入框与「生成并填入」按钮，自动插入 GS（0x1D）分隔符并实时预览分隔位置。
4. **#289 序列号宽度随数据位数自适应独立生效 + #292 密码锁键盘硬禁用**
   - 修复 `customBaseSerial.ts` 中 `adaptiveWidth` 被 `carryMode` 覆盖且三元两侧同为 `width` 的死代码问题：`adaptiveWidth: true` 时正方向溢出不再回绕、宽度按位数增长。
   - 面板新增独立「宽度随数据位数自适应扩展」复选框；切换进位模式下拉不再强制改写 `adaptiveWidth`。
   - 序列号规则密码锁从仅防鼠标点击（`pointer-events-none`）升级为原生 `fieldset disabled` + 输入控件显式 `disabled` + `patchSchedule` 规则变更拦截三层防护，键盘 Tab 也无法绕过修改。
5. **#318 表单布局辅助线真正可视化落地**
   - 新增 `FormLayoutGridCanvas` 可视化网格布局画布并接入表单设计器：按当前列数（1–4 列）和字段 `colSpan` 真实排版控件占位；支持鼠标拖拽卡片重排落位（自动同步 `order` 顺序），拖动过程中实时显示左边缘/右边缘垂直对齐参考线和水平行对齐参考线，并可直接在画布中修改跨列数。
6. **#113 无损码制切换候选扩充与界面整洁**
   - 「跨大类无损切换」目标码制由 10 种扩充至全部 37 种受支持条码类型；修复目标候选不含默认项时下拉重复 key 的隐患。
   - 清理条码高级属性、包装聚合、年份窗口、HIBC 工具中用户可见标题带 `(#xxx)` 内部审计编号的问题。

## 验证与质量门禁

- 新增 2 个回归测试文件（`batchOneHardening.test.ts`、`batchOneHardeningUi.test.tsx`），覆盖自适应宽度独立开关、4 种复合配置光栅生成、DataBar 校验与 GTIN 规整、内联副码优先级、Aztec Reader Init 自动层数与 Rune/Compact 边界、复合码面板交互、Aztec 红字提示、MaxiCode GS 生成、PIN 锁禁用与键盘拦截、拖拽对齐辅助线显示与落位。
- 另用 ZXing 标准解码器实测确认自绘 QR 的 Kanji 模式、ECI(26) UTF-8 中文、FNC1 第一/二位置、Structured Append 均能被正确解码还原。
- 门禁：`tsc -b` / `npm run typecheck:test` / `npm run build` / 全量 `vitest run` / `npm run golden` 全绿。
- 版本 5 处同步：1.0.5。