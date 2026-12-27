# LWLabel 0.0.75（0.75）

P1-1 数据源扩展第二批：**多文本文件合并导入（按列名合并 Union）**。

## 本轮实现

- **多文件合并导入**：
  - “连接数据”与“导入 CSV 数据”现在支持一次选择多个 CSV / TSV / TXT 文本文件（桌面端原生多选，网页端 `multiple` 文件选择），按选择顺序把行合并成一份数据集；
  - 列按首次出现的顺序合并：同名列自动对齐，后续文件新增的列追加到末尾，某个文件缺少的列以空单元格补齐；
  - 每个文件独立应用当前的标题行、跳过前 N 行、分隔符与编码设置，再统一合并；表头不一致不会错位；
  - 数据源名称显示为 `首个文件 +N`，替换确认、映射面板与状态栏都能看出这是合并后的数据集；
  - 映射面板切换编码/分隔符/标题行/跳过行时会重新解码并重新合并所有缓存文件，不会丢失多文件结构；
  - 单文件导入、粘贴文本、已有映射与“放弃映射/保留并重新映射”流程保持兼容，没有多文件元数据的旧文档照常打开。
- **兼容性**：`CsvDatasetSource` 新增可选 `files` 字段；单文件导入不写入该字段，旧数据源与旧工程文件无需迁移。
- **测试**：新增多文件合并测试，覆盖同表头拼接、列并集与缺列补齐、TSV 自动分隔、跳过前导行、空文件报错、替换缓存后按新选项重新合并，以及数据源显示名。

## 验证

- `pnpm exec tsc -b`、`pnpm lint`、全量 `pnpm test`、`pnpm build`、许可与署名检查通过。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## P1-1 后续仍待完成

- Windows ODBC / Oracle / Access（经 ODBC）驱动与连接配置；
- 多表关联（Join）与预览；
- 子集嵌入、运行时选文件、断连缓存与失败策略、每次打印刷新；
- 对应数据源中心设置与字段重映射 UI 收口。

## 升级

- Windows：运行 `LWLabel_0.0.75_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)