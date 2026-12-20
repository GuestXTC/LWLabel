# LWLabel 0.0.47（0.47）

## P0 · 新建标签向导

- **引导式新建**：未打开标签时的空工作区点击「新建标签」会打开新建向导，不再只能用默认 100 × 60 mm 尺寸开始。
- **常用规格**：内置通用（100 × 60）、物流面单（100 × 150）、外箱（70 × 40）、小标签（50 × 30）、零售价签（40 × 30）、资产（80 × 50）六种规格，也可以直接输入 10–300 mm 范围内的自定义宽高并一键交换宽高。
- **分辨率与预览**：支持 6 / 8 / 12 / 24 dpmm（152 / 203 / 300 / 600 dpi）选择，实时显示比例预览、毫米尺寸与目标点阵尺寸。
- **可选名称**：填写标签名称后会直接用作文档标签名（自动规范 `.lw` 后缀并替换文件名非法字符）；留空则沿用默认编号名称。
- **模板入口**：向导底部可直接跳转到行业模板库；顶部菜单、功能区和快捷键的直接新建空白标签入口保持不变。

## 兼容性

- 模板格式、`.lw` / `.prn` / `.xtc` 文件与 ZPL 输出不变；旧文档和既有配置继续可用。
- `v0.0.2` 审核样本 Release 保持不动；0.0.46 的 Release 已按要求删除。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.47_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.47-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.47_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy