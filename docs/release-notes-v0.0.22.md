# LWLabel 0.0.22（0.22）

## 变更内容

- **`.xtc` 双击直接打开**：NSIS 安装包新增 `.xtc` 文件关联（独立 ProgID `LWLabel.Xtc`），安装后双击旧版 LabelGuestXTC 工程文件即可由 LWLabel 打开；程序未运行时走启动参数，已运行时通过单实例转发到当前窗口。
- **修复打开文件后 Ctrl+S 不能原位保存**：「文件 → 打开」对话框现在保留所选文件路径，`.lw` / `.prn` / 可回写的 `.xtc` 打开后再按 Ctrl+S 会直接覆写原文件；裸 ZPL、`.ddl`、`.json` 仍走另存为，避免写坏源文件或改错格式。
- **修复双击/启动瞬间丢文件**：前端先注册单实例监听再加载字体等启动工作，Rust 侧暂存前端未就绪期间收到的第二个文件路径，就绪后补打开。
- **修复另存为默认文件名重复后缀**：从 `.xtc` / `.ddl` 打开后另存为时，默认名由 `xxx.xtc.lw` 修正为 `xxx.lw`。
- **补全 Base URL 端点规整**：除 `/chat/completions`、`/completions`、`/embeddings` 外，粘贴 `/models` 完整端点也会自动规整为 Base URL。

## 兼容性

- `.lw` / `.xtc` 文件格式、`ai-config.json` 与系统凭据库中的 Key 沿用 0.0.21，无迁移步骤。
- 0.0.19 及以上版本可正常自动更新到本版；更新安装时会写入 `.xtc` 关联。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.22_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.22_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.22_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.