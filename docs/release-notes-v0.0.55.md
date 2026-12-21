# LWLabel 0.0.55（0.55）

## 优化：打印机连接方式改为图标按钮

- 输出对话框与打印站左侧的「打印机连接方式」由文字分段按钮改为**等宽图标按钮**，横向均分整行宽度，不再出现“本地 / 网络”被挤成竖排或文字换行的问题。
- 五种连接方式使用对应图标：网络（信号波纹）、本地（设备）、USB / 蓝牙（上传托盘）、服务器（服务器堆叠）、系统打印（打印机）；浏览器打印使用地球图标兜底。
- 图标按钮不再显示可见文字；**鼠标悬停或键盘聚焦**时，提示中显示连接方式名称与说明。
- 保留 `aria-label`、隐藏文本和无障碍分组，键盘导航与屏幕阅读器仍可正确识别每个连接方式；现有输出对话框与打印站测试同步更新查找方式。

## 测试

- 新增 `src/components/ui/SegmentedStrip.test.tsx`：验证图标模式的等宽图标按钮、无障碍名称、当前项标记，以及悬停时显示名称与说明。
- `tsc -b --noEmit`、`eslint . --max-warnings 0`、完整 Vitest（564 个测试文件，8256 通过 / 1 跳过）通过。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.55_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.55-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.55_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy