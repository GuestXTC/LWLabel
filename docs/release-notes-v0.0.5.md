# LWLabel 0.0.5（0.05）

本版把应用内自动更新打通：Release 里开始附带 `latest.json` 与安装包的 `.sig` 签名，`releases/latest/download/latest.json` 不再 404。

## 自动更新

- `latest.json` 由 `scripts/make-latest-json.mjs` 生成，`signature` 是安装包的 minisign 签名原文，`url` 指向同一个 Release 里的 `LWLabel_0.0.5_x64-setup.exe`。
- 应用启动后「检查更新」会读这个地址，下载安装包并用内置于程序的公钥校验签名，校验通过才执行静默安装。
- 本地出包同样的口径：设好 `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 后 `pnpm tauri build --bundles nsis`，会在 `bundle/nsis` 下同时产出 `.exe` 与 `.exe.sig`。

## 更新密钥轮换

- 仓库里原来配置的 updater 公钥（key id `4D7A70428CAFD76D`）找不到对应私钥：`signing/labelxtcforge-updater.key` 没有随仓库保留，`signing/` 也不在版本库里。
- 因此本版生成了新的 minisign 密钥对，替换 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`；私钥与密码留在本地 `signing/`（已加入 `.gitignore`），发布前请自行备份。
- 影响面：0.0.1–0.0.4 的安装包内置的是旧公钥，无法校验 0.0.5 及以后的更新包；这几个版本此前也没有 `latest.json` 可更新，升级到 0.0.5 需要手动覆盖安装一次，之后即可自动更新。
- CI 的 `release.yml` 需要把新私钥全文与密码配到 `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 两个 secret，否则工作流在签名这一步会失败。

## 功能状态

- 与 0.0.4 完全一致：设计文件默认保存 `.lw`，`.prn` 为同内容可选另存；打开支持 `.ddl` / `.xtc` / `.zpl` / `.prn`（以及旧 `.json`）。
- 打印通道、表格独立对象、`.ddl` / `.xtc` 导入、37 种界面语言均未变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.5_x64-setup.exe` | NSIS 安装程序，Windows x64，56,812,755 字节 |
| `LWLabel_0.0.5_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

SHA256：`9DCC94CE7197129C25A50005A1FA87BAFCE300633761C66BEA8B5D428D64C47B`

## 升级

```powershell
.\LWLabel_0.0.5_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.