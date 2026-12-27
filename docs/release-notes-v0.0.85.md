# LWLabel 0.0.85

## CI 修复

- 修复 `src-tauri/src/excel.rs` 中 `map_or(true, ...)` 在较新 Clippy（`unnecessary_map_or`）下的报错，改为等价的 `is_none_or(...)`，行为不变（命名区域裁剪末尾空白行列的逻辑保持一致）。
- 修复 GitHub Actions `rust.yml` 的 `clippy-test` 在 ubuntu-22.04 / windows-latest 上因 `-D warnings` 失败的问题，`fmt`、`metainfo`、`attribution` 保持通过。

## 验证

- 本地 `cargo fmt --all -- --check` 通过。
- 本地 `cargo clippy --all-targets -- -D warnings` 通过。
- 版本号同步至 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。