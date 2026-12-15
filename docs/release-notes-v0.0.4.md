# LWLabel 0.0.4（0.04）

## CI 修复

- Docker 工作流在 `release` 事件里推送镜像时报 `permission_denied`：`docker.yml` 的镜像名仍写上上游命名空间 `ghcr.io/u8array/zplab`、`ghcr.io/u8array/zplab-server`，本仓库的 `GITHUB_TOKEN` 对那个命名空间没有写权限。
- 改为 `ghcr.io/guestxtc/zplab` 与 `ghcr.io/guestxtc/zplab-server`，由 Actions 首次 push 时自动创建并关联到本仓库。
- 其它工作流（CI、Rust、attribution、MSIX）不变。

## 版本号规则

- 沿用「每提交一次加 0.01」：0.04 → 0.05 → 0.06……，界面显示取末位。
- 内部语义化版本同步递增补丁号（0.0.4、0.0.5……），`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md` 四处保持一致。

## 功能状态

- 与 0.0.3 完全一致：设计文件默认保存 `.lw`，`.prn` 为同内容可选另存；打开支持 `.ddl` / `.xtc` / `.zpl` / `.prn`（及旧 `.json`）。
- 本版只有构建流水线变更，应用二进制行为不变。

## 兼容性

- 应用标识沿用 `de.u8array.zplab`，覆盖升级不会丢失设置与已存凭据。
- `.lw` / `.prn` 设计文件互通，`.ddl` / `.xtc` 导入行为不变。