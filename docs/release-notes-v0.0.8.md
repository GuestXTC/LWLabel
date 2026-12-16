# LWLabel 0.0.8（0.08）

本版修复「打印出来的标签内容比屏幕预览小一圈、右侧和底部多出空白」的问题。

## 问题原因

- 打印（TSPL 直发、GDI 通道、系统打印 / PDF 位图）都会调用 `captureLabelDots()` 抓取标签纸区域。原代码在这里用 `paper.getClientRect().width` 来算「目标点数 ÷ 纸面宽度」的像素比。
- 画布上的白纸节点带着界面装饰用的投影（`PAPER_SHADOW`：`shadowBlur: 34`、`shadowOffsetY: 10`），而 Konva 的 `getClientRect()` 会把投影算进外接框——宽度平白多出 `2 × 34 = 68 px`，且此时打印外观还没切过来（投影还没关）。
- 结果是算出的像素比偏小，抓取出来的位图按偏小的比例绘制并吸附在标签左上角：整个标签内容按比例缩小（窗口越窄、画布缩放越小，缩得越多），右边和底边留出一截多余白边。屏幕上的「标签预览」走的是另一条不带像素比的截图路径，且量尺寸时投影已经关掉，所以预览一直是对的。

## 修复内容

- `captureLabelBlob(group, paper, dots)` 改为在打印外观内（投影已关、视图旋转已归零）再量取纸面的 `getClientRect({ skipShadow: true, skipStroke: true })`，并由它计算像素比，保证抓取区域与实际绘制的纸面完全一致。
- `captureLabelDots()` 直接把点数网格交给 `captureLabelBlob()`，不再在打印外观之外提前量纸面宽度；同时消除了 90° / 270° 视图旋转下量到交换后宽高的隐患。
- 新增回归测试：白纸带投影时，1600×1120 的采样像素比必须是 `1600 / 378`（纸面本身），而不是含投影的 `1600 / 446`。

## 兼容性

- 0.0.7 的系统字体修复（选择本机字体生效、常用系统字体置顶、重启自动重载）、0.0.6 的打印份数修复（TSPL `PRINT 1,n`、GDI 多页）均包含在内；打开格式、默认保存 `.lw`、`latest.json` 自动更新不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.8_x64-setup.exe` | NSIS 安装程序，Windows x64，56,816,756 字节 |
| `LWLabel_0.0.8_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

SHA256：`35410AA115579BCCC2B64CB58ED65DCCD04C96AC657F6F341AE4A733557EB20C`

## 升级

```powershell
.\LWLabel_0.0.8_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.