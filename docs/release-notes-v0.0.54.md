# LWLabel 0.0.54（0.54）

## 修复：打印份数全通道统一生效

- **共用一份份数**：份数不再按打印机或打印方式分别保存，所有打印机共用当前标签的份数设置；输出对话框（桌面与手机）和打印站始终显示份数输入，不再按打印机、通道、模板类型或内容隐藏。
- **ZPL 全路径**：新生成设计直接写 `^PQ`；导入回放、覆盖层、召回格式发送时由 `withPrintCopies` 逐帧覆盖或补入 `^PQ` 并保留原有扩展参数。
- **TSPL / GDI / 系统打印**：TSPL 按 `PRINT 1,n` 输出；GDI 驱动层按份数输出多页（修复 WPS 桥接重复循环导致份数翻倍）；系统打印及其它本地打印机按份数重复渲染 `.print-copy` 页面，实测 3 份输出 3 页。
- **数值约束**：空值、0、负数、非法值统一按 1 份处理，上限 99,999,999；打印队列记录实际请求份数。

## 新增：WPS 表格加载项（LWLabel 接入 WPS）

在 WPS 表格里选中数据区域，直接调用本机 LWLabel 按模板批量打印标签。

### 桌面端

- **本地桥**（`src-tauri/src/wps.rs`）：仅监听 `127.0.0.1:17878`（`LWLABEL_WPS_PORT` 可覆盖，`0` 关闭），提供 `GET /v1/health`、`GET /v1/printers`、`GET /v1/templates`、`POST /v1/print`。除健康检查外，请求以 `wps://request` 事件转给前端，处理完经 `wps_reply` 命令返回。
- **访问控制**：Origin 白名单（`null`、`file://`、`localhost` / `127.0.0.1` 任意端口、`*.wps.cn` / `*.wps.com` / `*.kingsoft.com` / `*.wpscdn.cn`）；`POST` 必须携带 `X-LWLabel-Bridge: 1` 触发 CORS 预检；只能打印 LWLabel 本地模板目录内的模板，不提供任意 ZPL 直发。
- **打印编排**（`src/lib/wpsBridge.ts`、`src/hooks/useWpsBridge.ts`）：临时打开 `WPS·<模板>` 标签页 → 载入选区数据（`loadDataset` + 列映射）→ 按打印机档案走现有通道（ZPL 批量一次作业 + `^PQ` 份数；TSPL 逐行画布点阵 + `tsplFromMono`；GDI 逐行 DIB）→ 入打印队列等结果 → 失败时释放本次触发的队列暂停 → 关闭临时标签页并恢复原文档。同一时刻的 WPS 请求串行执行。
- **字段匹配**（`src/lib/wpsMapping.ts`）：自动匹配同名变量与表格列（精确优先，其次全半角/大小写/空白/分隔符归一化）；表达式变量不绑定；模板没有可打印变量时允许直接打印默认内容。

### WPS 加载项（`wps-addin/`）

- 功能区新增「LWLabel」选项卡：**打印标签**（打开任务窗格）、**刷新选区**。
- 任务窗格：连接状态、选区信息（工作表、地址、列、行数、跳过的空行）、首行表头开关、模板选择（按目录分组并显示变量数）、模板变量 ↔ 表格列字段对应（自动匹配 + 手动调整 + 按模板记忆）、打印机选择、每行份数、打印结果 / 错误提示（含未设置模板目录、选区无数据、未绑定、连接失败、打印失败等可操作说明）。
- 脚本：`node scripts/build.mjs` 构建自检；`node scripts/install.mjs` 只登记 `et`（表格）到 `publish.xml`、保留其它加载项并备份旧文件；`node scripts/mock-server.mjs` 提供模拟桥与任务窗格静态预览。

### 文档与测试

- 新增 `docs/wps-addin.md`（架构、安装使用、接口字段、通道行为、安全模型、已知限制）与 `wps-addin/README.md`。
- `src/lib/wpsMapping.test.ts`、`src/lib/wpsBridge.test.ts`：17 项通过（列名归一化/去重/空行跳过、变量自动绑定与覆盖、模板摘要、路由与参数校验）。
- `src/lib/printCopies.test.ts`、`src/lib/printSheet.test.ts`、`OutputDialog.quantity.test.tsx`、`PrintStationModal.test.tsx`、`useZplImportExport.test.tsx`：覆盖份数归一化、`^PQ` 覆盖、多页打印页、输出对话框与打印站始终可见及各打印路径份数透传。
- `src-tauri/src/wps.rs` 单测 5 项通过（请求行/头解析、Origin 白名单、CORS 响应头、待回复通道）；`cargo fmt --check` 通过。
- `wps-addin/tests/core.test.mjs`：10 项通过（表格归一化、匹配键、自动绑定、请求体构造、错误提示、宿主选区读取含单格/多格/多块选区）。
- 模拟桥冒烟：health / templates / print（带与不带桥接头、非法 Origin）与静态预览符合预期；`install.mjs` 在临时 jsaddons 目录验证安装（替换旧 `lwlabel_0.9.0`、保留 `wpsai`）与卸载。
- `tsc -b`、`eslint`（新增/修改的前端文件）与 `vite build` 通过。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.54_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.54-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.54_x64-setup.exe /S
```

安装 WPS 加载项（在仓库 `wps-addin/` 目录）：

```powershell
node scripts/install.mjs
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy