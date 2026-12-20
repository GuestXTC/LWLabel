# LWLabel 0.0.51（0.51）

## 本地模板可上传到云端模板

- **入口**：模板库 →「本地模板」选中任意 `.lw` / `.json` 模板后，右侧操作区新增 **「上传到云端模板」**。点击后读取当前本地文件并上传到云端模板库，保留模板名称与目录（子目录会变成云端目录，如 `/sub`），在云端生成草稿状态的 v1 模板。
- **反馈**：上传成功后在底部提示「已上传到云端模板：名称」，切换到「云端模板」标签即可看到新模板；未设置服务器、令牌错误、服务器不可达等情况直接显示原有云端错误提示。
- **校验**：只上传可解析的保存设计或原始 ZPL；损坏文件、旧版 `.ddl` / `.xtc` 内容会提示先打开并另存为 `.lw`，不会发起上传。
- **不干扰当前工作**：上传只读取所选本地模板文件，不切换画布、不改变画布与云端模板的关联状态。
- **回归测试**：`LocalTemplatePanel.test.tsx` 覆盖成功上传（名称、目录与设计内容）、非法文件拒绝上传、服务器不可用提示。

## 兼容性

- 仅在模板库「本地模板」面板增加上传按钮和提示，不改变本地模板目录格式、云端模板 API、`.lw` / `.prn` / `.xtc` 文件、ZPL 输出。
- PC 桌面端原有三栏布局、鼠标交互、快捷键、右键菜单及打印 / 导出流程保持不变。
- `v0.0.2` 审核样本 Release 保持不动。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.51_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.51-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.51_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy