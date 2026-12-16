# LWLabel 0.0.16（0.16）

本版把程序里残留的旧 Gitee 仓库地址全部改为新的 GitHub 仓库 `https://github.com/GuestXTC/LWLabel`，并更换了更新包签名密钥。

## 变更内容

- **程序内链接修正**：帮助 / 关于里的 GitHub 主页与项目入口（`src/lib/openExternal.ts` 的 `REPO_URL`）原来还指向旧仓库 `gitee.com/GuestXTC/all-zplab-printer-versions`，现改为 `https://github.com/GuestXTC/LWLabel`。
- **外部链接白名单同步**：桌面端 `src-tauri/capabilities/default.json` 的 opener allowlist 同步为新的 GitHub 地址，避免点击链接被权限拦截。
- **安装包主页元数据**：`src-tauri/tauri.conf.json` 的 `bundle.homepage` 改为 `https://github.com/GuestXTC/LWLabel`。
- 更新源 `https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json` 与发布页链接保持不变。

## 签名密钥说明

由于当前构建机器缺少 0.0.5 起使用的 `lwlabel-updater.key`，本版按 0.0.5 同样的做法重新生成 updater 密钥对并替换了 `tauri.conf.json` 里的 updater 公钥。

- 0.0.15 及更早版本内置的是旧公钥，应用内自动更新到 0.0.16 会校验失败，请**手动下载安装一次 0.0.16**；
- 安装 0.0.16 之后，后续版本可继续走应用内自动更新。

## 兼容性

- 0.0.15 的标题栏拖动权限修复、0.0.14 标题栏拖动、0.0.13 另存为与保存快捷键、0.0.12 的 `.lw` 打印机绑定等均包含在内；文件格式不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.16_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.16_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.16_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.