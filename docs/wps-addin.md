# LWLabel 接入 WPS（WPS 表格加载项）

在 WPS 表格里选中一块数据（首行表头、下面每行一条记录），选一个 LWLabel 本地模板，点一下就能把选区按模板批量打印到本机 LWLabel 里配置好的标签打印机（ZPL / TSPL / GDI 驱动通道都可以）。

## 组成

| 位置 | 作用 |
| --- | --- |
| `wps-addin/` | WPS 加载项（JS 加载项，只登记 `et` 表格）：功能区「LWLabel」选项卡 + 任务窗格 |
| `src-tauri/src/wps.rs` | 桌面端本地 HTTP 桥：只监听 `127.0.0.1:17878`，解析 HTTP / CORS 预检 / `/v1/health`，其余请求以 `wps://request` 事件转发给前端，等 `wps_reply` 返回 |
| `src/lib/wpsBridge.ts` | 前端桥接处理：模板摘要、打印机列表、用临时标签页打开模板 → 载入选区数据 → 按通道生成字节 → 入打印队列 → 等结果 → 关闭临时标签页并恢复原文档 |
| `src/lib/wpsMapping.ts` | 纯函数：选区矩阵归一化、变量 ↔ 列自动匹配、模板摘要 |
| `src/hooks/useWpsBridge.ts` | 在 `AppShell` 挂载一次的 Tauri 事件监听（`wps://request` → `handleWpsRequest` → `wps_reply`） |

数据流：

```
WPS 任务窗格 ──HTTP(127.0.0.1:17878)──▶ wps.rs ──wps://request 事件──▶ useWpsBridge / wpsBridge.ts
                                                                            │ 打开临时标签页 + loadDataset + 字段绑定
                                                                            │ 复用输出对话框通道：sendZpl / renderLabelMono+TSPL / GDI
                                                                            ▼
                                                                     printQueue ──▶ USB / 本地队列 / 网络打印机
```

## 安装与使用

1. 安装或构建 **LWLabel 0.0.54 及以上** 桌面版并启动（未启动时 WPS 面板显示「未连接」）。
2. 在 LWLabel 里打开「模板库 → 本地模板」，选好本地模板目录（`.lw` / `.json` 设计文件）。
3. 安装 WPS 加载项（在 `wps-addin/` 目录）：

   ```powershell
   node scripts/install.mjs           # 构建并写入 %APPDATA%\kingsoft\wps\jsaddons\publish.xml（只登记 et）
   node scripts/install.mjs --uninstall
   ```

   脚本会保留 `publish.xml` 里其它加载项的登记（例如 `wpsai`），旧文件备份为 `publish.xml.lwlabel.bak`，并清理 `lwlabel_*` 旧版本目录。
4. 重启 WPS 表格，顶部功能区出现「LWLabel」选项卡：
   - **打印标签**：打开任务窗格（宽度 400）。
   - **刷新选区**：打开任务窗格并重新读取当前选区。
5. 在表格里选中包含表头的连续区域 → 任务窗格里确认「首行作为表头」→ 选择模板 → 核对「字段对应」（同名或大小写/空格/下划线/全半角不敏感匹配；可手动改，按模板记住）→ 选打印机、填每行份数 → 点「打印标签（N 行 × M 份 = K 张）」。

没有 WPS 环境时可用模拟桥调试界面与字段：

```powershell
node scripts/mock-server.mjs
# 模拟桥：http://127.0.0.1:17878   任务窗格预览：http://127.0.0.1:17879/ui/taskpane.html
# 预览页里没有 WPS 宿主，选区读取会提示未连接 WPS；模板/打印机/打印接口仍可联调
```

## 本地桥接口（127.0.0.1:17878）

端口可用环境变量 `LWLABEL_WPS_PORT` 覆盖，设为 `0` 关闭桥接（桌面端照常运行）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/health` | `{ ok:true, app:"LWLabel", version:"0.0.54", bridge:1 }`，由 Rust 直接应答 |
| GET | `/v1/printers` | `{ ok:true, printers:[{ id, name, driver, port }] }`，`id` 即系统打印队列名（`system_name`） |
| GET | `/v1/templates` | `{ ok:true, dir, templates:[{ path, name, folder, widthMm, heightMm, dpi, modifiedMs, variables:[{ id, name, defaultValue }], error? }] }`；未设置模板目录时 409 `no_template_dir` |
| POST | `/v1/print` | 见下 |

`POST /v1/print` 请求体：

```json
{
  "template": "外箱/箱唛.lw",
  "printer": "QR-588",
  "columns": ["料号", "品名", "数量"],
  "rows": [["A-001", "螺丝", "25"], ["B-002", "螺母", "30"]],
  "copies": 1,
  "bindings": { "v1": "料号", "v2": "品名" },
  "source": "WPS 表格 · 出货明细!A1:D12"
}
```

- `columns` 是表头（即 `normalizeWpsTable` 去空白、补全空列名、去重后的列名），`rows` 与列顺序对齐；全空行会在桌面端再次剔除。
- `bindings` 可省略：省略时按变量名与列名自动匹配（完整前缀匹配优先，再做归一化匹配）；表达式变量不参与绑定。
- `copies` 1–999，默认 1。
- 成功：`{ ok:true, sent, copies, channel, labels }`，`labels = sent × copies`。
- 失败：HTTP 400 / 403 / 404 / 409 / 422 / 504，`{ ok:false, code, error }`。常见 `code`：`bad_request`、`no_rows`、`no_template_dir`、`template_read_failed`、`invalid_template`、`no_binding`、`canvas_not_ready`、`print_failed`、`timeout`、`forbidden_origin`、`missing_bridge_header`、`not_ready`、`not_found`。

## 打印通道（与输出对话框一致）

| 打印机档案通道 | 行为 | 份数 |
| --- | --- | --- |
| `native`（ZPL）或 `raw` 非 TSPL | 一次批量作业：`generateBatchZpl` 把所有行编进一份 ZPL | 写入标签 `^PQ` |
| `raw` 且档案 `pdl` 含 `tspl`（如 QR-588） | 逐行截取画布点阵 → `tsplFromMono`（BITMAP 指令），每行一个原始字节作业 | `tsplFromMono` 的 `copies` |
| `gdi`（仅驱动通道的打印机） | 逐行截取画布点阵 → 1-bit DIB → `sendGdiLocal` | 循环发送 `copies` 次 |

- 通道由 `resolvePrinterProfile(打印队列名)` 自动判定，偏移量/浓度沿用该打印机在 LWLabel 里的本机覆盖设置（`getPrinterOverride`）。
- 作业失败时，若这次失败触发了打印队列的「失败暂停」，桥接会立刻释放这次造成的暂停，避免后续作业卡死。
- 每一行作业超时 120 秒；`POST /v1/print` 最长等待 180 秒。

## 安全模型

- 只绑定 `127.0.0.1`，局域网其它机器访问不到。
- 浏览器 `Origin` 白名单：`null`、`file://`、`http/https` 下的 `localhost` / `127.0.0.1`（任意端口），以及 `*.wps.cn`、`*.wps.com`、`*.kingsoft.com`、`*.wpscdn.cn`。其它来源一律 403，且不回 CORS 头。
- `POST` 必须带 `X-LWLabel-Bridge: 1`。自定义头会触发 CORS 预检，普通网页无法用表单/图片伪造一次打印。
- 接口只能打印「LWLabel 本地模板目录里已有的模板」，模板读取走既有 `read_local_template`（相对路径 + 授权目录校验）；没有任意 ZPL 直发、也没有指定任意文件路径的入口。
- 已知边界：本机上的其它进程、以及跑在本机 `127.0.0.1` 端口上的其它网页属于被信任范围；不需要该能力时用 `LWLABEL_WPS_PORT=0` 关闭桥接。

## 已知限制（v0.0.54）

- 只做了 WPS 表格（`et`）；不处理 WPS 文字 / 演示。
- 只支持单块连续选区；多块选区会提示重新选择。
- 单元格取 `Value2`：文本原样、数字转字符串、布尔为 `TRUE`/`FALSE`；日期按表格序列值输出，需要日期文本请在表格里用 `TEXT()` 列先转好。
- 打印期间 LWLabel 会打开一个名为 `WPS·<模板文件名>` 的临时标签页载入模板与数据（TSPL/GDI 需要画布点阵），结束后自动关闭并切回原文档；期间请勿在 LWLabel 里编辑该临时标签页。
- TSPL / GDI 是逐行渲染入队，行数很多时耗时随行数线性增长；ZPL 是一次批量作业。
- 同一时刻的 WPS 打印请求串行执行（桥接内部排队），不会互相抢画布。