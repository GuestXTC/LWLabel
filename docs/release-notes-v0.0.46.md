# LWLabel 0.0.46（0.46）

## 许可与合规收尾

- **移除未来荧黑（Glow Sans SC）**：删除 `GlowSansSC-Normal-Medium.ttf`、`GlowSansSC-Normal-Bold.ttf` 及字体内置字体列表、`NOTICE.txt` / `OFL.txt` 中的相关条目；该字体此前许可声明存在偏差，现已不再随软件分发。
- **资源字体许可集中随附**：`THIRD-PARTY-LICENSES.md` 新增 `src-tauri/resources/fonts/` 的 `NOTICE.txt` 与 `OFL.txt` 全文；构建产物 `dist/` 同步附带 `LICENSE-APACHE-2.0.txt`，修正 PrintLab ZPL 字体公告中的许可文件指向。
- **清理旧标签**：删除 GitHub、Gitee 与本地仍包含 OFL 保留字体名子集字体（`LXGWWenKai-Regular.ttf`、`SmileySans-Oblique.ttf`）的 `v0.0.3`–`v0.0.26` 旧标签（现存 23 个；`v0.0.2` 审核样本和 0.0.44 基线保留不动）。

## 上游标识迁移

- **workspace 包名**：`@zplab/core`、`@zplab/headless`、`@zplab/mcp-server`、`@zplab/server` 全部迁移为 `@lwlabel/*`，同步更新导入、测试、CI 与锁文件。
- **随包二进制**：MCP sidecar 由 `zplab-mcp` 改为 `lwlabel-mcp`；服务端二进制/打包文件由 `zplab-server` 改为 `lwlabel-server`；MSIX 产物名改为 `lwlabel-msix`。
- **服务端与容器**：环境变量统一为 `LWLABEL_*`（`TOKEN`/`HOST`/`PORT`/`PRINTERS`/`DESIGNER_DIR`/`DB`/`HOT_FOLDERS`/`CORS_ORIGINS`/`VERSION`），compose 服务名改为 `lwlabel` / `lwlabel-server`，容器内静态目录改为 `/srv/lwlabel`，默认数据库改为 `lwlabel.db`。
  - 兼容旧部署：服务端继续把旧 `ZPLAB_*` 环境变量作为回退读取；启动时若新数据库不存在而旧 `zplab.db` 存在，会自动接管旧库，避免升级后模板与打印日志丢失。
- **ZPL 元数据前缀**：重新导入用的 sidecar 前缀由 `ZPLab:` 改为 `LWLabel:`（导出形如 `^FXLWLabel:{...}^FS`）；旧 `ZPLab:` 与更早的 `ZPLLAB:` 前缀继续兼容解析与剥离，已有设计文件可无损重新导入。
- **其他残留清理**：MCP 协议事件字段改为 `lwlabelEvent`，MCP 服务名/配置键改为 `lwlabel`；打印日志 CSV 默认名、临时探测文件、自动保存键（旧 `zplab.autosave.v1` 可读并迁移）、GS1 解析占位标记、`PrintLab ZPL` 字体内嵌版本串（TTF 与 WOFF2 同步为 `Version 1.000; LWLabel`）等内部 `ZPLab` 标识一并迁移。
- 上游归属说明（`LICENSE`、`NOTICE.md`、README 归属章节、应用版权与商店描述）及旧标识迁移/凭据回退代码保持原样。

## 兼容性

- 模板格式、`.lw` / `.prn` / `.xtc` 文件格式不变；旧版导出的 ZPL sidecar 可继续读取。
- 旧版服务端配置无需立即修改；建议后续将 `/opt/lwlabel/server.env` 与 compose 逐步切换到 `LWLABEL_*`。
- 0.0.44 安装包与提交保留；`v0.0.2` 仅作审核样本保留。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.46_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.46_x64-setup.exe.sig` | 更新包签名（minisign） |