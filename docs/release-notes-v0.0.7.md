# LWLabel 0.0.7（0.07）

本版修复「系统字体」下拉里选了本机字体（如微软雅黑、宋体、黑体）没有任何效果的问题，并把常用系统字体排到了「系统字体」分组最上面。

## 问题原因

- 字体下拉最下面的「系统字体」分组列的是本机 Windows Fonts 目录里的字体（来源 `directorySystemFonts()`），但文字工具条、文字属性面板和「统一字体」三处回填选择时，都是拿**随包内置字体清单**（`curatedSystemFonts()`）去解析 `sys:` 值。本机字体不在内置清单里，`parseSystemFontValue` 返回 `undefined` 后直接被 `return` 丢掉，所以选了像没选。
- 另外，本机中文字体动辄 10–25MB，写不进 localStorage，重启应用后即使设计里记着 `printerFontName: msyh.ttc`，字体缓存里也没有字形字节，画布会退回默认字体。

## 修复内容

- 文字工具条、文字属性面板、「统一字体」的选择与回显都改用「内置字体 + 本机系统字体」的合并清单解析，选中即加载字节并写入对象（`printerFontName` = 字体文件名）。
- 新增 `useEnsureSystemFonts()`：打开设计或重启恢复后，发现文字引用了本机系统字体且缓存里没有时，按文件名自动从系统字体目录重新读入缓存。
- 「系统字体」分组改为常用字族置顶：微软雅黑、黑体、宋体、等线、楷体、仿宋、新宋体、Arial、Times New Roman、Consolas、Calibri；本机没装的自动跳过，其余字体仍按字族名排在后面。

## 兼容性

- 内置字体（思源黑体 / 思源宋体 / 未来荧黑 / 得意黑 / 霞鹜文楷 / 更纱黑体）的展示、排序与选择方式不变。
- 0.0.6 的打印份数修复（TSPL `PRINT 1,n`、GDI 多页）包含在内；打开格式、默认保存 `.lw`、`.prn` 可选另存、`latest.json` 自动更新均与 0.0.6 一致。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.7_x64-setup.exe` | NSIS 安装程序，Windows x64，56,820,145 字节 |
| `LWLabel_0.0.7_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

SHA256：`B2AC48866A1E89BD247CF442CCF7F1CD23D1959A743A7E5BCF280337AD2C059A`

## 升级

```powershell
.\LWLabel_0.0.7_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.