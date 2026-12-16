# LWLabel 0.0.9（0.09）

本版修复 GitHub Actions 上 `fmt` 任务失败的问题，并把标签属性面板里的「背景」「默认图形样式」两个模块移到了最底部。

## 修复内容

- **CI fmt 检查**：`src-tauri/src/gdi.rs` 中 0.0.6 引入的多份打印代码没有完全按 rustfmt 排版（`spawn_blocking` 闭包换行、`draw()` 参数折行两处），导致 `cargo fmt --all --check` 退出码 1。已用 `cargo fmt --all` 重新排版，纯格式改动、无行为变化；其余 CI 任务（metainfo / attribution / clippy-test）原本均通过。
- **属性面板顺序**：未选中对象时的标签属性里，「背景」与「默认图形样式」不再夹在「并排标签数」和「分辨率」之间，而是挪到「默认文本样式」「默认线宽」之后，放在面板最下面。

## 兼容性

- 0.0.8 的打印内容缩放修复、0.0.7 的系统字体修复、0.0.6 的打印份数修复均包含在内；打开格式、默认保存 `.lw`、`latest.json` 自动更新不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.9_x64-setup.exe` | NSIS 安装程序，Windows x64，56,817,238 字节 |
| `LWLabel_0.0.9_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

SHA256：`357E1BAB09D88FC97B3E387F9CAB3B8F08B1C376B53863DB3E94D2E0A878530C`

## 升级

```powershell
.\LWLabel_0.0.9_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.