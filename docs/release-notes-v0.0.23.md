# LWLabel 0.0.23（0.23）

## 变更内容

- **修复打印前校验误判条码越界**：打印前校验此前未读取画布上条码的实际渲染足迹，缩窄或拉扁后的 1D 条码会回退到注册表默认 300×120 dots 包围盒，导致明明在标签内的条码被误报「对象被标签边缘裁切」并阻断打印。现在桌面本地校验会把画布实测足迹带入预检。
- **服务端预检同步支持实测足迹**：`POST /preflight` 新增可选 `measured` 字段（按对象 id 传入画布实测宽高/条码条高），远程/云端预检也按真实渲染尺寸判断，不再套用默认框。
- **一键修复同样按真实尺寸移回**：`applyAutoFixes` 使用画布实测足迹计算平移量，修复后不会因为默认 300×120 把条码多推一截。

## 兼容性

- `.lw` / `.xtc` 文件格式、AI 配置与凭据沿用 0.0.22，无迁移步骤。
- `/preflight` 的 `measured` 为可选字段，旧客户端不传仍兼容。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.23_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.23_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.23_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.