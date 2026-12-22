# LWLabel 0.0.60（0.60）

## 修复：`.xtc` / `.ddl` 导入的图层、字体与文字位置

- **表格放到最底层**：导入 `.xtc` / `.ddl`（DDL XML 与旧版 JSON `.xtc`）时，表格对象（`tableObjects`）统一排在对象列表最前面，位于所有文字与图形之下；样本中的表格框线不再遮挡表格内文字，后续新增对象也自然显示在表格之上。
- **保留原字体字族与字重**：解析 `drawobj` 的 `fontfamily` / `fontbold` 与表格单元格的 `fontFamily` / `fontSize` / `fontBold`，导入后的文字和表格单元格按原文件字体渲染。
  - `systemFontPick.ts` 新增中英文字体族别名映射（微软雅黑 / Microsoft YaHei / msyh、宋体 / SimSun / NSimSun、黑体 / SimHei、等线 / DengXian、楷体、仿宋等），并优先匹配 Regular 字重；系统字体未预取时使用 Windows 字体文件名兜底，不再悄悄退回默认字体。
  - `TableObject` 按 `printerFontName` / `fontId` / `bold` 渲染并订阅字体缓存；`useEnsureSystemFonts` 同时预加载表格使用的字体。
  - 导出回 DDL XML 时表格单元格保留自身字体（`cellFontFamily` / `cellFontSize` / `cellFontBold`），不再写死默认字体。
- **修正文字垂直位置偏上**：根据 Canvas `TextMetrics` 实测不同字体（微软雅黑、宋体、等线、楷体、仿宋）的行框中线与实际墨迹中心差值，在转换 ZPL `^FO` 锚点时扣除该偏移；表格内文字也按实际字形升降部（`actualBoundingBoxAscent/Descent`）在单元格内垂直居中。导入后标题、表头与各行文字不再偏上，视觉上与 `^FO` 对齐。

## 验证

- 使用真实出货单样本 `YY-5015B（10-20g蓝色离型膜）.ddl` / 同名 `.xtc`（57×40 mm、203 dpi）：Windows 0.0.60 安装版打开后，表格位于底层、中文字体（微软雅黑）与字重保留、标题与各行文字在表格单元内垂直居中。
- 回归：`pnpm vitest run`（564 个测试文件、8259 项通过、1 项跳过）、`pnpm typecheck:test`、`pnpm lint`、`pnpm build` 全部通过。

## 产物

| 文件 | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `LWLabel_0.0.60_x64-setup.exe` | 52322556 | `c16b5b294e78476b459ffd262ea58da3e9b03f8aa718574135389a6e1543b47c` |
| `LWLabel_0.0.60_x64-setup.exe.sig` | 440 | `4e161a92f9c64d1d8440e24e4142a5b33d626f7ea107a1e6a9f184a1ca39dc71` |
| `LWLabel_0.0.60-portable.exe` | 13270016 | `66c3cc2f448a2b5567decf094523bccb14c451f93c3fb7cea14386c9a8e4648a` |
| `LWLabel_0.0.60_aarch64.dmg` | 82219538 | `dbd7f93e32ccf2f1c91220429e3a96d54cf0354f2d82d6b6b35967ef2c8b2998` |
| `LWLabel_0.0.60_x64.dmg` | 84980783 | `fdb6eb4b58aa35ec6113b8d0c50fb6bc8e8f8ff92f6941e9ed933d7a511b5237` |
| `LWLabel_0.0.60_amd64.AppImage` | 152332792 | `d0e3c3ccdf9fb0f63dda6f4ab44d7ee58ef7123efb6e2d2125af59e3caf31df6` |
| `LWLabel_0.0.60_amd64.deb` | 80143708 | `38561c593297196575fa5e129549bf65f6132c6c7bcae6d80018fe7b9b9437ba` |
| `LWLabel-0.0.60-1.x86_64.rpm` | 80157144 | `e60cf848e99dc3254b70cf0a6e39ccc162d993cd8db956f123b37eb38c89b27a` |

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## 升级

- Windows：运行 `LWLabel_0.0.60_x64-setup.exe /S` 覆盖安装，已有设计文件不受影响；重新打开 `.xtc` / `.ddl` 即可得到修复后的导入效果。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.60_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.60-1.x86_64.rpm`，或直接运行 AppImage。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy