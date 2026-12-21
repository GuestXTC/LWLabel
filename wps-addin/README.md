# LWLabel WPS 加载项（WPS 表格）

在 WPS 表格里选中数据区域（首行表头 + 每行一条记录），选择 LWLabel 本地模板，调用本机 LWLabel 桌面端批量打印标签。

详细架构、接口字段、安全模型与限制见仓库文档 [`docs/wps-addin.md`](../docs/wps-addin.md)。

## 环境要求

- WPS Office（表格 / `et`）
- LWLabel 桌面版 0.0.54 及以上，并已启动
- LWLabel 里已在「模板库 → 本地模板」选择本地模板目录

## 命令（在本目录执行）

```powershell
node scripts/build.mjs            # 构建到 dist/lwlabel_<版本>/ 并做资源自检
node scripts/install.mjs          # 构建 + 安装到 %APPDATA%\kingsoft\wps\jsaddons 并登记 publish.xml（仅 et）
node scripts/install.mjs --uninstall
node scripts/mock-server.mjs      # 模拟 LWLabel 本地桥（17878）+ 任务窗格静态预览（17879）
node --test tests/core.test.mjs   # 纯逻辑单测
```

自定义 jsaddons 目录：`node scripts/install.mjs --jsaddons <目录>` 或环境变量 `LWLABEL_WPS_JSADDONS`。

安装后重启 WPS 表格，功能区出现「LWLabel」选项卡：**打印标签** / **刷新选区**。

## 目录结构

```
manifest.xml        加载项清单（Name = LWLabel）
ribbon.xml          功能区：LWLabel 选项卡
index.html / main.js 加载项入口
js/ribbon.js        功能区回调（打开任务窗格 / 刷新选区）
js/host.js          读取 WPS 当前选区（window.Application.Selection.Value2）
js/bridge.js        本机桥 HTTP 客户端（http://127.0.0.1:17878）
js/core.js          纯逻辑：选区矩阵归一化、变量↔列匹配、打印请求体、错误文案
js/taskpane.js      任务窗格逻辑
ui/taskpane.html    任务窗格界面
images/             图标
scripts/            build / install / mock-server
tests/              node:test 单测
```

## 故障排查

| 现象 | 处理 |
| --- | --- |
| 面板显示「未连接」 | 启动 LWLabel 桌面端后点「刷新选区」；确认 17878 端口未被占用（桌面端可用 `LWLABEL_WPS_PORT` 改端口，同时改 `js/bridge.js` 或本地设置里的地址） |
| 提示未设置模板目录 | 在 LWLabel 的「模板库 → 本地模板」选择模板目录后点模板区「刷新」 |
| 没有发现打印机 | 在 LWLabel 所在系统里安装打印机驱动并确认能正常打印 |
| 提示没有字段绑定成功 | 在「字段对应」里手动把至少一个模板变量选到表格列，或检查表头名称 |
| 打印失败 | 看面板错误信息与 LWLabel 打印队列；TSPL/GDI 打印时 LWLabel 窗口会短暂出现 `WPS·<模板>` 临时标签页 |
| 功能区没有 LWLabel 选项卡 | 确认安装脚本成功写入 `publish.xml` 后完全退出并重启 WPS 表格 |