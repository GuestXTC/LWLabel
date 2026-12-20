# LWLabel 0.0.49（0.49）

## 手机端体验重做（P0–P2）

- **画布与工具条**：移除占用画布的双行常驻浮层，左上角改为缩放胶囊（− / 百分比 / + / 适应 / 旋转），底部只保留 网格 / 吸附 / 参考线 / 标尺；标尺默认收起，进入画布可用空间更大。
- **组件抽屉**：改为半屏底部抽屉，提供搜索、分类胶囊（全部 / 文本 / 一维 / 二维 / 形状 / 图片）和三列大卡片，点击卡片将对象放到画布中央并可连续添加；保留图标库与 SVG 导入。
- **属性抽屉**：页签改为图标 + 文字大触控块，面板内输入框、选择器与按钮放大到手指尺寸，底部固定「完成」按钮，可一键收起。
- **选中与手势**：新增选中迷你属性条，可直接修改 X / Y、查看尺寸、复制、删除或进入完整属性；支持长按对象弹出上下文菜单、在空白处单指平移、双指捏合缩放、双击画布适应窗口，选择控制点同步放大。
- **横屏 / 平板**：底部三键变为左侧竖栏，抽屉改为右侧分栏，画布保持可见。
- **打印三步向导**：手机打印改为「打印方式 → 预览 → 确认并发送」三步，底部固定上一步 / 下一步，份数输入、设备选择与发送集中在第三步。
- **卡片化面板**：变量面板每个变量为独立卡片；模板库与行业模板库改为全屏卡片列表（模板 `.lw` / `.json` 文件、分类横向滚动）；手机菜单改为双列大卡片，并新增「从模板新建」入口。

## 兼容性

- PC 桌面端原有的三栏布局、鼠标交互、快捷键、右键菜单及打印 / 导出流程保持不变。
- 文档格式、`.lw` / `.prn` / `.xtc` 文件、ZPL 输出与服务端 API 保持兼容；旧版本继续可用。
- `v0.0.2` 审核样本 Release 保持不动。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.49_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.49-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.49_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy