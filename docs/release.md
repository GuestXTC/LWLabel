# 发布流程（Windows NSIS）

本仓库只发布 Windows 安装包，发布入口是 `.github/workflows/release.yml`，手动 dispatch。

## 一次性准备

仓库 Settings → Secrets and variables → Actions 里需要两个 secret（值取自本地）：

| Secret | 值 |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | `signing/labelxtcforge-updater.key` 的**文件内容**（不是路径） |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | `signing/.updater-key-password` 的内容 |

这两个值必须与 `src-tauri/tauri.conf.json` 里 `plugins.updater.pubkey` 对应（指纹 `4D7A7042 8CAFD76D`）。
`GITHUB_TOKEN` 由 Actions 自动提供，不需要额外配置；工作流只申请 `contents: write`。

注：`GITHUB_TOKEN` 创建的 Release 不会触发其他工作流，本仓库也不需要。

## 发一个版本

1. 本地改版本号：`package.json` 与 `src-tauri/Cargo.toml` 同步，
   然后 `cargo update -p lwlabel --offline`（或跑一次 `cargo metadata`）刷新 `Cargo.lock`。
2. **必须**重生成归属清单：`bash scripts/rust-attribution.sh`
   （版本号变化会改到 `THIRD-PARTY-LICENSES-RUST.md` 里 lwlabel 那一行，漏了 CI 的
   attribution 会红）。
3. 本地门禁：`pnpm exec tsc -b --noEmit`、`pnpm exec vitest run`、`pnpm lint`。
4. 提交并推到 `main`。
5. 触发发布：

   ```bash
   gh workflow run release.yml --ref main
   ```

工作流做的事：跑 `gates.yml`（lint / 测试 / cargo-deny / 归属 / 覆盖率 / SEA）→ 在
windows-latest 上 `pnpm tauri build --bundles nsis` → 生成 `latest.json` →
`gh release create` 正式发布（非 draft、非 prerelease）。

产物三个：`LWLabel_<ver>_x64-setup.exe`、同名 `.sig`、`latest.json`。
应用内更新读 `https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json`，
只有正式 Release 才会被 `releases/latest` 选中，所以不要发成 prerelease。

## 已打 tag 但还没发 Release

`workflow_dispatch` 的 `ref` 可以直接选 tag：

```bash
gh workflow run release.yml --ref v0.10.2
```

工作流会校验该 tag 指向的提交正好是本次构建的提交，然后复用这个 tag 发布
（`gh release create --verify-tag`），不会重打 tag。

## 护栏

- **同号不重复发**：Release 已存在则工作流直接失败，必须升版本号。
- **版本号必须两端一致**：`Cargo.toml` 与 `package.json` 不同步就失败。
- **tag 必须指向本次构建的提交**：避免「tag 停在旧提交、资产来自新提交」。
- `dry_run=true` 时只构建并上传 artifacts，不创建 Release，用来试工作流本身。

## 不做的事

- 不产出 macOS / Linux 资产：本仓库只在 Windows 上使用。
- 不自动发版：推 tag 不会触发本工作流，必须手动 dispatch。
- Gitee 没有对应 Release：镜像过去的是代码，不含安装包。
