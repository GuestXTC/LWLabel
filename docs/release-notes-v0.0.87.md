# LWLabel 0.0.87

## P0-4 数据/序列收口（第二批）

- 软件序号调度新增 **计数器管理**：开启“按模板保存并续打”后，属性面板显示该字段上次打印的序号；可一键“重置计数器”清除已保存计数，下次打印从种子序号重新开始。
- 新增 `resetSerialCounter(fieldId)` 状态动作：只删除指定序列字段的计数，映射清空后自动移除空对象，不影响其他字段的续打计数。

## 验证

- `labelStore` 新增计数器重置测试（只清指定字段、空映射收起）。
- 全量 `tsc`、类型测试、ESLint、Vitest、构建、许可证与归属检查保持通过。
- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。