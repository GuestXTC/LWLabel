# LWLabel 0.0.74（0.74）

P1-1 数据源扩展第一批：**Excel 命名区域（Named Ranges）与按区域取数**。

## 本轮实现

- **Excel 命名区域**：
  - 读取工作簿中用户定义的名称（`defined_names`），支持 `Sheet1!$A$2:$D$20`、`'Sales 2026'!$A$2:$D$20` 以及单引号转义 `'O''Brien'!$B$2:$C$9`；
  - 自动过滤内置打印区域（`_xlnm.*`）、公式、常量、联合区域、整列范围与无效引用，不会猜范围；
  - 新增 Tauri 命令 `excel_list_regions`：按工作簿顺序返回工作表与命名区域（名称、来源 Sheet、规范化的 A1 区域）；
  - `excel_fetch` 新增可选 `range` 参数，只读取区域内的单元格；命名区域会自动裁掉尾部的空白行列，空白表头按真实列号生成 `Column N`，仍受 10,000 行与 128 MiB 预算约束；
  - 工作表与命名区域一起出现在导入选择器中，命名区域带区域标注（如 `OrderRows (A2:D20)`）；加载后的数据源显示为 `文件名 · 区域名`，便于追溯。
- **兼容性**：旧后端或旧调用方未提供 `range` 时保持原有整表读取行为；前端在区域列表命令不可用时自动回退到工作表列表。
- **测试**：新增 Rust 单元测试覆盖 A1 规范化、非法区域拒绝、单引号 Sheet 解析、命名公式拒绝与空白边界裁剪；新增 `useExcelImportActions.test.ts` 覆盖区域列表与命名区域加载。

## 验证

- `cargo test --lib excel::`：10 项通过。
- `pnpm exec tsc -b`、`pnpm lint`、全量 `pnpm test`、`pnpm build` 通过。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## P1-1 后续仍待完成

- Windows ODBC / Oracle / Access（经 ODBC）驱动与连接配置；
- 多文本 / 多表关联（Join）与预览；
- 子集嵌入、运行时选文件、断连缓存与失败策略、每次打印刷新；
- 对应数据源中心设置与字段重映射 UI 收口。

## 升级

- Windows：运行 `LWLabel_0.0.74_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy