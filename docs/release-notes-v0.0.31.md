# LWLabel 0.0.31（0.31）

## 变更内容

- **修复输入打印数量时右侧预览重新适配**：打印预览只在画出来的内容真正变化时（对象增删改、当前行数据、变量、标签尺寸或密度）才重新截图画布。`^PQ` 打印数量只是输出指令，不进画面，所以现在敲数字时预览图、缩放倍数和「第 1 页」都保持不动，不再闪一下重新加载。
- 顺带修掉预览的连带抖动：父级每次重渲染不再重拍画布，预览区的第一次自适应倍数也从 800% 的临时值改为先按最小倍数占位，量到预览区尺寸后再定档。
- 导入的 ZPL 设计（带页 overlay）改配置时页面会被重新打包，但画面对象没变，预览同样不再重拍。

## 兼容性

无格式或配置变更，可直接覆盖升级。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.31_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.31_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.31_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.