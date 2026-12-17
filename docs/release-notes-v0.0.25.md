# LWLabel 0.0.25（0.25）

## 变更内容

- **修复内置字体在安装版中不显示**：后台查找随包分发字体时优先读取安装目录的 `resources/fonts`（兼容资源目录下直接放 `fonts/` 的布局），不再因为只查 `fonts/` 找不到而回退。
- **字体下拉恢复显示内置开源字体**：思源黑体、思源宋体、未来荧黑、得意黑、霞鹜文楷、更纱黑体等 OFL 1.1 字体重新出现在字体列表顶部；本机 Windows 系统字体仍保留在下方「系统字体」分组，按需选用，不会随安装包分发。
- 补充内置字体目录定位的 Rust 单元测试，覆盖安装器 `resources/fonts` 与扁平 `fonts/` 两种布局。

## 兼容性

- `.lw` / `.xtc` 文件格式、AI 配置与凭据沿用 0.0.24，无迁移步骤。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.25_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.25_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.25_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.