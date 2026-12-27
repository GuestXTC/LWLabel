# LWLabel 0.0.72（0.72）

P0-1 模板几何与画布继续推进（0.0.72）：交付行 × 列纸张、条件模板页及 PDF / PNG 导出联动。本版按每次提交补丁号 +1 管理，仍属于 P0 分批交付。

## 本轮实现

- **行 × 列纸张**：在并排纸张基础上新增行数（`rows`）、行间距（`rowGapMm`）、四向页边距（`margin*Mm`）与数据顺序（先横后竖 / 先竖后横）。`widthMm`/`heightMm` 表示整张纸尺寸，单格尺寸由行列、间距和页边距推导；画布按整张纸铺底并逐格绘制标签、阴影、间隙与横纵参考线；重复对象和独立计数器支持二维网格展开；单张最多 100 格，避免 ZPL `^FN` 槽位越界。
- **条件模板页**：页面新增 `printCondition`，支持在分页控件通过漏斗按钮打开“条件模板页”弹窗编辑；条件随 `.lw` 保存/读取、复制页面时深拷贝、删除变量时自动清理失效条件。
- **按数据切换页面**：
  - 多页 ZPL 导出按变量值跳过条件不成立的页；
  - 批量打印在存在条件页时逐条数据记录选择应打印的页面；
  - 设计 PDF 按当前数据行筛选页面，批量 PDF 逐条记录选择条件成立的页面；
  - PNG 按当前数据行判断，当前页被跳过时自动切换到第一条成立页面后抓图；
  - 所有页面均被跳过时给出明确提示，不生成空文件。
- **界面文案**：新增行数、行列间距、页边距、数据顺序、条件模板页及无匹配页面提示，覆盖全部 37 个语言包（中文简繁与英文提供本地化文案，其余语言回落英文）。

## 已知限制（P0-1 尚未完成项）

- 异形轮廓预览、背景层/模板层角色与锁定、组内双击编辑、任意角度旋转/镜像、常用标签纸库 JSON 尚未在本版实现。
- 条件模板页的批量导出在页面使用行×列多格并同时绑定多条记录时，沿用逐记录选页语义，不按整张拼版汇总条件。

## 验证

- `pnpm exec tsc -b --pretty false`、`pnpm run typecheck:test`、`pnpm lint`、`pnpm run build` 通过。
- 全量单测：584 个测试文件，8392 通过 / 1 跳过。
- 端到端：`e2e/labelsAcross.spec.ts`、`e2e/modalKeys.spec.ts`、`e2e/smoke.spec.ts` 共 9 项通过。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## 升级

- Windows：运行 `LWLabel_0.0.72_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.72_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.72-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy