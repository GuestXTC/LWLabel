# LWLabel 0.0.45（0.45）

## 合规与品牌清理

- **替换旧品牌截图**：`docs/screenshot-light.png`、`docs/screenshot-dark.png` 改用当前 LWLabel 0.0.44+ 界面实拍截图（地址标签模板），不再包含旧 ZPLab 标识与 `www.zplab.org`；Microsoft Store 导入脚本和 Linux AppStream 元数据继续引用新截图。
- **替换 OCRA 字体**：`src/assets/fonts/OCRA.ttf` 从原 Wales OCR-A 版本替换为 John Sauter 的公共领域 OCR-A TrueType 字体（来源 <https://sourceforge.net/projects/ocr-a-font/>），移除“不得收费分发”条款限制；同步更新 `OCRA-NOTICE.md` 并重新生成 `THIRD-PARTY-LICENSES.md`。
- **迁移上游应用标识**：
  - Tauri/AppStream 标识由 `de.u8array.zplab` 改为 `cn.lwlabel.desktop`，Metainfo 文件改为 `src-tauri/packaging/linux/cn.lwlabel.desktop.metainfo.xml`。
  - Rust crate 包名由 `zplab` 改为 `lwlabel`，库名由 `zplab_lib` 改为 `lwlabel_lib`。
  - Linux udev 规则文件由 `70-zplab.rules` 改为 `70-lwlabel.rules`，安装脚本同时清理旧规则路径；37 种界面语言中的规则文件名同步更新。
  - 首次启动自动把旧标识的配置目录、WebView 数据目录复制到新标识目录（保留旧目录，不影响继续使用 0.0.44）；OS 凭据存储改用 `LWLabel` 服务名，并保留对旧 `ZPLab` 凭据的读取与删除兼容。
- **补齐 0.0.2 Release 许可附件**：`v0.0.2` Release 增加 `OFL.txt`、`FONT-NOTICES.txt` 与 `THIRD-PARTY-LICENSES.md` 附件，并在发布说明中补充字体许可索引（含 Glow Sans SC 实为 MIT 的更正）。

## 兼容性

- 原使用 `de.u8array.zplab` 的安装升级后，设置、模板、窗口状态、打印审计、路径授权与已保存的 AI/数据库凭据会通过一次性目录复制或旧服务名回退继续可用；0.0.44 的旧数据目录原样保留。
- 若新旧目录同时存在，不覆盖新目录数据；迁移失败时保留旧目录并由应用全新启动。
- 模板格式、`.lw` / `.prn` / `.xtc` 文件与 ZPL 输出保持不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.45_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.45_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.45_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy