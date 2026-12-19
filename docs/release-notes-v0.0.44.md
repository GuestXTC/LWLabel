# LWLabel 0.0.44（0.44）

## 合规与品牌清理

- **移除未授权字体**：删除 `font-test/` 下随 Windows 附带的 Lucida Sans Unicode 测试字体及其截图草稿，并在 `.gitignore` 忽略该目录，避免再次误提交。
- **移除 IPA 许可字体**：删除经过子集化/转换的霞鹜新晰黑（LXGW Neo XiHei）字体与许可文件，并从内置字体选择列表移除；IPA Font License 1.1 不允许以当前形式分发派生字体。
- **修正字体许可说明**：未来荧黑（Glow Sans SC）实际为 MIT 许可，新增 `LICENSE-MIT-GlowSans.txt` 并在 `NOTICE.txt` 更正；`OFL.txt` 补齐 Noto Sans/Serif、Resource Han Rounded、Sarasa Mono、Zhuque Fangsong、ZCOOL QingKe HuangYou 的版权声明。
- **清理上游身份**：Windows MSIX 清单改为 `GuestXTC.LWLabel` / `GuestXTC`，Publisher 改为占位 CN（上架前在 Partner Center 替换）；AppStream developer 改为 GuestXTC；`Cargo.toml` 作者与仓库地址指向 LWLabel；MSIX smoke 测试进程名改为 LWLabel。
- **移除上游镜像工作流**：删除会把提交强推到上游 Codeberg 仓库的 `mirror.yml`，避免误推风险。
- **清理第三方品牌文案**：README 与源码注释移除「仿驰腾 / 驰腾 / Chiteng」表述，改为功能描述；tauri 长描述收窄为「支持 ZPL / TSPL 兼容标签打印机与系统打印驱动的常见标签打印机」。
- **随包附带许可文件**：新增根目录 `NOTICE.md`，构建时把 `LICENSE`、`NOTICE.md`、`THIRD-PARTY-LICENSES.md`、`THIRD-PARTY-LICENSES-RUST.md` 一并输出到 `dist/`；设置页增加「Licenses & notices」外链并同步 opener 白名单。

## 兼容性

- 保留 `de.u8array.zplab` 技术标识用于原地升级和已保存凭据兼容，不代表与上游作者存在关联。
- 除被移除的霞鹜新晰黑字体外，既有模板、设置与数据保持兼容。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.44_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.44_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.44_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy